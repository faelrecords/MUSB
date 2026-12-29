import { useEffect, useState, type ReactNode } from 'react'
import { Music2, Pause, Play, Repeat, Repeat1, Shuffle, SkipBack, SkipForward } from 'lucide-react'
import { extrapolatedPosition } from '../../../shared/media'
import type { MediaCommand, MediaSession } from '../../../shared/types'
import { formatSeconds } from '../lib/format'
import { useTexts } from '../lib/texts'

/** `children` goes under the controls, while there is a song. */
export function MediaCard({ session, onToast, children }: { session: MediaSession | null; onToast(message: string): void; children?: ReactNode }) {
  const { bar, media } = useTexts()
  return (
    <section className="card" id="media">
      <div className="section-heading"><span>{bar.cards.media}</span></div>
      {session ? (
        <>
          <div className="media-main">
            <AlbumCover session={session} />
            <div className="media-copy"><strong title={session.title}>{session.title || media.untitled}</strong><span title={session.artist}>{session.artist || 'Spotify'}</span></div>
          </div>
          <MediaTimeline session={session} onToast={onToast} />
          <MediaControls session={session} onToast={onToast} />
          {children}
        </>
      ) : (
        <div className="empty-state"><Music2 size={24} /><strong>{media.nothing}</strong><span>{media.startHere}</span></div>
      )}
    </section>
  )
}

/** The cover as a record, which turns while the song plays and stops where it is on pause. Only the picture turns, the shine stays. */
export function AlbumCover({ session }: { session: MediaSession | null }) {
  const cover = session?.artworkDataUrl
  return <div className={`album-cover${session?.playbackStatus === 'playing' ? ' playing' : ''}`}>
    <span style={cover ? { backgroundImage: `url(${cover})` } : undefined} />
    {cover ? <i /> : <Music2 size={24} aria-hidden="true" />}
  </div>
}

export function MediaControls({ session, onToast }: { session: MediaSession | null; onToast(message: string): void }) {
  const { media } = useTexts()
  const run = (command: MediaCommand) => void window.sidehum.mediaControl(session?.id || null, command).catch(() => onToast(media.failed))
  // These two only follow what the player says, so a refusal has to be told.
  const change = (command: MediaCommand) => void window.sidehum.mediaControl(session?.id || null, command).then(accepted => { if (!accepted) onToast(media.refused) }, () => onToast(media.failed))
  const playing = session?.playbackStatus === 'playing'
  const shuffle = session?.shuffle ?? false, repeat = session?.repeat ?? 'none'
  return <div className="media-controls">
    <button className="ibtn media-order" onClick={() => change('shuffle')} disabled={!session?.capabilities.shuffle} aria-pressed={shuffle} aria-label={media.shuffle} title={media.shuffle}><Shuffle size={16} /></button>
    <button className="ibtn" onClick={() => run('previous')} disabled={!session?.capabilities.previous} aria-label={media.previous}><SkipBack size={18} /></button>
    <button className="play-button" onClick={() => run('toggle')} disabled={!session?.capabilities.toggle} aria-label={playing ? media.pause : media.play}>{playing ? <Pause size={18} /> : <Play size={18} />}</button>
    <button className="ibtn" onClick={() => run('next')} disabled={!session?.capabilities.next} aria-label={media.next}><SkipForward size={18} /></button>
    <button className="ibtn media-order" onClick={() => change('repeat')} disabled={!session?.capabilities.repeat} aria-pressed={repeat !== 'none'} aria-label={media.repeat[repeat]} title={media.repeat[repeat]}>{repeat === 'track' ? <Repeat1 size={16} /> : <Repeat size={16} />}</button>
  </div>
}

export function MediaTimeline({ session, onToast }: { session: MediaSession; onToast(message: string): void }) {
  const { media } = useTexts()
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
    const ok = await window.sidehum.mediaSeek(session.id, position)
    if (!ok) {
      setPendingSeek(null)
      onToast(media.seekRefused)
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
        aria-label={media.position}
      />
      <div className="timeline-label"><span>{formatSeconds(shownPosition)}</span><span>{formatSeconds(session.durationSeconds)}</span></div>
    </>
  )
}
