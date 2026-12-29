import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { createDefaultState } from '../../shared/defaults'
import { builtInPalettes } from '../../shared/themes'
import type { AppSnapshot, AudioSnapshot, MediaSnapshot, SidehumApi } from '../../shared/types'
import { App } from './App'

function fixture(): AppSnapshot {
  return { ...createDefaultState(), appVersion: '0.18.0', displays: [{ id: 'primary', label: 'Monitor 1', primary: true }], nativeAvailable: true, hotkeyRegistered: false }
}
function mockApi(initial = fixture()): SidehumApi & { emitMedia(snapshot: MediaSnapshot): void; emitAudio(snapshot: AudioSnapshot): void } {
  let state = initial
  let mediaListener: (snapshot: MediaSnapshot) => void = () => undefined
  let audioListener: (snapshot: AudioSnapshot) => void = () => undefined
  const api: SidehumApi = {
    getState: vi.fn(async () => state),
    updateSettings: vi.fn(async patch => state = { ...state, settings: { ...state.settings, ...patch } }),
    hideSidebar: vi.fn(), openSettings: vi.fn(), pauseHotkey: vi.fn().mockResolvedValue(undefined), quit: vi.fn(),
    mediaControl: vi.fn().mockResolvedValue(true), mediaSeek: vi.fn(),
    getLyrics: vi.fn().mockResolvedValue({ status: 'missing', lines: [] }),
    setAudioVolume: vi.fn().mockResolvedValue(true), setAudioMuted: vi.fn().mockResolvedValue(true),
    getPeripheralBatteries: vi.fn(async () => ({ available: true, updatedAt: Date.now(), devices: [] })),
    importTheme: vi.fn(async () => state), loadThemeFolder: vi.fn(async () => ({ state, loaded: 0, ignored: 0 })), openThemeFolder: vi.fn().mockResolvedValue({ ok: true }), openThemeEditor: vi.fn().mockResolvedValue({ ok: true }),
    onState: vi.fn().mockReturnValue(() => undefined), onMedia: vi.fn((callback) => { mediaListener = callback; return () => undefined }), onAudio: vi.fn((callback) => { audioListener = callback; return () => undefined }), onPeripheralBatteries: vi.fn().mockReturnValue(() => undefined)
  }
  window.sidehum = api
  return Object.assign(api, { emitMedia: (snapshot: MediaSnapshot) => mediaListener(snapshot), emitAudio: (snapshot: AudioSnapshot) => audioListener(snapshot) })
}
function spotifyMedia(status: 'playing' | 'paused' = 'playing'): MediaSnapshot {
  return { available: true, currentSessionId: 'spotify-session', sessions: [{
    id: 'spotify-session', source: 'spotify.exe', title: 'Música no Spotify', artist: 'Artista', albumTitle: '', artworkDataUrl: null,
    playbackStatus: status, positionSeconds: 30, durationSeconds: 180, lastUpdatedAt: Date.now(),
    capabilities: { previous: false, toggle: true, next: false, seek: true }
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
  it('mostra só música, mixer e calendário; a engrenagem abre a janela de configurações', async () => {
    const api = mockApi()
    render(<App />)
    const gear = await screen.findByLabelText('Abrir configurações')
    expect([...document.querySelectorAll('.card-slot > .card')].map(card => card.id)).toEqual(['media', 'audio', 'calendar'])
    for (const removed of ['Mercadinho', 'Atalhos rápidos', 'Playlists']) expect(screen.queryByText(removed)).not.toBeInTheDocument()
    fireEvent.click(gear)
    expect(api.openSettings).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('tab')).not.toBeInTheDocument()
  })

  it('não mostra os cards e as baterias que a pessoa escondeu', async () => {
    const state = fixture()
    Object.assign(state.settings, { cardOrder: ['calendar', 'audio', 'media'], hiddenCards: ['audio'], showBatteries: false })
    const api = mockApi(state)
    vi.mocked(api.getPeripheralBatteries).mockResolvedValue({ available: true, updatedAt: Date.now(), devices: [{ id: 'mouse', name: 'Mouse', kind: 'mouse', batteryLevel: 80 }] } as never)
    render(<App />)
    await screen.findByText('Agora tocando')
    expect([...document.querySelectorAll('.card-slot > .card')].map(card => card.id)).toEqual(['calendar', 'media'])
    await act(async () => undefined)
    expect(document.querySelector('.app-footer')).toBeNull()
  })

  it('com todos os cards escondidos, a lateral diz onde trazê-los de volta', async () => {
    const state = fixture()
    state.settings.hiddenCards = ['media', 'audio', 'calendar']
    const api = mockApi(state)
    render(<App />)
    expect(await screen.findByText('Nenhum card na lateral')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Abrir configurações'))
    expect(api.openSettings).toHaveBeenCalledTimes(1)
  })

  it('troca de monitor pelos botões numerados do rodapé', async () => {
    const state = fixture()
    state.displays = [{ id: 'primary', label: 'Monitor 1', primary: true }, { id: 'secondary', label: 'Monitor 2', primary: false }]
    state.settings.quickDisplaySwitch = true
    const api = mockApi(state)
    render(<App />)
    fireEvent.click(await screen.findByLabelText('Mover para o monitor 2'))
    await waitFor(() => expect(api.updateSettings).toHaveBeenCalledWith({ displayId: 'secondary' }))
    fireEvent.click(screen.getByLabelText('Mover para monitor 2 à direita'))
    await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ edge: 'right' }))
    fireEvent.click(screen.getByLabelText('Mover para monitor 1 à esquerda'))
    await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ displayId: 'primary', edge: 'left' }))
  })

  it.each([['seguindo o principal', null], ['com o monitor escolhido desligado', 'da-mesa']])('%s, trocar só o lado não muda a escolha de monitor', async (_, displayId) => {
    const state = fixture()
    state.displays = [{ id: 'primary', label: 'Monitor 1', primary: true }, { id: 'secondary', label: 'Monitor 2', primary: false }]
    Object.assign(state.settings, { quickDisplaySwitch: true, displayId })
    const api = mockApi(state)
    render(<App />)
    expect(await screen.findByLabelText('Mover para o monitor 1')).toHaveClass('selected')
    fireEvent.click(screen.getByLabelText('Mover para monitor 1 à direita'))
    await waitFor(() => expect(api.updateSettings).toHaveBeenCalledWith({ edge: 'right' }))
  })

  it('controla o volume de cada app, oculta um deles e o traz de volta', async () => {
    const api = mockApi()
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    act(() => api.emitAudio({ available: true, sessions: [{ id: 'chrome-audio', name: 'Google Chrome', processName: 'chrome', processId: 42, volume: 64, muted: false, iconDataUrl: 'data:image/png;base64,AA==' }] }))
    const slider = await screen.findByLabelText('Volume de Google Chrome')
    expect(screen.queryByLabelText(/^Apps ocultos/)).not.toBeInTheDocument()
    expect(slider).toHaveAttribute('type', 'range')
    fireEvent.change(slider, { target: { value: '31' } })
    expect(api.setAudioVolume).toHaveBeenCalledWith('chrome-audio', 31)
    fireEvent.click(screen.getByLabelText('Silenciar Google Chrome'))
    expect(api.setAudioMuted).toHaveBeenCalledWith('chrome-audio', true)
    fireEvent.click(screen.getByLabelText('Ocultar Google Chrome do mixer'))
    await waitFor(() => expect(screen.queryByLabelText('Volume de Google Chrome')).not.toBeInTheDocument())
    expect(api.updateSettings).toHaveBeenCalledWith({ hiddenAudioApps: [{ id: 'chrome', name: 'Google Chrome' }] })
    fireEvent.click(screen.getByLabelText('Apps ocultos: 1'))
    expect(screen.getByRole('dialog', { name: 'Apps ocultos do mixer' })).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Restaurar Google Chrome no mixer'))
    await screen.findByLabelText('Volume de Google Chrome')
    expect(api.updateSettings).toHaveBeenLastCalledWith({ hiddenAudioApps: [] })
  })

  it('oculta somente a sessão escolhida quando há duas fontes do mesmo aplicativo', async () => {
    const api = mockApi()
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    act(() => api.emitAudio({ available: true, sessions: [
      { id: 'chrome-profile-a', name: 'Google Chrome', processName: 'chrome', processId: 42, volume: 100, muted: false, iconDataUrl: null },
      { id: 'chrome-profile-b', name: 'Google Chrome', processName: 'chrome', processId: 43, volume: 60, muted: false, iconDataUrl: null }
    ] }))
    expect(screen.getByLabelText('Volume de Google Chrome · Sessão 1')).toBeInTheDocument()
    expect(screen.getByLabelText('Volume de Google Chrome · Sessão 2')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Ocultar Google Chrome · Sessão 1 do mixer'))
    await waitFor(() => expect(screen.queryByLabelText('Volume de Google Chrome · Sessão 1')).not.toBeInTheDocument())
    expect(screen.getByLabelText('Volume de Google Chrome · Sessão 2')).toBeInTheDocument()
    expect(api.updateSettings).toHaveBeenCalledWith({ hiddenAudioApps: [{ id: 'session:chrome-profile-a', name: 'Google Chrome · Sessão 1' }] })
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

  it('troca de posição e de monitor pelos ícones do painel', async () => {
    const state = fixture()
    state.settings.edge = 'top'
    state.displays = [{ id: 'primary', label: 'Monitor 1', primary: true }, { id: 'secondary', label: 'Monitor 2', primary: false }]
    const api = mockApi(state)
    vi.mocked(api.getLyrics).mockResolvedValue({ status: 'synced', lines: [{ at: 10, text: 'linha atual' }] })
    render(<App />)
    expect(await screen.findByLabelText('Em cima')).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByLabelText('Monitor 1')).toHaveAttribute('aria-pressed', 'true')
    act(() => api.emitMedia(spotifyMedia('paused')))
    await screen.findByText('linha atual', {}, { timeout: 3000 })
    fireEvent.click(screen.getByLabelText('Embaixo'))
    await waitFor(() => expect(screen.getByLabelText('Embaixo')).toHaveAttribute('aria-pressed', 'true'))
    expect(api.updateSettings).toHaveBeenLastCalledWith({ edge: 'bottom' })
    // The lyrics stay on screen, without a new search.
    expect(screen.getByText('linha atual')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Monitor 2'))
    await waitFor(() => expect(screen.getByLabelText('Monitor 2')).toHaveAttribute('aria-pressed', 'true'))
    expect(api.updateSettings).toHaveBeenLastCalledWith({ displayId: 'secondary' })
    expect(api.getLyrics).toHaveBeenCalledTimes(1)
    fireEvent.click(screen.getByLabelText('Lateral direita'))
    expect(await screen.findByText('Agora tocando')).toBeInTheDocument()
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
    let changed: () => void = () => undefined
    vi.stubGlobal('matchMedia', (query: string) => ({ get matches() { return query.includes('dark') && dark }, addEventListener: (_: string, callback: () => void) => { changed = callback }, removeEventListener: () => undefined }))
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

  it('avisa no painel quando a troca de posição falha', async () => {
    const state = fixture()
    state.settings.edge = 'top'
    const api = mockApi(state)
    vi.mocked(api.updateSettings).mockRejectedValue(new Error('Não foi possível mover a Sidehum.'))
    render(<App />)
    fireEvent.click(await screen.findByLabelText('Embaixo'))
    expect(await screen.findByText('Não foi possível mover a Sidehum.')).toBeInTheDocument()
    expect(screen.getByLabelText('Em cima')).toHaveAttribute('aria-pressed', 'true')
  })

  it('com um monitor só, o painel mostra apenas as posições', async () => {
    const state = fixture()
    state.settings.edge = 'bottom'
    mockApi(state)
    render(<App />)
    expect(await screen.findByRole('group', { name: 'Posição da Sidehum' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Monitor da Sidehum' })).not.toBeInTheDocument()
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

    it('só pergunta o monitor quando há mais de um', async () => {
      await openWelcome()
      expect(screen.queryByText('Seguir o principal')).not.toBeInTheDocument()
      cleanup()
      const state = fixture()
      state.displays = [{ id: 'primary', label: 'Monitor 1', primary: true }, { id: 'secondary', label: 'Monitor 2', primary: false }]
      const api = await openWelcome(state)
      expect(screen.getByRole('button', { name: /^Seguir o principal/ })).toHaveAttribute('aria-pressed', 'true')
      fireEvent.click(screen.getByRole('button', { name: 'Monitor 2' }))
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
      state.displays = [{ id: 'primary', label: 'Monitor 1', primary: true }, { id: 'secondary', label: 'Monitor 2', primary: false }]
      state.settings.displayId = 'secondary'
      const api = await openSettings('Posição', state)
      const pressed = (name: string | RegExp) => screen.getByRole('button', { name }).getAttribute('aria-pressed')
      fireEvent.click(screen.getByRole('button', { name: 'Embaixo' }))
      await waitFor(() => expect(pressed('Embaixo')).toBe('true'))
      expect(api.updateSettings).toHaveBeenLastCalledWith({ edge: 'bottom' })
      expect(pressed('Monitor 2')).toBe('true')
      fireEvent.click(screen.getByRole('button', { name: /^Seguir o principal/ }))
      await waitFor(() => expect(pressed(/^Seguir o principal/)).toBe('true'))
      expect(api.updateSettings).toHaveBeenLastCalledWith({ displayId: null })
      expect(pressed('Monitor 2')).toBe('false')
    })

    it('mostra o monitor escolhido mesmo quando ele está desligado', async () => {
      const state = fixture()
      state.settings.displayId = 'da-mesa'
      await openSettings('Posição', state)
      expect(screen.getByRole('button', { name: /^Monitor desconectado/ })).toHaveAttribute('aria-pressed', 'true')
    })

    it('esconde, mostra e ordena os cards; desliga as baterias; troca letra por cenas', async () => {
      const state = fixture()
      state.settings.hiddenAudioApps = [{ id: 'jogo', name: 'Jogo' }]
      const api = await openSettings('Conteúdo', state)
      expect(screen.getByLabelText('Subir Agora tocando')).toBeDisabled()
      expect(screen.getByLabelText('Descer Calendário')).toBeDisabled()
      fireEvent.click(switchOf('Mixer de volume'))
      await waitFor(() => expect(switchOf('Mixer de volume')).not.toBeChecked())
      expect(api.updateSettings).toHaveBeenLastCalledWith({ hiddenCards: ['audio'] })
      fireEvent.click(switchOf('Mixer de volume'))
      await waitFor(() => expect(switchOf('Mixer de volume')).toBeChecked())
      expect(api.updateSettings).toHaveBeenLastCalledWith({ hiddenCards: [] })
      fireEvent.click(screen.getByLabelText('Subir Calendário'))
      await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ cardOrder: ['media', 'calendar', 'audio'] }))
      fireEvent.click(switchOf('Baterias'))
      await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ showBatteries: false }))
      fireEvent.click(screen.getByRole('button', { name: 'Cenas' }))
      await waitFor(() => expect(api.updateSettings).toHaveBeenLastCalledWith({ panelView: 'scenes' }))
      fireEvent.click(screen.getByLabelText('Restaurar Jogo no mixer'))
      expect(await screen.findByText('Nenhum app oculto.')).toBeInTheDocument()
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

    it('avisa quando a mudança não pôde ser salva', async () => {
      const api = await openSettings('Conteúdo')
      vi.mocked(api.updateSettings).mockRejectedValue(new Error('Disco cheio.'))
      fireEvent.click(switchOf('Baterias'))
      expect(await screen.findByText('Disco cheio.')).toBeInTheDocument()
      expect(switchOf('Baterias')).toBeChecked()
    })
  })
})
