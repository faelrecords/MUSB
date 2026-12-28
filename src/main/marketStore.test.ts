// @vitest-environment node
import { mkdtemp, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { vi } from 'vitest'
import { MarketStore } from './marketStore'

vi.mock('electron', () => ({ app: { getPath: () => { throw new Error('Use an isolated test directory') } } }))

describe('Mercadinho SQLite', () => {
  let directory: string
  beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'musb-market-')) })
  afterEach(async () => { await rm(directory, { recursive: true, force: true }) })

  it('calcula saldo negativo, persiste histórico e renova pelo limite padrão', () => {
    const first = new MarketStore(directory)
    expect(first.snapshot()).toMatchObject({ defaultLimitCents: 10000, currentCycle: { balanceCents: 10000 } })
    let state = first.add({ product: 'Café', unitValueCents: 3000, quantity: 2, occurredAt: '2026-09-16T12:30:00.000Z' })
    expect(state.currentCycle).toMatchObject({ spentCents: 6000, balanceCents: 4000 })
    state = first.update(state.purchases[0]!.id, { product: 'Café', unitValueCents: 6000, quantity: 2, occurredAt: '2026-09-16T12:30:00.000Z' })
    expect(state.currentCycle.balanceCents).toBe(-2000)
    state = first.setLimit(15000)
    expect(state).toMatchObject({ defaultLimitCents: 15000, currentCycle: { balanceCents: 3000 } })
    const previousCycle = state.currentCycle.id
    state = first.renew()
    expect(state.currentCycle).toMatchObject({ limitCents: 15000, spentCents: 0, balanceCents: 15000 })
    expect(state.currentCycle.id).not.toBe(previousCycle)
    expect(state.purchases).toHaveLength(1)
    state = first.add({ product: 'Pão', unitValueCents: 750, quantity: 2, occurredAt: '2026-09-29T12:00:00.000Z' })
    expect(state.currentCycle).toMatchObject({ spentCents: 1500, balanceCents: 13500 })
    expect(state.purchases[0]).toMatchObject({ cycleId: state.currentCycle.id, product: 'Pão', totalCents: 1500 })
    first.close()

    const reopened = new MarketStore(directory)
    expect(reopened.snapshot()).toMatchObject({ defaultLimitCents: 15000, purchases: [{ product: 'Pão', totalCents: 1500 }, { product: 'Café', totalCents: 12000 }] })
    reopened.close()
  })

  it('cadastra produtos e registra vários itens em uma única venda', () => {
    const store = new MarketStore(directory)
    let state = store.saveProduct({ name: 'Café', unitValueCents: 350 })
    state = store.saveProduct({ name: 'Pão de queijo', unitValueCents: 600 })
    expect(state.products).toHaveLength(2)
    state = store.addSale({ occurredAt: '2026-09-29T15:00:00.000Z', items: [{ productId: state.products.find(item => item.name === 'Café')!.id, quantity: 2 }, { productId: state.products.find(item => item.name === 'Pão de queijo')!.id, quantity: 3 }] })
    expect(state.currentCycle).toMatchObject({ spentCents: 2500, balanceCents: 7500 })
    expect(new Set(state.purchases.map(item => item.saleId)).size).toBe(1)
    expect(state.purchases).toHaveLength(2)
    store.close()
  })
})
