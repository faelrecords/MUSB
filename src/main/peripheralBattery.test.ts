import { describe, expect, it } from 'vitest'
import { classifyPeripheral, parsePeripheralOutput } from './peripheralBattery'

describe('peripheral battery', () => {
  it('classifica os periféricos e valida os níveis recebidos do Windows', () => {
    expect(classifyPeripheral('MX Master 4', 'Input.Mouse')).toBe('mouse')
    expect(classifyPeripheral('Pebble K380s', 'Input.Keyboard')).toBe('keyboard')
    expect(classifyPeripheral('soundcore Space Q45', 'Communication.Headset.Bluetooth')).toBe('headset')
    expect(classifyPeripheral('soundcore Space Q45 Hands-Free AG', '')).toBe('headset')
    expect(parsePeripheralOutput(JSON.stringify([
      { id: 'mouse', name: 'MX_Master_4', category: 'Input.Mouse', batteryLevel: 73 },
      { id: 'invalid', name: 'Falho', category: '', batteryLevel: 140 }
    ]))).toEqual([{ id: 'mouse', name: 'MX Master 4', kind: 'mouse', batteryLevel: 73 }])
  })
})
