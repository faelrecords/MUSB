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
  }
}
@($items) | ConvertTo-Json -Compress
`

interface RawPeripheral {
  id?: unknown
  name?: unknown
  category?: unknown
  batteryLevel?: unknown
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

export function classifyPeripheral(name: string, category: string): PeripheralKind {
  const value = `${category} ${name}`.toLocaleLowerCase('pt-BR')
  if (/mouse|trackball/.test(value)) return 'mouse'
  if (/keyboard|teclado|keypad|keydial/.test(value)) return 'keyboard'
  if (/headset|headphone|fone|earbud|audio|soundcore|space\s*q45/.test(value)) return 'headset'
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
    devices.set(id, { id, name, kind: classifyPeripheral(name, String(row.category || '')), batteryLevel: level })
  }
  return [...devices.values()].sort((a, b) => a.kind.localeCompare(b.kind) || a.name.localeCompare(b.name, 'pt-BR'))
}

export async function readPeripheralBatteries(connected: ConnectedBluetoothDevice[] = []): Promise<PeripheralBatterySnapshot> {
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
      if (connected.length === 0) return false
      if (connectedIds.has(normalizedDeviceId(device.id))) return true
      const name = normalizedDeviceName(device.name)
      return connectedNames.some((connectedName) => name.includes(connectedName) || connectedName.includes(name))
    })
    return { available: true, devices, updatedAt: Date.now() }
  } catch (error) {
    return { available: false, devices: [], updatedAt: Date.now(), error: error instanceof Error ? error.message : String(error) }
  }
}
