import { AppWindow, BatteryFull, BatteryLow, BatteryMedium, BatteryWarning, Headphones, Keyboard, Mouse } from 'lucide-react'
import { useTexts } from '../lib/texts'
import type { PeripheralBatteryDevice, PeripheralBatterySnapshot } from '../../../shared/types'

export function PeripheralBatteryStrip({ snapshot }: { snapshot: PeripheralBatterySnapshot }) {
  const { common } = useTexts()
  if (!snapshot.devices.length) return null
  // The one that stays when there is room for only one.
  const weakest = snapshot.devices.reduce((low, device) => device.batteryLevel < low.batteryLevel ? device : low)
  return <div className="peripheral-batteries" aria-label={common.batteries}>{snapshot.devices.map(device => <PeripheralBatteryItem key={device.id} device={device} weakest={device === weakest} />)}</div>
}

function PeripheralBatteryItem({ device, weakest }: { device: PeripheralBatteryDevice; weakest: boolean }) {
  const { common } = useTexts()
  const tone = device.batteryLevel <= 15 ? 'critical' : device.batteryLevel <= 50 ? 'warning' : 'healthy'
  const DeviceIcon = device.kind === 'mouse' ? Mouse : device.kind === 'keyboard' ? Keyboard : device.kind === 'headset' ? Headphones : AppWindow
  const BatteryIcon = device.batteryLevel <= 15 ? BatteryWarning : device.batteryLevel <= 35 ? BatteryLow : device.batteryLevel <= 70 ? BatteryMedium : BatteryFull
  return <span className={`peripheral-battery ${tone}${weakest ? ' weakest' : ''}`} title={`${device.name}: ${device.batteryLevel}%`} aria-label={common.battery(device.name, device.batteryLevel)}><DeviceIcon className="peripheral-device-icon" size={16} /><BatteryIcon className="peripheral-level-icon" size={16} /><strong>{device.batteryLevel}%</strong></span>
}
