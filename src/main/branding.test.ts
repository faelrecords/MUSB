// @vitest-environment node
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'

describe('identidade distribuída', () => {
  it('empacota todas as resoluções do ícone do Windows', async () => {
    const data = await readFile(join(process.cwd(), 'build', 'icon.ico'))
    expect(data.readUInt16LE(4)).toBe(9)
    const sizes = Array.from({ length: 9 }, (_, index) => {
      const value = data[6 + index * 16]
      return value === 0 ? 256 : value
    })
    expect(sizes).toEqual([16, 20, 24, 32, 40, 48, 64, 128, 256])
    for (let index = 0; index < 9; index++) {
      const offset = data.readUInt32LE(6 + index * 16 + 12)
      expect(data.subarray(offset, offset + 8).toString('hex')).toBe('89504e470d0a1a0a')
    }
  })
})
