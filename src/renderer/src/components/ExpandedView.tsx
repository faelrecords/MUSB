import { useLayoutEffect, useRef, type RefObject } from 'react'
import { ChevronRight, Settings2 } from 'lucide-react'
import type { AppSnapshot, AudioSnapshot, CardId, MediaSession } from '../../../shared/types'
import { AudioMixerCard } from './AudioMixer'
import { CalendarCard } from './Calendar'
import { TrafficControls } from './Common'
import { MediaCard } from './Media'

interface ExpandedProps {
  state: AppSnapshot
  audio: AudioSnapshot
  session: MediaSession | null
  now: number
  onState(state: AppSnapshot): void
  onToast(message: string): void
  onHide(): void
  onOpenSettings(): void
  settingsButtonRef: RefObject<HTMLButtonElement | null>
}

export function ExpandedView({ state, audio, session, now, onState, onToast, onHide, onOpenSettings, settingsButtonRef }: ExpandedProps) {
  const scrollRef = useRef<HTMLElement>(null)
  const savedScrollTop = useRef(0)
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = savedScrollTop.current
  }, [state])
  const toggleCard = async (card: CardId) => {
    const collapsed = state.settings.collapsedCards.includes(card)
    onState(await window.musb.updateSettings({
      collapsedCards: collapsed ? state.settings.collapsedCards.filter((item) => item !== card) : [...state.settings.collapsedCards, card]
    }))
  }
  const renderCard = (card: CardId) => {
    if (card === 'media') return <MediaCard session={session} onToast={onToast} />
    if (card === 'audio') return <AudioMixerCard snapshot={audio} state={state} onState={onState} onToast={onToast} />
    return <CalendarCard now={now} />
  }
  return (
    <div className="expanded-layout">
      <header className="app-header">
        <TrafficControls onClose={onHide} />
        <div className="header-time"><strong>{new Date(now).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</strong><span>{new Date(now).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }).replaceAll('.', '')}</span></div>
        <button ref={settingsButtonRef} className="icon-button header-settings" aria-label="Abrir configurações" title="Configurações" onClick={onOpenSettings}><Settings2 size={18} /></button>
      </header>
      <main className="content-scroll" ref={scrollRef} onScroll={(event) => { savedScrollTop.current = event.currentTarget.scrollTop }}>
        {state.settings.cardOrder.map((card) => {
          const collapsed = state.settings.collapsedCards.includes(card)
          return <div className={`card-slot ${collapsed ? 'collapsed' : ''}`} key={card}><button className="card-collapse" onClick={() => void toggleCard(card)} title={collapsed ? 'Expandir card' : 'Recolher card'} aria-label={collapsed ? 'Expandir card' : 'Recolher card'}><ChevronRight size={13} /></button>{renderCard(card)}</div>
        })}
      </main>
    </div>
  )
}
