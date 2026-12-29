import { extrapolatedPosition, isSpotify } from './media'
import type { MediaSession } from './types'

const session: MediaSession = {
  id: 'media', source: 'spotify', title: 'Faixa', artist: 'Artista', albumTitle: '', artworkDataUrl: null,
  playbackStatus: 'playing', positionSeconds: 10, durationSeconds: 30, lastUpdatedAt: 1_000, shuffle: false, repeat: 'none',
  capabilities: { previous: true, toggle: true, next: true, seek: true, shuffle: true, repeat: true }
}

describe('timeline de mídia', () => {
  it('extrapola enquanto está tocando e limita à duração', () => {
    expect(extrapolatedPosition(session, 6_000)).toBe(15)
    expect(extrapolatedPosition(session, 99_000)).toBe(30)
  })

  it('não avança quando está pausada', () => {
    expect(extrapolatedPosition({ ...session, playbackStatus: 'paused' }, 9_000)).toBe(10)
  })

  it('reconhece o Spotify do site e o da loja, e nenhum outro aplicativo', () => {
    for (const source of ['Spotify.exe', 'com.spotify.music', 'SpotifyAB.SpotifyMusic_zpdnekdrzrea0!Spotify']) expect(isSpotify(source)).toBe(true)
    for (const source of ['chrome.exe', 'msedge.exe', 'player-desconhecido', '']) expect(isSpotify(source)).toBe(false)
  })
})
