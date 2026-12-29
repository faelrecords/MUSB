import { useEffect, useState } from 'react'
import { AppWindow, EyeOff, Volume2, VolumeX } from 'lucide-react'
import type { AppSnapshot, AudioSession, AudioSnapshot, Settings } from '../../../shared/types'
import { Modal } from './Common'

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
      onState(await window.sidehum.updateSettings({ hiddenAudioApps }))
      onToast(`${displayName} foi ocultado do mixer.`)
    } catch (error) { onToast(error instanceof Error ? error.message : 'Não foi possível ocultar o aplicativo.') }
  }
  const restore = async (id: string, name: string) => {
    try {
      const hiddenAudioApps = state.settings.hiddenAudioApps.filter(item => item.id !== id)
      onState(await window.sidehum.updateSettings({ hiddenAudioApps }))
      onToast(`${name} voltou ao mixer.`)
      if (!hiddenAudioApps.length) setShowHidden(false)
    } catch (error) { onToast(error instanceof Error ? error.message : 'Não foi possível restaurar o aplicativo.') }
  }
  return <section className="card" id="audio">
    <div className="section-heading"><span>Mixer de volume</span>{state.settings.hiddenAudioApps.length > 0 && <button className="audio-hidden-count" onClick={() => setShowHidden(true)} aria-label={`Apps ocultos: ${state.settings.hiddenAudioApps.length}`} title="Ver os apps ocultos"><EyeOff size={14} />{state.settings.hiddenAudioApps.length}</button>}</div>
    {sessions.length ? <div className="audio-session-list">{sessions.map(session => {
      const siblings = snapshot.sessions.filter(item => audioAppId(item) === audioAppId(session))
      const displayName = siblings.length > 1 ? `${session.name} · Sessão ${siblings.findIndex(item => item.id === session.id) + 1}` : session.name
      return <AudioSessionRow key={session.id} session={session} displayName={displayName} onHide={() => void hide(session, displayName)} />
    })}</div> : <div className="audio-empty"><span>{snapshot.available ? (state.settings.hiddenAudioApps.length ? 'Todos os apps ativos estão ocultos.' : 'Nenhum app usando áudio agora.') : 'Mixer de áudio indisponível.'}</span></div>}
    {showHidden && <Modal title="Apps ocultos do mixer" onClose={() => setShowHidden(false)}><HiddenAudioAppsList items={state.settings.hiddenAudioApps} onRestore={(id, name) => void restore(id, name)} /></Modal>}
  </section>
}

function AudioSessionRow({ session, displayName, onHide }: { session: AudioSession; displayName: string; onHide(): void }) {
  const [volume, setVolume] = useState(session.volume)
  useEffect(() => setVolume(session.volume), [session.volume])
  const setMuted = () => void window.sidehum.setAudioMuted(session.id, !session.muted)
  return <div className={`audio-session-row${session.muted ? ' muted' : ''}`}>
    <span className="audio-app-icon">{session.iconDataUrl ? <img src={session.iconDataUrl} alt="" /> : <AppWindow size={20} />}</span>
    <div className="audio-session-control">
      <div className="audio-session-label"><strong title={displayName}>{displayName}</strong><output>{session.muted ? 'Mudo' : `${volume}%`}</output></div>
      <input className="audio-volume-slider" type="range" min={0} max={100} step={1} value={volume} aria-label={`Volume de ${displayName}`} style={{ '--audio-volume': `${volume}%` } as React.CSSProperties} onChange={event => { const next = Number(event.target.value); setVolume(next); void window.sidehum.setAudioVolume(session.id, next) }} />
    </div>
    <button className="ibtn audio-mute" onClick={setMuted} aria-label={`${session.muted ? 'Ativar' : 'Silenciar'} ${displayName}`} title={session.muted ? 'Ativar som' : 'Silenciar'}>{session.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
    <button className="ibtn" onClick={onHide} aria-label={`Ocultar ${displayName} do mixer`} title="Ocultar do mixer"><EyeOff size={16} /></button>
  </div>
}

export function HiddenAudioAppsList({ items, onRestore }: { items: Settings['hiddenAudioApps']; onRestore(id: string, name: string): void }) {
  return items.length ? <div className="hidden-audio-list">{items.map(item => <div className="row" key={item.id}><span className="row-text"><strong>{item.name}</strong></span><button className="btn" onClick={() => onRestore(item.id, item.name)} aria-label={`Restaurar ${item.name} no mixer`}>Mostrar</button></div>)}</div> : <p className="audio-empty">Nenhum app oculto.</p>
}
