import { useState } from 'react'
import { AppWindow, ChevronDown, EyeOff, Volume2, VolumeX } from 'lucide-react'
import { isSpotify } from '../../../shared/media'
import { texts, type Texts } from '../../../shared/i18n'
import type { AppSnapshot, AudioSnapshot, Settings } from '../../../shared/types'
import { audioApps, isRecent, setAppMuted, type AudioApp, type HeardApps } from '../lib/audioApps'
import { useTexts } from '../lib/texts'
import { Modal } from './Common'
import { useAppVolume, VolumeSlider } from './SongVolume'

interface MixerProps {
  snapshot: AudioSnapshot
  heard: HeardApps
  now: number
  state: AppSnapshot
  onState(state: AppSnapshot): void
  onToast(message: string): void
}

/** The name given by the Windows helper when it finds none is kept in the settings as it came, and only translated on the screen. */
const shownName = (name: string, { mixer }: Texts) => name === texts.pt.mixer.unknownApp ? mixer.unknownApp : name

/** One line for each app. Spotify and the apps heard in the last minutes come first; the others wait behind a button. */
export function AudioMixerCard({ snapshot, heard, now, state, onState, onToast }: MixerProps) {
  const t = useTexts(), { bar, mixer } = t
  const [showHidden, setShowHidden] = useState(false)
  const [showAll, setShowAll] = useState(false)
  const { hiddenAudioApps } = state.settings
  const apps = audioApps(snapshot.sessions).filter(app => !hiddenAudioApps.some(hidden => hidden.id === app.id))
  const inUse = (app: AudioApp) => isSpotify(app.sessions[0]!.processName) || isRecent(app, heard, now)
  const quiet = apps.filter(app => !inUse(app))
  const shown = [...apps.filter(inUse), ...(showAll ? quiet : [])]
  const hide = async ({ id, name }: AudioApp) => {
    try {
      onState(await window.sidehum.updateSettings({ hiddenAudioApps: [...hiddenAudioApps, { id, name }] }))
      onToast(mixer.hid(shownName(name, t)))
    } catch { onToast(mixer.notHid) }
  }
  const restore = async (id: string, name: string) => {
    try {
      const remaining = hiddenAudioApps.filter(item => item.id !== id)
      onState(await window.sidehum.updateSettings({ hiddenAudioApps: remaining }))
      onToast(mixer.shown(shownName(name, t)))
      if (!remaining.length) setShowHidden(false)
    } catch { onToast(mixer.notShown) }
  }
  const empty = !snapshot.available ? mixer.unavailable
    : quiet.length || !snapshot.sessions.length ? mixer.quiet
      : mixer.allHidden
  return <section className="card" id="audio">
    <div className="section-heading"><span>{bar.cards.audio}</span>{hiddenAudioApps.length > 0 && <button className="audio-hidden-count" onClick={() => setShowHidden(true)} aria-label={mixer.hiddenCount(hiddenAudioApps.length)} title={mixer.seeHidden}><EyeOff size={14} />{hiddenAudioApps.length}</button>}</div>
    {shown.length ? <div className="audio-app-list">{shown.map(app => <AudioAppRow key={app.id} app={app} onHide={() => void hide(app)} />)}</div> : <div className="audio-empty">{empty}</div>}
    {quiet.length > 0 && <button className="audio-more" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>{showAll ? mixer.less : mixer.more(quiet.length)}<ChevronDown size={14} /></button>}
    {showHidden && <Modal title={mixer.hiddenTitle} onClose={() => setShowHidden(false)}><HiddenAudioAppsList items={hiddenAudioApps} onRestore={(id, name) => void restore(id, name)} /></Modal>}
  </section>
}

function AudioAppRow({ app, onHide }: { app: AudioApp; onHide(): void }) {
  const t = useTexts(), { mixer } = t
  const { muted } = app, name = shownName(app.name, t)
  const [volume, setVolume] = useAppVolume(app)
  return <div className={`audio-app${muted ? ' muted' : ''}`}>
    <span className="audio-app-icon">{app.iconDataUrl ? <img src={app.iconDataUrl} alt="" /> : <AppWindow size={20} />}</span>
    <div className="audio-app-control">
      <div className="audio-app-label"><strong title={name}>{name}</strong><button className="audio-hide" onClick={onHide} aria-label={mixer.hideApp(name)} title={mixer.hide}><EyeOff size={14} /></button><output>{muted ? mixer.muted : `${volume}%`}</output></div>
      <VolumeSlider volume={volume} label={mixer.volumeOf(name)} onChange={setVolume} />
    </div>
    <button className="ibtn audio-mute" onClick={() => setAppMuted(app, !muted)} aria-label={muted ? mixer.unmuteApp(name) : mixer.muteApp(name)} title={muted ? mixer.unmute : mixer.mute}>{muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
  </div>
}

export function HiddenAudioAppsList({ items, onRestore }: { items: Settings['hiddenAudioApps']; onRestore(id: string, name: string): void }) {
  const t = useTexts(), { mixer } = t
  return items.length ? <div className="hidden-audio-list">{items.map(item => <div className="row" key={item.id}><span className="row-text"><strong>{shownName(item.name, t)}</strong></span><button className="btn" onClick={() => onRestore(item.id, item.name)} aria-label={mixer.showApp(shownName(item.name, t))}>{mixer.show}</button></div>)}</div> : <p className="audio-empty">{mixer.noHidden}</p>
}
