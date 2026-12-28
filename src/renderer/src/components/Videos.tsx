import { useEffect, useRef, useState } from 'react'
import {
  ArrowDown,
  ArrowUp,
  ExternalLink,
  ListMusic,
  MoreHorizontal,
  Volume2,
  VolumeX,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  SkipBack,
  SkipForward,
  Trash2,
  Video,
  X
} from 'lucide-react'
import { relativeVideoPosition, safeVideoResumePosition } from '../../../shared/media'
import type { YoutubeCommand, YoutubeState } from '../../../shared/player'
import type { AppSnapshot, FocusLinkDraft, FocusLink, MediaPlaylist, Settings } from '../../../shared/types'
import { formatSeconds } from '../lib/format'
import { Modal } from './Common'

export function YoutubePlayerPane({ state, activeItemId, onPlay, onState, onToast, onCloseVideo }: { state: AppSnapshot; activeItemId: string | null; onPlay(id: string): void; onState(state: AppSnapshot): void; onToast(message: string): void; onCloseVideo(): void }) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const lastSaved = useRef(0)
  const latestProgress = useRef<{ itemId: string; positionSeconds: number; durationSeconds: number } | null>(null)
  const pendingSeek = useRef<{ positionSeconds: number; until: number } | null>(null)
  const endedItem = useRef<string | null>(null)
  const [player, setPlayer] = useState<YoutubeState>({ ready: false, status: 'idle', positionSeconds: 0, durationSeconds: 0 })
  const [dragging, setDragging] = useState(false)
  const [draftPosition, setDraftPosition] = useState(0)
  const [volumeDraft, setVolumeDraft] = useState(state.settings.videoVolume)
  const item = state.focusLinks.find((entry) => entry.id === activeItemId) || null
  const playlistItems = item ? state.focusLinks.filter((entry) => entry.playlistId === item.playlistId && entry.videoId) : []
  const index = item ? playlistItems.findIndex((entry) => entry.id === item.id) : -1
  const send = (command: YoutubeCommand) => { if (state.playerUrl) frameRef.current?.contentWindow?.postMessage({ type: 'musb-youtube-command', ...command }, new URL(state.playerUrl).origin) }
  const setPreferences = (patch: Partial<Settings>) => {
    const next = { ...state.settings, ...patch }
    send({ command: 'preferences', volume: next.videoVolume, muted: next.videoMuted, rate: next.videoRate })
    void window.musb.updateSettings(patch).then(onState).catch(error => onToast(String(error)))
  }
  useEffect(() => { setVolumeDraft(state.settings.videoVolume) }, [state.settings.videoVolume])
  useEffect(() => {
    if (player.ready) send({ command: 'preferences', volume: state.settings.videoVolume, muted: state.settings.videoMuted, rate: state.settings.videoRate })
  }, [player.ready, state.settings.videoVolume, state.settings.videoMuted, state.settings.videoRate])
  const persistProgress = (id: string, positionSeconds: number, durationSeconds = player.durationSeconds || item?.durationSeconds || 0) => {
    lastSaved.current = positionSeconds
    latestProgress.current = { itemId: id, positionSeconds, durationSeconds }
    void window.musb.updateFocusLinkProgress(id, positionSeconds, durationSeconds).then(onState).catch(error => onToast(String(error)))
  }

  useEffect(() => {
    const receive = (event: MessageEvent<YoutubeState & { type?: string }>) => {
      if (!state.playerUrl || event.source !== frameRef.current?.contentWindow || event.origin !== new URL(state.playerUrl).origin || event.data?.type !== 'musb-youtube-state') return
      if (event.data.videoId && item?.videoId && event.data.videoId !== item.videoId) return
      if (pendingSeek.current && typeof event.data.positionSeconds === 'number') {
        if (Date.now() < pendingSeek.current.until && Math.abs(event.data.positionSeconds - pendingSeek.current.positionSeconds) > 2) return
        pendingSeek.current = null
      }
      setPlayer((current) => ({ ...current, ...event.data }))
      if (item && event.data.videoId === item.videoId && typeof event.data.positionSeconds === 'number' && ['playing', 'paused', 'buffering', 'ended'].includes(event.data.status || '')) {
        const positionSeconds = event.data.status === 'ended' ? 0 : event.data.positionSeconds
        const durationSeconds = event.data.durationSeconds || player.durationSeconds || item.durationSeconds || 0
        latestProgress.current = { itemId: item.id, positionSeconds, durationSeconds }
        if (!dragging && ['playing', 'paused', 'buffering', 'ended'].includes(event.data.status || '')) setDraftPosition(positionSeconds)
        if (event.data.status === 'ended' && endedItem.current !== item.id) {
          endedItem.current = item.id
          lastSaved.current = 0
          void window.musb.updateFocusLinkProgress(item.id, 0, durationSeconds).then((next) => { onState(next); onCloseVideo() }).catch(error => onToast(String(error)))
        } else if (event.data.status === 'paused' && Math.abs(positionSeconds - lastSaved.current) >= 0.05) persistProgress(item.id, positionSeconds, durationSeconds)
      }
      if (event.data.errorCode) onToast(`O YouTube não permitiu reproduzir este vídeo (erro ${event.data.errorCode}).`)
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [dragging, item?.id, item?.videoId, onCloseVideo, onState, onToast, state.playerUrl])

  useEffect(() => {
    if (!player.ready || !item?.videoId) return
    const resumeAt = safeVideoResumePosition(item.startAtSeconds || 0, item.durationSeconds || 0)
    setPlayer((current) => ({ ...current, videoId: null, status: 'cued', positionSeconds: resumeAt, durationSeconds: item.durationSeconds || 0 }))
    setDraftPosition(resumeAt)
    lastSaved.current = resumeAt
    latestProgress.current = { itemId: item.id, positionSeconds: resumeAt, durationSeconds: item.durationSeconds || 0 }
    endedItem.current = null
    pendingSeek.current = null
    send({ command: 'load', videoId: item.videoId, startAtSeconds: resumeAt })
  }, [item?.id, player.ready])

  useEffect(() => () => {
    const progress = latestProgress.current
    if (progress && progress.itemId === item?.id && Math.abs(progress.positionSeconds - lastSaved.current) >= 0.05) {
      void window.musb.updateFocusLinkProgress(progress.itemId, progress.positionSeconds, progress.durationSeconds).catch(() => undefined)
    }
  }, [item?.id])

  useEffect(() => {
    if (!item || player.videoId !== item.videoId || player.status !== 'playing' || typeof player.positionSeconds !== 'number') return
    if (Math.abs(player.positionSeconds - lastSaved.current) < 2) return
    persistProgress(item.id, player.positionSeconds, player.durationSeconds || item.durationSeconds || 0)
  }, [item?.id, player.durationSeconds, player.positionSeconds, player.status])

  const duration = player.durationSeconds || item?.durationSeconds || 0
  const toggle = () => send({ command: player.status === 'playing' ? 'pause' : 'play' })
  const seekTo = (positionSeconds: number) => {
    if (!item) return
    const target = relativeVideoPosition(positionSeconds, 0, duration)
    setDraftPosition(target)
    pendingSeek.current = { positionSeconds: target, until: Date.now() + 4000 }
    send({ command: 'seek', positionSeconds: target })
    persistProgress(item.id, target, duration)
  }
  const skipBy = (deltaSeconds: -10 | 10) => seekTo(relativeVideoPosition(draftPosition, deltaSeconds, duration))
  useEffect(() => {
    const restart = (event: Event) => { if ((event as CustomEvent<string>).detail === item?.id) seekTo(0) }
    window.addEventListener('musb-restart-video', restart)
    return () => window.removeEventListener('musb-restart-video', restart)
  }, [item?.id, duration])
  const move = (direction: -1 | 1) => {
    const target = playlistItems[index + direction]
    if (target) onPlay(target.id)
  }
  const closeVideo = async () => {
    if (!item) return
    send({ command: 'pause' })
    const position = latestProgress.current?.itemId === item.id ? latestProgress.current.positionSeconds : draftPosition
    try {
      if (Math.abs(position - lastSaved.current) >= 0.05) onState(await window.musb.updateFocusLinkProgress(item.id, position, duration))
      onCloseVideo()
    } catch (error) {
      onToast(`Não foi possível salvar o ponto atual: ${String(error)}`)
    }
  }
  useEffect(() => {
    const handleClose = () => { void closeVideo() }
    window.addEventListener('musb-close-video', handleClose)
    return () => window.removeEventListener('musb-close-video', handleClose)
  })
  if (!item?.videoId) return <div className="youtube-empty"><Video size={26} /><strong>Escolha um vídeo salvo</strong><span>Use uma playlist abaixo ou envie a aba atual pela extensão da MUSB.</span></div>
  return (
    <div className="youtube-player-pane">
      <div className="youtube-frame">{state.playerUrl ? <><iframe ref={frameRef} src={state.playerUrl} title={item.name} allow="autoplay; encrypted-media" tabIndex={-1} /><div className="youtube-interaction-shield" aria-hidden="true" /></> : <span>Player local indisponível.</span>}</div>
      <div className="youtube-title-row"><strong className="youtube-title">{item.name}</strong><button onClick={() => void closeVideo()} aria-label="Encerrar vídeo" title="Salvar ponto e voltar ao Chrome"><X size={14} /> Encerrar</button></div>
      <input aria-label="Posição do vídeo" disabled={!player.ready} className="timeline" type="range" min={0} max={Math.max(1, duration)} step={0.1} value={Math.min(draftPosition, Math.max(1, duration))} style={{ '--timeline-progress': `${duration ? (draftPosition / duration) * 100 : 0}%` } as React.CSSProperties} onPointerCancel={() => setDragging(false)} onKeyDown={event => { if (["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(event.key)) setDragging(true) }} onKeyUp={event => { if (["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(event.key)) { setDragging(false); seekTo(Number(event.currentTarget.value)) } }} onPointerDown={() => setDragging(true)} onInput={(event) => setDraftPosition(Number(event.currentTarget.value))} onPointerUp={(event) => { setDragging(false); seekTo(Number(event.currentTarget.value)) }} />
      <div className="timeline-label"><span>{formatSeconds(draftPosition)}</span><span>{formatSeconds(duration)}</span></div>
      <div className="media-controls youtube-controls"><button onClick={() => move(-1)} disabled={index <= 0} aria-label="Vídeo anterior"><SkipBack size={18} /></button><button className="skip-ten" onClick={() => skipBy(-10)} disabled={!player.ready} aria-label="Voltar 10 segundos"><RotateCcw size={18} /><small>10</small></button><button className="play-button" onClick={toggle} disabled={!player.ready} aria-label={player.status === 'playing' ? 'Pausar vídeo' : 'Reproduzir vídeo'}>{player.status === 'playing' ? <Pause size={21} /> : <Play size={21} />}</button><button className="skip-ten" onClick={() => skipBy(10)} disabled={!player.ready} aria-label="Avançar 10 segundos"><RotateCw size={18} /><small>10</small></button><button onClick={() => move(1)} disabled={index < 0 || index >= playlistItems.length - 1} aria-label="Próximo vídeo"><SkipForward size={18} /></button></div>
      <div className="video-preferences">
        <button aria-label={player.muted ? 'Ativar som do vídeo' : 'Silenciar vídeo'} aria-pressed={player.muted || false} disabled={!player.ready} onClick={() => setPreferences({ videoMuted: !state.settings.videoMuted })}>{player.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
        <input type="range" aria-label="Volume do vídeo" min={0} max={100} step={1} disabled={!player.ready} value={volumeDraft} onChange={event => { const volume = Number(event.target.value); setVolumeDraft(volume); send({ command: 'preferences', volume, muted: state.settings.videoMuted, rate: state.settings.videoRate }) }} onPointerUp={event => setPreferences({ videoVolume: Number(event.currentTarget.value) })} onKeyUp={event => setPreferences({ videoVolume: Number(event.currentTarget.value) })} />
        <output title="Volume confirmado pelo player">{Math.round(player.volume ?? volumeDraft)}%</output>
        <select aria-label="Velocidade do vídeo" disabled={!player.ready} value={player.playbackRate || 1} onChange={event => setPreferences({ videoRate: Number(event.target.value) })}>{(player.availableRates?.length ? player.availableRates : [1]).map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select>
      </div>
    </div>
  )
}

export function FocusLinksPanel({ state, onState, onToast, onAdd, onPlay, onAddPlaylist, onEditPlaylist }: { state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void; onAdd(): void; onPlay(id: string): void; onAddPlaylist(): void; onEditPlaylist(playlist: MediaPlaylist): void }) {
  const selectedPlaylistId = state.playlists.some(item => item.id === state.settings.selectedPlaylistId) ? state.settings.selectedPlaylistId! : state.playlists[0]?.id || ''
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<FocusLink | null>(null)
  const [undoId, setUndoId] = useState<string | null>(null)
  const selectedPlaylist = state.playlists.find(item => item.id === selectedPlaylistId)
  const siblings = state.focusLinks.filter(item => item.playlistId === selectedPlaylistId)
  const items = siblings.filter(item => item.name.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')))
  const run = async (operation: () => Promise<AppSnapshot>) => {
    try { onState(await operation()); return true } catch (error) { onToast(error instanceof Error ? error.message : String(error)); return false }
  }
  const open = async (item: FocusLink) => {
    if (item.videoId) { onPlay(item.id); return }
    const result = await window.musb.openFocusLink(item.id)
    if (!result.ok) onToast(result.error || 'Não foi possível abrir o link.')
  }
  return <div className="focus-links-panel" id="focus-links">
    <div className="section-heading"><span><ListMusic size={16} /> Playlists</span><button className="text-action" onClick={onAddPlaylist}><Plus size={14} /> Playlist</button></div>
    <div className="playlist-tabs">{state.playlists.map(playlist => <button key={playlist.id} className={playlist.id === selectedPlaylistId ? 'active' : ''} onClick={() => { setQuery(''); void run(() => window.musb.updateSettings({ selectedPlaylistId: playlist.id })) }}>{playlist.name}<small>{state.focusLinks.filter(item => item.playlistId === playlist.id).length}</small></button>)}</div>
    {selectedPlaylist && <><input className="library-search" type="search" aria-label="Buscar vídeos" placeholder="Buscar nesta playlist…" value={query} onChange={event => setQuery(event.target.value)} /><div className="playlist-tools"><button onClick={() => onEditPlaylist(selectedPlaylist)}><Pencil size={12} /> Editar playlist</button><button onClick={onAdd}><Plus size={12} /> Adicionar link</button></div></>}
    {undoId && <div className="undo-row" role="status"><span>Vídeo removido</span><button onClick={() => void run(() => window.musb.restoreFocusLink(undoId)).then(ok => { if (ok) setUndoId(null) })}>Desfazer</button></div>}
    <div className="focus-link-list">{items.map(item => <div className="focus-link-row" key={item.id}>
      <button className="focus-link-play" onClick={() => void open(item)} aria-label={`Reproduzir ${item.name}`}>{item.thumbnailUrl ? <img src={item.thumbnailUrl} alt="" /> : <Play size={17} />}</button>
      <button className="focus-link-copy" onClick={() => void open(item)} title={item.name}><strong>{item.name}</strong><span>{item.videoId ? `Continuar em ${formatSeconds(item.startAtSeconds || 0)}` : 'Abrir externamente'}</span>{item.videoId && <progress aria-label={`Progresso de ${item.name}`} value={item.startAtSeconds || 0} max={Math.max(1, item.durationSeconds || 0)} />}</button>
      <button className="video-menu-button" aria-label={`Opções de ${item.name}`} onClick={() => setEditing(item)}><MoreHorizontal size={19} /></button>
    </div>)}</div>
    {!items.length && <div className="empty-state small"><ListMusic size={23} /><span>{query ? 'Nenhum vídeo encontrado.' : selectedPlaylist ? 'Envie um vídeo pela extensão ou adicione um link.' : 'Crie sua primeira playlist.'}</span>{!query && <button onClick={selectedPlaylist ? onAdd : onAddPlaylist}>{selectedPlaylist ? 'Adicionar link' : 'Criar playlist'}</button>}</div>}
    {editing && <VideoActions item={editing} playlists={state.playlists} first={siblings[0]?.id === editing.id} last={siblings[siblings.length - 1]?.id === editing.id} onClose={() => setEditing(null)} onSave={patch => run(() => window.musb.updateFocusLink(editing.id, patch))} onAction={async action => {
      if (action === 'external') { const result = await window.musb.openFocusLink(editing.id); if (!result.ok) { onToast(result.error || 'Não foi possível abrir.'); return } }
      else if (action === 'remove') { if (!await run(() => window.musb.removeFocusLink(editing.id))) return; setUndoId(editing.id) }
      else if (action === 'restart') { if (!await run(() => window.musb.updateFocusLinkProgress(editing.id, 0))) return; window.dispatchEvent(new CustomEvent('musb-restart-video', { detail: editing.id })) }
      else if (!await run(() => window.musb.moveFocusLink(editing.id, action === 'up' ? -1 : 1))) return
      setEditing(null)
    }} />}
  </div>
}

function VideoActions({ item, playlists, first, last, onClose, onSave, onAction }: { item: FocusLink; playlists: MediaPlaylist[]; first: boolean; last: boolean; onClose(): void; onSave(patch: { name: string; playlistId: string }): Promise<boolean>; onAction(action: 'external' | 'remove' | 'restart' | 'up' | 'down'): Promise<void> }) {
  const [name, setName] = useState(item.name)
  const [playlistId, setPlaylistId] = useState(item.playlistId)
  const [busy, setBusy] = useState(false)
  const act = (action: Parameters<typeof onAction>[0]) => { setBusy(true); void onAction(action).finally(() => setBusy(false)) }
  return <Modal title="Opções do vídeo" onClose={onClose}><form onSubmit={event => { event.preventDefault(); setBusy(true); void onSave({ name, playlistId }).then(ok => { if (ok) onClose() }).finally(() => setBusy(false)) }}>
    <label>Título<input value={name} maxLength={80} required onChange={event => setName(event.target.value)} /></label>
    <label>Playlist<select value={playlistId} onChange={event => setPlaylistId(event.target.value)}>{playlists.map(playlist => <option key={playlist.id} value={playlist.id}>{playlist.name}</option>)}</select></label>
    <button className="primary-action" disabled={busy || !name.trim()}>Salvar alterações</button>
    <div className="video-actions">
      <button type="button" disabled={busy || first} onClick={() => act('up')}><ArrowUp size={15} /> Mover para cima</button>
      <button type="button" disabled={busy || last} onClick={() => act('down')}><ArrowDown size={15} /> Mover para baixo</button>
      <button type="button" disabled={busy} onClick={() => act('external')}><ExternalLink size={15} /> Abrir externamente</button>
      {item.videoId && <button type="button" disabled={busy} onClick={() => act('restart')}><RotateCcw size={15} /> Recomeçar do início</button>}
      <button type="button" className="danger-action" disabled={busy} onClick={() => act('remove')}><Trash2 size={15} /> Remover vídeo</button>
    </div>
  </form></Modal>
}

export function FocusLinkDialog({ selectedPlaylistId, playlists, onClose, onSave }: { selectedPlaylistId: string | null; playlists: MediaPlaylist[]; onClose(): void; onSave(draft: FocusLinkDraft): Promise<void> }) {
  const [draft, setDraft] = useState<FocusLinkDraft>({ playlistId: playlists.find(playlist => playlist.id === selectedPlaylistId)?.id || playlists[0]?.id || '', name: '', url: '', chromeProfile: null, displayId: null })
  const [saving, setSaving] = useState(false)
  return (
    <Modal title={'Adicionar vídeo'} onClose={onClose}>
      <form className="dialog-form" onSubmit={(event) => { event.preventDefault(); setSaving(true); void onSave(draft).finally(() => setSaving(false)) }}>
        <label>Playlist<select value={draft.playlistId} onChange={(event) => setDraft({ ...draft, playlistId: event.target.value })}>{playlists.map((playlist) => <option key={playlist.id} value={playlist.id}>{playlist.name}</option>)}</select></label>
        <label>Nome<input autoFocus value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Ex.: Lo-fi para estudar" required /></label>
        <label>Link do YouTube<input value={draft.url} onChange={(event) => setDraft({ ...draft, url: event.target.value })} placeholder="https://youtube.com/watch?v=…" type="url" required /></label>
        <div className="modal-actions"><button type="button" onClick={onClose}>Cancelar</button><button className="primary-action" disabled={saving || !draft.playlistId || !draft.name || !draft.url}>{saving ? 'Salvando…' : 'Adicionar'}</button></div>
      </form>
    </Modal>
  )
}

export function PlaylistDialog({ initial, onClose, onSave, onDelete }: { initial: MediaPlaylist | null; onClose(): void; onSave(name: string): Promise<void>; onDelete?: () => Promise<void> }) {
  const [name, setName] = useState(initial?.name || '')
  const [saving, setSaving] = useState(false)
  return (
    <Modal title={initial ? 'Editar playlist' : 'Criar playlist'} onClose={onClose}>
      <form className="dialog-form" onSubmit={(event) => { event.preventDefault(); setSaving(true); void onSave(name).finally(() => setSaving(false)) }}>
        <label>Nome<input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Estudos de inglês" maxLength={60} required /></label>
        <div className="modal-actions">{onDelete && <button type="button" className="danger-action" onClick={() => { if (window.confirm('Excluir esta playlist e todos os itens dela?')) void onDelete() }}>Excluir</button>}<span /><button type="button" onClick={onClose}>Cancelar</button><button className="primary-action" disabled={saving || !name.trim()}>{saving ? 'Salvando…' : 'Salvar'}</button></div>
      </form>
    </Modal>
  )
}
