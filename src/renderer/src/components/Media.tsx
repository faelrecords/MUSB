import { useEffect, useState } from 'react'
import { Music2, Pause, Play, SkipBack, SkipForward } from 'lucide-react'
import { extrapolatedPosition } from '../../../shared/media'
import { classifyMediaSource } from '../../../shared/mediaSource'
import type { MediaSession } from '../../../shared/types'
import { formatSeconds, sourceName } from '../lib/format'
import { SourceGlyph } from './Common'
import type { ExpandedProps } from './expandedProps'
import { YoutubePlayerPane, FocusLinksPanel } from './Videos'

export function MediaCard({ session, selectedSessionId, onSelectSession, state, onState, onToast, onAddFocusLink, playingVideoId, onPlayVideo, onCloseVideo, onAddPlaylist, onEditPlaylist }: ExpandedProps) {
  const run = (command: 'previous' | 'toggle' | 'next') => void window.musb.mediaControl(session?.id || null, command)
  const chromeSelected = selectedSessionId === '__chrome__'
  const spotifySelected = selectedSessionId === '__spotify__'
  const youtubeSelected = chromeSelected && Boolean(playingVideoId)
  const source = session ? classifyMediaSource(session.source) : null
  return (
    <section className="card" id="media">
      <div className="section-heading"><span><Music2 size={16} /> Agora tocando</span><div className="media-heading-actions"><small>{chromeSelected ? 'Vídeos MUSB' : 'Spotify'}</small></div></div>
      <div className="media-source-tabs" role="tablist" aria-label="Fonte de mídia">
        <button className={spotifySelected ? 'active' : ''} onClick={() => onSelectSession('__spotify__')} role="tab" aria-selected={spotifySelected} title="Spotify"><SourceGlyph source="spotify.exe" /></button>
        <button className={chromeSelected ? 'active' : ''} onClick={() => onSelectSession('__chrome__')} role="tab" aria-selected={chromeSelected} title="Vídeos da MUSB"><SourceGlyph source="chrome.exe" /></button>
      </div>
      {youtubeSelected ? (
        <YoutubePlayerPane state={state} activeItemId={playingVideoId} onPlay={onPlayVideo} onState={onState} onToast={onToast} onCloseVideo={onCloseVideo} />
      ) : spotifySelected && session ? (
        <>
          <div className="media-main">
            <div className={`album-disc ${source?.browser ? 'browser-artwork' : ''} ${source?.kind === 'spotify' && session.playbackStatus === 'playing' ? 'spinning' : ''}`} style={session.artworkDataUrl ? { backgroundImage: `url(${session.artworkDataUrl})` } : undefined}>
              {!session.artworkDataUrl && <SourceGlyph source={session.source} />}
              {!source?.browser && <i />}
            </div>
            <div className="media-copy"><strong title={session.title}>{session.title || 'Mídia sem título'}</strong><span title={session.artist}>{session.artist || sourceName(session.source)}</span></div>
          </div>
          <MediaTimeline session={session} onToast={onToast} />
          <div className="media-controls">
            <button onClick={() => run('previous')} disabled={!session.capabilities.previous} aria-label="Anterior"><SkipBack size={19} /></button>
            <button className="play-button" onClick={() => run('toggle')} disabled={!session.capabilities.toggle} aria-label={session.playbackStatus === 'playing' ? 'Pausar' : 'Reproduzir'}>
              {session.playbackStatus === 'playing' ? <Pause size={21} /> : <Play size={21} />}
            </button>
            <button onClick={() => run('next')} disabled={!session.capabilities.next} aria-label="Próxima"><SkipForward size={19} /></button>
          </div>
        </>
      ) : (
        <div className="empty-state">{chromeSelected ? <SourceGlyph source="chrome.exe" /> : <SourceGlyph source="spotify.exe" />}<strong>{chromeSelected ? 'Escolha um vídeo salvo' : 'Spotify não está tocando'}</strong><span>{chromeSelected ? 'Selecione um vídeo em uma playlist abaixo.' : 'Inicie uma música no Spotify para controlá-la aqui.'}</span></div>
      )}
      {chromeSelected && <FocusLinksPanel state={state} onState={onState} onToast={onToast} onAdd={onAddFocusLink} onPlay={onPlayVideo} onAddPlaylist={onAddPlaylist} onEditPlaylist={onEditPlaylist} />}
    </section>
  )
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
