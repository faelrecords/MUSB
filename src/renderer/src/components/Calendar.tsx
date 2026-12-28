import { useState } from 'react'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import type { MarketPurchase, MarketSnapshot } from '../../../shared/types'
import { localDateKey } from '../lib/format'
import { MarketPurchaseDialog, MarketDayDialog } from './Market'

export function CalendarCard({ now, market, onMarket, onToast }: { now: number; market: MarketSnapshot; onMarket(value: MarketSnapshot): void; onToast(message: string): void }) {
  const [cursor, setCursor] = useState(() => new Date(now).setDate(1))
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [editing, setEditing] = useState<MarketPurchase | null>(null)
  const date = new Date(cursor)
  const year = date.getFullYear()
  const month = date.getMonth()
  const firstWeekday = new Date(year, month, 1).getDay()
  const days = new Date(year, month + 1, 0).getDate()
  const today = new Date(now)
  const dateKey = (day: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return (
    <section className="card" id="calendar">
      <div className="section-heading calendar-heading">
        <span><CalendarDays size={16} /> {date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</span>
        <div><button onClick={() => setCursor(new Date(year, month - 1, 1).getTime())}><ChevronLeft size={15} /></button><button onClick={() => setCursor(new Date(year, month + 1, 1).getTime())}><ChevronRight size={15} /></button></div>
      </div>
      <div className="calendar-grid">{['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((day, index) => <b key={`${day}-${index}`}>{day}</b>)}{Array.from({ length: firstWeekday }, (_, index) => <span key={`blank-${index}`} />)}{Array.from({ length: days }, (_, index) => {
        const day = index + 1
        const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear()
        const key = dateKey(day)
        const purchases = market.purchases.filter(item => localDateKey(item.occurredAt) === key)
        return purchases.length
          ? <button key={day} className={`calendar-day has-purchases${isToday ? ' today' : ''}`} aria-current={isToday ? 'date' : undefined} title={`${purchases.length} compra(s)`} onClick={() => setSelectedDate(key)}>{day}<i /></button>
          : <span key={day} className={isToday ? 'calendar-day today' : 'calendar-day'} aria-current={isToday ? 'date' : undefined} title={key}>{day}</span>
      })}</div>
      {selectedDate && !editing && <MarketDayDialog dateKey={selectedDate} purchases={market.purchases.filter(item => localDateKey(item.occurredAt) === selectedDate)} onClose={() => setSelectedDate(null)} onEdit={setEditing} />}
      {editing && <MarketPurchaseDialog initial={editing} onClose={() => setEditing(null)} onSave={async draft => { try { onMarket(await window.musb.updateMarketPurchase(editing.id, draft)); setEditing(null) } catch (error) { onToast(error instanceof Error ? error.message : String(error)) } }} onDelete={async () => { try { onMarket(await window.musb.removeMarketPurchase(editing.id)); setEditing(null) } catch (error) { onToast(error instanceof Error ? error.message : String(error)) } }} />}
    </section>
  )
}
