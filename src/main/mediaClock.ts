import { extrapolatedPosition } from '../shared/media'
import type { MediaSession, MediaSnapshot } from '../shared/types'

interface Entry { raw: MediaSession; anchored: MediaSession }

/**
 * Players publish their position only now and then, so the interface advances it from
 * `lastUpdatedAt`. This keeps that clock right when playback starts or stops without
 * a new position, and when the player gives no usable time.
 */
export class MediaClock {
  private entries = new Map<string, Entry>()

  anchor(snapshot: MediaSnapshot, now = Date.now()): MediaSnapshot {
    const next = new Map<string, Entry>()
    for (const raw of snapshot.sessions) next.set(raw.id, { raw, anchored: this.anchorSession(raw, this.entries.get(raw.id), now) })
    this.entries = next
    return { ...snapshot, sessions: snapshot.sessions.map(raw => next.get(raw.id)!.anchored) }
  }

  private anchorSession(raw: MediaSession, previous: Entry | undefined, now: number): MediaSession {
    const samePosition = previous && previous.raw.title === raw.title && previous.raw.artist === raw.artist
      && previous.raw.durationSeconds === raw.durationSeconds && previous.raw.positionSeconds === raw.positionSeconds
    if (samePosition && previous.raw.playbackStatus !== raw.playbackStatus) {
      return { ...raw, positionSeconds: extrapolatedPosition(previous.anchored, now), lastUpdatedAt: now }
    }
    if (samePosition && previous.raw.lastUpdatedAt === raw.lastUpdatedAt) {
      return { ...raw, positionSeconds: previous.anchored.positionSeconds, lastUpdatedAt: previous.anchored.lastUpdatedAt }
    }
    const age = now - raw.lastUpdatedAt
    const usable = raw.lastUpdatedAt > 0 && age >= 0 && age <= raw.durationSeconds * 1000
    return usable ? raw : { ...raw, lastUpdatedAt: now }
  }
}
