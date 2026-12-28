import { coverColor } from './coverColor'

type Rgb = [number, number, number]
/** Builds a cover from [colour, number of pixels] pairs. */
const cover = (...areas: [Rgb, number, number?][]) => new Uint8ClampedArray(areas.flatMap(([rgb, count, alpha = 255]) => Array.from({ length: count }, () => [...rgb, alpha]).flat()))
const parse = (hex: string) => hex.slice(1).match(/../g)!.map(value => parseInt(value, 16)) as Rgb
const luminance = (rgb: number[]) => rgb.map(value => value / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4).reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index]!, 0)
const contrast = (background: Rgb, opacity: number) => (luminance(background.map(value => 255 * opacity + value * (1 - opacity))) + 0.05) / (luminance(background) + 0.05)
const spread = (rgb: Rgb) => Math.max(...rgb) - Math.min(...rgb)

describe('cor da capa', () => {
  it('escolhe a área grande em vez do detalhe pequeno e vivo', () => {
    const [r, g, b] = parse(coverColor(cover([[30, 60, 110], 900], [[255, 20, 20], 60]))!)
    expect(b).toBeGreaterThan(g)
    expect(g).toBeGreaterThan(r)
  })

  it('não mistura cores diferentes em um tom apagado', () => {
    const [r, g, b] = parse(coverColor(cover([[220, 30, 40], 500], [[30, 180, 60], 300], [[40, 60, 200], 200]))!)
    expect(r).toBeGreaterThan(g * 3)
    expect(r).toBeGreaterThan(b * 3)
  })

  it('junta os dois lados do vermelho', () => {
    const [r, g] = parse(coverColor(cover([[200, 30, 50], 300], [[200, 50, 30], 300], [[40, 160, 60], 400]))!)
    expect(r).toBeGreaterThan(g)
  })

  it('mantém cinza o que é cinza e aproveita a cor sobre fundo branco', () => {
    for (const gray of [0, 12, 128, 255]) expect(spread(parse(coverColor(cover([[gray, gray, gray], 500]))!))).toBe(0)
    expect(spread(parse(coverColor(cover([[128, 128, 128], 500], [[129, 128, 128], 500]))!))).toBeLessThan(3)
    const [r, g] = parse(coverColor(cover([[255, 255, 255], 900], [[210, 20, 30], 100]))!)
    expect(r).toBeGreaterThan(g * 3)
  })

  it('ignora partes transparentes e devolve nulo quando não há imagem', () => {
    expect(coverColor(cover([[255, 0, 0], 900, 0], [[20, 40, 120], 100]))).toBe(coverColor(cover([[20, 40, 120], 100])))
    expect(coverColor(cover([[255, 0, 0], 900, 0]))).toBeNull()
    expect(coverColor(new Uint8ClampedArray())).toBeNull()
  })

  it('deixa o texto da letra legível com qualquer cor de capa', () => {
    const steps = [0, 51, 102, 153, 204, 255]
    for (const r of steps) for (const g of steps) for (const b of steps) {
      const background = parse(coverColor(cover([[r, g, b], 100]))!)
      expect(contrast(background, 1), `branco sobre a capa ${r},${g},${b}`).toBeGreaterThan(7)
      expect(contrast(background, 0.68), `linha seguinte sobre a capa ${r},${g},${b}`).toBeGreaterThan(4.5)
      expect(luminance(background), `capa ${r},${g},${b}`).toBeGreaterThan(0.01)
    }
  })
})
