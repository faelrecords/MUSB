import type { AppSnapshot, MediaSession, PeripheralBatterySnapshot } from '../../../shared/types'
import { HideButton, SettingsButton } from './Common'
import { AlbumCover, MediaControls, MediaTimeline } from './Media'
import { LyricsPanel } from './Lyrics'
import { PanelPositionSwitch } from './DisplaySwitch'
import { PeripheralBatteryStrip } from './Peripherals'

/** The panel shown at the top or at the bottom of the screen. */
export function HorizontalPanel({ state, session, peripherals, onState, onToast }: { state: AppSnapshot; session: MediaSession | null; peripherals: PeripheralBatterySnapshot; onState(state: AppSnapshot): void; onToast(message: string): void }) {
  return <div className={`horizontal-bar edge-${state.settings.edge}`}>
    <div className="panel-track">
      <AlbumCover session={session} />
      <div className="media-copy"><strong title={session?.title}>{session ? session.title || 'Música sem título' : 'Spotify não está tocando'}</strong><span title={session?.artist}>{session ? session.artist : 'Inicie uma música no Spotify.'}</span></div>
    </div>
    <div className="panel-player">
      <MediaControls session={session} onToast={onToast} />
      {session ? <MediaTimeline session={session} onToast={onToast} /> : <div className="panel-timeline-empty" aria-hidden="true" />}
    </div>
    <LyricsPanel session={session} view={state.settings.panelView} onState={onState} onToast={onToast} />
    <div className="panel-side">
      <PeripheralBatteryStrip snapshot={peripherals} />
      <PanelPositionSwitch state={state} onState={onState} onToast={onToast} />
      <div className="panel-actions">
        <SettingsButton />
        <HideButton />
      </div>
    </div>
  </div>
}
