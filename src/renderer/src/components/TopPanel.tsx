import { Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { themeCssVariables } from '../../../shared/themes'
import type { AppSnapshot, MediaSession, PeripheralBatterySnapshot } from '../../../shared/types'
import { SourceGlyph } from './Common'
import { LyricsPanel } from './Lyrics'
import { MediaTimeline } from './Media'
import { PeripheralBatteryStrip } from './Peripherals'

export function TopPanel({ state, session, peripherals, onToast }: { state: AppSnapshot; session: MediaSession | null; peripherals: PeripheralBatterySnapshot; onToast(message: string): void }) {
  const control = (command: 'previous' | 'toggle' | 'next') => void window.musb.mediaControl(session?.id || null, command).catch(error => onToast(String(error)))
  const playing = session?.playbackStatus === 'playing'
  return <div className="horizontal-bar top-panel edge-top" style={themeCssVariables(state.settings)}>
    <div className="horizontal-surface">
      <div className="top-track">
        <div className={`album-disc ${playing ? 'spinning' : ''}`} style={session?.artworkDataUrl ? { backgroundImage: `url(${session.artworkDataUrl})` } : undefined}>
          {!session?.artworkDataUrl && <SourceGlyph source="spotify.exe" />}
          <i />
        </div>
        <div className="media-copy"><strong title={session?.title}>{session ? session.title || 'Música sem título' : 'Spotify não está tocando'}</strong>{session && <span title={session.artist}>{session.artist}</span>}</div>
      </div>
      <div className="top-player">
        <div className="media-controls">
          <button onClick={() => control('previous')} disabled={!session?.capabilities.previous} aria-label="Anterior"><SkipBack size={19} /></button>
          <button className="play-button" onClick={() => control('toggle')} disabled={!session?.capabilities.toggle} aria-label={playing ? 'Pausar' : 'Reproduzir'}>{playing ? <Pause size={21} /> : <Play size={21} />}</button>
          <button onClick={() => control('next')} disabled={!session?.capabilities.next} aria-label="Próxima"><SkipForward size={19} /></button>
        </div>
        {session ? <MediaTimeline session={session} onToast={onToast} /> : <div className="top-timeline-empty" aria-hidden="true" />}
      </div>
      <LyricsPanel session={session} />
      <PeripheralBatteryStrip snapshot={peripherals} />
    </div>
  </div>
}
