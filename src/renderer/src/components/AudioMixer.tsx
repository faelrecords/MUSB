import { useEffect, useState } from 'react'
import { AppWindow, Eye, EyeOff, Volume2, VolumeX, RotateCcw } from 'lucide-react'
import { classifyMediaSource } from '../../../shared/mediaSource'
import type { AppSnapshot, AudioSession, AudioSnapshot, Settings } from '../../../shared/types'
import { Modal } from './Common'

export function QuickVolumePanel({ snapshot, state, onToast }: { snapshot: AudioSnapshot; state: AppSnapshot; onToast(message: string): void }) {
  const sessions = snapshot.sessions.filter(item => !state.settings.hiddenAudioApps.some(hidden => hidden.id === item.processName.toLowerCase()))
  const session = sessions.find(item => classifyMediaSource(item.processName).kind === 'spotify') || sessions[0]
  const [volume, setVolume] = useState(session?.volume || 0)
  useEffect(() => setVolume(session?.volume || 0), [session?.id, session?.volume])
  return <section className="card quick-volume"><div className="section-heading"><span><Volume2 size={16} /> Volume rápido</span></div>{session ? <><strong>{session.name}</strong><div><button aria-label={session.muted ? 'Ativar som' : 'Silenciar'} onClick={() => void window.musb.setAudioMuted(session.id, !session.muted).catch(error => onToast(String(error)))}>{session.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button><input type="range" aria-label={`Volume de ${session.name}`} min={0} max={100} value={volume} onChange={event => { const value = Number(event.target.value); setVolume(value); void window.musb.setAudioVolume(session.id, value).catch(error => onToast(String(error))) }} /><output>{volume}%</output></div><small>Controle individual do aplicativo. Use o ícone do mixer para ver todos.</small></> : <div className="audio-empty">Nenhum aplicativo com áudio ativo.</div>}</section>
}

function audioAppId(session: Pick<AudioSession, 'processName' | 'name'>): string {
  return (session.processName.trim() || session.name.trim()).toLocaleLowerCase('pt-BR')
}

function audioSessionId(session: AudioSession, duplicateApps: Set<string>): string {
  const appId = audioAppId(session)
  return duplicateApps.has(appId) ? `session:${session.id}` : appId
}

export function AudioMixerCard({ snapshot, state, onState, onToast }: { snapshot: AudioSnapshot; state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void }) {
  const [showHidden, setShowHidden] = useState(false)
  const appCounts = new Map<string, number>()
  snapshot.sessions.forEach(session => appCounts.set(audioAppId(session), (appCounts.get(audioAppId(session)) || 0) + 1))
  const duplicateApps = new Set([...appCounts].filter(([, count]) => count > 1).map(([id]) => id))
  const hidden = new Set(state.settings.hiddenAudioApps.map(item => item.id))
  const sessions = snapshot.sessions.filter(session => !hidden.has(audioSessionId(session, duplicateApps)))
  const hide = async (session: AudioSession, displayName: string) => {
    const id = audioSessionId(session, duplicateApps)
    if (!id) return
    try {
      const hiddenAudioApps = [...state.settings.hiddenAudioApps.filter(item => item.id !== id), { id, name: displayName }]
      onState(await window.musb.updateSettings({ hiddenAudioApps }))
      onToast(`${displayName} foi ocultado do mixer.`)
    } catch (error) { onToast(error instanceof Error ? error.message : 'Não foi possível ocultar o aplicativo.') }
  }
  const restore = async (id: string, name: string) => {
    try {
      const hiddenAudioApps = state.settings.hiddenAudioApps.filter(item => item.id !== id)
      onState(await window.musb.updateSettings({ hiddenAudioApps }))
      onToast(`${name} voltou ao mixer.`)
      if (!hiddenAudioApps.length) setShowHidden(false)
    } catch (error) { onToast(error instanceof Error ? error.message : 'Não foi possível restaurar o aplicativo.') }
  }
  return <section className="card" id="audio">
    <div className="section-heading"><span><Volume2 size={16} /> Mixer de volume</span><div className="audio-counts"><span aria-label={`Apps visíveis: ${sessions.length}`} title={`${sessions.length} visível(is)`}><Eye size={13} />{sessions.length}</span><button onClick={() => setShowHidden(true)} disabled={!state.settings.hiddenAudioApps.length} aria-label={`Apps ocultos: ${state.settings.hiddenAudioApps.length}`} title="Gerenciar apps ocultos"><EyeOff size={13} />{state.settings.hiddenAudioApps.length}</button></div></div>
    {sessions.length ? <div className="audio-session-list">{sessions.map(session => {
      const siblings = snapshot.sessions.filter(item => audioAppId(item) === audioAppId(session))
      const displayName = siblings.length > 1 ? `${session.name} · Sessão ${siblings.findIndex(item => item.id === session.id) + 1}` : session.name
      return <AudioSessionRow key={session.id} session={session} displayName={displayName} onHide={() => void hide(session, displayName)} />
    })}</div> : <div className="audio-empty"><VolumeX size={20} /><span>{snapshot.available ? (state.settings.hiddenAudioApps.length ? 'Todos os apps ativos estão ocultos.' : 'Nenhum app usando áudio agora.') : 'Mixer de áudio indisponível.'}</span></div>}
    {showHidden && <Modal title="Apps ocultos do mixer" onClose={() => setShowHidden(false)}><HiddenAudioAppsList items={state.settings.hiddenAudioApps} onRestore={(id, name) => void restore(id, name)} /></Modal>}
  </section>
}

function AudioSessionRow({ session, displayName, onHide }: { session: AudioSession; displayName: string; onHide(): void }) {
  const [volume, setVolume] = useState(session.volume)
  useEffect(() => setVolume(session.volume), [session.volume])
  const setMuted = () => void window.musb.setAudioMuted(session.id, !session.muted)
  return <div className="audio-session-row">
    <button className="audio-app-icon" onClick={onHide} aria-label={`Ocultar ${displayName} do mixer`} title="Ocultar somente esta sessão do mixer">{session.iconDataUrl ? <img src={session.iconDataUrl} alt="" /> : <AppWindow size={18} />}</button>
    <div className="audio-session-control">
      <div className="audio-session-label"><strong title={displayName}>{displayName}</strong><output>{session.muted ? 'Mudo' : `${volume}%`}</output></div>
      <input className="audio-volume-slider" type="range" min={0} max={100} step={1} value={volume} aria-label={`Volume de ${displayName}`} style={{ '--audio-volume': `${volume}%` } as React.CSSProperties} onChange={event => { const next = Number(event.target.value); setVolume(next); void window.musb.setAudioVolume(session.id, next) }} />
    </div>
    <button className={session.muted ? 'audio-mute muted' : 'audio-mute'} onClick={setMuted} aria-label={`${session.muted ? 'Ativar' : 'Silenciar'} ${displayName}`} title={session.muted ? 'Ativar som' : 'Silenciar'}>{session.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
  </div>
}

export function HiddenAudioAppsList({ items, onRestore }: { items: Settings['hiddenAudioApps']; onRestore(id: string, name: string): void }) {
  return items.length ? <div className="hidden-audio-list">{items.map(item => <button key={item.id} onClick={() => onRestore(item.id, item.name)} aria-label={`Restaurar ${item.name} no mixer`}><AppWindow size={16} /><span><strong>{item.name}</strong><small>{item.id}</small></span><RotateCcw size={14} /></button>)}</div> : <div className="audio-empty"><Volume2 size={18} /><span>Nenhum aplicativo oculto.</span></div>
}
