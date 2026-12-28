// @vitest-environment node
import { readdir, readFile } from 'node:fs/promises'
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

  it('usa a mesma família de ícones na extensão e remove favoritos de mídia da API', async () => {
    const manifest = JSON.parse(await readFile(join(process.cwd(), 'chrome-extension', 'manifest.json'), 'utf8'))
    expect(manifest.version).toBe('1.2.0')
    expect(Object.keys(manifest.icons)).toEqual(['16', '32', '48', '128'])
    for (const size of [16, 32, 48, 128]) {
      const png = await readFile(join(process.cwd(), 'chrome-extension', 'icons', `icon${size}.png`))
      expect(png.readUInt32BE(16)).toBe(size)
      expect(png.readUInt32BE(20)).toBe(size)
    }
    const rendererFiles = (await readdir(join(process.cwd(), 'src/renderer/src'), { recursive: true }))
      .filter(path => /\.tsx?$/.test(path) && !/\.test\.tsx?$/.test(path)).map(path => join('src/renderer/src', path))
    expect(rendererFiles.length).toBeGreaterThan(10)
    const sources = await Promise.all(['src/shared/types.ts', 'src/preload/index.ts', 'src/main/index.ts', ...rendererFiles].map(path => readFile(join(process.cwd(), path), 'utf8')))
    expect(sources.join('\n')).not.toContain('toggleMediaFavorite')
    expect(sources.join('\n')).not.toContain('media:toggle-favorite')
  })
})
