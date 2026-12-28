import { extrapolatedPosition, relativeVideoPosition, safeVideoResumePosition } from './media'
import type { MediaSession } from './types'

const session: MediaSession = {
  id: 'media', source: 'spotify', title: 'Faixa', artist: 'Artista', albumTitle: '', artworkDataUrl: null,
  playbackStatus: 'playing', positionSeconds: 10, durationSeconds: 30, lastUpdatedAt: 1_000,
  capabilities: { previous: true, toggle: true, next: true, seek: true }
}

describe('timeline de mídia', () => {
  it('extrapola enquanto está tocando e limita à duração', () => {
    expect(extrapolatedPosition(session, 6_000)).toBe(15)
    expect(extrapolatedPosition(session, 99_000)).toBe(30)
  })

  it('não avança quando está pausada', () => {
    expect(extrapolatedPosition({ ...session, playbackStatus: 'paused' }, 9_000)).toBe(10)
  })

  it('reinicia um vídeo quando o ponto salvo ultrapassa sua duração', () => {
    expect(safeVideoResumePosition(1012, 168)).toBe(0)
    expect(safeVideoResumePosition(80, 168)).toBe(80)
  })

  it('avança e volta dez segundos respeitando os limites do vídeo', () => {
    expect(relativeVideoPosition(25, -10, 100)).toBe(15)
    expect(relativeVideoPosition(5, -10, 100)).toBe(0)
    expect(relativeVideoPosition(95, 10, 100)).toBe(100)
  })
})
