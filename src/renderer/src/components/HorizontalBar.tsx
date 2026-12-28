import { Gauge, ListMusic, ShoppingBasket, Pause, Play, Plus, SkipBack, SkipForward } from 'lucide-react'
import { themeCssVariables } from '../../../shared/themes'
import type { AppSnapshot, MediaSession, MarketSnapshot, PeripheralBatterySnapshot } from '../../../shared/types'
import { formatMoney } from '../lib/format'
import { BrandMark, SourceGlyph } from './Common'
import { QuickDisplaySwitch } from './DisplaySwitch'
import { MediaTimeline } from './Media'
import { PeripheralBatteryStrip } from './Peripherals'

export function HorizontalBar({ state, session, market, peripherals, now, onState, onToast }: { state: AppSnapshot; session: MediaSession | null; market: MarketSnapshot; peripherals: PeripheralBatterySnapshot; now: number; onState(state: AppSnapshot): void; onToast(message: string): void }) {
  const open = (section: Parameters<typeof window.musb.openBarPopup>[0]) => void window.musb.openBarPopup(section)
  const control = (command: 'previous' | 'toggle' | 'next') => void window.musb.mediaControl(session?.id || null, command).catch(error => onToast(String(error)))
  const date = new Date(now)
  return <div className={`horizontal-bar edge-${state.settings.edge}`} style={themeCssVariables(state.settings)}>
    <div className="horizontal-surface">
      <button className="bar-brand" onClick={() => open('settings')} title="Configurações da MUSB"><BrandMark size={25} /></button>
      <div className="bar-center">
        <div className="bar-track"><SourceGlyph source="spotify.exe" /><span title={session ? `${session.title} — ${session.artist}` : 'Spotify não está tocando'}>{session ? session.title || 'Música sem título' : 'Spotify não está tocando'}</span></div>
        {session ? <div className="bar-timeline"><MediaTimeline session={session} onToast={onToast} /></div> : <div className="bar-timeline bar-timeline-empty" aria-hidden="true" />}
        <div className="bar-media-controls"><button onClick={() => control('previous')} disabled={!session?.capabilities.previous} aria-label="Anterior"><SkipBack size={14} /></button><button onClick={() => control('toggle')} disabled={!session?.capabilities.toggle} aria-label={session?.playbackStatus === 'playing' ? 'Pausar' : 'Reproduzir'}>{session?.playbackStatus === 'playing' ? <Pause size={15} /> : <Play size={15} />}</button><button onClick={() => control('next')} disabled={!session?.capabilities.next} aria-label="Próxima"><SkipForward size={14} /></button></div>
        <div className="bar-actions">
          <button onClick={() => open('playlists')} title="Playlists" aria-label="Abrir playlists"><ListMusic size={18} /></button>
          <button onClick={() => open('shortcuts')} title="Atalhos" aria-label="Abrir atalhos"><Gauge size={18} /></button>
          <div className="bar-market"><button onClick={() => open('market-add')} title="Lançar gasto no Mercadinho" aria-label="Lançar gasto no Mercadinho"><ShoppingBasket size={17} /><Plus size={9} /></button><button onClick={() => open('market')} title="Ver Mercadinho" aria-label={`Abrir Mercadinho, saldo ${formatMoney(market.currentCycle.balanceCents)}`}>{formatMoney(market.currentCycle.balanceCents)}</button></div>
        </div>
        {state.displays.length > 1 && <QuickDisplaySwitch state={state} onState={onState} onToast={onToast} showEdges={false} />}
        <PeripheralBatteryStrip snapshot={peripherals} compact />
      </div>
      <button className="bar-date" onClick={() => open('calendar')} aria-label="Abrir calendário" title={date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}><strong>{date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</strong><span>{date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}</span></button>
    </div>
  </div>
}
