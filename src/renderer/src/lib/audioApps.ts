import type { AudioSession } from '../../../shared/types'

export interface AudioApp {
  /** Process name in lower case, the same id used in the list of hidden apps. */
  id: string
  name: string
  iconDataUrl: string | null
  volume: number
  muted: boolean
  active: boolean
  sessions: AudioSession[]
}

/** Windows keeps one volume for each sound source, and an app can have several. Here each app is one item. */
export function audioApps(sessions: AudioSession[]): AudioApp[] {
  const apps = new Map<string, AudioSession[]>()
  for (const session of sessions) {
    const id = (session.processName.trim() || session.name.trim()).toLocaleLowerCase('pt-BR')
    apps.set(id, [...(apps.get(id) ?? []), session])
  }
  return [...apps].map(([id, sessions]) => ({
    id,
    name: sessions[0]!.name,
    iconDataUrl: sessions.find(session => session.iconDataUrl)?.iconDataUrl ?? null,
    volume: Math.max(...sessions.map(session => session.volume)),
    muted: sessions.every(session => session.muted),
    active: sessions.some(session => session.active),
    sessions
  }))
}

/** When each app last played, by id. Infinity means that it is playing. */
export type HeardApps = ReadonlyMap<string, number>

const RECENT_MS = 5 * 60_000

/** Windows only tells when something changes, so an app that was playing until this snapshot was heard just now. */
export function hearApps(heard: HeardApps, sessions: AudioSession[]): HeardApps {
  const next = new Map([...heard].map(([id, at]) => [id, at === Infinity ? Date.now() : at]))
  for (const app of audioApps(sessions)) if (app.active) next.set(app.id, Infinity)
  return next
}

export const isRecent = (app: AudioApp, heard: HeardApps, now: number) => now - (heard.get(app.id) ?? 0) < RECENT_MS

export function setAppVolume(app: AudioApp, volume: number): void {
  for (const session of app.sessions) void window.sidehum.setAudioVolume(session.id, volume)
}

export function setAppMuted(app: AudioApp, muted: boolean): void {
  for (const session of app.sessions) void window.sidehum.setAudioMuted(session.id, muted)
}
