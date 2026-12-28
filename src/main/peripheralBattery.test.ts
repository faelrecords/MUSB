import { describe, expect, it } from 'vitest'
import { classifyPeripheral, parsePeripheralOutput, PeripheralBatteryReader } from './peripheralBattery'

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

describe('frequência da leitura de bateria', () => {
  const minute = 60_000
  const mouse = { id: 'mouse', name: 'Mouse' }

  it('lê nas primeiras verificações, depois a cada cinco minutos e quando os aparelhos mudam', async () => {
    const read = vi.fn(async () => ({ available: true, devices: [], updatedAt: 1 }))
    const reader = new PeripheralBatteryReader(read)
    for (let check = 0; check <= 6; check += 1) await reader.refresh([mouse], check * minute)
    expect(read).toHaveBeenCalledTimes(3)
    await reader.refresh([mouse], 7 * minute)
    expect(read).toHaveBeenCalledTimes(4)
    await reader.refresh([mouse, { id: 'fone', name: 'Fone' }], 8 * minute)
    expect(read).toHaveBeenCalledTimes(5)
  })

  it('tenta de novo na próxima verificação quando a leitura falha', async () => {
    const read = vi.fn(async () => ({ available: false, devices: [], updatedAt: 1 }))
    const reader = new PeripheralBatteryReader(read)
    for (let check = 0; check < 6; check += 1) await reader.refresh([mouse], check * minute)
    expect(read).toHaveBeenCalledTimes(6)
  })
})
