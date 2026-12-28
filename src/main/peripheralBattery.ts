import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import type { PeripheralBatteryDevice, PeripheralBatterySnapshot, PeripheralKind } from '../shared/types'

const execFileAsync = promisify(execFile)

const POWERSHELL_QUERY = String.raw`
$services = Get-PnpDevice -PresentOnly | Where-Object {
  $_.InstanceId -like 'BTHLE\DEV_*' -or $_.InstanceId -like 'BTHENUM\{0000111E-*'
}
$items = @()
foreach ($service in $services) {
  $props = @{}
  Get-PnpDeviceProperty -InstanceId $service.InstanceId -ErrorAction SilentlyContinue | ForEach-Object { $props[$_.KeyName] = $_.Data }
  $level = $props['{104EA319-6EE2-4701-BD47-8DDBF425BBE5} 2']
  if ($null -eq $level) { continue }
  $name = [string]$service.FriendlyName
  $items += [pscustomobject]@{
    id = [string]$props['DEVPKEY_Device_ContainerId']
    name = $name
    category = (@($props['DEVPKEY_DeviceContainer_Category']) -join ',')
    batteryLevel = [int]$level
    handsFree = $service.InstanceId -like 'BTHENUM\{0000111E-*'
  }
}
@($items) | ConvertTo-Json -Compress
`

interface RawPeripheral {
  id?: unknown
  name?: unknown
  category?: unknown
  batteryLevel?: unknown
  handsFree?: unknown
}

export interface ConnectedBluetoothDevice { id?: unknown; name?: unknown }

function normalizedDeviceName(value: unknown): string {
  return String(value || '')
    .toLocaleLowerCase('pt-BR')
    .replace(/\b(hands[- ]?free|ag|transporte de avrcp)\b/g, '')
    .replace(/[^a-z0-9]+/g, '')
}

function normalizedDeviceId(value: unknown): string {
  return String(value || '').toLocaleLowerCase('pt-BR').replace(/[{}]/g, '').trim()
}

/** `handsFree` means that the level came from the Bluetooth service for calls, which only headsets and speakers offer. */
export function classifyPeripheral(name: string, category: string, handsFree = false): PeripheralKind {
  const value = `${category} ${name}`.toLocaleLowerCase('pt-BR')
  if (/mouse|trackball/.test(value)) return 'mouse'
  if (/keyboard|teclado|keypad|keydial/.test(value)) return 'keyboard'
  if (handsFree || /headset|headphone|earphone|earbud|\bbuds\b|\bfones?\b|[aá]udio|hands[- ]?free/.test(value)) return 'headset'
  return 'other'
}

export function parsePeripheralOutput(output: string): PeripheralBatteryDevice[] {
  if (!output.trim()) return []
  const parsed = JSON.parse(output) as RawPeripheral | RawPeripheral[]
  const rows = Array.isArray(parsed) ? parsed : [parsed]
  const devices = new Map<string, PeripheralBatteryDevice>()
  for (const row of rows) {
    const level = Math.round(Number(row.batteryLevel))
    const name = String(row.name || '').replaceAll('_', ' ').trim()
    const id = String(row.id || name).trim()
    if (!id || !name || !Number.isFinite(level) || level < 0 || level > 100) continue
    const kind = classifyPeripheral(name, String(row.category || ''), row.handsFree === true)
    // One device can come in two rows, and only one of them may tell what it is.
    devices.set(id, { id, name, kind: kind === 'other' ? devices.get(id)?.kind ?? kind : kind, batteryLevel: level })
  }
  return [...devices.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name, 'pt-BR'))
}

const BATTERY_REFRESH_MS = 5 * 60_000

/** Reading the levels starts a PowerShell, so it only happens when devices change or every few minutes. */
export class PeripheralBatteryReader {
  private devicesKey = ''
  private reads = 0
  private readAt = 0
  private last: PeripheralBatterySnapshot | null = null

  constructor(private readonly read = readPeripheralBatteries) {}

  async refresh(connected: ConnectedBluetoothDevice[], now = Date.now()): Promise<PeripheralBatterySnapshot> {
    const devicesKey = connected.map(item => `${normalizedDeviceId(item.id)}|${normalizedDeviceName(item.name)}`).sort().join('\n')
    if (devicesKey !== this.devicesKey) this.reads = 0
    this.devicesKey = devicesKey
    // A device that just connected may take a moment to report its level, so the first checks always read.
    if (this.last?.available && this.reads >= 3 && now - this.readAt < BATTERY_REFRESH_MS) return this.last
    this.reads += 1
    this.readAt = now
    this.last = await this.read(connected)
    return this.last
  }
}

export async function readPeripheralBatteries(connected: ConnectedBluetoothDevice[] = []): Promise<PeripheralBatterySnapshot> {
  if (!connected.length) return { available: true, devices: [], updatedAt: Date.now() }
  try {
    const { stdout } = await execFileAsync('powershell.exe', ['-NoProfile', '-NonInteractive', '-Command', POWERSHELL_QUERY], {
      windowsHide: true,
      timeout: 20_000,
      maxBuffer: 1024 * 1024,
      encoding: 'utf8'
    })
    const connectedIds = new Set(connected.map((item) => normalizedDeviceId(item.id)).filter(Boolean))
    const connectedNames = connected.map((item) => normalizedDeviceName(item.name)).filter(Boolean)
    const devices = parsePeripheralOutput(stdout).filter((device) => {
      if (connectedIds.has(normalizedDeviceId(device.id))) return true
      const name = normalizedDeviceName(device.name)
      return connectedNames.some((connectedName) => name.includes(connectedName) || connectedName.includes(name))
    })
    return { available: true, devices, updatedAt: Date.now() }
  } catch (error) {
    return { available: false, devices: [], updatedAt: Date.now(), error: error instanceof Error ? error.message : String(error) }
  }
}
