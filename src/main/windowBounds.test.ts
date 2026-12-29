import { chooseDisplay, fitInside, inDeskOrder } from './windowBounds'

describe('monitor da barra', () => {
  const laptop = { id: 1 }, desk = { id: 2 }, tv = { id: 3 }

  it('fica no monitor escolhido, mesmo quando outro é ligado e vira o principal', () => {
    expect(chooseDisplay([laptop, desk], laptop, '2')).toBe(desk)
    expect(chooseDisplay([laptop, desk, tv], tv, '2')).toBe(desk)
  })

  it('usa o principal enquanto o escolhido está desligado e volta quando ele retorna', () => {
    expect(chooseDisplay([laptop], laptop, '2')).toBe(laptop)
    expect(chooseDisplay([laptop, desk], laptop, '2')).toBe(desk)
  })

  it('sem escolha, segue o principal', () => {
    expect(chooseDisplay([laptop, desk], laptop, null)).toBe(laptop)
    expect(chooseDisplay([laptop, desk], desk, null)).toBe(desk)
  })
})

describe('números dos monitores', () => {
  it('seguem a mesa da esquerda para a direita e de cima para baixo, sem depender da ordem do Windows', () => {
    const at = (id: string, x: number, y: number) => ({ id, bounds: { x, y, width: 1920, height: 1080 } })
    const windows = [at('meio', 0, 0), at('direita', 1920, 0), at('esquerda', -1920, 0), at('embaixo', 0, 1080)]
    expect(inDeskOrder(windows).map(display => display.id)).toEqual(['esquerda', 'meio', 'embaixo', 'direita'])
    expect(windows[0]!.id).toBe('meio')
  })
})

describe('lugar da janela de configurações', () => {
  it('não mexe em quem já está na área livre', () => {
    const bounds = { x: 620, y: 256, width: 680, height: 520 }
    expect(fitInside(bounds, { x: 0, y: 0, width: 1920, height: 1032 })).toEqual(bounds)
  })

  it('sai de baixo da barra quando ela muda de lado', () => {
    const bounds = { x: 343, y: 100, width: 680, height: 520 }
    expect(fitInside(bounds, { x: 0, y: 170, width: 1366, height: 550 })).toEqual({ ...bounds, y: 170 })
    expect(fitInside(bounds, { x: 0, y: 0, width: 1366, height: 550 })).toEqual({ ...bounds, y: 30 })
    expect(fitInside({ ...bounds, x: 10 }, { x: 320, y: 0, width: 1046, height: 720 })).toEqual({ ...bounds, x: 320 })
  })

  it('encolhe em telas pequenas e respeita monitores à esquerda do principal', () => {
    expect(fitInside({ x: 0, y: 0, width: 680, height: 520 }, { x: 0, y: 170, width: 1092, height: 396 })).toEqual({ x: 0, y: 170, width: 680, height: 396 })
    expect(fitInside({ x: 200, y: 0, width: 680, height: 520 }, { x: -1920, y: 0, width: 1920, height: 1032 })).toEqual({ x: -680, y: 0, width: 680, height: 520 })
  })
})
