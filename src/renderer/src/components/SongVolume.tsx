import { useEffect, useState, type ReactNode } from 'react'
import { Volume2, VolumeX } from 'lucide-react'
import { isSpotify } from '../../../shared/media'
import type { AudioSnapshot } from '../../../shared/types'
import { audioApps, setAppMuted, setAppVolume, type AudioApp } from '../lib/audioApps'
import { useTexts } from '../lib/texts'

/** Volume of Spotify in the panel. Its space stays reserved while Spotify has no sound, so that nothing jumps. `children` goes at the end of the line. */
export function SongVolume({ snapshot, children }: { snapshot: AudioSnapshot; children?: ReactNode }) {
  const app = audioApps(snapshot.sessions.filter(session => isSpotify(session.processName)))[0]
  return <div className={`song-volume${app?.muted ? ' muted' : ''}`}>{app && <SpotifyVolume app={app} />}{children}</div>
}

function SpotifyVolume({ app }: { app: AudioApp }) {
  const { mixer } = useTexts()
  const [volume, setVolume] = useAppVolume(app)
  return <>
    <button className="song-mute" onClick={() => setAppMuted(app, !app.muted)} aria-label={app.muted ? mixer.unmuteSpotify : mixer.muteSpotify} title={app.muted ? mixer.unmute : mixer.mute}>{app.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
    <VolumeSlider volume={volume} label={mixer.volumeSpotify} onChange={setVolume} />
  </>
}

/** Follows the volume in Windows, and answers at once while the person drags. */
export function useAppVolume(app: AudioApp) {
  const [volume, setVolume] = useState(app.volume)
  useEffect(() => setVolume(app.volume), [app.volume])
  return [volume, (next: number) => { setVolume(next); setAppVolume(app, next) }] as const
}

export function VolumeSlider({ volume, label, onChange }: { volume: number; label: string; onChange(volume: number): void }) {
  return <input className="audio-volume-slider" type="range" min={0} max={100} step={1} value={volume} aria-label={label} title={`${volume}%`} style={{ '--audio-volume': `${volume}%` } as React.CSSProperties} onChange={event => onChange(Number(event.target.value))} />
}
