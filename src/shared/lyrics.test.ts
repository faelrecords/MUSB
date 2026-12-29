import { defaultSettings } from './defaults'
import { activeLyricsLine, parseSyncedLyrics, showsLyrics } from './lyrics'

describe('letra sincronizada', () => {
  it('lê os tempos, ignora os dados do arquivo e ordena as linhas', () => {
    const lines = parseSyncedLyrics('[ar:Artista]\n[00:12.50] segunda linha\r\n[00:05] primeira  linha\n[01:02.345]<01:02.40> por <01:02.90> palavra\ntexto sem tempo')
    expect(lines).toEqual([{ at: 5, text: 'primeira linha' }, { at: 12.5, text: 'segunda linha' }, { at: 62.345, text: 'por palavra' }])
  })

  it('repete o refrão marcado com vários tempos e mantém as pausas', () => {
    expect(parseSyncedLyrics('[00:10.00][00:30.00] refrão\n[00:20.00]')).toEqual([{ at: 10, text: 'refrão' }, { at: 20, text: '' }, { at: 30, text: 'refrão' }])
  })

  it('encontra a linha atual', () => {
    const lines = parseSyncedLyrics('[00:10.00] a\n[00:20.00] b')
    expect([0, 9.9, 10, 19.9, 20, 500].map(position => activeLyricsLine(lines, position))).toEqual([-1, -1, 0, 0, 1, 1])
    expect(activeLyricsLine([], 10)).toBe(-1)
  })
})

describe('quando a letra pode ser buscada', () => {
  const allowed = (patch: Partial<typeof defaultSettings>) => showsLyrics({ ...defaultSettings, welcomeDone: true, sidebarLyrics: true, ...patch })

  it.each(['left', 'right', 'top', 'bottom'] as const)('em %s, nunca antes de fechar as boas-vindas', edge => {
    expect(allowed({ edge })).toBe(true)
    expect(allowed({ edge, welcomeDone: false })).toBe(false)
  })

  it.each(['left', 'right'] as const)('em %s, só com a opção ligada e o card aberto', edge => {
    expect(allowed({ edge, sidebarLyrics: false })).toBe(false)
    expect(allowed({ edge, collapsedCards: ['media'] })).toBe(false)
    expect(allowed({ edge, hiddenCards: ['media'] })).toBe(false)
    expect(allowed({ edge, panelLyrics: false })).toBe(true)
    expect(allowed({ edge, collapsedCards: ['audio'], hiddenCards: ['audio'] })).toBe(true)
  })

  it.each(['top', 'bottom'] as const)('em %s, as opções da lateral não valem', edge => {
    expect(allowed({ edge, sidebarLyrics: false, collapsedCards: ['media'], hiddenCards: ['media'] })).toBe(true)
    expect(allowed({ edge, panelLyrics: false })).toBe(false)
  })
})
