import { useLayoutEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import type { AppSnapshot, AudioSnapshot, CardId, MediaSession } from '../../../shared/types'
import { AudioMixerCard } from './AudioMixer'
import { CalendarCard } from './Calendar'
import { HideButton, SettingsButton } from './Common'
import { MediaCard } from './Media'

interface ExpandedProps {
  state: AppSnapshot
  audio: AudioSnapshot
  session: MediaSession | null
  now: number
  onState(state: AppSnapshot): void
  onToast(message: string): void
}

export function ExpandedView({ state, audio, session, now, onState, onToast }: ExpandedProps) {
  const scrollRef = useRef<HTMLElement>(null)
  const savedScrollTop = useRef(0)
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = savedScrollTop.current
  }, [state])
  const toggleCard = async (card: CardId) => {
    const collapsed = state.settings.collapsedCards.includes(card)
    onState(await window.sidehum.updateSettings({
      collapsedCards: collapsed ? state.settings.collapsedCards.filter((item) => item !== card) : [...state.settings.collapsedCards, card]
    }))
  }
  const cards = state.settings.cardOrder.filter(card => !state.settings.hiddenCards.includes(card))
  const renderCard = (card: CardId) => {
    if (card === 'media') return <MediaCard session={session} onToast={onToast} />
    if (card === 'audio') return <AudioMixerCard snapshot={audio} state={state} onState={onState} onToast={onToast} />
    return <CalendarCard now={now} />
  }
  return <>
    <header className="app-header">
      <div className="header-time"><strong>{new Date(now).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</strong><span>{new Date(now).toLocaleDateString('pt-BR', { weekday: 'short', day: 'numeric', month: 'short' }).replaceAll('.', '')}</span></div>
      <SettingsButton />
      <HideButton />
    </header>
    <main className="content-scroll" ref={scrollRef} onScroll={(event) => { savedScrollTop.current = event.currentTarget.scrollTop }}>
      {!cards.length && <div className="empty-state"><strong>Nenhum card na lateral</strong><span>Escolha o que mostrar em Configurações, na seção Conteúdo.</span><button className="btn" onClick={() => void window.sidehum.openSettings()}>Abrir configurações</button></div>}
      {cards.map((card) => {
        const collapsed = state.settings.collapsedCards.includes(card)
        return <div className={`card-slot ${collapsed ? 'collapsed' : ''}`} key={card}>{renderCard(card)}<button className="ibtn card-collapse" onClick={() => void toggleCard(card)} aria-expanded={!collapsed} title={collapsed ? 'Expandir card' : 'Recolher card'} aria-label={collapsed ? 'Expandir card' : 'Recolher card'}><ChevronDown size={16} /></button></div>
      })}
    </main>
  </>
}
