import { classifyMediaSource, isChromeMediaSource } from './mediaSource'

describe('classificação de fontes de mídia', () => {
  it.each([
    ['Spotify.exe', 'spotify'], ['com.spotify.music', 'spotify'],
    ['chrome.exe', 'chrome'], ['Google.Chrome.abcd', 'chrome'],
    ['msedge.exe', 'edge'], ['Microsoft.MicrosoftEdge_8wekyb3d8bbwe', 'edge'],
    ['firefox.exe', 'firefox'], ['BraveSoftware.Brave', 'brave'],
    ['OperaStable', 'opera'], ['vivaldi.exe', 'vivaldi']
  ])('reconhece %s como %s', (source, kind) => expect(classifyMediaSource(source).kind).toBe(kind))

  it('reserva a aba unificada somente para o Google Chrome', () => {
    expect(isChromeMediaSource('Google.Chrome')).toBe(true)
    expect(isChromeMediaSource('msedge.exe')).toBe(false)
    expect(classifyMediaSource('player-desconhecido').kind).toBe('unknown')
  })
})
