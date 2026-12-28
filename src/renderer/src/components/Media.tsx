import { useEffect, useState } from 'react'
import { Music2, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { extrapolatedPosition } from '../../../shared/media'
import type { MediaCommand, MediaSession } from '../../../shared/types'
import { formatSeconds } from '../lib/format'
import { SpotifyGlyph } from './Common'

export function MediaCard({ session, onToast }: { session: MediaSession | null; onToast(message: string): void }) {
  return (
    <section className="card" id="media">
      <div className="section-heading"><span><Music2 size={16} /> Agora tocando</span></div>
      {session ? (
        <>
          <div className="media-main">
            <AlbumDisc session={session} />
            <div className="media-copy"><strong title={session.title}>{session.title || 'Mídia sem título'}</strong><span title={session.artist}>{session.artist || 'Spotify'}</span></div>
          </div>
          <MediaTimeline session={session} onToast={onToast} />
          <MediaControls session={session} onToast={onToast} />
        </>
      ) : (
        <div className="empty-state"><SpotifyGlyph /><strong>Spotify não está tocando</strong><span>Inicie uma música no Spotify para controlá-la aqui.</span></div>
      )}
    </section>
  )
}

export function AlbumDisc({ session }: { session: MediaSession | null }) {
  const cover = session?.artworkDataUrl
  return <div className={`album-disc ${session?.playbackStatus === 'playing' ? 'spinning' : ''}`} style={cover ? { backgroundImage: `url(${cover})` } : undefined}>
    {!cover && <SpotifyGlyph />}
    <i />
  </div>
}

export function MediaControls({ session, onToast }: { session: MediaSession | null; onToast(message: string): void }) {
  const run = (command: MediaCommand) => void window.musb.mediaControl(session?.id || null, command).catch(error => onToast(String(error)))
  const playing = session?.playbackStatus === 'playing'
  return <div className="media-controls">
    <button onClick={() => run('previous')} disabled={!session?.capabilities.previous} aria-label="Anterior"><SkipBack size={19} /></button>
    <button className="play-button" onClick={() => run('toggle')} disabled={!session?.capabilities.toggle} aria-label={playing ? 'Pausar' : 'Reproduzir'}>{playing ? <Pause size={21} /> : <Play size={21} />}</button>
    <button onClick={() => run('next')} disabled={!session?.capabilities.next} aria-label="Próxima"><SkipForward size={19} /></button>
  </div>
}

export function MediaTimeline({ session, onToast }: { session: MediaSession; onToast(message: string): void }) {
  const [dragging, setDragging] = useState(false)
  const [clockNow, setClockNow] = useState(() => Date.now())
  const [draftPosition, setDraftPosition] = useState(() => extrapolatedPosition(session))
  const [pendingSeek, setPendingSeek] = useState<{ position: number; at: number; previousUpdate: number } | null>(null)
  useEffect(() => {
    setDragging(false)
    setPendingSeek(null)
    setClockNow(Date.now())
    setDraftPosition(session.positionSeconds)
  }, [session.id])
  useEffect(() => {
    if (session.playbackStatus !== 'playing' || dragging) return
    setClockNow(Date.now())
    // The bar moves about one pixel per second, so redrawing it on every screen frame is wasted work.
    const timer = window.setInterval(() => setClockNow(Date.now()), 500)
    return () => window.clearInterval(timer)
  }, [session.playbackStatus, session.lastUpdatedAt, dragging])
  useEffect(() => {
    if (!pendingSeek) return
    const timeout = window.setTimeout(() => setPendingSeek(null), 4100)
    const expected = pendingSeek.position + (session.playbackStatus === 'playing' ? Math.max(0, (session.lastUpdatedAt - pendingSeek.at) / 1000) : 0)
    if (session.lastUpdatedAt > pendingSeek.previousUpdate && Math.abs(session.positionSeconds - expected) < 3) setPendingSeek(null)
    return () => window.clearTimeout(timeout)
  }, [session.lastUpdatedAt, session.positionSeconds, session.playbackStatus, pendingSeek])
  const livePosition = pendingSeek
    ? pendingSeek.position + (session.playbackStatus === 'playing' ? Math.max(0, (clockNow - pendingSeek.at) / 1000) : 0)
    : extrapolatedPosition(session, clockNow)
  const maximum = Math.max(session.durationSeconds, 1)
  const shownPosition = Math.min(dragging ? draftPosition : livePosition, maximum)
  const enabled = session.capabilities.seek && session.durationSeconds > 0
  const commit = async (position: number) => {
    setDragging(false)
    setDraftPosition(position)
    const at = Date.now()
    setPendingSeek({ position, at, previousUpdate: session.lastUpdatedAt })
    const ok = await window.musb.mediaSeek(session.id, position)
    if (!ok) {
      setPendingSeek(null)
      onToast('Este aplicativo não aceitou a nova posição.')
    }
  }
  const seekKeys = ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']
  return (
    <>
      <input
        className="timeline"
        type="range"
        min={0}
        max={maximum}
        step={0.1}
        value={shownPosition}
        disabled={!enabled}
        style={{ '--timeline-progress': `${(shownPosition / maximum) * 100}%` } as React.CSSProperties}
        onPointerDown={(event) => { setDragging(true); setDraftPosition(Number(event.currentTarget.value)) }}
        onChange={(event) => setDraftPosition(Number(event.target.value))}
        onPointerUp={(event) => void commit(Number(event.currentTarget.value))}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={(event) => { if (seekKeys.includes(event.key)) setDragging(true) }}
        onKeyUp={(event) => { if (seekKeys.includes(event.key)) void commit(Number(event.currentTarget.value)) }}
        aria-label="Posição da mídia"
      />
      <div className="timeline-label"><span>{formatSeconds(shownPosition)}</span><span>{formatSeconds(session.durationSeconds)}</span></div>
    </>
  )
}
