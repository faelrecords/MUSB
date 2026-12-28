import { useLayoutEffect, useRef } from 'react'
import { ChevronRight, Settings2 } from 'lucide-react'
import type { CardId } from '../../../shared/types'
import { AudioMixerCard } from './AudioMixer'
import { CalendarCard } from './Calendar'
import { TrafficControls } from './Common'
import type { ExpandedProps } from './expandedProps'
import { MarketCard } from './Market'
import { MediaCard } from './Media'
import { LauncherCard } from './Shortcuts'

export function ExpandedView(props: ExpandedProps) {
  const { state, now } = props
  const scrollRef = useRef<HTMLElement>(null)
  const savedScrollTop = useRef(0)
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = savedScrollTop.current
  }, [state])
  const toggleCard = async (card: CardId) => {
    const collapsed = state.settings.collapsedCards.includes(card)
    props.onState(await window.musb.updateSettings({
      collapsedCards: collapsed ? state.settings.collapsedCards.filter((item) => item !== card) : [...state.settings.collapsedCards, card]
    }))
  }
  const renderCard = (card: CardId) => {
    if (card === 'media') return <MediaCard {...props} />
    if (card === 'shortcuts') return <LauncherCard state={state} onState={props.onState} onToast={props.onToast} onAdd={props.onAddShortcut} onEdit={props.onEditShortcut} />
    if (card === 'audio') return <AudioMixerCard snapshot={props.audio} state={state} onState={props.onState} onToast={props.onToast} />
    if (card === 'market') return <MarketCard market={props.market} onMarket={props.onMarket} onToast={props.onToast} />
    return <CalendarCard now={now} market={props.market} onMarket={props.onMarket} onToast={props.onToast} />
  }
  return (
    <div className="expanded-layout">
      <header className="app-header">
        <TrafficControls onClose={props.onHide} />
        <div className="header-time"><strong>{new Date(now).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</strong><span>{new Date(now).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }).replaceAll('.', '')}</span></div>
        <button ref={props.settingsButtonRef} className="icon-button header-settings" aria-label="Abrir configurações" title="Configurações" onClick={props.onOpenSettings}><Settings2 size={18} /></button>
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
