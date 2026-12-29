import { showsLyrics } from '../../../shared/lyrics'
import type { AppSnapshot, AudioSnapshot, MediaSession, PeripheralBatterySnapshot } from '../../../shared/types'
import { useTexts } from '../lib/texts'
import { HideButton, SettingsButton } from './Common'
import { AlbumCover, MediaControls, MediaTimeline } from './Media'
import { LyricsPanel } from './Lyrics'
import { PeripheralBatteryStrip } from './Peripherals'
import { SongVolume } from './SongVolume'

/** The panel shown at the top or at the bottom of the screen. */
export function HorizontalPanel({ state, audio, session, peripherals, onState, onToast }: { state: AppSnapshot; audio: AudioSnapshot; session: MediaSession | null; peripherals: PeripheralBatterySnapshot; onState(state: AppSnapshot): void; onToast(message: string): void }) {
  const { media, lyrics } = useTexts()
  const allowed = showsLyrics(state.settings)
  return <div className={`horizontal-bar edge-${state.settings.edge}`}>
    <div className="panel-track">
      <AlbumCover session={session} />
      <div className="media-copy"><strong title={session?.title}>{session ? session.title || media.untitled : media.nothing}</strong><span title={session?.artist}>{session ? session.artist : media.start}</span></div>
    </div>
    <div className="panel-player">
      <MediaControls session={session} onToast={onToast} />
      {session ? <MediaTimeline session={session} onToast={onToast} /> : <div className="panel-timeline-empty" aria-hidden="true" />}
      <SongVolume snapshot={audio} />
    </div>
    <LyricsPanel session={allowed ? session : null} view={state.settings.panelView} idle={allowed ? undefined : lyrics.afterWelcome} onState={onState} onToast={onToast} />
    <div className="panel-side">
      <PeripheralBatteryStrip snapshot={peripherals} />
      <div className="panel-actions">
        <SettingsButton newVersion={state.newVersion} />
        <HideButton />
      </div>
    </div>
  </div>
}
