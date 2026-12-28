import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { vi } from 'vitest'
import { createDefaultState } from '../../shared/defaults'
import type { AppSnapshot, AudioSnapshot, MarketSnapshot, MediaSnapshot, MusbApi } from '../../shared/types'
import { App } from './App'

const id = (n: number) => '00000000-0000-4000-8000-' + String(n).padStart(12, '0')
function fixture(): AppSnapshot {
  const state: AppSnapshot = { ...createDefaultState(), appVersion: '0.13.1', displays: [{ id: 'primary', label: 'Monitor 1', primary: true }], nativeAvailable: true, hotkeyRegistered: false, playerUrl: 'http://127.0.0.1:48763/player.html' }
  state.playlists = [{ id: id(1), name: 'Aulas', createdAt: 1 }, { id: id(2), name: 'Música', createdAt: 2 }]
  state.focusLinks = [{ id: id(3), playlistId: id(1), name: 'Aula longa', url: 'https://youtube.com/watch?v=dQw4w9WgXcQ', videoId: 'dQw4w9WgXcQ', thumbnailUrl: null, chromeProfile: null, displayId: null, mediaKey: null, appUrl: null, startAtSeconds: 1521, durationSeconds: 5400 }]
  state.shortcutGroups = [{ id: id(4), name: 'Trabalho' }]
  state.shortcuts = [{ id: id(5), name: 'Perfil principal', kind: 'chrome-profile', target: 'Profile 1', iconDataUrl: null, groupId: id(4), chromeProfile: 'Profile 1', displayId: 'primary', reuseExisting: true }, { id: id(6), name: 'Documentos', kind: 'folder', target: 'C:/Docs', iconDataUrl: null, groupId: null }]
  return state
}
function mockApi(initial = fixture()): MusbApi & { emitMedia(snapshot: MediaSnapshot): void; emitAudio(snapshot: AudioSnapshot): void } {
  let state = initial
  let removed = state.focusLinks[0]
  let mediaListener: (snapshot: MediaSnapshot) => void = () => undefined
  let audioListener: (snapshot: AudioSnapshot) => void = () => undefined
  let market: MarketSnapshot = { defaultLimitCents: 10000, currentCycle: { id: 1, limitCents: 10000, spentCents: 0, balanceCents: 10000, openedAt: new Date().toISOString() }, purchases: [], products: [] }
  let marketListener: (snapshot: MarketSnapshot) => void = () => undefined
  const api: MusbApi = {
    getState: vi.fn(async () => state),
    updateSettings: vi.fn(async patch => state = { ...state, settings: { ...state.settings, ...patch } }),
    toggleSidebar: vi.fn(), hideSidebar: vi.fn(), openBarPopup: vi.fn(), openFloatingVideo: vi.fn(), closeFloatingVideo: vi.fn(), pickShortcutTarget: vi.fn(), pickShortcutFolders: vi.fn(),
    getChromeProfiles: vi.fn().mockResolvedValue([]),
    addShortcut: vi.fn(), updateShortcut: vi.fn(), removeShortcut: vi.fn(), moveShortcut: vi.fn(),
    openShortcut: vi.fn().mockResolvedValue({ ok: true }), mediaControl: vi.fn().mockResolvedValue(true), mediaSeek: vi.fn(), quit: vi.fn(),
    getLyrics: vi.fn().mockResolvedValue({ status: 'missing', lines: [] }),
    setAudioVolume: vi.fn().mockResolvedValue(true), setAudioMuted: vi.fn().mockResolvedValue(true),
    getMarket: vi.fn(async () => market), setMarketLimit: vi.fn(async cents => market = { ...market, defaultLimitCents: cents, currentCycle: { ...market.currentCycle, limitCents: cents, balanceCents: cents - market.currentCycle.spentCents } }),
    getPeripheralBatteries: vi.fn(async () => ({ available: true, updatedAt: Date.now(), devices: [] })),
    renewMarketLimit: vi.fn(async () => market), addMarketPurchase: vi.fn(async draft => { const purchase = { id: 1, saleId: null, cycleId: market.currentCycle.id, ...draft, totalCents: draft.unitValueCents * draft.quantity }; const spentCents = market.currentCycle.spentCents + purchase.totalCents; return market = { ...market, currentCycle: { ...market.currentCycle, spentCents, balanceCents: market.currentCycle.limitCents - spentCents }, purchases: [purchase, ...market.purchases] } }), updateMarketPurchase: vi.fn(async () => market), removeMarketPurchase: vi.fn(async () => market), saveMarketProduct: vi.fn(async product => market = { ...market, products: [...market.products, { id: 1, active: true, ...product }] }), removeMarketProduct: vi.fn(async () => market), addMarketSale: vi.fn(async draft => { const product = market.products[0]!; const item = draft.items[0]!; const purchase = { id: 1, saleId: 1, cycleId: market.currentCycle.id, product: product.name, unitValueCents: product.unitValueCents, quantity: item.quantity, totalCents: product.unitValueCents * item.quantity, occurredAt: draft.occurredAt }; const spentCents = purchase.totalCents; return market = { ...market, currentCycle: { ...market.currentCycle, spentCents, balanceCents: market.currentCycle.limitCents - spentCents }, purchases: [purchase] } }),
    setupBrowserExtension: vi.fn(), saveShortcutGroup: vi.fn(), removeShortcutGroup: vi.fn(),
    addFocusLink: vi.fn(), addPlaylist: vi.fn(), renamePlaylist: vi.fn(), removePlaylist: vi.fn(),
    removeFocusLink: vi.fn(async key => { removed = state.focusLinks.find(item => item.id === key); return state = { ...state, focusLinks: state.focusLinks.filter(item => item.id !== key) } }),
    restoreFocusLink: vi.fn(async () => state = { ...state, focusLinks: removed ? [...state.focusLinks, removed] : state.focusLinks }),
    updateFocusLink: vi.fn(async (key, patch) => state = { ...state, focusLinks: state.focusLinks.map(item => item.id === key ? { ...item, ...patch } : item) }),
    moveFocusLink: vi.fn(), openFocusLink: vi.fn().mockResolvedValue({ ok: true }),
    updateFocusLinkProgress: vi.fn(async (key, position) => state = { ...state, focusLinks: state.focusLinks.map(item => item.id === key ? { ...item, startAtSeconds: position } : item) }),
    importTheme: vi.fn(async () => state), loadThemeFolder: vi.fn(async () => ({ state, loaded: 0, ignored: 0 })), openThemeFolder: vi.fn().mockResolvedValue({ ok: true }), openThemeEditor: vi.fn().mockResolvedValue({ ok: true }),
    onState: vi.fn().mockReturnValue(() => undefined), onMedia: vi.fn((callback) => { mediaListener = callback; return () => undefined }), onAudio: vi.fn((callback) => { audioListener = callback; return () => undefined }), onMarket: vi.fn((callback) => { marketListener = callback; return () => undefined }), onPeripheralBatteries: vi.fn().mockReturnValue(() => undefined), onNavigate: vi.fn().mockReturnValue(() => undefined), onFloatingCloseRequest: vi.fn().mockReturnValue(() => undefined)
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
afterEach(cleanup)

describe('MUSB 0.10', () => {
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

  it('sempre expandida, sem recursos antigos, Escape restaura foco na engrenagem', async () => {
    mockApi()
    render(<App />)
    const gear = await screen.findByLabelText('Abrir configurações')
    expect(screen.queryByText('Pomodoro')).not.toBeInTheDocument()
    expect(screen.queryByText('Notas rápidas')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Expandir MUSB')).not.toBeInTheDocument()
    gear.focus(); fireEvent.click(gear)
    expect(screen.getByRole('dialog', { name: 'Configurações' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('tab', { name: 'Organização' }))
    expect(screen.getByLabelText('Subir Calendário')).toBeInTheDocument()
    fireEvent.keyDown(document, { key: 'Escape' })
    await waitFor(() => expect(gear).toHaveFocus())
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('busca e grupos filtram atalhos preservando o lápis e a abertura', async () => {
    const api = mockApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: 'Trabalho' }))
    expect(screen.queryByLabelText('Editar Documentos')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Editar Perfil principal')).toBeInTheDocument()
    fireEvent.click(screen.getByText('Perfil principal'))
    expect(api.openShortcut).toHaveBeenCalledWith(id(5))
    fireEvent.change(screen.getByLabelText('Buscar atalhos'), { target: { value: 'não existe' } })
    expect(screen.getByText('Nenhum atalho neste filtro.')).toBeInTheDocument()
  })

  it('cria workspaces a partir dos atalhos e os destaca antes da grade', async () => {
    const state = fixture()
    state.shortcuts.push({ id: id(7), name: 'Começar trabalho', kind: 'workspace', target: 'workspace', iconDataUrl: null, groupId: null, workspaceItemIds: [id(5), id(6)] })
    const api = mockApi(state)
    render(<App />)
    const workspace = await screen.findByRole('button', { name: /Começar trabalho.*2 itens/i })
    fireEvent.click(workspace)
    expect(api.openShortcut).toHaveBeenCalledWith(id(7))
    fireEvent.click(screen.getByLabelText('Editar Começar trabalho'))
    expect(screen.getByRole('dialog', { name: 'Editar atalho' })).toBeInTheDocument()
    expect(screen.getByRole('checkbox', { name: /Perfil principal/i })).toBeChecked()
    expect(screen.getByRole('checkbox', { name: /Documentos/i })).toBeChecked()
  })

  it('cadastra itens, finaliza uma venda e marca a data no calendário', async () => {
    const api = mockApi()
    render(<App />)
    fireEvent.click(await screen.findByRole('button', { name: /Itens/i }))
    fireEvent.change(screen.getByLabelText('Item'), { target: { value: 'Café' } })
    fireEvent.change(screen.getByLabelText('Preço'), { target: { value: '60,00' } })
    fireEvent.click(screen.getAllByRole('button', { name: 'Adicionar' }).at(-1)!)
    await waitFor(() => expect(api.saveMarketProduct).toHaveBeenCalled())
    fireEvent.click(screen.getByLabelText('Fechar janela'))
    fireEvent.click(screen.getByRole('button', { name: /Venda/i }))
    fireEvent.change(screen.getByLabelText('Pesquisar item'), { target: { value: 'Caf' } })
    fireEvent.keyDown(screen.getByLabelText('Pesquisar item'), { key: 'Enter' })
    fireEvent.change(screen.getByLabelText('Qtd.'), { target: { value: '2' } })
    fireEvent.keyDown(screen.getByLabelText('Qtd.'), { key: 'Enter' })
    fireEvent.click(screen.getByRole('button', { name: 'Finalizar venda' }))
    await waitFor(() => expect(api.addMarketSale).toHaveBeenCalled())
    await waitFor(() => expect(screen.getAllByText(/20,00/).length).toBeGreaterThan(0))
    const purchaseDay = screen.getByTitle('1 compra(s)')
    fireEvent.click(purchaseDay)
    expect(screen.getByRole('dialog', { name: /Compras de/i })).toHaveTextContent('Café')
  })

  it('mostra o painel do topo com a letra acompanhando a música', async () => {
    const state = fixture()
    state.settings.edge = 'top'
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
    expect(screen.queryByLabelText('Abrir playlists')).not.toBeInTheDocument()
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

  it('não busca letras fora do painel do topo', async () => {
    const api = mockApi()
    render(<App />)
    await screen.findByText('Atalhos rápidos')
    act(() => api.emitMedia(spotifyMedia()))
    await new Promise(resolve => setTimeout(resolve, 1100))
    expect(api.getLyrics).not.toHaveBeenCalled()
  })

  it('mostra a segunda barra de tarefas embaixo e abre seus painéis', async () => {
    const state = fixture()
    state.settings.edge = 'bottom'
    const api = mockApi(state)
    render(<App />)
    const playlist = await screen.findByLabelText('Abrir playlists')
    expect(screen.queryByLabelText('Abrir volume')).not.toBeInTheDocument()
    expect(screen.queryByLabelText('Abrir mixer de volume')).not.toBeInTheDocument()
    expect(screen.queryByText('Atalhos rápidos')).not.toBeInTheDocument()
    act(() => api.emitMedia(spotifyMedia()))
    expect(screen.getByText('Música no Spotify')).toBeInTheDocument()
    const controls = document.querySelector('.bar-media-controls')
    const timeline = document.querySelector('.bar-timeline')
    expect(timeline && controls && (timeline.compareDocumentPosition(controls) & Node.DOCUMENT_POSITION_FOLLOWING)).toBeTruthy()
    const center = document.querySelector('.bar-center')!
    expect([...center.children].map(child => child.className)).toEqual(['bar-track', 'bar-timeline', 'bar-media-controls', 'bar-actions'])
    expect([...center.querySelectorAll('.bar-actions button')].map(button => button.getAttribute('aria-label'))).toEqual(['Abrir playlists', 'Abrir atalhos', 'Lançar gasto no Mercadinho', expect.stringMatching(/^Abrir Mercadinho, saldo/)])
    fireEvent.click(playlist)
    expect(api.openBarPopup).toHaveBeenCalledWith('playlists')
    fireEvent.click(screen.getByLabelText(/Abrir Mercadinho, saldo/))
    expect(api.openBarPopup).toHaveBeenCalledWith('market')
    fireEvent.click(screen.getByLabelText('Lançar gasto no Mercadinho'))
    expect(api.openBarPopup).toHaveBeenCalledWith('market-add')
    fireEvent.click(screen.getByLabelText('Abrir calendário'))
    expect(api.openBarPopup).toHaveBeenCalledWith('calendar')
  })

  it('mostra somente Spotify e vídeos MUSB, ignorando todas as outras sessões', async () => {
    const api = mockApi()
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    act(() => api.emitMedia({ ...spotifyMedia(), sessions: [...spotifyMedia().sessions, { ...spotifyMedia().sessions[0]!, id: 'chrome', source: 'Google.Chrome', title: 'Não mostrar' }, { ...spotifyMedia().sessions[0]!, id: 'unknown', source: 'unknown.exe', title: 'Não mostrar também' }] }))
    expect(await screen.findByText('Música no Spotify')).toBeInTheDocument()
    expect(screen.getAllByRole('tab')).toHaveLength(2)
    expect(screen.getByTitle('Spotify')).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByText('Não mostrar')).not.toBeInTheDocument()
    expect(screen.queryByText('Playlists')).not.toBeInTheDocument()
    fireEvent.click(screen.getByTitle('Vídeos da MUSB'))
    expect(screen.getByText('Playlists')).toBeInTheDocument()
  })

  it('edita e move vídeos; exclusão oferece desfazer', async () => {
    const api = mockApi()
    render(<App />)
    fireEvent.click(await screen.findByTitle('Vídeos da MUSB'))
    fireEvent.click(await screen.findByLabelText('Opções de Aula longa'))
    fireEvent.change(screen.getByLabelText('Título'), { target: { value: 'Aula renomeada' } })
    fireEvent.change(screen.getByLabelText('Playlist'), { target: { value: id(2) } })
    fireEvent.click(screen.getByText('Salvar alterações'))
    await waitFor(() => expect(api.updateFocusLink).toHaveBeenCalledWith(id(3), { name: 'Aula renomeada', playlistId: id(2) }))
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument())
    fireEvent.click(screen.getByRole('button', { name: /^Música/ }))
    fireEvent.click(await screen.findByLabelText('Opções de Aula renomeada'))
    fireEvent.click(screen.getByText('Remover vídeo'))
    fireEvent.click(await screen.findByText('Desfazer'))
    expect(await screen.findByLabelText('Opções de Aula renomeada')).toBeInTheDocument()
    expect(api.restoreFocusLink).toHaveBeenCalledWith(id(3))
  })

  it('preserva iframe durante buscas/modal, retoma em 25:21 e confirma volume/velocidade', async () => {
    const api = mockApi()
    render(<App />)
    fireEvent.click(await screen.findByTitle('Vídeos da MUSB'))
    fireEvent.click(await screen.findByLabelText('Reproduzir Aula longa'))
    const frame = document.querySelector('iframe')!
    const send = vi.spyOn(frame.contentWindow!, 'postMessage')
    const receive = (data: object) => act(() => { window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, origin: 'http://127.0.0.1:48763', data: { type: 'musb-youtube-state', ready: true, ...data } })) })
    receive({ videoId: null, status: 'cued', volume: 100, muted: false, playbackRate: 1, availableRates: [1, 1.5, 2] })
    await waitFor(() => expect(send).toHaveBeenCalledWith(expect.objectContaining({ command: 'load', startAtSeconds: 1521 }), 'http://127.0.0.1:48763'))
    receive({ videoId: 'dQw4w9WgXcQ', status: 'playing', positionSeconds: 1521, durationSeconds: 5400 })
    act(() => api.emitMedia(spotifyMedia()))
    expect(document.querySelector('iframe')).toBe(frame)
    fireEvent.change(screen.getByLabelText('Buscar vídeos'), { target: { value: 'nada' } })
    fireEvent.click(screen.getByLabelText('Abrir configurações'))
    fireEvent.keyDown(document, { key: 'Escape' })
    expect(document.querySelector('iframe')).toBe(frame)
    expect(send.mock.calls.filter(call => call[0].command === 'load')).toHaveLength(1)
    fireEvent.change(screen.getByLabelText('Velocidade do vídeo'), { target: { value: '1.5' } })
    await waitFor(() => expect(api.updateSettings).toHaveBeenCalledWith({ videoRate: 1.5 }))
    receive({ playbackRate: 1.5 })
    expect(screen.getByLabelText('Velocidade do vídeo')).toHaveValue('1.5')
    fireEvent.change(screen.getByLabelText('Volume do vídeo'), { target: { value: '35' } })
    fireEvent.pointerUp(screen.getByLabelText('Volume do vídeo'))
    await waitFor(() => expect(api.updateSettings).toHaveBeenCalledWith({ videoVolume: 35 }))
    fireEvent.click(screen.getByLabelText('Silenciar vídeo'))
    await waitFor(() => expect(api.updateSettings).toHaveBeenCalledWith({ videoMuted: true }))
    receive({ status: 'paused', videoId: 'dQw4w9WgXcQ', positionSeconds: 1541 })
    await waitFor(() => expect(api.updateFocusLinkProgress).toHaveBeenCalledWith(id(3), 1541, 5400))
    fireEvent.click(screen.getByLabelText('Voltar 10 segundos'))
    await waitFor(() => expect(api.updateFocusLinkProgress).toHaveBeenCalledWith(id(3), 1531, 5400))
    fireEvent.click(screen.getByLabelText('Encerrar vídeo'))
    await waitFor(() => expect(document.querySelector('iframe')).not.toBeInTheDocument())
    expect(await screen.findByText('Escolha um vídeo salvo')).toBeInTheDocument()
    expect(api.mediaControl).not.toHaveBeenCalled()
  })

  it('retorna à biblioteca de vídeos quando o vídeo MUSB termina', async () => {
    const api = mockApi()
    render(<App />)
    await screen.findByLabelText('Abrir configurações')
    fireEvent.click(screen.getByTitle('Vídeos da MUSB'))
    fireEvent.click(screen.getByLabelText('Reproduzir Aula longa'))
    const frame = document.querySelector('iframe')!
    act(() => { window.dispatchEvent(new MessageEvent('message', { source: frame.contentWindow, origin: 'http://127.0.0.1:48763', data: { type: 'musb-youtube-state', ready: true, videoId: 'dQw4w9WgXcQ', status: 'ended', positionSeconds: 180, durationSeconds: 180 } })) })
    await waitFor(() => expect(document.querySelector('iframe')).not.toBeInTheDocument())
    expect(screen.getByText('Escolha um vídeo salvo')).toBeInTheDocument()
    expect(api.updateFocusLinkProgress).toHaveBeenCalledWith(id(3), 0, 180)
  })
})
