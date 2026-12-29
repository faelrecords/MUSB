import { useLayoutEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import { activeLanguage, dateLocale } from '../../../shared/i18n'
import { showsLyrics } from '../../../shared/lyrics'
import { CARDS } from '../../../shared/defaults'
import type { AppSnapshot, AudioSnapshot, CardId, MediaSession } from '../../../shared/types'
import type { HeardApps } from '../lib/audioApps'
import { useTexts } from '../lib/texts'
import { AudioMixerCard } from './AudioMixer'
import { BarActions } from './Common'
import { LyricsPanel } from './Lyrics'
import { MediaCard } from './Media'

interface ExpandedProps {
  state: AppSnapshot
  audio: AudioSnapshot
  heard: HeardApps
  session: MediaSession | null
  now: number
  onState(state: AppSnapshot): void
  onToast(message: string): void
}

export function ExpandedView({ state, audio, heard, session, now, onState, onToast }: ExpandedProps) {
  const { bar, common } = useTexts()
  const locale = dateLocale(activeLanguage(state.settings.language, state.systemLanguage), state.region)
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
  const cards = CARDS.filter(card => !state.settings.hiddenCards.includes(card))
  const renderCard = (card: CardId) => card === 'media'
    ? <MediaCard session={session} onToast={onToast}>{showsLyrics(state.settings) && <LyricsPanel session={session} view={state.settings.panelView} onState={onState} onToast={onToast} />}</MediaCard>
    : <AudioMixerCard snapshot={audio} heard={heard} now={now} state={state} onState={onState} onToast={onToast} />
  return <>
    <header className="app-header">
      <div className="header-time"><strong>{new Date(now).toLocaleTimeString(locale, { timeStyle: 'short' })}</strong><span>{new Date(now).toLocaleDateString(locale, { weekday: 'short', day: 'numeric', month: 'short' }).replaceAll('.', '')}</span></div>
      <BarActions state={state} onState={onState} onToast={onToast} />
    </header>
    <main className="content-scroll" ref={scrollRef} onScroll={(event) => { savedScrollTop.current = event.currentTarget.scrollTop }}>
      {!cards.length && <div className="empty-state"><strong>{bar.noCards}</strong><span>{bar.noCardsHint}</span><button className="btn" onClick={() => void window.sidehum.openSettings()}>{common.openSettings}</button></div>}
      {cards.map((card) => {
        const collapsed = state.settings.collapsedCards.includes(card), action = collapsed ? bar.expand : bar.collapse
        return <div className={`card-slot ${collapsed ? 'collapsed' : ''}`} key={card}>{renderCard(card)}<button className="ibtn card-collapse" onClick={() => void toggleCard(card)} aria-expanded={!collapsed} title={action} aria-label={action}><ChevronDown size={16} /></button></div>
      })}
    </main>
  </>
}
