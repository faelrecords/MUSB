import type { MediaSession } from './types'

export function extrapolatedPosition(session: MediaSession, now = Date.now()): number {
  const elapsed = session.playbackStatus === 'playing' ? Math.max(0, (now - session.lastUpdatedAt) / 1000) : 0
  const position = session.positionSeconds + elapsed
  return Math.min(Math.max(position, 0), Math.max(session.durationSeconds, 0))
}

export function isSpotify(source: string): boolean {
  return source.toLowerCase().includes('spotify')
}
