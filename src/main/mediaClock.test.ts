// @vitest-environment node
import { extrapolatedPosition } from '../shared/media'
import type { MediaSession, MediaSnapshot } from '../shared/types'
import { MediaClock } from './mediaClock'

const session = (patch: Partial<MediaSession> = {}): MediaSession => ({
  id: 'spotify::0', source: 'Spotify.exe', title: 'Faixa', artist: 'Artista', albumTitle: '', artworkDataUrl: null,
  playbackStatus: 'playing', positionSeconds: 60, durationSeconds: 200, lastUpdatedAt: 100_000, shuffle: false, repeat: 'none',
  capabilities: { previous: true, toggle: true, next: true, seek: true, shuffle: true, repeat: true }, ...patch
})
const snapshot = (item: MediaSession): MediaSnapshot => ({ available: true, currentSessionId: item.id, sessions: [item] })
const position = (clock: MediaClock, item: MediaSession, now: number) => extrapolatedPosition(clock.anchor(snapshot(item), now).sessions[0]!, now)

describe('relógio da mídia', () => {
  it('avança desde a hora informada pelo player, sem voltar atrás entre atualizações', () => {
    const clock = new MediaClock()
    expect(position(clock, session(), 103_000)).toBe(63)
    expect(position(clock, session({ artworkDataUrl: 'data:image/png;base64,AA==' }), 104_000)).toBe(64)
    expect(position(clock, session({ positionSeconds: 65, lastUpdatedAt: 105_000 }), 105_500)).toBe(65.5)
  })

  it('pausa e retoma no ponto certo mesmo sem uma nova posição', () => {
    const clock = new MediaClock()
    position(clock, session(), 100_000)
    expect(position(clock, session({ playbackStatus: 'paused', lastUpdatedAt: 0 }), 110_000)).toBe(70)
    const resumed = clock.anchor(snapshot(session({ lastUpdatedAt: 100_000 })), 500_000).sessions[0]!
    expect(extrapolatedPosition(resumed, 500_000)).toBe(70)
    expect(extrapolatedPosition(resumed, 503_000)).toBe(73)
  })

  it('usa a hora atual quando o player não informa uma hora utilizável', () => {
    expect(position(new MediaClock(), session({ lastUpdatedAt: 0 }), 900_000)).toBe(60)
    expect(position(new MediaClock(), session({ lastUpdatedAt: 1 }), 900_000)).toBe(60)
    expect(position(new MediaClock(), session({ lastUpdatedAt: 999_000 }), 900_000)).toBe(60)
  })

  it('acompanha a troca de faixa e a busca', () => {
    const clock = new MediaClock()
    position(clock, session(), 100_000)
    expect(position(clock, session({ positionSeconds: 150, lastUpdatedAt: 101_000 }), 102_000)).toBe(151)
    expect(position(clock, session({ title: 'Outra', positionSeconds: 0, lastUpdatedAt: 110_000 }), 111_000)).toBe(1)
  })
})
