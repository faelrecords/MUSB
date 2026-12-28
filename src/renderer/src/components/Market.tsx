import { useRef, useState } from 'react'
import { Package, ShoppingBasket, Pencil, Plus, RotateCw, Trash2, X } from 'lucide-react'
import type { MarketPurchase, MarketPurchaseDraft, MarketProduct, MarketSnapshot } from '../../../shared/types'
import { formatMoney, toDatetimeLocal, parseMoney } from '../lib/format'
import { Modal } from './Common'

export function MarketCard({ market, onMarket, onToast, initialOpen = false }: { market: MarketSnapshot; onMarket(value: MarketSnapshot): void; onToast(message: string): void; initialOpen?: boolean }) {
  const [purchaseEditor, setPurchaseEditor] = useState<MarketPurchase | null>(null)
  const [saleOpen, setSaleOpen] = useState(initialOpen)
  const [catalogOpen, setCatalogOpen] = useState(false)
  const [selectedSale, setSelectedSale] = useState<MarketPurchase[] | null>(null)
  const [editingLimit, setEditingLimit] = useState(false)
  const currentGroups = [...market.purchases.filter(item => item.cycleId === market.currentCycle.id).reduce((groups, item) => {
    const key = item.saleId ? `sale-${item.saleId}` : `item-${item.id}`
    groups.set(key, [...(groups.get(key) || []), item])
    return groups
  }, new Map<string, MarketPurchase[]>()).values()].slice(0, 5)
  const spentRatio = market.currentCycle.limitCents > 0 ? Math.min(1, market.currentCycle.spentCents / market.currentCycle.limitCents) : 1
  const run = async (operation: () => Promise<MarketSnapshot>, message?: string) => {
    try { onMarket(await operation()); if (message) onToast(message); return true } catch (error) { onToast(error instanceof Error ? error.message : String(error)); return false }
  }
  return <section className="card market-card" id="market">
    <div className="section-heading"><span><ShoppingBasket size={16} /> Mercadinho</span><button className="text-action" onClick={() => setSaleOpen(true)}><Plus size={14} /> Venda</button></div>
    <div className={`market-balance${market.currentCycle.balanceCents < 0 ? ' negative' : ''}`}><small>Saldo disponível</small><strong>{formatMoney(market.currentCycle.balanceCents)}</strong><span>{formatMoney(market.currentCycle.spentCents)} gastos de {formatMoney(market.currentCycle.limitCents)}</span></div>
    <div className="market-progress"><i style={{ width: `${spentRatio * 100}%` }} /></div>
    <div className="market-actions"><button onClick={() => setCatalogOpen(true)}><Package size={13} /> Itens</button><button onClick={() => setEditingLimit(true)}>Alterar limite</button><button onClick={() => { if (window.confirm(`Renovar o saldo para ${formatMoney(market.defaultLimitCents)}? O histórico será mantido.`)) void run(() => window.musb.renewMarketLimit(), 'Saldo renovado.') }}><RotateCw size={13} /> Renovar</button></div>
    <div className="market-purchase-list">{currentGroups.map(items => { const total = items.reduce((sum, item) => sum + item.totalCents, 0); const first = items[0]!; return <button key={first.saleId ? `sale-${first.saleId}` : `item-${first.id}`} onClick={() => items.length === 1 ? setPurchaseEditor(first) : setSelectedSale(items)}><Package size={16} /><span><strong>{items.length > 1 ? `${items.length} itens` : first.product}</strong><small>{items.length > 1 ? items.map(item => `${item.quantity}× ${item.product}`).join(' · ') : `${first.quantity} × ${formatMoney(first.unitValueCents)}`} · {new Date(first.occurredAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small></span><b>{formatMoney(total)}</b><Pencil size={12} /></button> })}</div>
    {!currentGroups.length && <div className="empty-state small"><ShoppingBasket size={22} /><span>Nenhuma venda neste saldo.</span></div>}
    {purchaseEditor && <MarketPurchaseDialog initial={purchaseEditor} onClose={() => setPurchaseEditor(null)} onSave={async draft => { if (await run(() => window.musb.updateMarketPurchase(purchaseEditor.id, draft))) setPurchaseEditor(null) }} onDelete={async () => { if (!window.confirm('Excluir este lançamento?')) return; if (await run(() => window.musb.removeMarketPurchase(purchaseEditor.id))) setPurchaseEditor(null) }} />}
    {saleOpen && <MarketSaleDialog products={market.products.filter(item => item.active)} onClose={() => setSaleOpen(false)} onOpenCatalog={() => { setSaleOpen(false); setCatalogOpen(true) }} onSave={async draft => { if (await run(() => window.musb.addMarketSale(draft), 'Venda registrada.')) setSaleOpen(false) }} />}
    {catalogOpen && <MarketCatalogDialog products={market.products} onClose={() => setCatalogOpen(false)} onSave={async product => { await run(() => window.musb.saveMarketProduct(product)) }} onDelete={async id => { await run(() => window.musb.removeMarketProduct(id)) }} />}
    {selectedSale && <Modal title="Itens da venda" onClose={() => setSelectedSale(null)}><div className="day-purchase-list">{selectedSale.map(item => <button key={item.id} onClick={() => { setSelectedSale(null); setPurchaseEditor(item) }}><span><strong>{item.product}</strong><small>{item.quantity} × {formatMoney(item.unitValueCents)}</small></span><b>{formatMoney(item.totalCents)}</b><Pencil size={13} /></button>)}</div><p className="market-total"><span>Total da venda</span><strong>{formatMoney(selectedSale.reduce((sum, item) => sum + item.totalCents, 0))}</strong></p></Modal>}
    {editingLimit && <MarketLimitDialog initialCents={market.defaultLimitCents} onClose={() => setEditingLimit(false)} onSave={async cents => { if (await run(() => window.musb.setMarketLimit(cents), 'Limite atualizado.')) setEditingLimit(false) }} />}
  </section>
}

function MarketSaleDialog({ products, onClose, onOpenCatalog, onSave }: { products: MarketProduct[]; onClose(): void; onOpenCatalog(): void; onSave(draft: { occurredAt: string; items: Array<{ productId: number; quantity: number }> }): Promise<void> }) {
  const [cart, setCart] = useState<Record<number, number>>({})
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [occurredAt, setOccurredAt] = useState(toDatetimeLocal(new Date().toISOString()))
  const [busy, setBusy] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const quantityRef = useRef<HTMLInputElement>(null)
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
  const matches = query.trim() ? products.filter(item => normalize(item.name).includes(normalize(query.trim()))).slice(0, 6) : []
  const selectedProduct = products.find(item => item.id === selectedId) || null
  const selected = products.filter(item => (cart[item.id] || 0) > 0)
  const total = selected.reduce((sum, item) => sum + item.unitValueCents * (cart[item.id] || 0), 0)
  const choose = (item: MarketProduct) => { setSelectedId(item.id); setQuery(item.name); requestAnimationFrame(() => { quantityRef.current?.focus(); quantityRef.current?.select() }) }
  const add = () => {
    if (!selectedProduct || quantity < 1) return
    setCart(current => ({ ...current, [selectedProduct.id]: Math.min(9999, (current[selectedProduct.id] || 0) + quantity) }))
    setSelectedId(null); setQuery(''); setQuantity(1)
    requestAnimationFrame(() => searchRef.current?.focus())
  }
  return <Modal title="Nova venda" onClose={onClose}><form className="dialog-form market-sale-form" onSubmit={event => { event.preventDefault(); if (!selected.length) return; setBusy(true); void onSave({ occurredAt: new Date(occurredAt).toISOString(), items: selected.map(item => ({ productId: item.id, quantity: cart[item.id]! })) }).finally(() => setBusy(false)) }}>
    {!products.length ? <div className="empty-state small"><Package size={22} /><span>Cadastre os itens antes da primeira venda.</span><button type="button" className="primary-action" onClick={onOpenCatalog}>Cadastrar itens</button></div> : <div className="market-sale-entry"><label>Pesquisar item<input ref={searchRef} autoFocus value={query} autoComplete="off" placeholder="Digite parte do nome…" onChange={event => { setQuery(event.target.value); setSelectedId(null) }} onKeyDown={event => { if (event.key === 'Enter' && !selectedProduct && matches[0]) { event.preventDefault(); choose(matches[0]) } }} /></label>{!selectedProduct && matches.length > 0 && <div className="market-search-results">{matches.map(item => <button type="button" key={item.id} onClick={() => choose(item)}><span>{item.name}</span><small>{formatMoney(item.unitValueCents)}</small></button>)}</div>}<div className={`market-quantity-entry${selectedProduct ? ' active' : ''}`}><span>{selectedProduct ? <><strong>{selectedProduct.name}</strong><small>{formatMoney(selectedProduct.unitValueCents)}</small></> : 'Selecione um item acima'}</span><label>Qtd.<input ref={quantityRef} type="number" min={1} max={9999} value={quantity} disabled={!selectedProduct} onChange={event => setQuantity(Math.max(1, Number(event.target.value) || 1))} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add() } }} /></label><button type="button" disabled={!selectedProduct} onClick={add}>Adicionar</button></div></div>}
    {!!selected.length && <div className="market-cart"><small>Carrinho</small>{selected.map(item => <div key={item.id}><span><strong>{item.name}</strong><small>{cart[item.id]} × {formatMoney(item.unitValueCents)}</small></span><b>{formatMoney(item.unitValueCents * cart[item.id]!)}</b><button type="button" aria-label={`Remover ${item.name}`} onClick={() => setCart(current => { const next = { ...current }; delete next[item.id]; return next })}><X size={13} /></button></div>)}</div>}
    <label>Data e horário<input required type="datetime-local" value={occurredAt} onChange={event => setOccurredAt(event.target.value)} /></label>
    <p className="market-total"><span>{selected.reduce((sum, item) => sum + (cart[item.id] || 0), 0)} item(ns)</span><strong>{formatMoney(total)}</strong></p>
    <div className="modal-actions"><button type="button" onClick={onClose}>Cancelar</button><button className="primary-action" disabled={busy || !selected.length}>Finalizar venda</button></div>
  </form></Modal>
}

function MarketCatalogDialog({ products, onClose, onSave, onDelete }: { products: MarketProduct[]; onClose(): void; onSave(product: { id?: number; name: string; unitValueCents: number }): Promise<void>; onDelete(id: number): Promise<void> }) {
  const [editing, setEditing] = useState<MarketProduct | null>(null)
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const reset = () => { setEditing(null); setName(''); setValue('') }
  const edit = (item: MarketProduct) => { setEditing(item); setName(item.name); setValue((item.unitValueCents / 100).toFixed(2).replace('.', ',')) }
  const cents = parseMoney(value)
  return <Modal title="Itens do Mercadinho" onClose={onClose}><form className="dialog-form catalog-form" onSubmit={event => { event.preventDefault(); void onSave({ id: editing?.id, name: name.trim(), unitValueCents: cents }).then(reset) }}><div className="market-form-grid"><label>Item<input autoFocus value={name} required maxLength={120} onChange={event => setName(event.target.value)} placeholder="Ex.: Café" /></label><label>Preço<input value={value} required inputMode="decimal" onChange={event => setValue(event.target.value)} placeholder="0,00" /></label></div><div className="modal-actions"><span />{editing && <button type="button" onClick={reset}>Cancelar edição</button>}<button className="primary-action" disabled={!name.trim() || cents <= 0}>{editing ? 'Salvar' : 'Adicionar'}</button></div></form><div className="market-catalog-list">{products.filter(item => item.active).map(item => <div key={item.id}><button onClick={() => edit(item)}><Package size={15} /><span><strong>{item.name}</strong><small>{formatMoney(item.unitValueCents)}</small></span></button><button aria-label={`Excluir ${item.name}`} onClick={() => void onDelete(item.id)}><Trash2 size={14} /></button></div>)}</div></Modal>
}

export function MarketPurchaseDialog({ initial, onClose, onSave, onDelete }: { initial: MarketPurchase | null; onClose(): void; onSave(draft: MarketPurchaseDraft): Promise<void>; onDelete?(): Promise<void> }) {
  const [product, setProduct] = useState(initial?.product || '')
  const [value, setValue] = useState(initial ? (initial.unitValueCents / 100).toFixed(2).replace('.', ',') : '')
  const [quantity, setQuantity] = useState(initial?.quantity || 1)
  const [occurredAt, setOccurredAt] = useState(toDatetimeLocal(initial?.occurredAt || new Date().toISOString()))
  const [busy, setBusy] = useState(false)
  const cents = parseMoney(value)
  return <Modal title={initial ? 'Editar gasto' : 'Lançar gasto'} onClose={onClose}><form className="dialog-form" onSubmit={event => { event.preventDefault(); setBusy(true); void onSave({ product: product.trim(), unitValueCents: cents, quantity, occurredAt: new Date(occurredAt).toISOString() }).finally(() => setBusy(false)) }}>
    <label>Produto<input autoFocus required maxLength={100} value={product} onChange={event => setProduct(event.target.value)} placeholder="Ex.: Café" /></label>
    <div className="market-form-grid"><label>Valor unitário<input required inputMode="decimal" value={value} onChange={event => setValue(event.target.value)} placeholder="0,00" /></label><label>Quantidade<input required type="number" min={1} max={9999} step={1} value={quantity} onChange={event => setQuantity(Math.max(1, Number(event.target.value) || 1))} /></label></div>
    <label>Data e horário<input required type="datetime-local" value={occurredAt} onChange={event => setOccurredAt(event.target.value)} /></label>
    <p className="market-total">Total: <strong>{formatMoney(cents * quantity)}</strong></p>
    <div className="modal-actions">{onDelete && <button type="button" className="delete-shortcut" onClick={() => void onDelete()}><Trash2 size={13} /> Excluir</button>}<span /><button type="button" onClick={onClose}>Cancelar</button><button className="primary-action" disabled={busy || !product.trim() || cents <= 0}>Salvar</button></div>
  </form></Modal>
}

function MarketLimitDialog({ initialCents, onClose, onSave }: { initialCents: number; onClose(): void; onSave(cents: number): Promise<void> }) {
  const [value, setValue] = useState((initialCents / 100).toFixed(2).replace('.', ','))
  const [busy, setBusy] = useState(false)
  const cents = parseMoney(value)
  return <Modal title="Limite do Mercadinho" onClose={onClose}><form className="dialog-form" onSubmit={event => { event.preventDefault(); setBusy(true); void onSave(cents).finally(() => setBusy(false)) }}><label>Saldo mensal<input autoFocus inputMode="decimal" value={value} onChange={event => setValue(event.target.value)} /></label><p className="hint">Este valor será usado nas próximas renovações. O saldo atual também será recalculado.</p><div className="modal-actions"><button type="button" onClick={onClose}>Cancelar</button><button className="primary-action" disabled={busy || cents <= 0}>Salvar</button></div></form></Modal>
}

export function MarketDayDialog({ dateKey, purchases, onClose, onEdit }: { dateKey: string; purchases: MarketPurchase[]; onClose(): void; onEdit(item: MarketPurchase): void }) {
  const date = new Date(`${dateKey}T12:00:00`)
  return <Modal title={`Compras de ${date.toLocaleDateString('pt-BR')}`} onClose={onClose}><div className="day-purchase-list">{purchases.map(item => <button key={item.id} onClick={() => onEdit(item)}><span><strong>{item.product}</strong><small>{new Date(item.occurredAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · {item.quantity} × {formatMoney(item.unitValueCents)}</small></span><b>{formatMoney(item.totalCents)}</b><Pencil size={13} /></button>)}</div></Modal>
}
