import type { MediaSession } from './types'

export function extrapolatedPosition(session: MediaSession, now = Date.now()): number {
  const elapsed = session.playbackStatus === 'playing' ? Math.max(0, (now - session.lastUpdatedAt) / 1000) : 0
  const position = session.positionSeconds + elapsed
  return Math.min(Math.max(position, 0), Math.max(session.durationSeconds, 0))
}

export function safeVideoResumePosition(positionSeconds: number, durationSeconds: number): number {
  const position = Number.isFinite(positionSeconds) ? Math.max(0, positionSeconds) : 0
  const duration = Number.isFinite(durationSeconds) ? Math.max(0, durationSeconds) : 0
  if (duration > 0 && position >= duration) return 0
  return duration > 0 ? Math.min(position, duration) : position
}

export function relativeVideoPosition(positionSeconds: number, deltaSeconds: number, durationSeconds: number): number {
  const position = Number.isFinite(positionSeconds) ? positionSeconds : 0
  const delta = Number.isFinite(deltaSeconds) ? deltaSeconds : 0
  const duration = Number.isFinite(durationSeconds) ? Math.max(0, durationSeconds) : 0
  return Math.min(Math.max(position + delta, 0), duration || Number.MAX_SAFE_INTEGER)
}
