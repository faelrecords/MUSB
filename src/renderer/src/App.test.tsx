import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { vi } from 'vitest'
import { createDefaultState } from '../../shared/defaults'
import { texts } from '../../shared/i18n'
import { builtInPalettes, palette, THEME_TOO_BIG } from '../../shared/themes'
import type { AppSnapshot, AudioSession, AudioSnapshot, BarDragView, DisplayOption, MediaSnapshot, Settings, SidehumApi } from '../../shared/types'
import { App } from './App'

const twoDisplays: DisplayOption[] = [
  { id: 'primary', number: 1, label: 'Monitor 1', primary: true, width: 1920, height: 1080 },
  { id: 'secondary', number: 2, label: 'Monitor 2', primary: false, width: 2560, height: 1440 }
]
/** Someone who already uses the app, with the options that a file from 1.0 gets. */
function fixture(): AppSnapshot {
  const state = createDefaultState()
  Object.assign(state.settings, { welcomeDone: true, sidebarLyrics: false })
  return { ...state, appVersion: '0.18.0', displays: [twoDisplays[0]!], nativeAvailable: true, hotkeyRegistered: false, newVersion: null, systemLanguage: 'pt', region: 'pt-BR' }
}
function mockApi(initial = fixture()): SidehumApi & { emitMedia(snapshot: MediaSnapshot): void; emitAudio(snapshot: AudioSnapshot): void; emitSettings(patch: Partial<Settings>): void; emitDrag(drag: BarDragView | null): void } {
  let state = initial
  let stateListener: (state: AppSnapshot) => void = () => undefined
  let dragListener: (drag: BarDragView | null) => void = () => undefined
  let mediaListener: (snapshot: MediaSnapshot) => void = () => undefined
  let audioListener: (snapshot: AudioSnapshot) => void = () => undefined
  const api: SidehumApi = {
    getState: vi.fn(async () => state),
    updateSettings: vi.fn(async patch => state = { ...state, settings: { ...state.settings, ...patch } }),
    hideSidebar: vi.fn(), dragBar: vi.fn().mockResolvedValue(undefined), openSettings: vi.fn(), pauseHotkey: vi.fn().mockResolvedValue(undefined), quit: vi.fn(), openDownload: vi.fn().mockResolvedValue(undefined),
    mediaControl: vi.fn().mockResolvedValue(true), mediaSeek: vi.fn(),
    getLyrics: vi.fn().mockResolvedValue({ status: 'missing', lines: [] }),
    setAudioVolume: vi.fn().mockResolvedValue(true), setAudioMuted: vi.fn().mockResolvedValue(true),
    getPeripheralBatteries: vi.fn(async () => ({ available: true, updatedAt: Date.now(), devices: [] })),
    importTheme: vi.fn(async () => state), openThemeEditor: vi.fn().mockResolvedValue({ ok: true }),
    onBarDrag: vi.fn((callback) => { dragListener = callback; return () => undefined }),
    onState: vi.fn((callback) => { stateListener = callback; return () => undefined }), onMedia: vi.fn((callback) => { mediaListener = callback; return () => undefined }), onAudio: vi.fn((callback) => { audioListener = callback; return () => undefined }), onPeripheralBatteries: vi.fn().mockReturnValue(() => undefined)
  }
  window.sidehum = api
  return Object.assign(api, { emitMedia: (snapshot: MediaSnapshot) => mediaListener(snapshot), emitAudio: (snapshot: AudioSnapshot) => audioListener(snapshot), emitDrag: (drag: BarDragView | null) => dragListener(drag),
    // A change made in the settings window or in the tray menu.
    emitSettings: (patch: Partial<Settings>) => stateListener(state = { ...state, settings: { ...state.settings, ...patch } }) })
}
/** A sound source, as the Windows helper describes it. */
const sound = (id: string, processName: string, more: Partial<AudioSession> = {}): AudioSession => ({ id, name: processName, processName, processId: 1, volume: 50, muted: false, active: false, iconDataUrl: null, ...more })
const mixerNames = () => [...document.querySelectorAll('.audio-app strong')].map(item => item.textContent)
function spotifyMedia(status: 'playing' | 'paused' = 'playing'): MediaSnapshot {
  return { available: true, currentSessionId: 'spotify-session', sessions: [{
    id: 'spotify-session', source: 'spotify.exe', title: 'Música no Spotify', artist: 'Artista', albumTitle: '', artworkDataUrl: null,
    playbackStatus: status, positionSeconds: 30, durationSeconds: 180, lastUpdatedAt: Date.now(), shuffle: false, repeat: 'none',
    capabilities: { previous: false, toggle: true, next: false, seek: true, shuffle: true, repeat: true }
  }] }
}
// jsdom has no canvas. The drawing has its own tests.
beforeEach(() => { vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(null) })
afterEach(() => { cleanup(); localStorage.clear(); window.location.hash = '' })

/** Opens the page as the settings window does, in the given section. */
async function openSettings(section: string, state = fixture()) {
  window.location.hash = '#settings'
  const api = mockApi(state)
  render(<App />)
  fireEvent.click(await screen.findByRole('tab', { name: section }))
  return api
}

describe('Sidehum', () => {
  it('mostra só música e mixer; a engrenagem abre a janela de configurações', async () => {
    const api = mockApi()
    render(<App />)
    const gear = await screen.findByLabelText('Abrir configurações')
    expect([...document.querySelectorAll('.card-slot > .card')].map(card => card.id)).toEqual(['media', 'audio'])
    for (const removed of ['Calendário', 'Mercadinho', 'Atalhos rápidos', 'Playlists']) expect(screen.queryByText(removed)).not.toBeInTheDocument()
    fireEvent.click(gear)
    expect(api.openSettings).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })

  it('não mostra os cards e as baterias que a pessoa escondeu', async () => {
    const state = fixture()
    Object.assign(state.settings, { hiddenCards: ['audio'], showBatteries: false })
    const api = mockApi(state)
    vi.mocked(api.getPeripheralBatteries).mockResolvedValue({ available: true, updatedAt: Date.now(), devices: [{ id: 'mouse', name: 'Mouse', kind: 'mouse', batteryLevel: 80 }] } as never)
    render(<App />)
    await screen.findByText('Agora tocando')
    expect([...document.querySelectorAll('.card-slot > .card')].map(card => card.id)).toEqual(['media'])
    await act(async () => undefined)
    expect(document.querySelector('.app-footer')).toBeNull()
  })

  it('com todos os cards escondidos, a lateral diz onde trazê-los de volta', async () => {
    const state = fixture()
    state.settings.hiddenCards = ['media', 'audio']
    const api = mockApi(state)
    render(<App />)
    expect(await screen.findByText('Nenhum card na lateral')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Abrir configurações'))
    expect(api.openSettings).toHaveBeenCalledTimes(1)
  })

  it('controla o volume de cada app, oculta um deles e diz onde trazê-lo de volta', async () => {
    const api = mockApi()
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    act(() => api.emitAudio({ available: true, sessions: [sound('chrome-audio', 'chrome', { name: 'Google Chrome', volume: 64, active: true, iconDataUrl: 'data:image/png;base64,AA==' })] }))
    const slider = await screen.findByLabelText('Volume de Google Chrome')
    expect(slider).toHaveAttribute('type', 'range')
    fireEvent.change(slider, { target: { value: '31' } })
    expect(api.setAudioVolume).toHaveBeenCalledWith('chrome-audio', 31)
    // The number follows the drag, before Windows answers.
    expect(document.querySelector('.audio-app output')).toHaveTextContent('31%')
    fireEvent.click(screen.getByLabelText('Silenciar Google Chrome'))
    expect(api.setAudioMuted).toHaveBeenCalledWith('chrome-audio', true)
    fireEvent.click(screen.getByLabelText('Ocultar Google Chrome do mixer'))
    await waitFor(() => expect(screen.queryByLabelText('Volume de Google Chrome')).not.toBeInTheDocument())
    expect(api.updateSettings).toHaveBeenCalledWith({ hiddenAudioApps: [{ id: 'chrome', name: 'Google Chrome' }] })
    expect(screen.getByText('Google Chrome saiu do mixer. Para trazer de volta, abra Configurações → Conteúdo.')).toBeInTheDocument()
    expect(screen.getByText('Os apps com som estão ocultos. Veja em Configurações → Conteúdo.')).toBeInTheDocument()
    // Brought back in the settings window.
    act(() => api.emitSettings({ hiddenAudioApps: [] }))
    expect(screen.getByLabelText('Volume de Google Chrome')).toBeInTheDocument()
  })

  it('um app com várias fontes de som é uma linha só, que muda, silencia e oculta todas', async () => {
    const api = mockApi()
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    const chrome = (id: string, more: Partial<AudioSession>) => sound(id, 'chrome', { name: 'Google Chrome', ...more })
    act(() => api.emitAudio({ available: true, sessions: [chrome('a', { volume: 100 }), chrome('b', { volume: 60, active: true }), sound('c', 'Discord', { active: true })] }))
    expect(mixerNames()).toEqual(['Google Chrome', 'Discord'])
    const slider = screen.getByLabelText('Volume de Google Chrome')
    expect(slider).toHaveValue('100')
    fireEvent.change(slider, { target: { value: '20' } })
    expect(vi.mocked(api.setAudioVolume).mock.calls).toEqual([['a', 20], ['b', 20]])
    fireEvent.click(screen.getByLabelText('Silenciar Google Chrome'))
    expect(vi.mocked(api.setAudioMuted).mock.calls).toEqual([['a', true], ['b', true]])
    fireEvent.click(screen.getByLabelText('Ocultar Google Chrome do mixer'))
    await waitFor(() => expect(mixerNames()).toEqual(['Discord']))
    expect(api.updateSettings).toHaveBeenCalledWith({ hiddenAudioApps: [{ id: 'chrome', name: 'Google Chrome' }] })
  })

  it('mostra o Spotify e quem está tocando; o resto fica em Mostrar mais', async () => {
    const state = fixture()
    state.settings.hiddenAudioApps = [{ id: 'jogo', name: 'Jogo' }]
    const api = mockApi(state)
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    act(() => api.emitAudio({ available: true, sessions: [sound('a', 'Agenda'), sound('b', 'chrome', { active: true }), sound('c', 'Jogo', { active: true }), sound('d', 'Spotify'), sound('e', 'Steam')] }))
    expect(mixerNames()).toEqual(['chrome', 'Spotify'])
    const more = screen.getByRole('button', { name: 'Mostrar mais (2)' })
    expect(more).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(more)
    expect(mixerNames()).toEqual(['chrome', 'Spotify', 'Agenda', 'Steam'])
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar menos' }))
    expect(mixerNames()).toEqual(['chrome', 'Spotify'])
  })

  it('sem ninguém tocando, o mixer diz isso e ainda leva aos outros apps', async () => {
    const api = mockApi()
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    act(() => api.emitAudio({ available: true, sessions: [sound('a', 'Steam')] }))
    expect(screen.getByText('Nenhum app tocando agora.')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar mais (1)' }))
    expect(mixerNames()).toEqual(['Steam'])
    act(() => api.emitSettings({ hiddenAudioApps: [{ id: 'steam', name: 'Steam' }] }))
    expect(screen.getByText(/^Os apps com som estão ocultos/)).toBeInTheDocument()
    expect(screen.queryByText(/^Mostrar m/)).not.toBeInTheDocument()
  })

  it('quem parou de tocar continua no mixer por cinco minutos, mesmo que a barra mude de lugar', async () => {
    vi.useFakeTimers({ now: new Date('2026-09-01T10:00:00') })
    try {
      const api = mockApi()
      render(<App />)
      await act(async () => undefined)
      const emit = (active: boolean) => act(() => api.emitAudio({ available: true, sessions: [sound('a', 'chrome', { active })] }))
      const wait = (minutes: number) => act(() => vi.advanceTimersByTime(minutes * 60_000))
      emit(true)
      // Windows says nothing while the sound goes on.
      wait(20)
      expect(mixerNames()).toEqual(['chrome'])
      emit(false)
      wait(2)
      act(() => api.emitSettings({ edge: 'top' }))
      expect(document.querySelector('#audio')).toBeNull()
      act(() => api.emitSettings({ edge: 'left' }))
      wait(2)
      expect(mixerNames()).toEqual(['chrome'])
      wait(2)
      expect(mixerNames()).toEqual([])
      expect(screen.getByRole('button', { name: 'Mostrar mais (1)' })).toBeInTheDocument()
      emit(true)
      expect(mixerNames()).toEqual(['chrome'])
    } finally { vi.useRealTimers() }
  })

  describe('letra na lateral', () => {
    beforeEach(() => { vi.useFakeTimers() })
    afterEach(() => { vi.useRealTimers() })
    // Longer than the wait before each search and than the time to try again.
    const wait = () => act(() => vi.advanceTimersByTimeAsync(40_000))
    const open = async (settings: Partial<Settings>) => {
      const state = fixture()
      Object.assign(state.settings, settings)
      const api = mockApi(state)
      vi.mocked(api.getLyrics).mockResolvedValue({ status: 'synced', lines: [{ at: 10, text: 'linha passada' }, { at: 25, text: 'linha atual' }] })
      render(<App />)
      await act(async () => undefined)
      act(() => api.emitMedia(spotifyMedia('paused')))
      await wait()
      return api
    }

    it.each([
      ['desligada', { sidebarLyrics: false }],
      ['com o card recolhido', { sidebarLyrics: true, collapsedCards: ['media'] }],
      ['com o card escondido', { sidebarLyrics: true, hiddenCards: ['media'] }],
      ['antes de fechar as boas-vindas', { sidebarLyrics: true, welcomeDone: false }],
      ['em cima, antes de fechar as boas-vindas', { edge: 'top', welcomeDone: false }],
      ['em cima, desligada', { edge: 'top', panelLyrics: false }],
      ['embaixo, desligada e antes de fechar as boas-vindas', { edge: 'bottom', panelLyrics: false, welcomeDone: false }]
    ] as [string, Partial<Settings>][])('%s, não envia nada; liberada, busca uma vez', async (_, settings) => {
      const api = await open(settings)
      expect(api.getLyrics).not.toHaveBeenCalled()
      expect(screen.queryByText('Buscando a letra…')).not.toBeInTheDocument()
      act(() => api.emitSettings({ panelLyrics: true, sidebarLyrics: true, collapsedCards: [], hiddenCards: [], welcomeDone: true }))
      await wait()
      expect(api.getLyrics).toHaveBeenCalledTimes(1)
      expect(screen.getByText('linha atual')).toHaveAttribute('aria-current', 'true')
    })

    it('fica no card da música, e recolher o card a tira da tela', async () => {
      const api = await open({ sidebarLyrics: true })
      expect(document.querySelector('#media .lyrics-panel')).toBeInTheDocument()
      await act(async () => { fireEvent.click(screen.getAllByLabelText('Recolher card')[0]!) })
      expect(document.querySelector('.lyrics-panel')).toBeNull()
      const next = spotifyMedia('paused')
      next.sessions[0]!.title = 'Outra música'
      act(() => api.emitMedia(next))
      await wait()
      expect(api.getLyrics).toHaveBeenCalledTimes(1)
    })

    it('um clique troca a letra pelas cenas, como no painel', async () => {
      const api = await open({ sidebarLyrics: true })
      await act(async () => { fireEvent.click(screen.getByLabelText('Mostrar cena lo-fi')) })
      expect(api.updateSettings).toHaveBeenLastCalledWith({ panelView: 'scenes' })
      await wait()
      expect(screen.getByRole('img', { name: /Cena lo-fi/ })).toBeInTheDocument()
    })

    it('em cima e desligada, mostra só as cenas, sem nada para trocar, e não fala em letra', async () => {
      const api = await open({ edge: 'top', panelLyrics: false })
      expect(screen.getByRole('img', { name: 'Cena lo-fi em pixel art.' })).toBeInTheDocument()
      const panel = document.querySelector('.lyrics-panel')!
      expect(panel).toHaveAccessibleName('Cenas')
      expect(panel.querySelector('button')).toBeNull()
      fireEvent.click(panel)
      expect(api.updateSettings).not.toHaveBeenCalled()
      act(() => api.emitMedia({ available: false, currentSessionId: null, sessions: [] }))
      expect(screen.getByText('Uma cena lo-fi aparece aqui quando uma música tocar.')).toBeInTheDocument()
      // A song that has just started has no scene yet.
      const next = spotifyMedia()
      next.sessions[0]!.title = 'Outra música'
      act(() => api.emitMedia(next))
      expect(panel).not.toHaveTextContent(/\S/)
      await wait()
      expect(api.getLyrics).not.toHaveBeenCalled()
    })

    it('em cima, o mixer abre no lugar da letra: nada é buscado enquanto isso, e a letra volta na hora', async () => {
      const api = await open({ edge: 'top' })
      const button = screen.getByRole('button', { name: 'Volume de cada app' })
      // Also without the sound of Spotify, whose volume is in the same line.
      expect(screen.queryByLabelText('Volume do Spotify')).not.toBeInTheDocument()
      expect(button).toHaveAttribute('aria-pressed', 'false')
      act(() => api.emitAudio({ available: true, sessions: [sound('a', 'chrome', { active: true }), sound('b', 'Discord')] }))
      fireEvent.click(button)
      expect(button).toHaveAttribute('aria-pressed', 'true')
      expect(screen.getByRole('region', { name: 'Mixer de volume' })).toBeInTheDocument()
      expect(document.querySelector('.lyrics-panel')).toBeNull()
      expect(mixerNames()).toEqual(['chrome'])
      fireEvent.click(screen.getByRole('button', { name: 'Mostrar mais (1)' }))
      expect(mixerNames()).toEqual(['chrome', 'Discord'])
      await act(async () => { fireEvent.click(screen.getByLabelText('Ocultar Discord do mixer')) })
      expect(api.updateSettings).toHaveBeenLastCalledWith({ hiddenAudioApps: [{ id: 'discord', name: 'Discord' }] })
      expect(mixerNames()).toEqual(['chrome'])
      fireEvent.click(button)
      expect(screen.getByText('linha atual')).toBeInTheDocument()
      expect(screen.queryByRole('region', { name: 'Mixer de volume' })).not.toBeInTheDocument()
      fireEvent.click(button)
      const next = spotifyMedia('paused')
      next.sessions[0]!.title = 'Outra música'
      act(() => api.emitMedia(next))
      await wait()
      expect(api.getLyrics).toHaveBeenCalledTimes(1)
      fireEvent.click(button)
      await wait()
      expect(api.getLyrics).toHaveBeenCalledTimes(2)
    })

    it('sem música, a lateral não mostra o espaço da letra', async () => {
      const api = await open({ sidebarLyrics: true })
      act(() => api.emitMedia({ available: false, currentSessionId: null, sessions: [] }))
      expect(screen.getByText('Spotify não está tocando')).toBeInTheDocument()
      expect(document.querySelector('.lyrics-panel')).toBeNull()
    })
  })

  it.each(['left', 'top'] as const)('com a barra em %s, a engrenagem avisa quando há versão nova', async edge => {
    const state = fixture()
    Object.assign(state, { newVersion: '1.2.0' })
    state.settings.edge = edge
    const api = mockApi(state)
    render(<App />)
    const gear = await screen.findByLabelText('Abrir configurações. Versão 1.2.0 disponível')
    expect(gear.querySelector('.news-dot')).toBeInTheDocument()
    fireEvent.click(gear)
    expect(api.openSettings).toHaveBeenCalledTimes(1)
  })

  it.each(['top', 'bottom'] as const)('%s: mostra o painel com a letra acompanhando a música', async edge => {
    const state = fixture()
    state.settings.edge = edge
    const api = mockApi(state)
    vi.mocked(api.getLyrics).mockResolvedValue({ status: 'synced', lines: [{ at: 10, text: 'linha passada' }, { at: 25, text: 'linha atual' }, { at: 60, text: 'linha seguinte' }] })
    render(<App />)
    expect(await screen.findByText('A letra aparece aqui quando uma música tocar.')).toBeInTheDocument()
    expect(screen.getByLabelText('Reproduzir')).toBeDisabled()
    act(() => api.emitMedia(spotifyMedia('paused')))
    expect(screen.getByText('Música no Spotify')).toBeInTheDocument()
    expect(screen.getByText('Buscando a letra…')).toBeInTheDocument()
    expect(await screen.findByText('linha atual', {}, { timeout: 3000 })).toHaveAttribute('aria-current', 'true')
    expect(api.getLyrics).toHaveBeenCalledTimes(1)
    expect(api.getLyrics).toHaveBeenCalledWith({ title: 'Música no Spotify', artist: 'Artista', album: '', durationSeconds: 180 })
    const seeked = spotifyMedia('paused')
    seeked.sessions[0]!.positionSeconds = 70
    act(() => api.emitMedia(seeked))
    expect(screen.getByText('linha seguinte')).toHaveAttribute('aria-current', 'true')
    expect(screen.getByText('linha atual')).toHaveClass('past')
    fireEvent.click(screen.getByLabelText('Reproduzir'))
    expect(api.mediaControl).toHaveBeenCalledWith('spotify-session', 'toggle')
    expect(document.querySelector('.horizontal-bar')).toHaveClass(`edge-${edge}`)
  })

  it('pinta o fundo da letra com a cor da capa e volta ao padrão quando não há capa', async () => {
    const images: { src: string; onload: (() => void) | null; onerror: (() => void) | null }[] = []
    const pixels: Record<string, number[]> = { azul: [20, 60, 160, 255], verde: [20, 140, 60, 255] }
    let drawn = ''
    vi.stubGlobal('Image', class { src = ''; onload = null; onerror = null; constructor() { images.push(this) } })
    const context = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: (image: { src: string }) => { drawn = image.src }, getImageData: () => ({ data: new Uint8ClampedArray(pixels[drawn]!) }) } as never)
    try {
      const state = fixture()
      state.settings.edge = 'top'
      const api = mockApi(state)
      render(<App />)
      await screen.findByText('A letra aparece aqui quando uma música tocar.')
      const panel = screen.getByLabelText('Letra da música')
      const cover = (artworkDataUrl: string | null) => { const media = spotifyMedia('paused'); media.sessions[0]!.artworkDataUrl = artworkDataUrl; act(() => api.emitMedia(media)) }
      expect(panel.style.backgroundColor).toBe('')
      vi.useFakeTimers()
      cover('azul')
      cover('verde')
      // The first cover finishes loading after the song has already changed.
      act(() => { images[0]!.onload?.() })
      expect(panel.style.backgroundColor).toBe('')
      act(() => { images[1]!.onload?.() })
      const green = panel.style.backgroundColor
      expect(green).toMatch(/^rgb/)
      cover('verde')
      expect(images).toHaveLength(2)
      cover(null)
      act(() => { vi.advanceTimersByTime(2000) })
      expect(panel.style.backgroundColor).toBe(green)
      act(() => { vi.advanceTimersByTime(1000) })
      expect(panel.style.backgroundColor).toBe('')
      cover('quebrada')
      act(() => { images[2]!.onerror?.() })
      expect(panel.style.backgroundColor).toBe('')
    } finally {
      vi.useRealTimers()
      context.mockRestore()
      vi.unstubAllGlobals()
    }
  })

  it('troca de linha na hora certa e ignora a letra de uma música que já passou', async () => {
    const state = fixture()
    state.settings.edge = 'top'
    const api = mockApi(state)
    render(<App />)
    await screen.findByText('A letra aparece aqui quando uma música tocar.')
    vi.useFakeTimers()
    try {
      let answerFirst: (value: Awaited<ReturnType<SidehumApi['getLyrics']>>) => void = () => undefined
      vi.mocked(api.getLyrics).mockImplementation(track => track.title === 'Segunda'
        ? Promise.resolve({ status: 'synced', lines: [{ at: 30, text: 'começo' }, { at: 35, text: 'depois' }] })
        : new Promise(resolve => { answerFirst = resolve }))
      act(() => api.emitMedia(spotifyMedia()))
      await act(() => vi.advanceTimersByTimeAsync(1000))
      const second = spotifyMedia()
      second.sessions[0]!.title = 'Segunda'
      act(() => api.emitMedia(second))
      await act(() => vi.advanceTimersByTimeAsync(1000))
      expect(screen.getByText('começo')).toHaveAttribute('aria-current', 'true')
      await act(async () => answerFirst({ status: 'synced', lines: [{ at: 0, text: 'letra atrasada' }] }))
      expect(screen.queryByText('letra atrasada')).not.toBeInTheDocument()
      await act(() => vi.advanceTimersByTimeAsync(3500))
      expect(screen.getByText('começo')).toHaveAttribute('aria-current', 'true')
      await act(() => vi.advanceTimersByTimeAsync(600))
      expect(screen.getByText('depois')).toHaveAttribute('aria-current', 'true')
    } finally {
      vi.useRealTimers()
    }
  })

  it.each([['instrumental', 'Música instrumental.'], ['missing', 'Não encontrei a letra desta música.']] as const)('mostra uma cena quando a letra é %s, sem nada para trocar no clique', async (status, reason) => {
    const state = fixture()
    state.settings.edge = 'top'
    const api = mockApi(state)
    vi.mocked(api.getLyrics).mockResolvedValue({ status, lines: [] })
    render(<App />)
    await screen.findByText('A letra aparece aqui quando uma música tocar.')
    act(() => api.emitMedia(spotifyMedia()))
    expect(screen.getByText('Buscando a letra…')).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: `${reason} Cena lo-fi em pixel art.` }, { timeout: 3000 })).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Letra da música'))
    expect(api.updateSettings).not.toHaveBeenCalled()
    expect(screen.queryByLabelText('Mostrar a letra')).not.toBeInTheDocument()
  })

  it('sem conexão, avisa em vez de mostrar a cena sozinho', async () => {
    const state = fixture()
    state.settings.edge = 'top'
    const api = mockApi(state)
    vi.mocked(api.getLyrics).mockResolvedValue({ status: 'error', lines: [] })
    render(<App />)
    await screen.findByText('A letra aparece aqui quando uma música tocar.')
    act(() => api.emitMedia(spotifyMedia()))
    expect(await screen.findByText('Sem conexão com o serviço de letras.', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: /pixel art/ })).not.toBeInTheDocument()
  })

  it('clicar na letra troca pela cena, vale para a próxima música e clicar de novo traz a letra', async () => {
    const state = fixture()
    state.settings.edge = 'top'
    const api = mockApi(state)
    vi.mocked(api.getLyrics).mockResolvedValue({ status: 'synced', lines: [{ at: 10, text: 'linha atual' }] })
    render(<App />)
    await screen.findByText('A letra aparece aqui quando uma música tocar.')
    act(() => api.emitMedia(spotifyMedia('paused')))
    fireEvent.click(await screen.findByText('linha atual', {}, { timeout: 3000 }))
    const scene = await screen.findByRole('img', { name: 'Letra escondida. Cena lo-fi em pixel art.' })
    expect(api.updateSettings).toHaveBeenLastCalledWith({ panelView: 'scenes' })
    expect(screen.queryByText('linha atual')).not.toBeInTheDocument()
    const next = spotifyMedia('paused')
    next.sessions[0]!.title = 'Outra música'
    act(() => api.emitMedia(next))
    // The scene stays while the next one is prepared, without going back to the messages.
    expect(screen.getByRole('img', { name: /pixel art/ })).toBe(scene)
    await waitFor(() => expect(JSON.parse(localStorage.getItem('sidehum:scenes')!)).toHaveLength(2), { timeout: 3000 })
    expect(screen.getByRole('img', { name: /pixel art/ })).toBe(scene)
    // The button is there for the keyboard: one press, one change.
    vi.mocked(api.updateSettings).mockClear()
    fireEvent.click(screen.getByRole('button', { name: 'Mostrar a letra' }))
    expect(await screen.findByText('linha atual', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(api.updateSettings).toHaveBeenCalledTimes(1)
    expect(api.updateSettings).toHaveBeenCalledWith({ panelView: 'lyrics' })
    expect(screen.queryByRole('img', { name: /pixel art/ })).not.toBeInTheDocument()
  })

  it('não busca letras na lateral', async () => {
    const api = mockApi()
    render(<App />)
    await screen.findByText('Agora tocando')
    act(() => api.emitMedia(spotifyMedia()))
    await new Promise(resolve => setTimeout(resolve, 1100))
    expect(api.getLyrics).not.toHaveBeenCalled()
  })

  it('no painel ficam só baterias, cadeado, configurações e ocultar; mudar de lugar não busca a letra de novo', async () => {
    const state = fixture()
    state.settings.edge = 'top'
    state.displays = twoDisplays
    const api = mockApi(state)
    vi.mocked(api.getLyrics).mockResolvedValue({ status: 'synced', lines: [{ at: 10, text: 'linha atual' }] })
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    expect([...document.querySelectorAll('.panel-side button')].map(button => button.getAttribute('aria-label'))).toEqual(['Fixar a barra', 'Abrir configurações', 'Ocultar Sidehum'])
    act(() => api.emitMedia(spotifyMedia('paused')))
    await screen.findByText('linha atual', {}, { timeout: 3000 })
    act(() => api.emitSettings({ edge: 'bottom', displayId: 'secondary' }))
    expect(document.querySelector('.horizontal-bar')).toHaveClass('edge-bottom')
    expect(screen.getByText('linha atual')).toBeInTheDocument()
    expect(api.getLyrics).toHaveBeenCalledTimes(1)
    act(() => api.emitSettings({ edge: 'right' }))
    expect(await screen.findByText('Agora tocando')).toBeInTheDocument()
  })

  it.each(['left', 'top'] as const)('com a barra em %s, aleatório e repetir seguem o que o Spotify diz e avisam quando ele recusa', async edge => {
    const state = fixture()
    state.settings.edge = edge
    const api = mockApi(state)
    const say = (more: Partial<MediaSnapshot['sessions'][number]>) => act(() => {
      const media = spotifyMedia()
      Object.assign(media.sessions[0]!, more)
      api.emitMedia(media)
    })
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    if (edge === 'top') expect(screen.getByRole('button', { name: 'Ordem aleatória' })).toBeDisabled()
    say({})
    const shuffle = screen.getByRole('button', { name: 'Ordem aleatória' }), repeat = screen.getByRole('button', { name: 'Repetir: desligado' })
    for (const button of [shuffle, repeat]) expect(button).toHaveAttribute('aria-pressed', 'false')
    fireEvent.click(shuffle)
    fireEvent.click(repeat)
    expect(vi.mocked(api.mediaControl).mock.calls).toEqual([['spotify-session', 'shuffle'], ['spotify-session', 'repeat']])
    await act(async () => undefined)
    expect(shuffle).toHaveAttribute('aria-pressed', 'false')
    say({ shuffle: true, repeat: 'list' })
    expect(shuffle).toHaveAttribute('aria-pressed', 'true')
    expect(repeat).toHaveAccessibleName('Repetir: tudo')
    expect(repeat).toHaveAttribute('aria-pressed', 'true')
    say({ repeat: 'track' })
    expect(repeat).toHaveAccessibleName('Repetir: esta música')
    expect(screen.queryByText('O Spotify não aceitou a mudança.')).not.toBeInTheDocument()
    vi.mocked(api.mediaControl).mockResolvedValue(false)
    fireEvent.click(repeat)
    expect(await screen.findByText('O Spotify não aceitou a mudança.')).toBeInTheDocument()
    say({ capabilities: { previous: true, toggle: true, next: true, seek: true, shuffle: false, repeat: false } })
    for (const button of [shuffle, repeat]) expect(button).toBeDisabled()
  })

  it('no painel, muda e silencia todas as fontes de som do Spotify, e só dele', async () => {
    const state = fixture()
    state.settings.edge = 'top'
    const api = mockApi(state)
    const source = (id: string, processName: string, volume: number, muted = false) => sound(id, processName, { volume, muted })
    const emit = (...sessions: AudioSession[]) => act(() => api.emitAudio({ available: true, sessions }))
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    emit(source('navegador', 'chrome', 20))
    expect(screen.queryByLabelText('Volume do Spotify')).not.toBeInTheDocument()
    // The space stays there, so that nothing jumps when Spotify opens.
    expect(document.querySelector('.song-volume')).toBeInTheDocument()
    emit(source('navegador', 'chrome', 20), source('a', 'Spotify', 40), source('b', 'Spotify', 60))
    const slider = screen.getByLabelText('Volume do Spotify')
    expect(slider).toHaveValue('60')
    fireEvent.change(slider, { target: { value: '35' } })
    expect(vi.mocked(api.setAudioVolume).mock.calls).toEqual([['a', 35], ['b', 35]])
    fireEvent.click(screen.getByLabelText('Silenciar o Spotify'))
    expect(vi.mocked(api.setAudioMuted).mock.calls).toEqual([['a', true], ['b', true]])
    emit(source('a', 'Spotify', 35, true), source('b', 'Spotify', 35, true))
    fireEvent.click(screen.getByLabelText('Ativar o som do Spotify'))
    expect(vi.mocked(api.setAudioMuted).mock.calls.slice(2)).toEqual([['a', false], ['b', false]])
  })

  it.each(['left', 'top'] as const)('com a barra em %s, o disco gira enquanto toca e para no lugar ao pausar', async edge => {
    const state = fixture()
    state.settings.edge = edge
    const api = mockApi(state)
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    const disc = () => document.querySelector('.album-cover')!
    expect(document.querySelector('.album-cover.playing')).toBeNull()
    const playing = spotifyMedia()
    playing.sessions[0]!.artworkDataUrl = 'data:image/png;base64,AA=='
    act(() => api.emitMedia(playing))
    expect(disc()).toHaveClass('playing')
    const picture = disc().querySelector('span')!
    expect(picture.style.backgroundImage).toContain('data:image/png;base64,AA==')
    act(() => api.emitMedia({ ...playing, sessions: [{ ...playing.sessions[0]!, playbackStatus: 'paused' }] }))
    expect(disc()).not.toHaveClass('playing')
    // The same element: a new one would start the turn again.
    expect(disc().querySelector('span')).toBe(picture)
  })

  it('no painel também dá para abrir as configurações e ocultar a Sidehum', async () => {
    const state = fixture()
    state.settings.edge = 'bottom'
    const api = mockApi(state)
    render(<App />)
    fireEvent.click(await screen.findByLabelText('Abrir configurações'))
    expect(api.openSettings).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByLabelText('Ocultar Sidehum'))
    expect(api.hideSidebar).toHaveBeenCalledTimes(1)
  })

  it('segue o claro e o escuro do Windows, até a pessoa escolher um', async () => {
    let dark = false
    const listeners = new Set<() => void>()
    const changed = () => listeners.forEach(listener => listener())
    vi.stubGlobal('matchMedia', (query: string) => ({ get matches() { return query.includes('dark') && dark }, addEventListener: (_: string, callback: () => void) => listeners.add(callback), removeEventListener: (_: string, callback: () => void) => listeners.delete(callback) }))
    const background = () => document.documentElement.style.getPropertyValue('--bg')
    try {
      const api = await openSettings('Aparência')
      expect(background()).toBe(builtInPalettes.light.background)
      act(() => { dark = true; changed() })
      expect(background()).toBe(builtInPalettes.dark.background)
      expect(screen.getByRole('button', { name: 'Sistema' })).toHaveAttribute('aria-pressed', 'true')
      fireEvent.click(screen.getByRole('button', { name: 'Claro' }))
      await waitFor(() => expect(background()).toBe(builtInPalettes.light.background))
      expect(api.updateSettings).toHaveBeenLastCalledWith({ themePreset: 'midnight', appearance: 'light' })
    } finally { vi.unstubAllGlobals() }
  })

  it('a cor escolhida vale no claro e no escuro, e a barra toda usa a mesma', async () => {
    const accent = () => document.documentElement.style.getPropertyValue('--accent')
    const state = fixture()
    state.settings.appearance = 'light'
    const api = await openSettings('Aparência', state)
    const colors = within(screen.getByRole('group', { name: 'Cor' }))
    expect(colors.getAllByRole('button').map(item => [item.textContent, item.getAttribute('aria-pressed')])).toEqual([['Verde', 'true'], ['Azul', 'false'], ['Laranja', 'false'], ['Roxo', 'false'], ['Rosa', 'false']])
    fireEvent.click(colors.getByRole('button', { name: 'Roxo' }))
    expect(api.updateSettings).toHaveBeenLastCalledWith({ themePreset: 'midnight', accentColor: 'purple' })
    await waitFor(() => expect(accent()).toBe(palette('light', 'purple').accent))
    expect(colors.getByRole('button', { name: 'Roxo' })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('button', { name: 'Escuro' }))
    await waitFor(() => expect(accent()).toBe(palette('dark', 'purple').accent))
    // The colours of the batteries say how much is left, so they stay.
    expect(document.documentElement.style.getPropertyValue('--battery-healthy')).toBe('#4be17a')
  })

  it('escolher uma cor sai do tema importado sem apagá-lo', async () => {
    const theme = { schema: 'sidehum-theme/v1' as const, name: 'Noite azul', colors: builtInPalettes.dark }
    const state = fixture()
    Object.assign(state.settings, { themePreset: 'custom', customTheme: theme, themeLibrary: [theme], accentColor: 'pink' })
    const api = await openSettings('Aparência', state)
    const colors = within(screen.getByRole('group', { name: 'Cor' }))
    for (const item of colors.getAllByRole('button')) expect(item).toHaveAttribute('aria-pressed', 'false')
    expect(screen.getByText('Escolher uma cor sai do tema importado, que continua na lista.')).toBeInTheDocument()
    fireEvent.click(colors.getByRole('button', { name: 'Rosa' }))
    await waitFor(() => expect(colors.getByRole('button', { name: 'Rosa' })).toHaveAttribute('aria-pressed', 'true'))
    expect((await api.getState()).settings).toMatchObject({ themePreset: 'midnight', customTheme: theme, themeLibrary: [theme] })
    expect(screen.getByRole('button', { name: 'Noite azul' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('avisa quando a troca de posição falha', async () => {
    const state = fixture()
    state.settings.edge = 'top'
    const api = await openSettings('Posição', state)
    vi.mocked(api.updateSettings).mockRejectedValue(new Error('SetWindowPos'))
    fireEvent.click(screen.getByRole('button', { name: 'Embaixo' }))
    expect(await screen.findByText('Não foi possível salvar a mudança.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Em cima' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('mostra somente o Spotify, ignorando as outras sessões', async () => {
    const api = mockApi()
    render(<App />)
    await screen.findByText('Spotify não está tocando')
    const [spotify] = spotifyMedia().sessions
    act(() => api.emitMedia({ available: true, currentSessionId: 'chrome', sessions: [{ ...spotify!, id: 'chrome', source: 'Google.Chrome', title: 'Não mostrar' }, spotify!] }))
    expect(screen.getByText('Música no Spotify')).toBeInTheDocument()
    expect(screen.queryByText('Não mostrar')).not.toBeInTheDocument()
  })

  describe('boas-vindas', () => {
    async function openWelcome(state = fixture()) {
      window.location.hash = '#welcome'
      const api = mockApi(state)
      render(<App />)
      await screen.findByRole('heading', { name: 'Boas-vindas à Sidehum' })
      return api
    }

    it('move a barra na hora, liga a abertura com o Windows e fecha no botão Começar', async () => {
      const close = vi.spyOn(window, 'close').mockImplementation(() => undefined)
      try {
        const api = await openWelcome()
        expect(screen.queryByText('Agora tocando')).not.toBeInTheDocument()
        expect(screen.getByRole('button', { name: 'Esquerda' })).toHaveAttribute('aria-pressed', 'true')
        fireEvent.click(screen.getByRole('button', { name: 'Em cima' }))
        await waitFor(() => expect(screen.getByRole('button', { name: 'Em cima' })).toHaveAttribute('aria-pressed', 'true'))
        expect(api.updateSettings).toHaveBeenLastCalledWith({ edge: 'top' })
        fireEvent.click(screen.getByRole('switch', { name: 'Abrir com o Windows' }))
        await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ startWithWindows: true }))
        expect(close).not.toHaveBeenCalled()
        fireEvent.click(screen.getByRole('button', { name: 'Começar' }))
        fireEvent.click(screen.getByRole('button', { name: 'Fechar boas-vindas' }))
        fireEvent.keyDown(document.body, { key: 'Escape' })
        expect(close).toHaveBeenCalledTimes(3)
      } finally { close.mockRestore() }
    })

    it('conta para onde vão os dados da música e onde achar a Sidehum depois de oculta', async () => {
      await openWelcome()
      expect(screen.getByText(/envia ao site LRCLIB o título, o artista, o álbum e a duração/)).toBeInTheDocument()
      expect(screen.getByText(/ícone da Sidehum perto do relógio/)).toBeInTheDocument()
    })

    it('um botão só liga e desliga a letra em todas as posições', async () => {
      const state = fixture()
      state.settings.sidebarLyrics = true
      const api = await openWelcome(state)
      const lyrics = screen.getByRole('switch', { name: 'Mostrar a letra' })
      expect(lyrics).toBeChecked()
      for (const show of [false, true]) {
        fireEvent.click(lyrics)
        await waitFor(() => show ? expect(lyrics).toBeChecked() : expect(lyrics).not.toBeChecked())
        expect(api.updateSettings).toHaveBeenLastCalledWith({ panelLyrics: show, sidebarLyrics: show })
      }
    })

    it('só pergunta o monitor quando há mais de um', async () => {
      await openWelcome()
      expect(screen.queryByText('Seguir o monitor principal')).not.toBeInTheDocument()
      cleanup()
      const state = fixture()
      state.displays = twoDisplays
      const api = await openWelcome(state)
      expect(screen.getByRole('switch', { name: 'Seguir o monitor principal' })).toBeChecked()
      fireEvent.click(screen.getByRole('button', { name: /Monitor 2/ }))
      await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ displayId: 'secondary' }))
    })
  })

  describe('janela de configurações', () => {
    const switchOf = (name: string) => screen.getByRole('switch', { name })

    it('mostra só as seções, que também mudam pelas setas, e fecha com Escape', async () => {
      const close = vi.spyOn(window, 'close').mockImplementation(() => undefined)
      try {
        await openSettings('Geral')
        expect(screen.getAllByRole('tab').map(tab => tab.textContent)).toEqual(['Geral', 'Posição', 'Conteúdo', 'Aparência', 'Sobre'])
        expect(screen.queryByText('Agora tocando')).not.toBeInTheDocument()
        fireEvent.keyDown(screen.getByRole('tab', { name: 'Geral' }), { key: 'ArrowUp' })
        expect(screen.getByRole('tab', { name: 'Sobre' })).toHaveFocus()
        expect(screen.getByRole('tabpanel', { name: 'Sobre' })).toHaveTextContent('Versão 0.18.0')
        expect(close).not.toHaveBeenCalled()
        fireEvent.keyDown(document.body, { key: 'Escape' })
        expect(close).toHaveBeenCalledTimes(1)
      } finally { close.mockRestore() }
    })

    it('grava o atalho pelas teclas, com o atalho atual desligado enquanto isso', async () => {
      const close = vi.spyOn(window, 'close').mockImplementation(() => undefined)
      try {
        const api = await openSettings('Geral')
        fireEvent.click(screen.getByRole('button', { name: 'Gravar' }))
        expect(api.pauseHotkey).toHaveBeenLastCalledWith(true)
        fireEvent.keyDown(document.body, { key: 'c', code: 'KeyC', ctrlKey: true })
        expect(screen.getByText('Use pelo menos duas destas: Ctrl, Alt e Shift.')).toBeInTheDocument()
        expect(api.updateSettings).not.toHaveBeenCalled()
        fireEvent.keyDown(document.body, { key: 'm', code: 'KeyM', ctrlKey: true, altKey: true })
        await waitFor(() => expect(api.updateSettings).toHaveBeenCalledWith({ globalHotkey: 'Ctrl+Alt+M' }))
        expect(api.pauseHotkey).toHaveBeenLastCalledWith(false)
        expect(await screen.findByLabelText('Atalho: Ctrl + Alt + M')).toBeInTheDocument()
        // The test state says that Windows refused it.
        expect(screen.getByText('Outro programa já usa este atalho. Grave outro.')).toBeInTheDocument()
        fireEvent.click(screen.getByRole('button', { name: 'Trocar' }))
        fireEvent.keyDown(document.body, { key: 'Escape', code: 'Escape' })
        expect(screen.getByRole('button', { name: 'Trocar' })).toBeInTheDocument()
        expect(close).not.toHaveBeenCalled()
        expect(api.pauseHotkey).toHaveBeenLastCalledWith(false)
        fireEvent.click(screen.getByRole('button', { name: 'Remover atalho' }))
        await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ globalHotkey: null }))
        expect(api.updateSettings).toHaveBeenCalledTimes(2)
      } finally { close.mockRestore() }
    })

    it('fechar no meio da gravação religa o atalho', async () => {
      const api = await openSettings('Geral')
      fireEvent.click(screen.getByRole('button', { name: 'Gravar' }))
      cleanup()
      expect(api.pauseHotkey).toHaveBeenLastCalledWith(false)
    })

    it('troca de posição sem sair da janela e volta a seguir o monitor principal', async () => {
      const state = fixture()
      state.displays = twoDisplays
      state.settings.displayId = 'secondary'
      const api = await openSettings('Posição', state)
      const pressed = (name: string | RegExp) => screen.getByRole('button', { name }).getAttribute('aria-pressed')
      fireEvent.click(screen.getByRole('button', { name: 'Embaixo' }))
      await waitFor(() => expect(pressed('Embaixo')).toBe('true'))
      expect(api.updateSettings).toHaveBeenLastCalledWith({ edge: 'bottom' })
      expect(pressed(/Monitor 2/)).toBe('true')
      expect(switchOf('Seguir o monitor principal')).not.toBeChecked()
      fireEvent.click(switchOf('Seguir o monitor principal'))
      await waitFor(() => expect(switchOf('Seguir o monitor principal')).toBeChecked())
      expect(api.updateSettings).toHaveBeenLastCalledWith({ displayId: null })
      expect(pressed(/Monitor 1/)).toBe('true')
      expect(pressed(/Monitor 2/)).toBe('false')
      // Turning it off keeps the bar where it is.
      fireEvent.click(switchOf('Seguir o monitor principal'))
      await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ displayId: 'primary' }))
    })

    it('com o monitor escolhido desligado, marca o principal, onde a barra está, e explica', async () => {
      const state = fixture()
      state.displays = twoDisplays
      state.settings.displayId = 'da-mesa'
      await openSettings('Posição', state)
      expect(screen.getByRole('button', { name: /Monitor 1/ })).toHaveAttribute('aria-pressed', 'true')
      expect(switchOf('Seguir o monitor principal')).not.toBeChecked()
      expect(screen.getByText(/O monitor escolhido está desligado/)).toBeInTheDocument()
    })

    it('esconde e mostra os cards; desliga as baterias; troca letra por cenas', async () => {
      const state = fixture()
      state.settings.hiddenAudioApps = [{ id: 'jogo', name: 'Jogo' }]
      const api = await openSettings('Conteúdo', state)
      fireEvent.click(switchOf('Mixer de volume'))
      await waitFor(() => expect(switchOf('Mixer de volume')).not.toBeChecked())
      expect(api.updateSettings).toHaveBeenLastCalledWith({ hiddenCards: ['audio'] })
      fireEvent.click(switchOf('Mixer de volume'))
      await waitFor(() => expect(switchOf('Mixer de volume')).toBeChecked())
      expect(api.updateSettings).toHaveBeenLastCalledWith({ hiddenCards: [] })
      fireEvent.click(switchOf('Baterias'))
      await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ showBatteries: false }))
      fireEvent.click(screen.getByRole('button', { name: 'Cenas' }))
      await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ panelView: 'scenes' }))
      fireEvent.click(screen.getByLabelText('Restaurar Jogo no mixer'))
      expect(await screen.findByText('Nenhum app oculto.')).toBeInTheDocument()
      expect(api.updateSettings).toHaveBeenLastCalledWith({ hiddenAudioApps: [] })
    })

    it('excluir o tema em uso volta para o tema da Sidehum; excluir outro não muda nada na tela', async () => {
      const theme = (name: string) => ({ schema: 'sidehum-theme/v1' as const, name, colors: builtInPalettes.dark }) as NonNullable<AppSnapshot['settings']['customTheme']>
      const state = fixture()
      Object.assign(state.settings, { themePreset: 'custom', customTheme: theme('Noite azul'), themeLibrary: [theme('Noite azul'), theme('Outro')] })
      const api = await openSettings('Aparência', state)
      for (const look of ['Sistema', 'Claro', 'Escuro']) expect(screen.getByRole('button', { name: look })).toHaveAttribute('aria-pressed', 'false')
      fireEvent.click(screen.getByLabelText('Excluir tema Outro'))
      await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ themeLibrary: [theme('Noite azul')] }))
      fireEvent.click(await screen.findByLabelText('Excluir tema Noite azul'))
      await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ themeLibrary: [], themePreset: 'midnight', customTheme: null }))
      expect(await screen.findByRole('button', { name: 'Sistema' })).toHaveAttribute('aria-pressed', 'true')
    })

    it('desliga a letra em cima e embaixo; sem letra em lugar nenhum, não há o que escolher no espaço dela', async () => {
      const api = await openSettings('Conteúdo')
      expect(switchOf('Letra em cima e embaixo')).toBeChecked()
      expect(screen.getByRole('button', { name: 'Cenas' })).toBeInTheDocument()
      fireEvent.click(switchOf('Letra em cima e embaixo'))
      await waitFor(() => expect(switchOf('Letra em cima e embaixo')).not.toBeChecked())
      expect(api.updateSettings).toHaveBeenLastCalledWith({ panelLyrics: false })
      expect(screen.queryByRole('button', { name: 'Cenas' })).not.toBeInTheDocument()
      fireEvent.click(switchOf('Letra na lateral'))
      expect(await screen.findByRole('button', { name: 'Cenas' })).toBeInTheDocument()
    })

    it('liga a letra na lateral dizendo antes o que é enviado', async () => {
      const api = await openSettings('Conteúdo')
      expect(switchOf('Letra na lateral')).not.toBeChecked()
      expect(screen.getByText(/envia ao site LRCLIB o título, o artista, o álbum e a duração/)).toBeInTheDocument()
      fireEvent.click(switchOf('Letra na lateral'))
      await waitFor(() => expect(switchOf('Letra na lateral')).toBeChecked())
      expect(api.updateSettings).toHaveBeenLastCalledWith({ sidebarLyrics: true })
    })

    it('desliga o aviso de versão nova', async () => {
      const api = await openSettings('Geral')
      expect(switchOf('Avisar quando houver versão nova')).toBeChecked()
      fireEvent.click(switchOf('Avisar quando houver versão nova'))
      await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ checkUpdates: false }))
    })

    it('com versão nova, Sobre fica marcada e leva à página de download', async () => {
      const state = fixture()
      state.newVersion = '1.2.0'
      const api = await openSettings('Sobre. Versão 1.2.0 disponível', state)
      vi.mocked(api.openDownload).mockRejectedValueOnce(new Error('sem navegador'))
      fireEvent.click(screen.getByText('Baixar'))
      expect(await screen.findByText('Não foi possível abrir o navegador.')).toBeInTheDocument()
      fireEvent.click(screen.getByText('Baixar'))
      expect(api.openDownload).toHaveBeenCalledTimes(2)
    })

    it('sem versão nova, Sobre só mostra a versão instalada', async () => {
      await openSettings('Sobre')
      expect(screen.getByText('Versão 0.18.0')).toBeInTheDocument()
      expect(screen.queryByText('Baixar')).not.toBeInTheDocument()
      expect(document.querySelector('.news-dot')).toBeNull()
    })

    it('para criar um tema, oferece só o editor e a importação, e diz por que um arquivo não serve', async () => {
      const api = await openSettings('Aparência')
      expect(screen.queryByText('Pasta de temas')).not.toBeInTheDocument()
      vi.mocked(api.openThemeEditor).mockResolvedValue({ ok: false, error: 'Sem navegador.' })
      fireEvent.click(screen.getByText('Abrir editor'))
      expect(await screen.findByText('Não foi possível abrir o editor de temas.')).toBeInTheDocument()
      fireEvent.click(screen.getByText('Importar'))
      expect(api.importTheme).toHaveBeenCalledTimes(1)
      // As Electron delivers what the main process throws.
      vi.mocked(api.importTheme).mockRejectedValue(new Error(`Error invoking remote method 'theme:import': Error: ${THEME_TOO_BIG}`))
      fireEvent.click(screen.getByText('Importar'))
      expect(await screen.findByText('O arquivo de tema é grande demais.')).toBeInTheDocument()
      vi.mocked(api.importTheme).mockRejectedValue(new Error("Error invoking remote method 'theme:import': ZodError: [...]"))
      fireEvent.click(screen.getByText('Importar'))
      expect(await screen.findByText('O arquivo selecionado não é um tema válido da Sidehum.')).toBeInTheDocument()
    })

    it('avisa quando a mudança não pôde ser salva', async () => {
      const api = await openSettings('Conteúdo')
      vi.mocked(api.updateSettings).mockRejectedValue(new Error('Disco cheio.'))
      fireEvent.click(switchOf('Baterias'))
      expect(await screen.findByText('Não foi possível salvar a mudança.')).toBeInTheDocument()
      expect(switchOf('Baterias')).toBeChecked()
    })

    it('troca o idioma na hora, sem recarregar a seção nem tirar o foco do botão', async () => {
      const api = await openSettings('Geral')
      const choice = screen.getByRole('button', { name: 'English' })
      choice.focus()
      fireEvent.click(choice)
      expect(await screen.findByRole('heading', { name: 'General' })).toBeInTheDocument()
      expect(api.updateSettings).toHaveBeenCalledWith({ language: 'en' })
      expect(choice).toBeInTheDocument()
      expect(choice).toHaveFocus()
      expect(choice).toHaveAttribute('aria-pressed', 'true')
      expect(document.documentElement.lang).toBe('en')
      fireEvent.click(screen.getByRole('button', { name: 'System' }))
      expect(await screen.findByRole('heading', { name: 'Geral' })).toBeInTheDocument()
      expect(document.documentElement.lang).toBe('pt-BR')
    })
  })


  describe('arrastar e mudar o tamanho', () => {
    // jsdom has no pointer events with a position.
    const pointer = (element: Element, type: string, x = 0, y = 0) => fireEvent(element, Object.assign(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, screenX: x, screenY: y }), { pointerId: 1 }))
    const steps = (api: SidehumApi) => vi.mocked(api.dragBar).mock.calls.map(([step, by]) => by === undefined ? step : `${step} ${by}`)
    async function show(settings: Partial<Settings> = {}) {
      const state = fixture()
      Object.assign(state.settings, { edge: 'top' }, settings)
      const api = mockApi(state)
      render(<App />)
      await screen.findByLabelText('Abrir configurações')
      act(() => api.emitMedia(spotifyMedia()))
      return api
    }

    it('a capa e os espaços vazios arrastam a barra só depois de o mouse andar', async () => {
      const api = await show()
      for (const place of ['.panel-track .album-cover', '.media-copy strong', '.horizontal-bar', '.panel-side']) {
        vi.mocked(api.dragBar).mockClear()
        const element = document.querySelector(place)!
        pointer(element, 'pointerdown', 100, 100)
        pointer(element, 'pointermove', 104, 104)
        expect(api.dragBar, place).not.toHaveBeenCalled()
        pointer(element, 'pointermove', 100, 120)
        pointer(element, 'pointerup', 100, 120)
        await act(async () => undefined)
        expect(steps(api), place).toEqual(['place', 'move', 'move', 'drop'])
      }
    })

    it('botões, controles, letra, mixer e o resto dos cards não arrastam', async () => {
      const api = await show()
      const tries = (places: string[]) => {
        for (const place of places) {
          const element = document.querySelector(place)
          expect(element, place).not.toBeNull()
          pointer(element!, 'pointerdown', 100, 100)
          pointer(element!, 'pointermove', 100, 160)
          pointer(element!, 'pointerup', 100, 160)
          expect(api.dragBar, place).not.toHaveBeenCalled()
        }
      }
      tries(['.play-button', '.play-button svg', '.timeline', '.settings-button', '.lyrics-panel'])
      fireEvent.click(screen.getByLabelText('Volume de cada app'))
      tries(['.panel-mixer'])
      act(() => api.emitSettings({ edge: 'left' }))
      tries(['#audio', '#media .section-heading', '.media-controls', '.card-collapse'])
      pointer(document.querySelector('.media-main .album-cover')!, 'pointerdown', 100, 100)
      pointer(document.querySelector('.media-main .album-cover')!, 'pointermove', 160, 100)
      expect(steps(api)).toEqual(['place', 'move'])
    })

    it('a borda muda o tamanho: a barra segue o mouse, e Esc ou a perda do mouse cancelam', async () => {
      const api = await show()
      const handle = screen.getByRole('separator', { name: 'Tamanho da barra' })
      const frame = document.querySelector<HTMLElement>('.bar-frame')!
      pointer(handle, 'pointerdown')
      act(() => api.emitDrag({ kind: 'size', size: 90 }))
      expect(frame.style.getPropertyValue('--bar-size')).toBe('90px')
      expect(handle).toHaveAttribute('aria-valuenow', '90')
      expect(document.querySelector('.horizontal-bar')).toHaveClass('low')
      fireEvent.keyDown(window, { key: 'Escape' })
      pointer(handle, 'pointerup')
      expect(steps(api)).toEqual(['size', 'cancel'])
      act(() => api.emitDrag(null))
      expect(frame.style.getPropertyValue('--bar-size')).toBe('170px')
      for (const lost of ['pointercancel', 'lostpointercapture']) {
        vi.mocked(api.dragBar).mockClear()
        pointer(handle, 'pointerdown')
        pointer(handle, lost)
        expect(steps(api), lost).toEqual(['size', 'cancel'])
      }
      // The capture is also lost after a normal drop, which must stay.
      vi.mocked(api.dragBar).mockClear()
      pointer(handle, 'pointerdown')
      pointer(handle, 'pointerup')
      pointer(handle, 'lostpointercapture')
      expect(steps(api)).toEqual(['size', 'move', 'drop'])
    })

    it('quando a barra é escondida no meio do arraste, soltar o mouse não faz nada', async () => {
      const api = await show()
      const cover = document.querySelector('.album-cover')!
      pointer(cover, 'pointerdown', 0, 0)
      pointer(cover, 'pointermove', 0, 50)
      act(() => api.emitDrag({ kind: 'place' }))
      act(() => api.emitDrag(null))
      vi.mocked(api.dragBar).mockClear()
      pointer(cover, 'pointerup', 0, 60)
      expect(api.dragBar).not.toHaveBeenCalled()
    })

    it.each([['top', 'ArrowDown', 'ArrowUp'], ['bottom', 'ArrowUp', 'ArrowDown'], ['left', 'ArrowRight', 'ArrowLeft'], ['right', 'ArrowLeft', 'ArrowRight']] as const)('as setas mudam o tamanho (%s)', async (edge, grow, shrink) => {
      const api = await show({ edge })
      const handle = screen.getByRole('separator')
      for (const key of [grow, shrink]) {
        fireEvent.keyDown(handle, { key })
        fireEvent.keyUp(handle, { key })
      }
      expect(steps(api)).toEqual(['nudge 10', 'drop', 'nudge -10', 'drop'])
    })

    it('dois cliques na borda voltam ao tamanho padrão daquele lado', async () => {
      const api = await show({ edge: 'left', sidebarWidth: 480, panelHeight: 90 })
      fireEvent.doubleClick(screen.getByRole('separator'))
      expect(api.updateSettings).toHaveBeenCalledWith({ sidebarWidth: 320 })
    })

    it('o cadeado fixa a barra: some a borda e nada arrasta', async () => {
      const api = await show()
      fireEvent.click(screen.getByLabelText('Fixar a barra'))
      expect(api.updateSettings).toHaveBeenCalledWith({ barLocked: true })
      expect(await screen.findByLabelText('Fixar a barra')).toHaveAttribute('aria-pressed', 'true')
      expect(screen.queryByRole('separator')).toBeNull()
      const cover = document.querySelector('.album-cover')!
      pointer(cover, 'pointerdown', 0, 0)
      pointer(cover, 'pointermove', 0, 50)
      expect(api.dragBar).not.toHaveBeenCalled()
    })

    it('na barra baixa o mixer dá lugar à letra e volta quando ela cresce', async () => {
      const api = await show()
      fireEvent.click(screen.getByLabelText('Volume de cada app'))
      expect(document.querySelector('.panel-mixer')).not.toBeNull()
      act(() => api.emitSettings({ panelHeight: 60 }))
      expect(document.querySelector('.panel-mixer')).toBeNull()
      expect(document.querySelector('.lyrics-panel')).not.toBeNull()
      expect(screen.queryByLabelText('Volume de cada app')).toBeNull()
      expect(document.querySelector('.timeline')).toBeNull()
      act(() => api.emitSettings({ panelHeight: 170 }))
      expect(document.querySelector('.panel-mixer')).not.toBeNull()
    })

    it('em Configurações dá para fixar e voltar ao tamanho padrão', async () => {
      const state = fixture()
      state.settings.sidebarWidth = 400
      const api = await openSettings('Posição', state)
      fireEvent.click(screen.getByRole('switch', { name: 'Fixar a barra' }))
      expect(api.updateSettings).toHaveBeenCalledWith({ barLocked: true })
      const back = screen.getByRole('button', { name: 'Voltar ao tamanho padrão' })
      expect(back).toBeEnabled()
      fireEvent.click(back)
      expect(api.updateSettings).toHaveBeenCalledWith({ panelHeight: 170, sidebarWidth: 320 })
      await waitFor(() => expect(back).toBeDisabled())
    })
  })

  describe('em inglês', () => {
    const english = (settings: Partial<Settings> = {}, more: Partial<AppSnapshot> = {}): AppSnapshot => {
      const state = { ...fixture(), systemLanguage: 'en' as const, region: 'en-US', ...more }
      Object.assign(state.settings, settings)
      return state
    }
    const flat = (value: unknown): string[] => typeof value === 'string' ? [value] : typeof value === 'function' ? [value('\u0001', '\u0001')] : Object.values(value as object).flatMap(flat)
    const known = flat(texts.en).sort((a, b) => b.length - a.length).map(text => new RegExp(text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replaceAll('\u0001', '(.+?)').replace(/\(\.\+\?\)$/, '(.+)$'), 'g'))
    // What comes from the person, from the songs or from the keyboard, and is the same in every language.
    const data = /Glass Window|The Lanterns|Zither|Browser|Game|Spotify|Sidehum|Monitor|Ocean|Desk mouse|Português|English|Ctrl|Alt|Shift|♪/g
    /** What is on the screen, or read aloud, and is not one of the texts in English. */
    const strange = () => {
      const found: string[] = []
      const nodes = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
      while (nodes.nextNode()) if (!nodes.currentNode.parentElement!.closest('.header-time')) found.push(nodes.currentNode.textContent!)
      for (const item of document.querySelectorAll('[aria-label], [title], [alt]')) for (const name of ['aria-label', 'title', 'alt']) found.push(item.getAttribute(name) ?? '')
      return found.filter(text => {
        let rest = text
        for (const pattern of known) rest = rest.replace(pattern, (_match, ...groups) => ` ${groups.filter(group => typeof group === 'string').slice(0, -1).join(' ')} `)
        return rest.replace(data, '').replace(/[\s\d.,:·×%–+()]/g, '') !== ''
      })
    }
    const song = (more = {}): MediaSnapshot => {
      const media = spotifyMedia()
      Object.assign(media.sessions[0]!, { title: 'Glass Window', artist: 'The Lanterns' }, more)
      return media
    }
    const show = async (state: AppSnapshot, media?: MediaSnapshot, audio?: AudioSnapshot, change?: (api: SidehumApi) => void) => {
      const api = mockApi(state)
      vi.mocked(api.getPeripheralBatteries).mockResolvedValue({ available: true, updatedAt: 0, devices: [{ id: 'm', name: 'Desk mouse', kind: 'mouse', batteryLevel: 80 }] })
      change?.(api)
      render(<App />)
      await waitFor(() => expect(document.documentElement.lang).toBe('en'))
      act(() => { if (media) api.emitMedia(media); if (audio) api.emitAudio(audio) })
      return api
    }
    const mixer: AudioSnapshot = { available: true, sessions: [sound('a', 'Zither', { active: true }), sound('b', 'Browser', { muted: true, active: true }), sound('c', 'Spotify'), sound('d', 'Aplicativo'), sound('e', 'Game')] }

    it('a varredura acusa uma frase em português', async () => {
      await show(english())
      expect(strange()).toEqual([])
      document.body.append(Object.assign(document.createElement('p'), { textContent: 'Sair' }), Object.assign(document.createElement('p'), { title: 'Mostrar o app' }))
      expect(strange()).toEqual(['Sair', 'Mostrar o app'])
      document.body.querySelectorAll(':scope > p').forEach(item => item.remove())
    })

    it.each(['left', 'right', 'top', 'bottom'] as const)('a barra em %s, com música, mixer, baterias e versão nova', async edge => {
      await show(english({ edge, sidebarLyrics: true, hiddenAudioApps: [{ id: 'game', name: 'Game' }] }, { newVersion: '1.2.0' }), song(), mixer)
      await waitFor(() => expect(screen.getAllByText('Glass Window')).toHaveLength(1))
      expect(await screen.findByLabelText('Song lyrics')).toHaveTextContent('Looking for the lyrics…')
      expect(await screen.findByLabelText('Desk mouse, battery 80%')).toBeInTheDocument()
      expect(strange()).toEqual([])
      if (edge === 'top' || edge === 'bottom') fireEvent.click(screen.getByRole('button', { name: 'Volume of each app' }))
      else expect(document.querySelector('.header-time')!.textContent).toMatch(/\d:\d\d\s[AP]M/)
      fireEvent.click(screen.getByText('Show more (1)'))
      expect(screen.getByText('App')).toBeInTheDocument()
      expect(strange()).toEqual([])
      fireEvent.click(screen.getByRole('button', { name: 'Hide App from the mixer' }))
      expect(await screen.findByText('App left the mixer. To bring it back, open Settings → Content.')).toBeInTheDocument()
      expect(strange()).toEqual([])
    })

    it.each([
      ['sem música e sem som', {}, undefined, { available: true, sessions: [] }],
      ['sem música, em cima', { edge: 'top' }, undefined, undefined],
      ['antes das boas-vindas, em cima', { edge: 'top', welcomeDone: false }, song(), undefined],
      ['sem letra, em cima', { edge: 'top', panelLyrics: false }, song({ shuffle: true, repeat: 'list' }), undefined],
      ['sem letra nem música, embaixo', { edge: 'bottom', panelLyrics: false }, undefined, undefined],
      ['repetindo a música', {}, song({ repeat: 'track' }), undefined],
      ['sem cards', { hiddenCards: ['media', 'audio'] }, undefined, undefined],
      ['cards recolhidos', { collapsedCards: ['media', 'audio'] }, song({ title: '', artist: '' }), mixer],
      ['apps com som ocultos', { hiddenAudioApps: [{ id: 'zither', name: 'Zither' }] }, song(), { available: true, sessions: [sound('a', 'Zither')] }]
    ] as [string, Partial<Settings>, MediaSnapshot | undefined, AudioSnapshot | undefined][])('a barra %s', async (_name, settings, media, audio) => {
      await show(english(settings), media, audio)
      expect(strange()).toEqual([])
    })

    it.each(['missing', 'instrumental', 'error', 'synced'] as const)('a letra no estado %s', async status => {
      vi.useFakeTimers()
      try {
        const api = mockApi(english({ edge: 'top' }))
        vi.mocked(api.getLyrics).mockResolvedValue({ status, lines: status === 'synced' ? [{ at: 0, text: 'Ocean' }] : [] })
        render(<App />)
        await act(() => vi.advanceTimersByTimeAsync(0))
        act(() => api.emitMedia(song()))
        await act(() => vi.advanceTimersByTimeAsync(3_000))
        expect(strange()).toEqual([])
        if (status !== 'synced') return
        fireEvent.click(screen.getByRole('button', { name: 'Show a lo-fi scene' }))
        await act(() => vi.advanceTimersByTimeAsync(3_000))
        expect(screen.getByRole('img', { name: 'Lyrics hidden. Lo-fi scene in pixel art.' })).toBeInTheDocument()
        expect(strange()).toEqual([])
      } finally { vi.useRealTimers() }
    })

    it('todas as seções das configurações, e a gravação do atalho', async () => {
      window.location.hash = '#settings'
      const theme = { schema: 'sidehum-theme/v1' as const, name: 'Ocean', colors: builtInPalettes.dark }
      await show(english({ globalHotkey: 'Ctrl+Alt+Space', displayId: 'gone', themeLibrary: [theme], hiddenAudioApps: [{ id: 'aplicativo', name: 'Aplicativo' }] }, { displays: twoDisplays, newVersion: '1.2.0' }))
      expect(screen.getByLabelText('Shortcut: Ctrl + Alt + Space')).toBeInTheDocument()
      expect(screen.getByText('Another program already uses this shortcut. Record a different one.')).toBeInTheDocument()
      for (const name of ['General', 'Position', 'Content', 'Appearance', 'About. Version 1.2.0 available']) {
        fireEvent.click(screen.getByRole('tab', { name }))
        expect(strange(), name).toEqual([])
      }
      fireEvent.click(screen.getByRole('tab', { name: 'General' }))
      fireEvent.click(screen.getByRole('button', { name: 'Change' }))
      expect(await screen.findByText('Press the keys. Esc cancels.')).toBeInTheDocument()
      for (const key of ['m', 'ç']) {
        fireEvent.keyDown(window, { key, code: key === 'm' ? 'KeyM' : 'Semicolon' })
        expect(strange(), key).toEqual([])
      }
    })

    it('as boas-vindas', async () => {
      window.location.hash = '#welcome'
      await show(english({ welcomeDone: false }, { displays: twoDisplays }))
      expect(await screen.findByRole('heading', { name: 'Welcome to Sidehum' })).toBeInTheDocument()
      expect(strange()).toEqual([])
    })

    it('os avisos de erro', async () => {
      const api = await show(english({ edge: 'top', panelView: 'scenes' }), song())
      vi.mocked(api.mediaControl).mockRejectedValue(new Error('x'))
      fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
      expect(await screen.findByText('Spotify could not be controlled.')).toBeInTheDocument()
      vi.mocked(api.mediaControl).mockResolvedValue(false)
      fireEvent.click(screen.getByRole('button', { name: 'Shuffle' }))
      expect(await screen.findByText('Spotify did not accept the change.')).toBeInTheDocument()
      vi.mocked(api.updateSettings).mockRejectedValue(new Error('x'))
      fireEvent.click(screen.getByRole('button', { name: 'Show the lyrics' }))
      expect(await screen.findByText('The change could not be saved.')).toBeInTheDocument()
      expect(strange()).toEqual([])
    })
  })
})
