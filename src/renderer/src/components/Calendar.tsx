import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'

export function CalendarCard({ now }: { now: number }) {
  const [cursor, setCursor] = useState(() => new Date(now).setDate(1))
  const date = new Date(cursor)
  const year = date.getFullYear()
  const month = date.getMonth()
  const firstWeekday = new Date(year, month, 1).getDay()
  const days = new Date(year, month + 1, 0).getDate()
  const today = new Date(now)
  return (
    <section className="card" id="calendar">
      <div className="section-heading calendar-heading">
        <span>{date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' }).replace(/^./, letter => letter.toLocaleUpperCase('pt-BR'))}</span>
        <div><button className="ibtn" aria-label="Mês anterior" onClick={() => setCursor(new Date(year, month - 1, 1).getTime())}><ChevronLeft size={16} /></button><button className="ibtn" aria-label="Próximo mês" onClick={() => setCursor(new Date(year, month + 1, 1).getTime())}><ChevronRight size={16} /></button></div>
      </div>
      <div className="calendar-grid">{['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((day, index) => <b key={`${day}-${index}`}>{day}</b>)}{Array.from({ length: firstWeekday }, (_, index) => <span key={`blank-${index}`} />)}{Array.from({ length: days }, (_, index) => {
        const day = index + 1
        const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear()
        return <span key={day} className={isToday ? 'calendar-day today' : 'calendar-day'} aria-current={isToday ? 'date' : undefined}>{day}</span>
      })}</div>
    </section>
  )
}
