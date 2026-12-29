import { useState } from 'react'
import { SlidersVertical } from 'lucide-react'
import { showsLyrics } from '../../../shared/lyrics'
import type { AppSnapshot, AudioSnapshot, MediaSession, PeripheralBatterySnapshot } from '../../../shared/types'
import type { HeardApps } from '../lib/audioApps'
import { useTexts } from '../lib/texts'
import { AudioMixerPanel } from './AudioMixer'
import { BarActions } from './Common'
import { AlbumCover, MediaControls, MediaTimeline } from './Media'
import { LyricsPanel } from './Lyrics'
import { PeripheralBatteryStrip } from './Peripherals'
import { SongVolume } from './SongVolume'

/** Below this height there is room for one line only. */
const LOW = 104
/** Up to this height the lyrics have two whole lines. */
const MEDIUM = 156

interface PanelProps {
  height: number
  state: AppSnapshot
  audio: AudioSnapshot
  heard: HeardApps
  session: MediaSession | null
  peripherals: PeripheralBatterySnapshot
  now: number
  onState(state: AppSnapshot): void
  onToast(message: string): void
}

/** The panel shown at the top or at the bottom of the screen. */
export function HorizontalPanel({ height, state, audio, heard, session, peripherals, now, onState, onToast }: PanelProps) {
  const { media, lyrics, mixer } = useTexts()
  const [mixerWanted, setMixerOpen] = useState(false)
  const low = height < LOW
  // The list does not fit in a low bar, so the lyrics come back.
  const mixerOpen = mixerWanted && !low
  const { panelLyrics, panelView } = state.settings
  // The scenes send nothing, so they do not have to wait for the first screen to be closed.
  const waiting = panelLyrics && !showsLyrics(state.settings)
  return <div className={`horizontal-bar edge-${state.settings.edge}${low ? ' low' : height <= MEDIUM ? ' medium' : ''}`}>
    <div className="panel-track">
      <AlbumCover session={session} />
      <div className={`media-copy${session ? '' : ' empty'}`}><strong title={session?.title}>{session ? session.title || media.untitled : media.nothing}</strong><span title={session?.artist}>{session ? session.artist : media.start}</span></div>
    </div>
    <div className="panel-player">
      <MediaControls session={session} onToast={onToast} />
      {low ? null : session ? <MediaTimeline session={session} onToast={onToast} /> : <div className="panel-timeline-empty" aria-hidden="true" />}
      <SongVolume snapshot={audio}>{!low && <button className="mixer-button" onClick={() => setMixerOpen(!mixerOpen)} aria-pressed={mixerOpen} aria-label={mixer.ofEachApp} title={mixer.ofEachApp}><SlidersVertical size={16} /></button>}</SongVolume>
    </div>
    <LyricsPanel session={waiting ? null : session} view={panelView} off={!panelLyrics} covered={mixerOpen} idle={waiting ? lyrics.afterWelcome : undefined} onState={onState} onToast={onToast} />
    {mixerOpen && <AudioMixerPanel snapshot={audio} heard={heard} now={now} state={state} onState={onState} onToast={onToast} />}
    <div className="panel-side">
      <PeripheralBatteryStrip snapshot={peripherals} />
      <div className="panel-actions">
        <BarActions state={state} onState={onState} onToast={onToast} />
      </div>
    </div>
  </div>
}
