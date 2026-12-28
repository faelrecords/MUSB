import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { createDefaultState } from '../../shared/defaults'
import type { AppSnapshot, AudioSnapshot, MediaSnapshot, MusbApi } from '../../shared/types'
import { App } from './App'

function fixture(): AppSnapshot {
  return { ...createDefaultState(), appVersion: '0.18.0', displays: [{ id: 'primary', label: 'Monitor 1', primary: true }], nativeAvailable: true, hotkeyRegistered: false }
}
function mockApi(initial = fixture()): MusbApi & { emitMedia(snapshot: MediaSnapshot): void; emitAudio(snapshot: AudioSnapshot): void } {
  let state = initial
  let mediaListener: (snapshot: MediaSnapshot) => void = () => undefined
  let audioListener: (snapshot: AudioSnapshot) => void = () => undefined
  const api: MusbApi = {
    getState: vi.fn(async () => state),
    updateSettings: vi.fn(async patch => state = { ...state, settings: { ...state.settings, ...patch } }),
    hideSidebar: vi.fn(), quit: vi.fn(),
    mediaControl: vi.fn().mockResolvedValue(true), mediaSeek: vi.fn(),
    getLyrics: vi.fn().mockResolvedValue({ status: 'missing', lines: [] }),
    setAudioVolume: vi.fn().mockResolvedValue(true), setAudioMuted: vi.fn().mockResolvedValue(true),
    getPeripheralBatteries: vi.fn(async () => ({ available: true, updatedAt: Date.now(), devices: [] })),
    importTheme: vi.fn(async () => state), loadThemeFolder: vi.fn(async () => ({ state, loaded: 0, ignored: 0 })), openThemeFolder: vi.fn().mockResolvedValue({ ok: true }), openThemeEditor: vi.fn().mockResolvedValue({ ok: true }),
    onState: vi.fn().mockReturnValue(() => undefined), onMedia: vi.fn((callback) => { mediaListener = callback; return () => undefined }), onAudio: vi.fn((callback) => { audioListener = callback; return () => undefined }), onPeripheralBatteries: vi.fn().mockReturnValue(() => undefined), onNavigate: vi.fn().mockReturnValue(() => undefined)
  }
  window.musb = api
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
afterEach(() => { cleanup(); localStorage.clear() })

describe('MUSB', () => {
  it('mostra só música, mixer e calendário; Escape restaura foco na engrenagem', async () => {
    mockApi()
    render(<App />)
    const gear = await screen.findByLabelText('Abrir configurações')
    expect([...document.querySelectorAll('.card-slot > .card')].map(card => card.id)).toEqual(['media', 'audio', 'calendar'])
    for (const removed of ['Mercadinho', 'Atalhos rápidos', 'Playlists']) expect(screen.queryByText(removed)).not.toBeInTheDocument()
    gear.focus(); fireEvent.click(gear)
    expect(screen.getByRole('dialog', { name: 'Configurações' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Organização' }))
    expect(screen.getByLabelText('Subir Calendário')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(gear).toHaveFocus())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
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
    await waitFor(() => expect(api.updateSettings).toHaveBeenCalledWith({ displayId: 'secondary', edge: 'right' }))
  })

  it('controla o volume individual das fontes de áudio e permite ordenar o card', async () => {
    const api = mockApi()
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    act(() => api.emitAudio({ available: true, sessions: [{ id: 'chrome-audio', name: 'Google Chrome', processName: 'chrome', processId: 42, volume: 64, muted: false, iconDataUrl: 'data:image/png;base64,AA==' }] }))
    const slider = await screen.findByLabelText('Volume de Google Chrome')
    expect(screen.getByLabelText('Apps visíveis: 1')).toBeInTheDocument()
    expect(screen.getByLabelText('Apps ocultos: 0')).toBeDisabled()
    expect(slider).toHaveAttribute('type', 'range')
    fireEvent.change(slider, { target: { value: '31' } })
    expect(api.setAudioVolume).toHaveBeenCalledWith('chrome-audio', 31)
    fireEvent.click(screen.getByLabelText('Silenciar Google Chrome'))
    expect(api.setAudioMuted).toHaveBeenCalledWith('chrome-audio', true)
    fireEvent.click(screen.getByLabelText('Ocultar Google Chrome do mixer'))
    await waitFor(() => expect(screen.queryByLabelText('Volume de Google Chrome')).not.toBeInTheDocument())
    expect(api.updateSettings).toHaveBeenCalledWith({ hiddenAudioApps: [{ id: 'chrome', name: 'Google Chrome' }] })
    expect(screen.getByLabelText('Apps visíveis: 0')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Apps ocultos: 1'))
    expect(screen.getByRole('dialog', { name: 'Apps ocultos do mixer' })).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Restaurar Google Chrome no mixer'))
    await screen.findByLabelText('Volume de Google Chrome')
    fireEvent.click(screen.getByLabelText('Ocultar Google Chrome do mixer'))
    await waitFor(() => expect(screen.getByLabelText('Apps ocultos: 1')).not.toBeDisabled())
    fireEvent.click(screen.getByLabelText('Abrir configurações'))
    fireEvent.click(screen.getByRole('tab', { name: 'Organização' }))
    expect(screen.getByLabelText('Subir Mixer de volume')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Mixer' }))
    fireEvent.click(screen.getByLabelText('Restaurar Google Chrome no mixer'))
    await waitFor(() => expect(api.updateSettings).toHaveBeenCalledWith({ hiddenAudioApps: [] }))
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
      let answerFirst: (value: Awaited<ReturnType<MusbApi['getLyrics']>>) => void = () => undefined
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
    await waitFor(() => expect(JSON.parse(localStorage.getItem('musb:scenes')!)).toHaveLength(2), { timeout: 3000 })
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
    expect(await screen.findByLabelText('Abrir configurações')).toBeInTheDocument()
  })

  it('avisa no painel quando a troca de posição falha', async () => {
    const state = fixture()
    state.settings.edge = 'top'
    const api = mockApi(state)
    vi.mocked(api.updateSettings).mockRejectedValue(new Error('Não foi possível mover a MUSB.'))
    render(<App />)
    fireEvent.click(await screen.findByLabelText('Embaixo'))
    expect(await screen.findByText('Não foi possível mover a MUSB.')).toBeInTheDocument()
    expect(screen.getByLabelText('Em cima')).toHaveAttribute('aria-pressed', 'true')
  })

  it('com um monitor só, o painel mostra apenas as posições', async () => {
    const state = fixture()
    state.settings.edge = 'bottom'
    mockApi(state)
    render(<App />)
    expect(await screen.findByRole('group', { name: 'Posição da MUSB' })).toBeInTheDocument()
    expect(screen.queryByRole('group', { name: 'Monitor da MUSB' })).not.toBeInTheDocument()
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

  it('abre as configurações sozinhas quando chamadas pela bandeja', async () => {
    mockApi()
    window.location.hash = '#settings'
    try {
      render(<App />)
      expect(await screen.findByRole('dialog', { name: 'Configurações' })).toBeInTheDocument()
      expect(screen.queryByText('Agora tocando')).not.toBeInTheDocument()
    } finally { window.location.hash = '' }
  })
})
