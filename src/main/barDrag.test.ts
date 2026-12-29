import { vi } from 'vitest'
import { createDefaultState } from '../shared/defaults'
import type { BarDragView, Settings, SidebarEdge } from '../shared/types'
import { areaWithoutBar, BarDrag, growth, nearestEdge, strip, windowSize, type DragHost, type Screen } from './barDrag'

const main: Screen = { id: 1, bounds: { x: 0, y: 0, width: 1920, height: 1080 }, workArea: { x: 0, y: 170, width: 1920, height: 862 } }
/** At the left of the main one, standing, and with a Windows scale of 125%. */
const standing: Screen = { id: 2, bounds: { x: -864, y: -300, width: 864, height: 1536 }, workArea: { x: -864, y: -300, width: 864, height: 1488 } }

describe('contas do arraste', () => {
  it('a barra cresce para dentro da tela em cada lado', () => {
    const from = { x: 500, y: 500 }, to = { x: 530, y: 480 }
    expect((['top', 'bottom', 'left', 'right'] as SidebarEdge[]).map(edge => growth(edge, from, to))).toEqual([-20, 20, 30, -30])
  })

  it('escolhe o lado mais próximo, também em monitor em pé e à esquerda do principal', () => {
    expect([[960, 60], [960, 1000], [60, 540], [1800, 540], [300, 400]].map(([x, y]) => nearestEdge({ x: x!, y: y! }, main))).toEqual(['top', 'bottom', 'left', 'right', 'left'])
    expect([[-430, -200], [-430, 1100], [-800, 500], [-40, 500]].map(([x, y]) => nearestEdge({ x: x!, y: y! }, standing))).toEqual(['top', 'bottom', 'left', 'right'])
  })

  it('a sombra fica fora da barra de tarefas e usa o espaço que a barra vai deixar', () => {
    const free = areaWithoutBar(main.workArea, 'top', 170)
    expect(free).toEqual({ x: 0, y: 0, width: 1920, height: 1032 })
    expect(strip(free, 'bottom', 170)).toEqual({ x: 0, y: 862, width: 1920, height: 170 })
    expect(strip(free, 'right', 320)).toEqual({ x: 1600, y: 0, width: 320, height: 1032 })
    expect(strip(standing.workArea, 'left', 320)).toEqual({ x: -864, y: -300, width: 320, height: 1488 })
    const beside = { x: 320, y: 0, width: 1600, height: 1032 }
    expect(areaWithoutBar(beside, 'left', 320)).toEqual({ x: 0, y: 0, width: 1920, height: 1032 })
    expect(areaWithoutBar({ ...beside, x: 0 }, 'right', 320)).toEqual({ x: 0, y: 0, width: 1920, height: 1032 })
    expect(areaWithoutBar({ x: 0, y: 0, width: 1920, height: 862 }, 'bottom', 170)).toEqual({ x: 0, y: 0, width: 1920, height: 1032 })
  })
})

describe('arraste da barra', () => {
  function setup(patch: Partial<Settings> = {}) {
    let settings: Settings = { ...createDefaultState().settings, edge: 'top', ...patch }
    let cursor = { x: 960, y: 169 }
    const sizes: number[] = []
    const host = {
      settings: () => settings,
      bar: () => ({ screen: main, bounds: { x: 0, y: 0, width: 1920, height: 170 } }),
      cursor: () => cursor,
      screenAt: ({ x }) => x < 0 ? standing : main,
      fit: vi.fn(() => { sizes.push(windowSize(settings, drag.stretched)) }),
      shadow: vi.fn(),
      tell: vi.fn<(drag: BarDragView | null) => void>(),
      save: vi.fn(async (change: Partial<Settings>) => { settings = { ...settings, ...change } })
    } satisfies DragHost
    const drag = new BarDrag(host)
    /** The sizes the window had, the last things the page heard and the settings now. */
    return { host, drag, sizes, settings: () => settings, at: async (x: number, y: number) => { cursor = { x, y }; await drag.step('move') } }
  }

  it('puxar a borda aumenta a janela uma vez só e salva ao soltar', async () => {
    const { host, drag, sizes, at, settings } = setup()
    await drag.step('size')
    await at(960, 200)
    await at(960, 219)
    expect(host.tell.mock.lastCall).toEqual([{ kind: 'size', size: 220 }])
    expect(sizes).toEqual([280])
    expect(host.save).not.toHaveBeenCalled()
    await drag.step('drop')
    expect(host.save.mock.calls).toEqual([[{ panelHeight: 220 }]])
    expect(settings()).toMatchObject({ panelHeight: 220, sidebarWidth: 320 })
    expect(sizes).toEqual([280, 220])
    expect(host.tell.mock.lastCall).toEqual([null])
  })

  it('para nos limites e usa a largura quando está de lado', async () => {
    const { drag, at, settings } = setup({ edge: 'right' })
    await drag.step('size')
    await at(-3000, 169)
    await drag.step('drop')
    expect(settings()).toMatchObject({ sidebarWidth: 520, panelHeight: 170 })
    await drag.step('size')
    await at(3000, 169)
    await drag.step('drop')
    expect(settings().sidebarWidth).toBe(240)
  })

  it('um clique tremido na borda não muda nada', async () => {
    const { host, drag, at } = setup()
    await drag.step('size')
    await at(961, 171)
    await drag.step('drop')
    expect(host.save).not.toHaveBeenCalled()
    expect(drag.stretched).toBe(false)
  })

  it('pelo teclado, muda a cada toque e salva uma vez, quando a tecla é solta', async () => {
    const { host, drag } = setup()
    for (let i = 0; i < 3; i += 1) await drag.step('nudge', 10)
    expect(host.save).not.toHaveBeenCalled()
    await drag.step('drop')
    expect(host.save.mock.calls).toEqual([[{ panelHeight: 200 }]])
  })

  it('mostra onde a barra vai ficar e só muda de lado ao soltar', async () => {
    const { host, drag, at } = setup()
    await drag.step('place')
    await at(30, 100)
    expect(host.shadow).not.toHaveBeenCalled()
    await at(1800, 500)
    expect(host.shadow.mock.lastCall).toEqual([{ x: 1600, y: 0, width: 320, height: 1032 }])
    await drag.step('drop')
    // The monitor is the same, so "follow the main monitor" stays as it was.
    expect(host.save.mock.calls).toEqual([[{ edge: 'right' }]])
    expect(host.shadow.mock.lastCall).toEqual([null])
  })

  it('em outro monitor, guarda também o monitor, mesmo que o lado seja igual', async () => {
    const { host, drag, at } = setup()
    await drag.step('place')
    await at(-430, -250)
    expect(host.shadow.mock.lastCall).toEqual([{ x: -864, y: -300, width: 864, height: 170 }])
    await drag.step('drop')
    expect(host.save.mock.calls).toEqual([[{ edge: 'top', displayId: '2' }]])
  })

  it('voltar para cima da barra, ou para o lado em que ela já está, não muda nada', async () => {
    const { host, drag, at } = setup()
    for (const [x, y] of [[1800, 100], [960, 200]] as const) {
      await drag.step('place')
      await at(1800, 500)
      await at(x, y)
      expect(host.shadow.mock.lastCall).toEqual([null])
      await drag.step('drop')
    }
    expect(host.save).not.toHaveBeenCalled()
  })

  it.each(['size', 'place'] as const)('cancelar (%s) devolve tudo como estava', async kind => {
    const { host, drag, at } = setup()
    await drag.step(kind)
    await at(1800, 260)
    drag.cancel()
    expect(drag.stretched).toBe(false)
    expect(host.shadow.mock.lastCall).toEqual([null])
    expect(host.tell.mock.lastCall).toEqual([null])
    await at(1800, 500)
    await drag.step('drop')
    expect(host.save).not.toHaveBeenCalled()
  })

  it('fixada, a barra recusa o arraste e o teclado', async () => {
    const { host, drag, at } = setup({ barLocked: true })
    for (const step of ['size', 'place'] as const) {
      await drag.step(step)
      await at(1800, 500)
      await drag.step('nudge', 10)
      await drag.step('drop')
    }
    for (const call of [host.save, host.fit, host.shadow, host.tell]) expect(call).not.toHaveBeenCalled()
  })

  it('se não der para salvar, a barra volta ao tamanho de antes e quem pediu fica sabendo', async () => {
    const { host, drag, sizes, at } = setup()
    host.save.mockRejectedValueOnce(new Error('disco'))
    await drag.step('size')
    await at(960, 250)
    await expect(drag.step('drop')).rejects.toThrow('disco')
    expect(sizes).toEqual([280, 170])
    expect(host.tell.mock.lastCall).toEqual([null])
  })
})
