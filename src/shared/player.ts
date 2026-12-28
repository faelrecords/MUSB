export type YoutubeCommand =
  | { command: 'load'; videoId: string; startAtSeconds: number }
  | { command: 'play' | 'pause' }
  | { command: 'seek'; positionSeconds: number }
  | { command: 'preferences'; volume: number; muted: boolean; rate: number }

export interface YoutubeState {
  ready: boolean
  videoId?: string | null
  status?: string
  positionSeconds?: number
  durationSeconds?: number
  errorCode?: number
  volume?: number
  muted?: boolean
  playbackRate?: number
  availableRates?: number[]
}
