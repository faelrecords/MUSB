import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { createPortal } from 'react-dom'
import {
  AppWindow,
  BatteryFull,
  BatteryLow,
  BatteryMedium,
  BatteryWarning,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  CalendarDays,
  Chrome,
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Eye,
  EyeOff,
  File,
  Folder,
  Folders,
  Gauge,
  Globe2,
  Layers3,
  ListMusic,
  Headphones,
  Keyboard,
  Music2,
  MoreHorizontal,
  Monitor,
  Mouse,
  Palette,
  Package,
  ShoppingBasket,
  Volume2,
  VolumeX,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  RotateCw,
  Settings2,
  SlidersHorizontal,
  SkipBack,
  SkipForward,
  Trash2,
  Video,
  X
} from 'lucide-react'
import { extrapolatedPosition, relativeVideoPosition, safeVideoResumePosition } from '../../shared/media'
import { classifyMediaSource } from '../../shared/mediaSource'
import { activeThemeVisualStyle, builtInThemes, themeCssVariables } from '../../shared/themes'
import type { YoutubeCommand, YoutubeState } from '../../shared/player'
import type {
  AppSnapshot,
  AudioSession,
  AudioSnapshot,
  CardId,
  ChromeProfile,
  DisplayOption,
  FocusLinkDraft,
  FocusLink,
  ShortcutGroup,
  FolderOpenMode,
  MediaPlaylist,
  MediaSession,
  MediaSnapshot,
  MarketPurchase,
  MarketPurchaseDraft,
  MarketProduct,
  MarketSnapshot,
  PeripheralBatteryDevice,
  PeripheralBatterySnapshot,
  Settings,
  ThemePreset,
  ShortcutDraft,
  ShortcutItem,
  ShortcutKind
} from '../../shared/types'

const emptyMedia: MediaSnapshot = { available: false, currentSessionId: null, sessions: [] }
const emptyAudio: AudioSnapshot = { available: false, sessions: [] }
const emptyMarket: MarketSnapshot = { defaultLimitCents: 10000, currentCycle: { id: 0, limitCents: 10000, spentCents: 0, balanceCents: 10000, openedAt: new Date(0).toISOString() }, purchases: [], products: [] }
const emptyPeripheralBatteries: PeripheralBatterySnapshot = { available: false, devices: [], updatedAt: 0 }

function formatSeconds(value: number): string {
  const seconds = Math.max(0, Math.floor(value))
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
}

const money = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

function formatMoney(cents: number): string {
  return money.format(cents / 100)
}

function localDateKey(value: string | number | Date): string {
  const date = new Date(value)
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
}

function toDatetimeLocal(value: string): string {
  const date = new Date(value)
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

function parseMoney(value: string): number {
  const compact = value.trim().replace(/\s|R\$/gi, '')
  const normalized = compact.includes(',') ? compact.replace(/\./g, '').replace(',', '.') : compact
  const amount = Number(normalized)
  return Number.isFinite(amount) ? Math.round(amount * 100) : 0
}

function BrandMark({ size = 20 }: { size?: number }) {
  return <svg className="musb-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" /><path d="M5.5 23.5v-15h4l5 7.1 5-7.1h3.6v15h-4V15l-4.6 6.2L9.8 15v8.5z" /><path className="mark-rail" d="M26 5.5h2.8v21H26z" /></svg>
}

function sourceName(source: string): string {
  return classifyMediaSource(source).label
}

function TrafficControls({ onClose }: { onClose(): void }) {
  return <div className="traffic-lights" aria-label="Controles da MUSB"><button className="traffic-close" onClick={onClose} aria-label="Ocultar MUSB" title="Ocultar para a bandeja" /></div>
}

export function App() {
  const [state, setState] = useState<AppSnapshot | null>(null)
  const [media, setMedia] = useState<MediaSnapshot>(emptyMedia)
  const [audio, setAudio] = useState<AudioSnapshot>(emptyAudio)
  const [market, setMarket] = useState<MarketSnapshot>(emptyMarket)
  const [peripheralBatteries, setPeripheralBatteries] = useState<PeripheralBatterySnapshot>(emptyPeripheralBatteries)
  const [selectedSessionId, setSelectedSessionId] = useState<string | null>('__spotify__')
  const [playingVideoId, setPlayingVideoId] = useState<string | null>(null)
  const [now, setNow] = useState(Date.now())
  const [shortcutEditor, setShortcutEditor] = useState<ShortcutItem | 'new' | null>(null)
  const [addingFocusLink, setAddingFocusLink] = useState(false)
  const [playlistEditor, setPlaylistEditor] = useState<MediaPlaylist | 'new' | null>(null)
  const [toast, setToast] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    window.localStorage.removeItem('musb.rpg.save.v1')
    window.localStorage.removeItem('musb.rpg.collapsed')
    void window.musb.getState().then(setState)
    void window.musb.getMarket().then(setMarket)
    void window.musb.getPeripheralBatteries().then(setPeripheralBatteries)
    const stopState = window.musb.onState(setState)
    const stopMedia = window.musb.onMedia((next) => {
      const sessions = next.sessions.filter((session) => classifyMediaSource(session.source).kind === 'spotify')
      setMedia({ ...next, available: sessions.length > 0, currentSessionId: sessions.some(session => session.id === next.currentSessionId) ? next.currentSessionId : sessions[0]?.id || null, sessions })
    })
    const stopAudio = window.musb.onAudio(setAudio)
    const stopMarket = window.musb.onMarket(setMarket)
    const stopPeripheralBatteries = window.musb.onPeripheralBatteries(setPeripheralBatteries)
    const stopNavigate = window.musb.onNavigate((section) => { if (section === 'settings') setSettingsOpen(true) })
    const stopFloatingClose = window.musb.onFloatingCloseRequest(() => window.dispatchEvent(new Event('musb-close-video')))
    // The interface only shows hours and minutes, so it is redrawn when the minute changes.
    const timer = window.setInterval(() => setNow(current => Math.floor(Date.now() / 60_000) === Math.floor(current / 60_000) ? current : Date.now()), 1_000)
    return () => {
      stopState()
      stopMedia()
      stopAudio()
      stopMarket()
      stopPeripheralBatteries()
      stopNavigate()
      stopFloatingClose()
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3_500)
    return () => window.clearTimeout(timer)
  }, [toast])


  const selectedSession = useMemo(
    () => {
      if (selectedSessionId !== '__spotify__') return null
      return media.sessions.find((session) => session.id === media.currentSessionId) || media.sessions.find((session) => session.playbackStatus === 'playing') || media.sessions[0] || null
    },
    [media.currentSessionId, media.sessions, selectedSessionId]
  )

  useEffect(() => {
    if (!state) return
    for (const [name, value] of Object.entries(themeCssVariables(state.settings))) {
      if (typeof value === 'string' || typeof value === 'number') document.documentElement.style.setProperty(name, String(value))
    }
    document.documentElement.dataset.themeStyle = activeThemeVisualStyle(state.settings)
  }, [state?.settings])

  if (!state) return <div className="loading" aria-label="Carregando MUSB"><span /></div>

  const invoke = async (operation: () => Promise<AppSnapshot>) => {
    try {
      setState(await operation())
      return true
    } catch (error) {
      setToast(error instanceof Error ? error.message : String(error))
      return false
    }
  }

  const route = window.location.hash.slice(1)
  if (route.startsWith('floating=')) {
    const activeId = decodeURIComponent(route.slice('floating='.length))
    return <div className="floating-shell" style={themeCssVariables(state.settings)}><div className="floating-drag"><BrandMark size={17} /><strong>Vídeos MUSB</strong><button onClick={() => window.dispatchEvent(new Event('musb-close-video'))} aria-label="Fechar player"><X size={16} /></button></div><YoutubePlayerPane state={state} activeItemId={playingVideoId || activeId} onPlay={setPlayingVideoId} onState={setState} onToast={setToast} onCloseVideo={() => void window.musb.closeFloatingVideo()} />{toast && <div className="floating-toast">{toast}</div>}</div>
  }
  if (route.startsWith('popup=')) {
    const section = route.slice('popup='.length)
    const pop = section === 'shortcuts' ? <LauncherCard state={state} onState={setState} onToast={setToast} onAdd={() => setShortcutEditor('new')} onEdit={setShortcutEditor} />
      : section === 'market' || section === 'market-add' ? <MarketCard market={market} onMarket={setMarket} onToast={setToast} initialOpen={section === 'market-add'} />
      : section === 'calendar' ? <CalendarCard now={now} market={market} onMarket={setMarket} onToast={setToast} />
      : section === 'audio' ? <AudioMixerCard snapshot={audio} state={state} onState={setState} onToast={setToast} />
      : section === 'volume' ? <QuickVolumePanel snapshot={audio} state={state} onToast={setToast} />
      : section === 'playlists' ? <section className="card"><FocusLinksPanel state={state} onState={setState} onToast={setToast} onAdd={() => setAddingFocusLink(true)} onPlay={id => void window.musb.openFloatingVideo(id)} onAddPlaylist={() => setPlaylistEditor('new')} onEditPlaylist={setPlaylistEditor} /></section>
      : null
    return <div className="popup-shell" style={themeCssVariables(state.settings)}>{pop}
      {section === 'settings' && <SettingsModal state={state} onState={setState} onToast={setToast} onClose={() => window.close()} />}
      {shortcutEditor && <ShortcutDialog groups={state.shortcutGroups} shortcuts={state.shortcuts} displays={state.displays} initial={shortcutEditor === 'new' ? null : shortcutEditor} onClose={() => setShortcutEditor(null)} onSave={async draft => { if (await invoke(() => shortcutEditor === 'new' ? window.musb.addShortcut(draft) : window.musb.updateShortcut({ ...shortcutEditor, ...draft }))) setShortcutEditor(null) }} onDelete={shortcutEditor === 'new' ? undefined : async () => { if (await invoke(() => window.musb.removeShortcut(shortcutEditor.id))) setShortcutEditor(null) }} />}
      {addingFocusLink && <FocusLinkDialog selectedPlaylistId={state.settings.selectedPlaylistId} playlists={state.playlists} onClose={() => setAddingFocusLink(false)} onSave={async draft => { if (await invoke(() => window.musb.addFocusLink(draft))) setAddingFocusLink(false) }} />}
      {playlistEditor && <PlaylistDialog initial={playlistEditor === 'new' ? null : playlistEditor} onClose={() => setPlaylistEditor(null)} onSave={async name => { if (await invoke(() => playlistEditor === 'new' ? window.musb.addPlaylist(name) : window.musb.renamePlaylist(playlistEditor.id, name))) setPlaylistEditor(null) }} onDelete={playlistEditor === 'new' ? undefined : async () => { if (await invoke(() => window.musb.removePlaylist(playlistEditor.id))) setPlaylistEditor(null) }} />}
      {toast && <button className="toast" onClick={() => setToast(null)}>{toast}<X size={14} /></button>}
    </div>
  }
  if (state.settings.edge === 'top' || state.settings.edge === 'bottom') {
    const spotifySession = media.sessions.find(session => session.id === media.currentSessionId) || media.sessions.find(session => session.playbackStatus === 'playing') || media.sessions[0] || null
    return <HorizontalBar state={state} session={spotifySession} market={market} peripherals={peripheralBatteries} now={now} onState={setState} onToast={setToast} />
  }

  return (
    <aside className={`sidebar expanded edge-${state.settings.edge}`} style={themeCssVariables(state.settings)}>
      <div className="surface">
          <ExpandedView
            state={state}
            media={media}
            audio={audio}
            market={market}
            peripherals={peripheralBatteries}
            session={selectedSession}
            selectedSessionId={selectedSessionId}
            now={now}
            onSelectSession={setSelectedSessionId}
            onState={setState}
            onMarket={setMarket}
            onToast={setToast}
            onAddShortcut={() => setShortcutEditor('new')}
            onEditShortcut={setShortcutEditor}
            onAddFocusLink={() => setAddingFocusLink(true)}
            playingVideoId={playingVideoId}
            onPlayVideo={(id) => { setPlayingVideoId(id); setSelectedSessionId('__chrome__') }}
            onCloseVideo={() => setPlayingVideoId(null)}
            onAddPlaylist={() => setPlaylistEditor('new')}
            onEditPlaylist={(playlist) => setPlaylistEditor(playlist)}
            onHide={() => void window.musb.hideSidebar()}
            onOpenSettings={() => setSettingsOpen(true)}
            settingsButtonRef={settingsButton}
          />
        <footer className={`app-footer${state.settings.quickDisplaySwitch ? ' quick-display-enabled' : ''}`}>
          {state.settings.quickDisplaySwitch && <QuickDisplaySwitch state={state} onState={setState} onToast={setToast} />}
          <PeripheralBatteryStrip snapshot={peripheralBatteries} />
        </footer>
        {settingsOpen && <SettingsModal state={state} onState={setState} onToast={setToast} onClose={() => { setSettingsOpen(false); requestAnimationFrame(() => settingsButton.current?.focus()) }} />}
        {shortcutEditor && (
          <ShortcutDialog
            groups={state.shortcutGroups}
            shortcuts={state.shortcuts}
            displays={state.displays}
            initial={shortcutEditor === 'new' ? null : shortcutEditor}
            onClose={() => setShortcutEditor(null)}
            onSave={async (draft) => {
              if (await invoke(() => shortcutEditor === 'new' ? window.musb.addShortcut(draft) : window.musb.updateShortcut({ ...shortcutEditor, ...draft }))) setShortcutEditor(null)
            }}
            onDelete={shortcutEditor === 'new' ? undefined : async () => {
              if (await invoke(() => window.musb.removeShortcut(shortcutEditor.id))) setShortcutEditor(null)
            }}
          />
        )}
        {addingFocusLink && (
          <FocusLinkDialog
            selectedPlaylistId={state.settings.selectedPlaylistId}
            playlists={state.playlists}
            onClose={() => setAddingFocusLink(false)}
            onSave={async (draft) => {
              if (await invoke(() => window.musb.addFocusLink(draft))) setAddingFocusLink(false)
            }}
          />
        )}
        {playlistEditor && (
          <PlaylistDialog
            initial={playlistEditor === 'new' ? null : playlistEditor}
            onClose={() => setPlaylistEditor(null)}
            onSave={async (name) => {
              if (await invoke(() => playlistEditor === 'new' ? window.musb.addPlaylist(name) : window.musb.renamePlaylist(playlistEditor.id, name))) setPlaylistEditor(null)
            }}
            onDelete={playlistEditor === 'new' ? undefined : async () => {
              if (await invoke(() => window.musb.removePlaylist(playlistEditor.id))) setPlaylistEditor(null)
            }}
          />
        )}
        {toast && (
          <button className="toast" onClick={() => setToast(null)} aria-label="Fechar aviso">
            {toast}<X size={14} />
          </button>
        )}
      </div>
    </aside>
  )
}

function HorizontalBar({ state, session, market, peripherals, now, onState, onToast }: { state: AppSnapshot; session: MediaSession | null; market: MarketSnapshot; peripherals: PeripheralBatterySnapshot; now: number; onState(state: AppSnapshot): void; onToast(message: string): void }) {
  const open = (section: Parameters<typeof window.musb.openBarPopup>[0]) => void window.musb.openBarPopup(section)
  const control = (command: 'previous' | 'toggle' | 'next') => void window.musb.mediaControl(session?.id || null, command).catch(error => onToast(String(error)))
  const date = new Date(now)
  return <div className={`horizontal-bar edge-${state.settings.edge}`} style={themeCssVariables(state.settings)}>
    <div className="horizontal-surface">
      <button className="bar-brand" onClick={() => open('settings')} title="Configurações da MUSB"><BrandMark size={25} /></button>
      <div className="bar-center">
        <div className="bar-track"><SourceGlyph source="spotify.exe" /><span title={session ? `${session.title} — ${session.artist}` : 'Spotify não está tocando'}>{session ? session.title || 'Música sem título' : 'Spotify não está tocando'}</span></div>
        {session ? <div className="bar-timeline"><MediaTimeline session={session} onToast={onToast} /></div> : <div className="bar-timeline bar-timeline-empty" aria-hidden="true" />}
        <div className="bar-media-controls"><button onClick={() => control('previous')} disabled={!session?.capabilities.previous} aria-label="Anterior"><SkipBack size={14} /></button><button onClick={() => control('toggle')} disabled={!session?.capabilities.toggle} aria-label={session?.playbackStatus === 'playing' ? 'Pausar' : 'Reproduzir'}>{session?.playbackStatus === 'playing' ? <Pause size={15} /> : <Play size={15} />}</button><button onClick={() => control('next')} disabled={!session?.capabilities.next} aria-label="Próxima"><SkipForward size={14} /></button></div>
        <div className="bar-actions">
          <button onClick={() => open('playlists')} title="Playlists" aria-label="Abrir playlists"><ListMusic size={18} /></button>
          <button onClick={() => open('shortcuts')} title="Atalhos" aria-label="Abrir atalhos"><Gauge size={18} /></button>
          <div className="bar-market"><button onClick={() => open('market-add')} title="Lançar gasto no Mercadinho" aria-label="Lançar gasto no Mercadinho"><ShoppingBasket size={17} /><Plus size={9} /></button><button onClick={() => open('market')} title="Ver Mercadinho" aria-label={`Abrir Mercadinho, saldo ${formatMoney(market.currentCycle.balanceCents)}`}>{formatMoney(market.currentCycle.balanceCents)}</button></div>
        </div>
        {state.displays.length > 1 && <QuickDisplaySwitch state={state} onState={onState} onToast={onToast} showEdges={false} />}
        <PeripheralBatteryStrip snapshot={peripherals} compact />
      </div>
      <button className="bar-date" onClick={() => open('calendar')} aria-label="Abrir calendário" title={date.toLocaleDateString('pt-BR', { weekday: 'long', day: '2-digit', month: 'long', year: 'numeric' })}><strong>{date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</strong><span>{date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: 'numeric' })}</span></button>
    </div>
  </div>
}

function PeripheralBatteryStrip({ snapshot, compact = false }: { snapshot: PeripheralBatterySnapshot; compact?: boolean }) {
  if (!snapshot.devices.length) return null
  return <div className={`peripheral-batteries ${compact ? 'compact' : ''}`} aria-label="Bateria dos periféricos Bluetooth">{snapshot.devices.map(device => <PeripheralBatteryItem key={device.id} device={device} />)}</div>
}

function QuickDisplaySwitch({ state, onState, onToast, showEdges = true }: { state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void; showEdges?: boolean }) {
  const selectedId = state.settings.displayId || state.displays.find(display => display.primary)?.id
  const select = async (displayId: string, edge?: Settings['edge']) => {
    try { onState(await window.musb.updateSettings(edge ? { displayId, edge } : { displayId })) }
    catch (error) { onToast(error instanceof Error ? error.message : String(error)) }
  }
  return <div className={`quick-display-switch${showEdges ? '' : ' horizontal-display-switch'}`} role="group" aria-label="Troca rápida de monitor">
    {state.displays.map((display, index) => <div className="quick-display-target" key={display.id}>
      <button className={`quick-display-monitor${selectedId === display.id ? ' selected' : ''}`} aria-label={`Mover para o monitor ${index + 1}`} title={`Monitor ${index + 1}${display.primary ? ' · principal' : ''}`} onClick={() => void select(display.id)}><Monitor size={20} /><b>{index + 1}</b></button>
      {showEdges && <div className="quick-display-edges" role="group" aria-label={`Posição no monitor ${index + 1}`}>
        {([
          ['top', ArrowUp, 'em cima'],
          ['left', ArrowLeft, 'à esquerda'],
          ['right', ArrowRight, 'à direita'],
          ['bottom', ArrowDown, 'embaixo']
        ] as const).map(([edge, Icon, label]) => <button key={edge} className={`${edge} ${selectedId === display.id && state.settings.edge === edge ? 'selected' : ''}`} aria-label={`Mover para monitor ${index + 1} ${label}`} title={`${label} no monitor ${index + 1}`} onClick={() => void select(display.id, edge)}><Icon size={14} /></button>)}
        <span><Monitor size={22} /><b>{index + 1}</b></span>
      </div>}
    </div>)}
  </div>
}

function PeripheralBatteryItem({ device }: { device: PeripheralBatteryDevice }) {
  const tone = device.batteryLevel <= 15 ? 'critical' : device.batteryLevel <= 50 ? 'warning' : 'healthy'
  const DeviceIcon = device.kind === 'mouse' ? Mouse : device.kind === 'keyboard' ? Keyboard : device.kind === 'headset' ? Headphones : AppWindow
  const BatteryIcon = device.batteryLevel <= 15 ? BatteryWarning : device.batteryLevel <= 35 ? BatteryLow : device.batteryLevel <= 70 ? BatteryMedium : BatteryFull
  return <span className={`peripheral-battery ${tone}`} title={`${device.name}: ${device.batteryLevel}%`} aria-label={`${device.name}, bateria ${device.batteryLevel}%`}><DeviceIcon className="peripheral-device-icon" size={15} /><BatteryIcon className="peripheral-level-icon" size={14} /><strong>{device.batteryLevel}%</strong></span>
}

function QuickVolumePanel({ snapshot, state, onToast }: { snapshot: AudioSnapshot; state: AppSnapshot; onToast(message: string): void }) {
  const sessions = snapshot.sessions.filter(item => !state.settings.hiddenAudioApps.some(hidden => hidden.id === item.processName.toLowerCase()))
  const session = sessions.find(item => classifyMediaSource(item.processName).kind === 'spotify') || sessions[0]
  const [volume, setVolume] = useState(session?.volume || 0)
  useEffect(() => setVolume(session?.volume || 0), [session?.id, session?.volume])
  return <section className="card quick-volume"><div className="section-heading"><span><Volume2 size={16} /> Volume rápido</span></div>{session ? <><strong>{session.name}</strong><div><button aria-label={session.muted ? 'Ativar som' : 'Silenciar'} onClick={() => void window.musb.setAudioMuted(session.id, !session.muted).catch(error => onToast(String(error)))}>{session.muted ? <VolumeX size={18} /> : <Volume2 size={18} />}</button><input type="range" aria-label={`Volume de ${session.name}`} min={0} max={100} value={volume} onChange={event => { const value = Number(event.target.value); setVolume(value); void window.musb.setAudioVolume(session.id, value).catch(error => onToast(String(error))) }} /><output>{volume}%</output></div><small>Controle individual do aplicativo. Use o ícone do mixer para ver todos.</small></> : <div className="audio-empty">Nenhum aplicativo com áudio ativo.</div>}</section>
}

interface ExpandedProps {
  state: AppSnapshot
  media: MediaSnapshot
  audio: AudioSnapshot
  market: MarketSnapshot
  peripherals: PeripheralBatterySnapshot
  session: MediaSession | null
  selectedSessionId: string | null
  now: number
  onSelectSession(id: string): void
  onState(state: AppSnapshot): void
  onMarket(market: MarketSnapshot): void
  onToast(message: string): void
  onAddShortcut(): void
  onEditShortcut(item: ShortcutItem): void
  onAddFocusLink(): void
  playingVideoId: string | null
  onPlayVideo(id: string): void
  onCloseVideo(): void
  onAddPlaylist(): void
  onEditPlaylist(playlist: MediaPlaylist): void
  onHide(): void
  onOpenSettings(): void
  settingsButtonRef: RefObject<HTMLButtonElement | null>
}

function ExpandedView(props: ExpandedProps) {
  const { state, now } = props
  const scrollRef = useRef<HTMLElement>(null)
  const savedScrollTop = useRef(0)
  useLayoutEffect(() => {
    if (scrollRef.current) scrollRef.current.scrollTop = savedScrollTop.current
  }, [state])
  const toggleCard = async (card: CardId) => {
    const collapsed = state.settings.collapsedCards.includes(card)
    props.onState(await window.musb.updateSettings({
      collapsedCards: collapsed ? state.settings.collapsedCards.filter((item) => item !== card) : [...state.settings.collapsedCards, card]
    }))
  }
  const renderCard = (card: CardId) => {
    if (card === 'media') return <MediaCard {...props} />
    if (card === 'shortcuts') return <LauncherCard state={state} onState={props.onState} onToast={props.onToast} onAdd={props.onAddShortcut} onEdit={props.onEditShortcut} />
    if (card === 'audio') return <AudioMixerCard snapshot={props.audio} state={state} onState={props.onState} onToast={props.onToast} />
    if (card === 'market') return <MarketCard market={props.market} onMarket={props.onMarket} onToast={props.onToast} />
    return <CalendarCard now={now} market={props.market} onMarket={props.onMarket} onToast={props.onToast} />
  }
  return (
    <div className="expanded-layout">
      <header className="app-header">
        <TrafficControls onClose={props.onHide} />
        <div className="header-time"><strong>{new Date(now).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</strong><span>{new Date(now).toLocaleDateString('pt-BR', { weekday: 'short', day: '2-digit', month: 'short' }).replaceAll('.', '')}</span></div>
        <button ref={props.settingsButtonRef} className="icon-button header-settings" aria-label="Abrir configurações" title="Configurações" onClick={props.onOpenSettings}><Settings2 size={18} /></button>
      </header>
      <main className="content-scroll" ref={scrollRef} onScroll={(event) => { savedScrollTop.current = event.currentTarget.scrollTop }}>
        {state.settings.cardOrder.map((card) => {
          const collapsed = state.settings.collapsedCards.includes(card)
          return <div className={`card-slot ${collapsed ? 'collapsed' : ''}`} key={card}><button className="card-collapse" onClick={() => void toggleCard(card)} title={collapsed ? 'Expandir card' : 'Recolher card'} aria-label={collapsed ? 'Expandir card' : 'Recolher card'}><ChevronRight size={13} /></button>{renderCard(card)}</div>
        })}
      </main>
    </div>
  )
}

function SourceGlyph({ source }: { source: string }) {
  const kind = classifyMediaSource(source).kind
  if (kind === 'spotify') return <svg className="spotify-glyph" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" /><path d="M6.5 9.2c3.9-1.1 8.3-.7 11.1.9M7.2 12.3c3.3-.8 7-.5 9.6.8M8 15.3c2.7-.6 5.6-.3 7.8.7" /></svg>
  if (kind === 'chrome') return <svg className="chrome-glyph" viewBox="0 0 24 24" aria-hidden="true"><path className="chrome-red" d="M12 2a10 10 0 0 1 8.7 5H11.4a5 5 0 0 0-4.3 2.5L4.2 4.7A10 10 0 0 1 12 2Z" /><path className="chrome-green" d="M20.7 7A10 10 0 0 1 12 22l4.7-8.1A5 5 0 0 0 16.4 7Z" /><path className="chrome-yellow" d="M12 22A10 10 0 0 1 4.2 4.7l4.7 8.1A5 5 0 0 0 12 17Z" /><circle cx="12" cy="12" r="4" /></svg>
  if (kind !== 'unknown') return <span className={`source-letter source-${kind}`} aria-hidden="true">{{ edge: 'e', firefox: 'f', brave: 'B', opera: 'O', vivaldi: 'V' }[kind]}</span>
  return <Music2 size={16} />
}

function audioAppId(session: Pick<AudioSession, 'processName' | 'name'>): string {
  return (session.processName.trim() || session.name.trim()).toLocaleLowerCase('pt-BR')
}

function audioSessionId(session: AudioSession, duplicateApps: Set<string>): string {
  const appId = audioAppId(session)
  return duplicateApps.has(appId) ? `session:${session.id}` : appId
}

function AudioMixerCard({ snapshot, state, onState, onToast }: { snapshot: AudioSnapshot; state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void }) {
  const [showHidden, setShowHidden] = useState(false)
  const appCounts = new Map<string, number>()
  snapshot.sessions.forEach(session => appCounts.set(audioAppId(session), (appCounts.get(audioAppId(session)) || 0) + 1))
  const duplicateApps = new Set([...appCounts].filter(([, count]) => count > 1).map(([id]) => id))
  const hidden = new Set(state.settings.hiddenAudioApps.map(item => item.id))
  const sessions = snapshot.sessions.filter(session => !hidden.has(audioSessionId(session, duplicateApps)))
  const hide = async (session: AudioSession, displayName: string) => {
    const id = audioSessionId(session, duplicateApps)
    if (!id) return
    try {
      const hiddenAudioApps = [...state.settings.hiddenAudioApps.filter(item => item.id !== id), { id, name: displayName }]
      onState(await window.musb.updateSettings({ hiddenAudioApps }))
      onToast(`${displayName} foi ocultado do mixer.`)
    } catch (error) { onToast(error instanceof Error ? error.message : 'Não foi possível ocultar o aplicativo.') }
  }
  const restore = async (id: string, name: string) => {
    try {
      const hiddenAudioApps = state.settings.hiddenAudioApps.filter(item => item.id !== id)
      onState(await window.musb.updateSettings({ hiddenAudioApps }))
      onToast(`${name} voltou ao mixer.`)
      if (!hiddenAudioApps.length) setShowHidden(false)
    } catch (error) { onToast(error instanceof Error ? error.message : 'Não foi possível restaurar o aplicativo.') }
  }
  return <section className="card" id="audio">
    <div className="section-heading"><span><Volume2 size={16} /> Mixer de volume</span><div className="audio-counts"><span aria-label={`Apps visíveis: ${sessions.length}`} title={`${sessions.length} visível(is)`}><Eye size={13} />{sessions.length}</span><button onClick={() => setShowHidden(true)} disabled={!state.settings.hiddenAudioApps.length} aria-label={`Apps ocultos: ${state.settings.hiddenAudioApps.length}`} title="Gerenciar apps ocultos"><EyeOff size={13} />{state.settings.hiddenAudioApps.length}</button></div></div>
    {sessions.length ? <div className="audio-session-list">{sessions.map(session => {
      const siblings = snapshot.sessions.filter(item => audioAppId(item) === audioAppId(session))
      const displayName = siblings.length > 1 ? `${session.name} · Sessão ${siblings.findIndex(item => item.id === session.id) + 1}` : session.name
      return <AudioSessionRow key={session.id} session={session} displayName={displayName} onHide={() => void hide(session, displayName)} />
    })}</div> : <div className="audio-empty"><VolumeX size={20} /><span>{snapshot.available ? (state.settings.hiddenAudioApps.length ? 'Todos os apps ativos estão ocultos.' : 'Nenhum app usando áudio agora.') : 'Mixer de áudio indisponível.'}</span></div>}
    {showHidden && <Modal title="Apps ocultos do mixer" onClose={() => setShowHidden(false)}><HiddenAudioAppsList items={state.settings.hiddenAudioApps} onRestore={(id, name) => void restore(id, name)} /></Modal>}
  </section>
}

function AudioSessionRow({ session, displayName, onHide }: { session: AudioSession; displayName: string; onHide(): void }) {
  const [volume, setVolume] = useState(session.volume)
  useEffect(() => setVolume(session.volume), [session.volume])
  const setMuted = () => void window.musb.setAudioMuted(session.id, !session.muted)
  return <div className="audio-session-row">
    <button className="audio-app-icon" onClick={onHide} aria-label={`Ocultar ${displayName} do mixer`} title="Ocultar somente esta sessão do mixer">{session.iconDataUrl ? <img src={session.iconDataUrl} alt="" /> : <AppWindow size={18} />}</button>
    <div className="audio-session-control">
      <div className="audio-session-label"><strong title={displayName}>{displayName}</strong><output>{session.muted ? 'Mudo' : `${volume}%`}</output></div>
      <input className="audio-volume-slider" type="range" min={0} max={100} step={1} value={volume} aria-label={`Volume de ${displayName}`} style={{ '--audio-volume': `${volume}%` } as React.CSSProperties} onChange={event => { const next = Number(event.target.value); setVolume(next); void window.musb.setAudioVolume(session.id, next) }} />
    </div>
    <button className={session.muted ? 'audio-mute muted' : 'audio-mute'} onClick={setMuted} aria-label={`${session.muted ? 'Ativar' : 'Silenciar'} ${displayName}`} title={session.muted ? 'Ativar som' : 'Silenciar'}>{session.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
  </div>
}

function MediaCard({ session, selectedSessionId, onSelectSession, state, onState, onToast, onAddFocusLink, playingVideoId, onPlayVideo, onCloseVideo, onAddPlaylist, onEditPlaylist }: ExpandedProps) {
  const run = (command: 'previous' | 'toggle' | 'next') => void window.musb.mediaControl(session?.id || null, command)
  const chromeSelected = selectedSessionId === '__chrome__'
  const spotifySelected = selectedSessionId === '__spotify__'
  const youtubeSelected = chromeSelected && Boolean(playingVideoId)
  const source = session ? classifyMediaSource(session.source) : null
  return (
    <section className="card" id="media">
      <div className="section-heading"><span><Music2 size={16} /> Agora tocando</span><div className="media-heading-actions"><small>{chromeSelected ? 'Vídeos MUSB' : 'Spotify'}</small></div></div>
      <div className="media-source-tabs" role="tablist" aria-label="Fonte de mídia">
        <button className={spotifySelected ? 'active' : ''} onClick={() => onSelectSession('__spotify__')} role="tab" aria-selected={spotifySelected} title="Spotify"><SourceGlyph source="spotify.exe" /></button>
        <button className={chromeSelected ? 'active' : ''} onClick={() => onSelectSession('__chrome__')} role="tab" aria-selected={chromeSelected} title="Vídeos da MUSB"><SourceGlyph source="chrome.exe" /></button>
      </div>
      {youtubeSelected ? (
        <YoutubePlayerPane state={state} activeItemId={playingVideoId} onPlay={onPlayVideo} onState={onState} onToast={onToast} onCloseVideo={onCloseVideo} />
      ) : spotifySelected && session ? (
        <>
          <div className="media-main">
            <div className={`album-disc ${source?.browser ? 'browser-artwork' : ''} ${source?.kind === 'spotify' && session.playbackStatus === 'playing' ? 'spinning' : ''}`} style={session.artworkDataUrl ? { backgroundImage: `url(${session.artworkDataUrl})` } : undefined}>
              {!session.artworkDataUrl && <SourceGlyph source={session.source} />}
              {!source?.browser && <i />}
            </div>
            <div className="media-copy"><strong title={session.title}>{session.title || 'Mídia sem título'}</strong><span title={session.artist}>{session.artist || sourceName(session.source)}</span></div>
          </div>
          <MediaTimeline session={session} onToast={onToast} />
          <div className="media-controls">
            <button onClick={() => run('previous')} disabled={!session.capabilities.previous} aria-label="Anterior"><SkipBack size={19} /></button>
            <button className="play-button" onClick={() => run('toggle')} disabled={!session.capabilities.toggle} aria-label={session.playbackStatus === 'playing' ? 'Pausar' : 'Reproduzir'}>
              {session.playbackStatus === 'playing' ? <Pause size={21} /> : <Play size={21} />}
            </button>
            <button onClick={() => run('next')} disabled={!session.capabilities.next} aria-label="Próxima"><SkipForward size={19} /></button>
          </div>
        </>
      ) : (
        <div className="empty-state">{chromeSelected ? <SourceGlyph source="chrome.exe" /> : <SourceGlyph source="spotify.exe" />}<strong>{chromeSelected ? 'Escolha um vídeo salvo' : 'Spotify não está tocando'}</strong><span>{chromeSelected ? 'Selecione um vídeo em uma playlist abaixo.' : 'Inicie uma música no Spotify para controlá-la aqui.'}</span></div>
      )}
      {chromeSelected && <FocusLinksPanel state={state} onState={onState} onToast={onToast} onAdd={onAddFocusLink} onPlay={onPlayVideo} onAddPlaylist={onAddPlaylist} onEditPlaylist={onEditPlaylist} />}
    </section>
  )
}


function YoutubePlayerPane({ state, activeItemId, onPlay, onState, onToast, onCloseVideo }: { state: AppSnapshot; activeItemId: string | null; onPlay(id: string): void; onState(state: AppSnapshot): void; onToast(message: string): void; onCloseVideo(): void }) {
  const frameRef = useRef<HTMLIFrameElement>(null)
  const lastSaved = useRef(0)
  const latestProgress = useRef<{ itemId: string; positionSeconds: number; durationSeconds: number } | null>(null)
  const pendingSeek = useRef<{ positionSeconds: number; until: number } | null>(null)
  const endedItem = useRef<string | null>(null)
  const [player, setPlayer] = useState<YoutubeState>({ ready: false, status: 'idle', positionSeconds: 0, durationSeconds: 0 })
  const [dragging, setDragging] = useState(false)
  const [draftPosition, setDraftPosition] = useState(0)
  const [volumeDraft, setVolumeDraft] = useState(state.settings.videoVolume)
  const item = state.focusLinks.find((entry) => entry.id === activeItemId) || null
  const playlistItems = item ? state.focusLinks.filter((entry) => entry.playlistId === item.playlistId && entry.videoId) : []
  const index = item ? playlistItems.findIndex((entry) => entry.id === item.id) : -1
  const send = (command: YoutubeCommand) => { if (state.playerUrl) frameRef.current?.contentWindow?.postMessage({ type: 'musb-youtube-command', ...command }, new URL(state.playerUrl).origin) }
  const setPreferences = (patch: Partial<Settings>) => {
    const next = { ...state.settings, ...patch }
    send({ command: 'preferences', volume: next.videoVolume, muted: next.videoMuted, rate: next.videoRate })
    void window.musb.updateSettings(patch).then(onState).catch(error => onToast(String(error)))
  }
  useEffect(() => { setVolumeDraft(state.settings.videoVolume) }, [state.settings.videoVolume])
  useEffect(() => {
    if (player.ready) send({ command: 'preferences', volume: state.settings.videoVolume, muted: state.settings.videoMuted, rate: state.settings.videoRate })
  }, [player.ready, state.settings.videoVolume, state.settings.videoMuted, state.settings.videoRate])
  const persistProgress = (id: string, positionSeconds: number, durationSeconds = player.durationSeconds || item?.durationSeconds || 0) => {
    lastSaved.current = positionSeconds
    latestProgress.current = { itemId: id, positionSeconds, durationSeconds }
    void window.musb.updateFocusLinkProgress(id, positionSeconds, durationSeconds).then(onState).catch(error => onToast(String(error)))
  }

  useEffect(() => {
    const receive = (event: MessageEvent<YoutubeState & { type?: string }>) => {
      if (!state.playerUrl || event.source !== frameRef.current?.contentWindow || event.origin !== new URL(state.playerUrl).origin || event.data?.type !== 'musb-youtube-state') return
      if (event.data.videoId && item?.videoId && event.data.videoId !== item.videoId) return
      if (pendingSeek.current && typeof event.data.positionSeconds === 'number') {
        if (Date.now() < pendingSeek.current.until && Math.abs(event.data.positionSeconds - pendingSeek.current.positionSeconds) > 2) return
        pendingSeek.current = null
      }
      setPlayer((current) => ({ ...current, ...event.data }))
      if (item && event.data.videoId === item.videoId && typeof event.data.positionSeconds === 'number' && ['playing', 'paused', 'buffering', 'ended'].includes(event.data.status || '')) {
        const positionSeconds = event.data.status === 'ended' ? 0 : event.data.positionSeconds
        const durationSeconds = event.data.durationSeconds || player.durationSeconds || item.durationSeconds || 0
        latestProgress.current = { itemId: item.id, positionSeconds, durationSeconds }
        if (!dragging && ['playing', 'paused', 'buffering', 'ended'].includes(event.data.status || '')) setDraftPosition(positionSeconds)
        if (event.data.status === 'ended' && endedItem.current !== item.id) {
          endedItem.current = item.id
          lastSaved.current = 0
          void window.musb.updateFocusLinkProgress(item.id, 0, durationSeconds).then((next) => { onState(next); onCloseVideo() }).catch(error => onToast(String(error)))
        } else if (event.data.status === 'paused' && Math.abs(positionSeconds - lastSaved.current) >= 0.05) persistProgress(item.id, positionSeconds, durationSeconds)
      }
      if (event.data.errorCode) onToast(`O YouTube não permitiu reproduzir este vídeo (erro ${event.data.errorCode}).`)
    }
    window.addEventListener('message', receive)
    return () => window.removeEventListener('message', receive)
  }, [dragging, item?.id, item?.videoId, onCloseVideo, onState, onToast, state.playerUrl])

  useEffect(() => {
    if (!player.ready || !item?.videoId) return
    const resumeAt = safeVideoResumePosition(item.startAtSeconds || 0, item.durationSeconds || 0)
    setPlayer((current) => ({ ...current, videoId: null, status: 'cued', positionSeconds: resumeAt, durationSeconds: item.durationSeconds || 0 }))
    setDraftPosition(resumeAt)
    lastSaved.current = resumeAt
    latestProgress.current = { itemId: item.id, positionSeconds: resumeAt, durationSeconds: item.durationSeconds || 0 }
    endedItem.current = null
    pendingSeek.current = null
    send({ command: 'load', videoId: item.videoId, startAtSeconds: resumeAt })
  }, [item?.id, player.ready])

  useEffect(() => () => {
    const progress = latestProgress.current
    if (progress && progress.itemId === item?.id && Math.abs(progress.positionSeconds - lastSaved.current) >= 0.05) {
      void window.musb.updateFocusLinkProgress(progress.itemId, progress.positionSeconds, progress.durationSeconds).catch(() => undefined)
    }
  }, [item?.id])

  useEffect(() => {
    if (!item || player.videoId !== item.videoId || player.status !== 'playing' || typeof player.positionSeconds !== 'number') return
    if (Math.abs(player.positionSeconds - lastSaved.current) < 2) return
    persistProgress(item.id, player.positionSeconds, player.durationSeconds || item.durationSeconds || 0)
  }, [item?.id, player.durationSeconds, player.positionSeconds, player.status])

  const duration = player.durationSeconds || item?.durationSeconds || 0
  const toggle = () => send({ command: player.status === 'playing' ? 'pause' : 'play' })
  const seekTo = (positionSeconds: number) => {
    if (!item) return
    const target = relativeVideoPosition(positionSeconds, 0, duration)
    setDraftPosition(target)
    pendingSeek.current = { positionSeconds: target, until: Date.now() + 4000 }
    send({ command: 'seek', positionSeconds: target })
    persistProgress(item.id, target, duration)
  }
  const skipBy = (deltaSeconds: -10 | 10) => seekTo(relativeVideoPosition(draftPosition, deltaSeconds, duration))
  useEffect(() => {
    const restart = (event: Event) => { if ((event as CustomEvent<string>).detail === item?.id) seekTo(0) }
    window.addEventListener('musb-restart-video', restart)
    return () => window.removeEventListener('musb-restart-video', restart)
  }, [item?.id, duration])
  const move = (direction: -1 | 1) => {
    const target = playlistItems[index + direction]
    if (target) onPlay(target.id)
  }
  const closeVideo = async () => {
    if (!item) return
    send({ command: 'pause' })
    const position = latestProgress.current?.itemId === item.id ? latestProgress.current.positionSeconds : draftPosition
    try {
      if (Math.abs(position - lastSaved.current) >= 0.05) onState(await window.musb.updateFocusLinkProgress(item.id, position, duration))
      onCloseVideo()
    } catch (error) {
      onToast(`Não foi possível salvar o ponto atual: ${String(error)}`)
    }
  }
  useEffect(() => {
    const handleClose = () => { void closeVideo() }
    window.addEventListener('musb-close-video', handleClose)
    return () => window.removeEventListener('musb-close-video', handleClose)
  })
  if (!item?.videoId) return <div className="youtube-empty"><Video size={26} /><strong>Escolha um vídeo salvo</strong><span>Use uma playlist abaixo ou envie a aba atual pela extensão da MUSB.</span></div>
  return (
    <div className="youtube-player-pane">
      <div className="youtube-frame">{state.playerUrl ? <><iframe ref={frameRef} src={state.playerUrl} title={item.name} allow="autoplay; encrypted-media" tabIndex={-1} /><div className="youtube-interaction-shield" aria-hidden="true" /></> : <span>Player local indisponível.</span>}</div>
      <div className="youtube-title-row"><strong className="youtube-title">{item.name}</strong><button onClick={() => void closeVideo()} aria-label="Encerrar vídeo" title="Salvar ponto e voltar ao Chrome"><X size={14} /> Encerrar</button></div>
      <input aria-label="Posição do vídeo" disabled={!player.ready} className="timeline" type="range" min={0} max={Math.max(1, duration)} step={0.1} value={Math.min(draftPosition, Math.max(1, duration))} style={{ '--timeline-progress': `${duration ? (draftPosition / duration) * 100 : 0}%` } as React.CSSProperties} onPointerCancel={() => setDragging(false)} onKeyDown={event => { if (["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(event.key)) setDragging(true) }} onKeyUp={event => { if (["ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"].includes(event.key)) { setDragging(false); seekTo(Number(event.currentTarget.value)) } }} onPointerDown={() => setDragging(true)} onInput={(event) => setDraftPosition(Number(event.currentTarget.value))} onPointerUp={(event) => { setDragging(false); seekTo(Number(event.currentTarget.value)) }} />
      <div className="timeline-label"><span>{formatSeconds(draftPosition)}</span><span>{formatSeconds(duration)}</span></div>
      <div className="media-controls youtube-controls"><button onClick={() => move(-1)} disabled={index <= 0} aria-label="Vídeo anterior"><SkipBack size={18} /></button><button className="skip-ten" onClick={() => skipBy(-10)} disabled={!player.ready} aria-label="Voltar 10 segundos"><RotateCcw size={18} /><small>10</small></button><button className="play-button" onClick={toggle} disabled={!player.ready} aria-label={player.status === 'playing' ? 'Pausar vídeo' : 'Reproduzir vídeo'}>{player.status === 'playing' ? <Pause size={21} /> : <Play size={21} />}</button><button className="skip-ten" onClick={() => skipBy(10)} disabled={!player.ready} aria-label="Avançar 10 segundos"><RotateCw size={18} /><small>10</small></button><button onClick={() => move(1)} disabled={index < 0 || index >= playlistItems.length - 1} aria-label="Próximo vídeo"><SkipForward size={18} /></button></div>
      <div className="video-preferences">
        <button aria-label={player.muted ? 'Ativar som do vídeo' : 'Silenciar vídeo'} aria-pressed={player.muted || false} disabled={!player.ready} onClick={() => setPreferences({ videoMuted: !state.settings.videoMuted })}>{player.muted ? <VolumeX size={16} /> : <Volume2 size={16} />}</button>
        <input type="range" aria-label="Volume do vídeo" min={0} max={100} step={1} disabled={!player.ready} value={volumeDraft} onChange={event => { const volume = Number(event.target.value); setVolumeDraft(volume); send({ command: 'preferences', volume, muted: state.settings.videoMuted, rate: state.settings.videoRate }) }} onPointerUp={event => setPreferences({ videoVolume: Number(event.currentTarget.value) })} onKeyUp={event => setPreferences({ videoVolume: Number(event.currentTarget.value) })} />
        <output title="Volume confirmado pelo player">{Math.round(player.volume ?? volumeDraft)}%</output>
        <select aria-label="Velocidade do vídeo" disabled={!player.ready} value={player.playbackRate || 1} onChange={event => setPreferences({ videoRate: Number(event.target.value) })}>{(player.availableRates?.length ? player.availableRates : [1]).map(rate => <option key={rate} value={rate}>{rate}×</option>)}</select>
      </div>
    </div>
  )
}

function MediaTimeline({ session, onToast }: { session: MediaSession; onToast(message: string): void }) {
  const [dragging, setDragging] = useState(false)
  const [clockNow, setClockNow] = useState(() => Date.now())
  const [draftPosition, setDraftPosition] = useState(() => extrapolatedPosition(session))
  const [pendingSeek, setPendingSeek] = useState<{ position: number; at: number; previousUpdate: number } | null>(null)
  useEffect(() => {
    setDragging(false)
    setPendingSeek(null)
    setClockNow(Date.now())
    setDraftPosition(session.positionSeconds)
  }, [session.id])
  useEffect(() => {
    if (session.playbackStatus !== 'playing' || dragging) return
    setClockNow(Date.now())
    // The bar moves about one pixel per second, so redrawing it on every screen frame is wasted work.
    const timer = window.setInterval(() => setClockNow(Date.now()), 500)
    return () => window.clearInterval(timer)
  }, [session.playbackStatus, session.lastUpdatedAt, dragging])
  useEffect(() => {
    if (!pendingSeek) return
    const timeout = window.setTimeout(() => setPendingSeek(null), 4100)
    const expected = pendingSeek.position + (session.playbackStatus === 'playing' ? Math.max(0, (session.lastUpdatedAt - pendingSeek.at) / 1000) : 0)
    if (session.lastUpdatedAt > pendingSeek.previousUpdate && Math.abs(session.positionSeconds - expected) < 3) setPendingSeek(null)
    return () => window.clearTimeout(timeout)
  }, [session.lastUpdatedAt, session.positionSeconds, session.playbackStatus, pendingSeek])
  const livePosition = pendingSeek
    ? pendingSeek.position + (session.playbackStatus === 'playing' ? Math.max(0, (clockNow - pendingSeek.at) / 1000) : 0)
    : extrapolatedPosition(session, clockNow)
  const maximum = Math.max(session.durationSeconds, 1)
  const shownPosition = Math.min(dragging ? draftPosition : livePosition, maximum)
  const enabled = session.capabilities.seek && session.durationSeconds > 0
  const commit = async (position: number) => {
    setDragging(false)
    setDraftPosition(position)
    const at = Date.now()
    setPendingSeek({ position, at, previousUpdate: session.lastUpdatedAt })
    const ok = await window.musb.mediaSeek(session.id, position)
    if (!ok) {
      setPendingSeek(null)
      onToast('Este aplicativo não aceitou a nova posição.')
    }
  }
  const seekKeys = ['ArrowLeft', 'ArrowRight', 'Home', 'End', 'PageUp', 'PageDown']
  return (
    <>
      <input
        className="timeline"
        type="range"
        min={0}
        max={maximum}
        step={0.1}
        value={shownPosition}
        disabled={!enabled}
        style={{ '--timeline-progress': `${(shownPosition / maximum) * 100}%` } as React.CSSProperties}
        onPointerDown={(event) => { setDragging(true); setDraftPosition(Number(event.currentTarget.value)) }}
        onChange={(event) => setDraftPosition(Number(event.target.value))}
        onPointerUp={(event) => void commit(Number(event.currentTarget.value))}
        onPointerCancel={() => setDragging(false)}
        onKeyDown={(event) => { if (seekKeys.includes(event.key)) setDragging(true) }}
        onKeyUp={(event) => { if (seekKeys.includes(event.key)) void commit(Number(event.currentTarget.value)) }}
        aria-label="Posição da mídia"
      />
      <div className="timeline-label"><span>{formatSeconds(shownPosition)}</span><span>{formatSeconds(session.durationSeconds)}</span></div>
    </>
  )
}

function ShortcutIcon({ item, onClick }: { item: ShortcutItem; onClick(): void }) {
  const KindIcon = item.kind === 'workspace' ? Layers3 : item.kind === 'url' ? Globe2 : item.kind === 'chrome-profile' ? Chrome : item.kind === 'folder-set' ? Folders : item.kind === 'folder' ? Folder : item.kind === 'file' ? File : AppWindow
  return (
    <button className="shortcut-icon" onClick={onClick} title={item.name}>
      {item.iconDataUrl ? <img src={item.iconDataUrl} alt="" /> : <KindIcon size={20} />}
      <span>{item.name}</span>
    </button>
  )
}

function FocusLinksPanel({ state, onState, onToast, onAdd, onPlay, onAddPlaylist, onEditPlaylist }: { state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void; onAdd(): void; onPlay(id: string): void; onAddPlaylist(): void; onEditPlaylist(playlist: MediaPlaylist): void }) {
  const selectedPlaylistId = state.playlists.some(item => item.id === state.settings.selectedPlaylistId) ? state.settings.selectedPlaylistId! : state.playlists[0]?.id || ''
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<FocusLink | null>(null)
  const [undoId, setUndoId] = useState<string | null>(null)
  const selectedPlaylist = state.playlists.find(item => item.id === selectedPlaylistId)
  const siblings = state.focusLinks.filter(item => item.playlistId === selectedPlaylistId)
  const items = siblings.filter(item => item.name.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')))
  const run = async (operation: () => Promise<AppSnapshot>) => {
    try { onState(await operation()); return true } catch (error) { onToast(error instanceof Error ? error.message : String(error)); return false }
  }
  const open = async (item: FocusLink) => {
    if (item.videoId) { onPlay(item.id); return }
    const result = await window.musb.openFocusLink(item.id)
    if (!result.ok) onToast(result.error || 'Não foi possível abrir o link.')
  }
  return <div className="focus-links-panel" id="focus-links">
    <div className="section-heading"><span><ListMusic size={16} /> Playlists</span><button className="text-action" onClick={onAddPlaylist}><Plus size={14} /> Playlist</button></div>
    <div className="playlist-tabs">{state.playlists.map(playlist => <button key={playlist.id} className={playlist.id === selectedPlaylistId ? 'active' : ''} onClick={() => { setQuery(''); void run(() => window.musb.updateSettings({ selectedPlaylistId: playlist.id })) }}>{playlist.name}<small>{state.focusLinks.filter(item => item.playlistId === playlist.id).length}</small></button>)}</div>
    {selectedPlaylist && <><input className="library-search" type="search" aria-label="Buscar vídeos" placeholder="Buscar nesta playlist…" value={query} onChange={event => setQuery(event.target.value)} /><div className="playlist-tools"><button onClick={() => onEditPlaylist(selectedPlaylist)}><Pencil size={12} /> Editar playlist</button><button onClick={onAdd}><Plus size={12} /> Adicionar link</button></div></>}
    {undoId && <div className="undo-row" role="status"><span>Vídeo removido</span><button onClick={() => void run(() => window.musb.restoreFocusLink(undoId)).then(ok => { if (ok) setUndoId(null) })}>Desfazer</button></div>}
    <div className="focus-link-list">{items.map(item => <div className="focus-link-row" key={item.id}>
      <button className="focus-link-play" onClick={() => void open(item)} aria-label={`Reproduzir ${item.name}`}>{item.thumbnailUrl ? <img src={item.thumbnailUrl} alt="" /> : <Play size={17} />}</button>
      <button className="focus-link-copy" onClick={() => void open(item)} title={item.name}><strong>{item.name}</strong><span>{item.videoId ? `Continuar em ${formatSeconds(item.startAtSeconds || 0)}` : 'Abrir externamente'}</span>{item.videoId && <progress aria-label={`Progresso de ${item.name}`} value={item.startAtSeconds || 0} max={Math.max(1, item.durationSeconds || 0)} />}</button>
      <button className="video-menu-button" aria-label={`Opções de ${item.name}`} onClick={() => setEditing(item)}><MoreHorizontal size={19} /></button>
    </div>)}</div>
    {!items.length && <div className="empty-state small"><ListMusic size={23} /><span>{query ? 'Nenhum vídeo encontrado.' : selectedPlaylist ? 'Envie um vídeo pela extensão ou adicione um link.' : 'Crie sua primeira playlist.'}</span>{!query && <button onClick={selectedPlaylist ? onAdd : onAddPlaylist}>{selectedPlaylist ? 'Adicionar link' : 'Criar playlist'}</button>}</div>}
    {editing && <VideoActions item={editing} playlists={state.playlists} first={siblings[0]?.id === editing.id} last={siblings[siblings.length - 1]?.id === editing.id} onClose={() => setEditing(null)} onSave={patch => run(() => window.musb.updateFocusLink(editing.id, patch))} onAction={async action => {
      if (action === 'external') { const result = await window.musb.openFocusLink(editing.id); if (!result.ok) { onToast(result.error || 'Não foi possível abrir.'); return } }
      else if (action === 'remove') { if (!await run(() => window.musb.removeFocusLink(editing.id))) return; setUndoId(editing.id) }
      else if (action === 'restart') { if (!await run(() => window.musb.updateFocusLinkProgress(editing.id, 0))) return; window.dispatchEvent(new CustomEvent('musb-restart-video', { detail: editing.id })) }
      else if (!await run(() => window.musb.moveFocusLink(editing.id, action === 'up' ? -1 : 1))) return
      setEditing(null)
    }} />}
  </div>
}

function VideoActions({ item, playlists, first, last, onClose, onSave, onAction }: { item: FocusLink; playlists: MediaPlaylist[]; first: boolean; last: boolean; onClose(): void; onSave(patch: { name: string; playlistId: string }): Promise<boolean>; onAction(action: 'external' | 'remove' | 'restart' | 'up' | 'down'): Promise<void> }) {
  const [name, setName] = useState(item.name)
  const [playlistId, setPlaylistId] = useState(item.playlistId)
  const [busy, setBusy] = useState(false)
  const act = (action: Parameters<typeof onAction>[0]) => { setBusy(true); void onAction(action).finally(() => setBusy(false)) }
  return <Modal title="Opções do vídeo" onClose={onClose}><form onSubmit={event => { event.preventDefault(); setBusy(true); void onSave({ name, playlistId }).then(ok => { if (ok) onClose() }).finally(() => setBusy(false)) }}>
    <label>Título<input value={name} maxLength={80} required onChange={event => setName(event.target.value)} /></label>
    <label>Playlist<select value={playlistId} onChange={event => setPlaylistId(event.target.value)}>{playlists.map(playlist => <option key={playlist.id} value={playlist.id}>{playlist.name}</option>)}</select></label>
    <button className="primary-action" disabled={busy || !name.trim()}>Salvar alterações</button>
    <div className="video-actions">
      <button type="button" disabled={busy || first} onClick={() => act('up')}><ArrowUp size={15} /> Mover para cima</button>
      <button type="button" disabled={busy || last} onClick={() => act('down')}><ArrowDown size={15} /> Mover para baixo</button>
      <button type="button" disabled={busy} onClick={() => act('external')}><ExternalLink size={15} /> Abrir externamente</button>
      {item.videoId && <button type="button" disabled={busy} onClick={() => act('restart')}><RotateCcw size={15} /> Recomeçar do início</button>}
      <button type="button" className="danger-action" disabled={busy} onClick={() => act('remove')}><Trash2 size={15} /> Remover vídeo</button>
    </div>
  </form></Modal>
}

function LauncherCard({ state, onState, onToast, onAdd, onEdit }: { state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void; onAdd(): void; onEdit(item: ShortcutItem): void }) {
  const [query, setQuery] = useState('')
  const [groupId, setGroupId] = useState('all')
  const [managing, setManaging] = useState(false)
  const open = async (id: string) => {
    const result = await window.musb.openShortcut(id)
    if (!result.ok) onToast(result.error || 'Não foi possível abrir o atalho.')
  }
  useEffect(() => { if (groupId !== 'all' && groupId !== '' && !state.shortcutGroups.some(group => group.id === groupId)) setGroupId('all') }, [state.shortcutGroups, groupId])
  const items = state.shortcuts.filter(item => (groupId === 'all' || (item.groupId || '') === groupId) && item.name.toLocaleLowerCase('pt-BR').includes(query.toLocaleLowerCase('pt-BR')))
  const workspaces = items.filter(item => item.kind === 'workspace')
  const shortcuts = items.filter(item => item.kind !== 'workspace')
  return <section className="card" id="shortcuts">
    <div className="section-heading"><span><Gauge size={16} /> Atalhos rápidos</span><button className="text-action" onClick={onAdd}><Plus size={14} /> Adicionar</button></div>
    <input className="library-search" type="search" aria-label="Buscar atalhos" value={query} onChange={event => setQuery(event.target.value)} placeholder="Buscar atalhos…" />
    <div className="group-chips" role="group" aria-label="Filtrar grupo de atalhos"><button className={groupId === 'all' ? 'active' : ''} onClick={() => setGroupId('all')}>Todos</button><button className={groupId === '' ? 'active' : ''} onClick={() => setGroupId('')}>Sem grupo</button>{state.shortcutGroups.map(group => <button key={group.id} className={groupId === group.id ? 'active' : ''} onClick={() => setGroupId(group.id)}>{group.name}</button>)}<button className="manage-groups" onClick={() => setManaging(true)}><Settings2 size={12} /> Grupos</button></div>
    {!!workspaces.length && <div className="workspace-list">{workspaces.map(item => <div className="workspace-row" key={item.id}><button onClick={() => void open(item.id)}><Layers3 size={18} /><span><strong>{item.name}</strong><small>{item.workspaceItemIds?.length || 0} itens</small></span><Play size={14} /></button><button onClick={() => onEdit(item)} aria-label={`Editar ${item.name}`} title="Editar"><Pencil size={13} /></button></div>)}</div>}
    <div className="shortcut-list shortcut-grid">{shortcuts.map(item => <div className="shortcut-row shortcut-tile" key={item.id}><ShortcutIcon item={item} onClick={() => void open(item.id)} /><div className="row-actions"><button onClick={() => onEdit(item)} aria-label={`Editar ${item.name}`} title="Editar"><Pencil size={13} /></button></div></div>)}</div>
    {!items.length && <div className="empty-state small"><span>{state.shortcuts.length ? 'Nenhum atalho neste filtro.' : 'Adicione seus aplicativos, pastas e sites.'}</span></div>}
    {managing && <GroupManager state={state} onState={onState} onToast={onToast} onClose={() => setManaging(false)} />}
  </section>
}

function GroupManager({ state, onState, onToast, onClose }: { state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void; onClose(): void }) {
  const [id, setId] = useState('')
  const [name, setName] = useState('')
  const [busy, setBusy] = useState(false)
  const run = async (remove = false) => {
    setBusy(true)
    try {
      onState(await (remove ? window.musb.removeShortcutGroup(id) : window.musb.saveShortcutGroup(id || null, name)))
      setId(''); setName('')
    } catch (error) { onToast(error instanceof Error ? error.message : String(error)) }
    finally { setBusy(false) }
  }
  return <Modal title="Grupos de atalhos" onClose={onClose}><form onSubmit={event => { event.preventDefault(); void run() }}>
    <label>Grupo<select value={id} onChange={event => { setId(event.target.value); setName(state.shortcutGroups.find(group => group.id === event.target.value)?.name || '') }}><option value="">Criar novo grupo</option>{state.shortcutGroups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
    <label>Nome<input required maxLength={40} value={name} onChange={event => setName(event.target.value)} /></label>
    <button className="primary-action" disabled={busy || !name.trim()}>{id ? 'Renomear' : 'Criar grupo'}</button>
    {id && <><p className="hint">Ao excluir o grupo, seus atalhos ficam em “Sem grupo”.</p><button className="danger-action" type="button" disabled={busy} onClick={() => void run(true)}>Excluir grupo</button></>}
  </form></Modal>
}

function CalendarCard({ now, market, onMarket, onToast }: { now: number; market: MarketSnapshot; onMarket(value: MarketSnapshot): void; onToast(message: string): void }) {
  const [cursor, setCursor] = useState(() => new Date(now).setDate(1))
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [editing, setEditing] = useState<MarketPurchase | null>(null)
  const date = new Date(cursor)
  const year = date.getFullYear()
  const month = date.getMonth()
  const firstWeekday = new Date(year, month, 1).getDay()
  const days = new Date(year, month + 1, 0).getDate()
  const today = new Date(now)
  const dateKey = (day: number) => `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
  return (
    <section className="card" id="calendar">
      <div className="section-heading calendar-heading">
        <span><CalendarDays size={16} /> {date.toLocaleDateString('pt-BR', { month: 'long', year: 'numeric' })}</span>
        <div><button onClick={() => setCursor(new Date(year, month - 1, 1).getTime())}><ChevronLeft size={15} /></button><button onClick={() => setCursor(new Date(year, month + 1, 1).getTime())}><ChevronRight size={15} /></button></div>
      </div>
      <div className="calendar-grid">{['D', 'S', 'T', 'Q', 'Q', 'S', 'S'].map((day, index) => <b key={`${day}-${index}`}>{day}</b>)}{Array.from({ length: firstWeekday }, (_, index) => <span key={`blank-${index}`} />)}{Array.from({ length: days }, (_, index) => {
        const day = index + 1
        const isToday = day === today.getDate() && month === today.getMonth() && year === today.getFullYear()
        const key = dateKey(day)
        const purchases = market.purchases.filter(item => localDateKey(item.occurredAt) === key)
        return purchases.length
          ? <button key={day} className={`calendar-day has-purchases${isToday ? ' today' : ''}`} aria-current={isToday ? 'date' : undefined} title={`${purchases.length} compra(s)`} onClick={() => setSelectedDate(key)}>{day}<i /></button>
          : <span key={day} className={isToday ? 'calendar-day today' : 'calendar-day'} aria-current={isToday ? 'date' : undefined} title={key}>{day}</span>
      })}</div>
      {selectedDate && !editing && <MarketDayDialog dateKey={selectedDate} purchases={market.purchases.filter(item => localDateKey(item.occurredAt) === selectedDate)} onClose={() => setSelectedDate(null)} onEdit={setEditing} />}
      {editing && <MarketPurchaseDialog initial={editing} onClose={() => setEditing(null)} onSave={async draft => { try { onMarket(await window.musb.updateMarketPurchase(editing.id, draft)); setEditing(null) } catch (error) { onToast(error instanceof Error ? error.message : String(error)) } }} onDelete={async () => { try { onMarket(await window.musb.removeMarketPurchase(editing.id)); setEditing(null) } catch (error) { onToast(error instanceof Error ? error.message : String(error)) } }} />}
    </section>
  )
}

function MarketCard({ market, onMarket, onToast, initialOpen = false }: { market: MarketSnapshot; onMarket(value: MarketSnapshot): void; onToast(message: string): void; initialOpen?: boolean }) {
  const [purchaseEditor, setPurchaseEditor] = useState<MarketPurchase | null>(null)
  const [saleOpen, setSaleOpen] = useState(initialOpen)
  const [catalogOpen, setCatalogOpen] = useState(false)
  const [selectedSale, setSelectedSale] = useState<MarketPurchase[] | null>(null)
  const [editingLimit, setEditingLimit] = useState(false)
  const currentGroups = [...market.purchases.filter(item => item.cycleId === market.currentCycle.id).reduce((groups, item) => {
    const key = item.saleId ? `sale-${item.saleId}` : `item-${item.id}`
    groups.set(key, [...(groups.get(key) || []), item])
    return groups
  }, new Map<string, MarketPurchase[]>()).values()].slice(0, 5)
  const spentRatio = market.currentCycle.limitCents > 0 ? Math.min(1, market.currentCycle.spentCents / market.currentCycle.limitCents) : 1
  const run = async (operation: () => Promise<MarketSnapshot>, message?: string) => {
    try { onMarket(await operation()); if (message) onToast(message); return true } catch (error) { onToast(error instanceof Error ? error.message : String(error)); return false }
  }
  return <section className="card market-card" id="market">
    <div className="section-heading"><span><ShoppingBasket size={16} /> Mercadinho</span><button className="text-action" onClick={() => setSaleOpen(true)}><Plus size={14} /> Venda</button></div>
    <div className={`market-balance${market.currentCycle.balanceCents < 0 ? ' negative' : ''}`}><small>Saldo disponível</small><strong>{formatMoney(market.currentCycle.balanceCents)}</strong><span>{formatMoney(market.currentCycle.spentCents)} gastos de {formatMoney(market.currentCycle.limitCents)}</span></div>
    <div className="market-progress"><i style={{ width: `${spentRatio * 100}%` }} /></div>
    <div className="market-actions"><button onClick={() => setCatalogOpen(true)}><Package size={13} /> Itens</button><button onClick={() => setEditingLimit(true)}>Alterar limite</button><button onClick={() => { if (window.confirm(`Renovar o saldo para ${formatMoney(market.defaultLimitCents)}? O histórico será mantido.`)) void run(() => window.musb.renewMarketLimit(), 'Saldo renovado.') }}><RotateCw size={13} /> Renovar</button></div>
    <div className="market-purchase-list">{currentGroups.map(items => { const total = items.reduce((sum, item) => sum + item.totalCents, 0); const first = items[0]!; return <button key={first.saleId ? `sale-${first.saleId}` : `item-${first.id}`} onClick={() => items.length === 1 ? setPurchaseEditor(first) : setSelectedSale(items)}><Package size={16} /><span><strong>{items.length > 1 ? `${items.length} itens` : first.product}</strong><small>{items.length > 1 ? items.map(item => `${item.quantity}× ${item.product}`).join(' · ') : `${first.quantity} × ${formatMoney(first.unitValueCents)}`} · {new Date(first.occurredAt).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small></span><b>{formatMoney(total)}</b><Pencil size={12} /></button> })}</div>
    {!currentGroups.length && <div className="empty-state small"><ShoppingBasket size={22} /><span>Nenhuma venda neste saldo.</span></div>}
    {purchaseEditor && <MarketPurchaseDialog initial={purchaseEditor} onClose={() => setPurchaseEditor(null)} onSave={async draft => { if (await run(() => window.musb.updateMarketPurchase(purchaseEditor.id, draft))) setPurchaseEditor(null) }} onDelete={async () => { if (!window.confirm('Excluir este lançamento?')) return; if (await run(() => window.musb.removeMarketPurchase(purchaseEditor.id))) setPurchaseEditor(null) }} />}
    {saleOpen && <MarketSaleDialog products={market.products.filter(item => item.active)} onClose={() => setSaleOpen(false)} onOpenCatalog={() => { setSaleOpen(false); setCatalogOpen(true) }} onSave={async draft => { if (await run(() => window.musb.addMarketSale(draft), 'Venda registrada.')) setSaleOpen(false) }} />}
    {catalogOpen && <MarketCatalogDialog products={market.products} onClose={() => setCatalogOpen(false)} onSave={async product => { await run(() => window.musb.saveMarketProduct(product)) }} onDelete={async id => { await run(() => window.musb.removeMarketProduct(id)) }} />}
    {selectedSale && <Modal title="Itens da venda" onClose={() => setSelectedSale(null)}><div className="day-purchase-list">{selectedSale.map(item => <button key={item.id} onClick={() => { setSelectedSale(null); setPurchaseEditor(item) }}><span><strong>{item.product}</strong><small>{item.quantity} × {formatMoney(item.unitValueCents)}</small></span><b>{formatMoney(item.totalCents)}</b><Pencil size={13} /></button>)}</div><p className="market-total"><span>Total da venda</span><strong>{formatMoney(selectedSale.reduce((sum, item) => sum + item.totalCents, 0))}</strong></p></Modal>}
    {editingLimit && <MarketLimitDialog initialCents={market.defaultLimitCents} onClose={() => setEditingLimit(false)} onSave={async cents => { if (await run(() => window.musb.setMarketLimit(cents), 'Limite atualizado.')) setEditingLimit(false) }} />}
  </section>
}

function MarketSaleDialog({ products, onClose, onOpenCatalog, onSave }: { products: MarketProduct[]; onClose(): void; onOpenCatalog(): void; onSave(draft: { occurredAt: string; items: Array<{ productId: number; quantity: number }> }): Promise<void> }) {
  const [cart, setCart] = useState<Record<number, number>>({})
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [quantity, setQuantity] = useState(1)
  const [occurredAt, setOccurredAt] = useState(toDatetimeLocal(new Date().toISOString()))
  const [busy, setBusy] = useState(false)
  const searchRef = useRef<HTMLInputElement>(null)
  const quantityRef = useRef<HTMLInputElement>(null)
  const normalize = (value: string) => value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLocaleLowerCase('pt-BR')
  const matches = query.trim() ? products.filter(item => normalize(item.name).includes(normalize(query.trim()))).slice(0, 6) : []
  const selectedProduct = products.find(item => item.id === selectedId) || null
  const selected = products.filter(item => (cart[item.id] || 0) > 0)
  const total = selected.reduce((sum, item) => sum + item.unitValueCents * (cart[item.id] || 0), 0)
  const choose = (item: MarketProduct) => { setSelectedId(item.id); setQuery(item.name); requestAnimationFrame(() => { quantityRef.current?.focus(); quantityRef.current?.select() }) }
  const add = () => {
    if (!selectedProduct || quantity < 1) return
    setCart(current => ({ ...current, [selectedProduct.id]: Math.min(9999, (current[selectedProduct.id] || 0) + quantity) }))
    setSelectedId(null); setQuery(''); setQuantity(1)
    requestAnimationFrame(() => searchRef.current?.focus())
  }
  return <Modal title="Nova venda" onClose={onClose}><form className="dialog-form market-sale-form" onSubmit={event => { event.preventDefault(); if (!selected.length) return; setBusy(true); void onSave({ occurredAt: new Date(occurredAt).toISOString(), items: selected.map(item => ({ productId: item.id, quantity: cart[item.id]! })) }).finally(() => setBusy(false)) }}>
    {!products.length ? <div className="empty-state small"><Package size={22} /><span>Cadastre os itens antes da primeira venda.</span><button type="button" className="primary-action" onClick={onOpenCatalog}>Cadastrar itens</button></div> : <div className="market-sale-entry"><label>Pesquisar item<input ref={searchRef} autoFocus value={query} autoComplete="off" placeholder="Digite parte do nome…" onChange={event => { setQuery(event.target.value); setSelectedId(null) }} onKeyDown={event => { if (event.key === 'Enter' && !selectedProduct && matches[0]) { event.preventDefault(); choose(matches[0]) } }} /></label>{!selectedProduct && matches.length > 0 && <div className="market-search-results">{matches.map(item => <button type="button" key={item.id} onClick={() => choose(item)}><span>{item.name}</span><small>{formatMoney(item.unitValueCents)}</small></button>)}</div>}<div className={`market-quantity-entry${selectedProduct ? ' active' : ''}`}><span>{selectedProduct ? <><strong>{selectedProduct.name}</strong><small>{formatMoney(selectedProduct.unitValueCents)}</small></> : 'Selecione um item acima'}</span><label>Qtd.<input ref={quantityRef} type="number" min={1} max={9999} value={quantity} disabled={!selectedProduct} onChange={event => setQuantity(Math.max(1, Number(event.target.value) || 1))} onKeyDown={event => { if (event.key === 'Enter') { event.preventDefault(); add() } }} /></label><button type="button" disabled={!selectedProduct} onClick={add}>Adicionar</button></div></div>}
    {!!selected.length && <div className="market-cart"><small>Carrinho</small>{selected.map(item => <div key={item.id}><span><strong>{item.name}</strong><small>{cart[item.id]} × {formatMoney(item.unitValueCents)}</small></span><b>{formatMoney(item.unitValueCents * cart[item.id]!)}</b><button type="button" aria-label={`Remover ${item.name}`} onClick={() => setCart(current => { const next = { ...current }; delete next[item.id]; return next })}><X size={13} /></button></div>)}</div>}
    <label>Data e horário<input required type="datetime-local" value={occurredAt} onChange={event => setOccurredAt(event.target.value)} /></label>
    <p className="market-total"><span>{selected.reduce((sum, item) => sum + (cart[item.id] || 0), 0)} item(ns)</span><strong>{formatMoney(total)}</strong></p>
    <div className="modal-actions"><button type="button" onClick={onClose}>Cancelar</button><button className="primary-action" disabled={busy || !selected.length}>Finalizar venda</button></div>
  </form></Modal>
}

function MarketCatalogDialog({ products, onClose, onSave, onDelete }: { products: MarketProduct[]; onClose(): void; onSave(product: { id?: number; name: string; unitValueCents: number }): Promise<void>; onDelete(id: number): Promise<void> }) {
  const [editing, setEditing] = useState<MarketProduct | null>(null)
  const [name, setName] = useState('')
  const [value, setValue] = useState('')
  const reset = () => { setEditing(null); setName(''); setValue('') }
  const edit = (item: MarketProduct) => { setEditing(item); setName(item.name); setValue((item.unitValueCents / 100).toFixed(2).replace('.', ',')) }
  const cents = parseMoney(value)
  return <Modal title="Itens do Mercadinho" onClose={onClose}><form className="dialog-form catalog-form" onSubmit={event => { event.preventDefault(); void onSave({ id: editing?.id, name: name.trim(), unitValueCents: cents }).then(reset) }}><div className="market-form-grid"><label>Item<input autoFocus value={name} required maxLength={120} onChange={event => setName(event.target.value)} placeholder="Ex.: Café" /></label><label>Preço<input value={value} required inputMode="decimal" onChange={event => setValue(event.target.value)} placeholder="0,00" /></label></div><div className="modal-actions"><span />{editing && <button type="button" onClick={reset}>Cancelar edição</button>}<button className="primary-action" disabled={!name.trim() || cents <= 0}>{editing ? 'Salvar' : 'Adicionar'}</button></div></form><div className="market-catalog-list">{products.filter(item => item.active).map(item => <div key={item.id}><button onClick={() => edit(item)}><Package size={15} /><span><strong>{item.name}</strong><small>{formatMoney(item.unitValueCents)}</small></span></button><button aria-label={`Excluir ${item.name}`} onClick={() => void onDelete(item.id)}><Trash2 size={14} /></button></div>)}</div></Modal>
}

function MarketPurchaseDialog({ initial, onClose, onSave, onDelete }: { initial: MarketPurchase | null; onClose(): void; onSave(draft: MarketPurchaseDraft): Promise<void>; onDelete?(): Promise<void> }) {
  const [product, setProduct] = useState(initial?.product || '')
  const [value, setValue] = useState(initial ? (initial.unitValueCents / 100).toFixed(2).replace('.', ',') : '')
  const [quantity, setQuantity] = useState(initial?.quantity || 1)
  const [occurredAt, setOccurredAt] = useState(toDatetimeLocal(initial?.occurredAt || new Date().toISOString()))
  const [busy, setBusy] = useState(false)
  const cents = parseMoney(value)
  return <Modal title={initial ? 'Editar gasto' : 'Lançar gasto'} onClose={onClose}><form className="dialog-form" onSubmit={event => { event.preventDefault(); setBusy(true); void onSave({ product: product.trim(), unitValueCents: cents, quantity, occurredAt: new Date(occurredAt).toISOString() }).finally(() => setBusy(false)) }}>
    <label>Produto<input autoFocus required maxLength={100} value={product} onChange={event => setProduct(event.target.value)} placeholder="Ex.: Café" /></label>
    <div className="market-form-grid"><label>Valor unitário<input required inputMode="decimal" value={value} onChange={event => setValue(event.target.value)} placeholder="0,00" /></label><label>Quantidade<input required type="number" min={1} max={9999} step={1} value={quantity} onChange={event => setQuantity(Math.max(1, Number(event.target.value) || 1))} /></label></div>
    <label>Data e horário<input required type="datetime-local" value={occurredAt} onChange={event => setOccurredAt(event.target.value)} /></label>
    <p className="market-total">Total: <strong>{formatMoney(cents * quantity)}</strong></p>
    <div className="modal-actions">{onDelete && <button type="button" className="delete-shortcut" onClick={() => void onDelete()}><Trash2 size={13} /> Excluir</button>}<span /><button type="button" onClick={onClose}>Cancelar</button><button className="primary-action" disabled={busy || !product.trim() || cents <= 0}>Salvar</button></div>
  </form></Modal>
}

function MarketLimitDialog({ initialCents, onClose, onSave }: { initialCents: number; onClose(): void; onSave(cents: number): Promise<void> }) {
  const [value, setValue] = useState((initialCents / 100).toFixed(2).replace('.', ','))
  const [busy, setBusy] = useState(false)
  const cents = parseMoney(value)
  return <Modal title="Limite do Mercadinho" onClose={onClose}><form className="dialog-form" onSubmit={event => { event.preventDefault(); setBusy(true); void onSave(cents).finally(() => setBusy(false)) }}><label>Saldo mensal<input autoFocus inputMode="decimal" value={value} onChange={event => setValue(event.target.value)} /></label><p className="hint">Este valor será usado nas próximas renovações. O saldo atual também será recalculado.</p><div className="modal-actions"><button type="button" onClick={onClose}>Cancelar</button><button className="primary-action" disabled={busy || cents <= 0}>Salvar</button></div></form></Modal>
}

function MarketDayDialog({ dateKey, purchases, onClose, onEdit }: { dateKey: string; purchases: MarketPurchase[]; onClose(): void; onEdit(item: MarketPurchase): void }) {
  const date = new Date(`${dateKey}T12:00:00`)
  return <Modal title={`Compras de ${date.toLocaleDateString('pt-BR')}`} onClose={onClose}><div className="day-purchase-list">{purchases.map(item => <button key={item.id} onClick={() => onEdit(item)}><span><strong>{item.product}</strong><small>{new Date(item.occurredAt).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })} · {item.quantity} × {formatMoney(item.unitValueCents)}</small></span><b>{formatMoney(item.totalCents)}</b><Pencil size={13} /></button>)}</div></Modal>
}

function SettingsModal({ state, onState, onToast, onClose }: { state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void; onClose(): void }) {
  const [tab, setTab] = useState('Barra')
  const [hotkey, setHotkey] = useState(state.settings.globalHotkey || '')
  const update = async (patch: Partial<Settings>) => {
    try {
      const next = await window.musb.updateSettings(patch)
      onState(next)
      if (patch.globalHotkey && !next.hotkeyRegistered) onToast('Esse atalho já está sendo usado por outro aplicativo.')
    } catch (error) { onToast(error instanceof Error ? error.message : String(error)) }
  }
  const labels: Record<CardId, string> = { media: 'Mídia e playlists', shortcuts: 'Atalhos rápidos', audio: 'Mixer de volume', market: 'Mercadinho', calendar: 'Calendário' }
  const move = (index: number, delta: number) => {
    const order = [...state.settings.cardOrder]
    const next = index + delta
    if (next < 0 || next >= order.length) return
    ;[order[index], order[next]] = [order[next]!, order[index]!]
    void update({ cardOrder: order })
  }
  const chooseTheme = (themePreset: ThemePreset) => void update({ themePreset })
  const importTheme = async () => {
    try {
      const next = await window.musb.importTheme()
      if (next) { onState(next); onToast(`Tema “${next.settings.customTheme?.name || 'personalizado'}” importado.`) }
    } catch (error) { onToast(error instanceof Error ? error.message : 'Arquivo de tema inválido.') }
  }
  const openThemeEditor = async () => {
    const result = await window.musb.openThemeEditor()
    if (!result.ok) onToast(result.error || 'Não foi possível abrir o editor de temas.')
  }
  const loadThemeFolder = async () => {
    try {
      const result = await window.musb.loadThemeFolder()
      onState(result.state)
      onToast(`${result.loaded} tema(s) carregado(s) da pasta${result.ignored ? `; ${result.ignored} arquivo(s) ignorado(s)` : ''}.`)
    } catch (error) { onToast(error instanceof Error ? error.message : 'Não foi possível ler a pasta de temas.') }
  }
  const openThemeFolder = async () => {
    const result = await window.musb.openThemeFolder()
    if (!result.ok) onToast(result.error || 'Não foi possível abrir a pasta de temas.')
  }
  const removeImportedTheme = (name: string) => {
    const themeLibrary = state.settings.themeLibrary.filter((theme) => theme.name !== name)
    const removingActive = state.settings.themePreset === 'custom' && state.settings.customTheme?.name === name
    void update(removingActive ? { themeLibrary, themePreset: 'burgundy', customTheme: null } : { themeLibrary })
  }
  return <Modal title="Configurações" onClose={onClose}>
    <div className="settings-tabs" role="tablist" aria-label="Configurações">{['Barra', 'Organização', 'Mixer', 'Tema', 'Inicialização'].map(name => <button key={name} role="tab" aria-selected={tab === name} onClick={() => setTab(name)}>{name}</button>)}</div>
    {tab === 'Barra' && <>
      <div className="setting-group">
        <label>Posição</label>
        <div className="position-icon-options" role="group" aria-label="Posição da barra">
          {([
            ['left', ArrowLeft, 'Esquerda'],
            ['right', ArrowRight, 'Direita'],
            ['top', ArrowUp, 'Em cima'],
            ['bottom', ArrowDown, 'Embaixo']
          ] as const).map(([edge, Icon, label]) => <button key={edge} className={state.settings.edge === edge ? 'selected' : ''} aria-label={label} title={label} onClick={() => void update({ edge })}><Icon size={18} /></button>)}
        </div>
        <small>As setas definem em qual lado do monitor a MUSB ficará.</small>
      </div>
      <div className="setting-group">
        <label>Monitor</label>
        <div className="display-icon-options" role="group" aria-label="Selecionar monitor">
          {state.displays.map((display, index) => {
            const selectedId = state.settings.displayId || state.displays.find(item => item.primary)?.id
            return <button key={display.id} className={selectedId === display.id ? 'selected' : ''} aria-label={`Monitor ${index + 1}${display.primary ? ', principal' : ''}`} title={display.label} onClick={() => void update({ displayId: display.id })}><Monitor size={20} /><b>{index + 1}</b>{display.primary && <small>Principal</small>}</button>
          })}
        </div>
      </div>
      <div className="quick-switch-setting">
        <Toggle label="Troca rápida no rodapé" checked={state.settings.quickDisplaySwitch} onChange={quickDisplaySwitch => void update({ quickDisplaySwitch })} />
        <small>Mostra botões numerados para mover a MUSB entre monitores sem abrir as configurações.</small>
      </div>
    </>}
    {tab === 'Organização' && <div className="card-order-list">{state.settings.cardOrder.map((card, index) => <div key={card}><span>{labels[card]}</span><button disabled={!index} aria-label={`Subir ${labels[card]}`} onClick={() => move(index, -1)}><ArrowUp size={15} /></button><button disabled={index === state.settings.cardOrder.length - 1} aria-label={`Descer ${labels[card]}`} onClick={() => move(index, 1)}><ArrowDown size={15} /></button></div>)}</div>}
    {tab === 'Mixer' && <div className="hidden-audio-settings">
      <p>Aplicativos ocultos do mixer</p>
      <HiddenAudioAppsList items={state.settings.hiddenAudioApps} onRestore={(id) => void update({ hiddenAudioApps: state.settings.hiddenAudioApps.filter(hidden => hidden.id !== id) })} />
    </div>}
    {tab === 'Tema' && <div className="theme-settings">
      <div className="theme-presets">{Object.entries(builtInThemes).map(([id, theme]) => <button key={id} className={state.settings.themePreset === id ? 'selected' : ''} onClick={() => chooseTheme(id as ThemePreset)}><span className="theme-swatches" aria-hidden="true"><i style={{ background: theme.colors.background }} /><i style={{ background: theme.colors.card }} /><i style={{ background: theme.colors.accent }} /></span><strong>{theme.name}</strong></button>)}</div>
      {!!state.settings.themeLibrary.length && <div className="imported-theme-list">{state.settings.themeLibrary.map(theme => <div key={theme.name} className={state.settings.themePreset === 'custom' && state.settings.customTheme?.name === theme.name ? 'selected' : ''}><button className="custom-theme-choice" onClick={() => void update({ themePreset: 'custom', customTheme: theme })}><Palette size={16} /><span><strong>{theme.name}</strong><small>{theme.visualStyle === 'pixel16' ? 'Visual 16-bit' : theme.visualStyle === 'celestialFantasy' ? 'Visual fantasia celestial' : 'Tema importado'}</small></span></button><button className="remove-theme" aria-label={`Excluir tema ${theme.name}`} onClick={() => removeImportedTheme(theme.name)}><Trash2 size={14} /></button></div>)}</div>}
      <div className="theme-actions"><button className="primary-action" onClick={() => void importTheme()}><Palette size={15} /> Importar tema</button><button onClick={() => void loadThemeFolder()}><Folder size={14} /> Carregar pasta</button><button onClick={() => void openThemeFolder()}><Folder size={14} /> Abrir pasta</button><button onClick={() => void openThemeEditor()}><ExternalLink size={14} /> Abrir editor</button></div>
      <p>Crie suas cores no editor e importe o arquivo <code>.musb-theme.json</code> gerado.</p>
    </div>}
    {tab === 'Inicialização' && <>
      <Toggle label="Iniciar com o Windows" checked={state.settings.startWithWindows} onChange={startWithWindows => void update({ startWithWindows })} />
      <label>Atalho para mostrar/ocultar<input value={hotkey} onChange={event => setHotkey(event.target.value)} placeholder="Ex.: Ctrl+Alt+M" /></label><button className="primary-action" onClick={() => void update({ globalHotkey: hotkey.trim() || null })}>Salvar atalho</button>
    </>}
    <div className="settings-about"><BrandMark size={28} /><span><strong>MUSB — Most Useful Sidebar</strong><small>Versão {state.appVersion} · dados somente locais</small></span></div>
    <button className="danger-action" onClick={() => void window.musb.quit()}>Sair da MUSB</button>
  </Modal>
}

function HiddenAudioAppsList({ items, onRestore }: { items: Settings['hiddenAudioApps']; onRestore(id: string, name: string): void }) {
  return items.length ? <div className="hidden-audio-list">{items.map(item => <button key={item.id} onClick={() => onRestore(item.id, item.name)} aria-label={`Restaurar ${item.name} no mixer`}><AppWindow size={16} /><span><strong>{item.name}</strong><small>{item.id}</small></span><RotateCcw size={14} /></button>)}</div> : <div className="audio-empty"><Volume2 size={18} /><span>Nenhum aplicativo oculto.</span></div>
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const root = document.getElementById('root')
    if (root) root.inert = true
    ref.current?.querySelector<HTMLElement>('button, input, select')?.focus()
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeRef.current(); return }
      if (event.key !== 'Tab') return
      const nodes = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea, [tabindex="0"]') || []).filter(node => node.getClientRects().length)
      const first = nodes[0], last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', keydown)
    return () => { document.removeEventListener('keydown', keydown); if (root) root.inert = false; previous?.focus() }
  }, [])
  return createPortal(<div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title}><div ref={ref} className="modal"><div className="section-heading"><span>{title}</span><button onClick={onClose} aria-label="Fechar janela"><X size={17} /></button></div>{children}</div></div>, document.body)
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange(value: boolean): void }) {
  return <label className="toggle-row"><span>{label}</span><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><i /></label>
}

function ShortcutDialog({ groups, shortcuts, displays, initial, onClose, onSave, onDelete }: { groups: ShortcutGroup[]; shortcuts: ShortcutItem[]; displays: DisplayOption[]; initial: ShortcutItem | null; onClose(): void; onSave(draft: ShortcutDraft): Promise<void>; onDelete?(): Promise<void> }) {
  const [draft, setDraft] = useState<ShortcutDraft>(initial ? { groupId: initial.groupId || null, name: initial.name, kind: initial.kind, target: initial.target, chromeProfile: initial.chromeProfile || null, displayId: initial.displayId || null, reuseExisting: initial.reuseExisting ?? true, targets: initial.targets || [], workspaceItemIds: initial.workspaceItemIds || [], folderOpenMode: initial.folderOpenMode || 'reuse-tab' } : { name: '', kind: 'app', target: '', chromeProfile: null, displayId: null, reuseExisting: true, targets: [], workspaceItemIds: [], folderOpenMode: 'reuse-tab' })
  const [saving, setSaving] = useState(false)
  const [profiles, setProfiles] = useState<ChromeProfile[]>([])
  useEffect(() => { void window.musb.getChromeProfiles().then(setProfiles) }, [])
  const kinds: Array<{ value: ShortcutKind; label: string }> = [{ value: 'workspace', label: 'Workspace (conjunto de atalhos)' }, { value: 'app', label: 'Aplicativo' }, { value: 'chrome-profile', label: 'Perfil do Google Chrome' }, { value: 'file', label: 'Arquivo' }, { value: 'folder', label: 'Pasta' }, { value: 'folder-set', label: 'Conjunto de pastas' }, { value: 'url', label: 'Site' }]
  const browse = async () => {
    if (draft.kind === 'url' || draft.kind === 'chrome-profile' || draft.kind === 'workspace') return
    if (draft.kind === 'folder-set') {
      const selected = await window.musb.pickShortcutFolders()
      if (selected.length) {
        const targets = Array.from(new Set([...(draft.targets || []), ...selected.map((item) => item.target)]))
        setDraft((current) => ({ ...current, targets, target: targets[0] || '', name: current.name || 'Pastas de trabalho' }))
      }
      return
    }
    const selected = await window.musb.pickShortcutTarget(draft.kind)
    if (selected) setDraft((current) => ({ ...current, target: selected.target, name: current.name || selected.suggestedName }))
  }
  return (
    <Modal title={initial ? 'Editar atalho' : 'Novo atalho'} onClose={onClose}>
      <form className="dialog-form" onSubmit={(event) => { event.preventDefault(); setSaving(true); void onSave(draft).finally(() => setSaving(false)) }}>
        <label>Tipo<select value={draft.kind} onChange={(event) => {
          const kind = event.target.value as ShortcutKind
          const profile = kind === 'chrome-profile' ? profiles[0] : null
          setDraft({ ...draft, kind, target: kind === 'workspace' ? 'workspace' : profile?.directory || '', name: profile?.name || draft.name, chromeProfile: null, targets: [], workspaceItemIds: [] })
        }}>{kinds.map((kind) => <option key={kind.value} value={kind.value}>{kind.label}</option>)}</select></label>
        <label>Nome<input autoFocus value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Nome do atalho" required /></label>
        {draft.kind === 'workspace' ? (
          <fieldset className="workspace-picker"><legend>Itens do workspace</legend>{shortcuts.filter(item => item.kind !== 'workspace' && item.id !== initial?.id).map(item => { const checked = (draft.workspaceItemIds || []).includes(item.id); return <label key={item.id}><input type="checkbox" checked={checked} onChange={() => setDraft(current => ({ ...current, workspaceItemIds: checked ? (current.workspaceItemIds || []).filter(id => id !== item.id) : [...(current.workspaceItemIds || []), item.id] }))} />{item.iconDataUrl ? <img src={item.iconDataUrl} alt="" /> : <AppWindow size={16} />}<span>{item.name}</span></label> })}{!shortcuts.some(item => item.kind !== 'workspace' && item.id !== initial?.id) && <p>Crie atalhos individuais antes de montar um workspace.</p>}</fieldset>
        ) : draft.kind === 'chrome-profile' ? (
          <label>Perfil<select value={draft.target} onChange={(event) => {
            const profile = profiles.find((item) => item.directory === event.target.value)
            setDraft({ ...draft, target: event.target.value, name: draft.name || profile?.name || '' })
          }} required><option value="" disabled>{profiles.length ? 'Selecione um perfil' : 'Nenhum perfil encontrado'}</option>{profiles.map((profile) => <option key={profile.directory} value={profile.directory}>{profile.name} ({profile.directory})</option>)}</select></label>
        ) : draft.kind === 'folder-set' ? (
          <label>Pastas<div className="folder-set-list">{(draft.targets || []).map((target) => <div key={target}><Folder size={14} /><span title={target}>{target}</span><button type="button" onClick={() => setDraft((current) => { const targets = (current.targets || []).filter((item) => item !== target); return { ...current, targets, target: targets[0] || '' } })} title="Remover pasta"><X size={13} /></button></div>)}<button className="add-folder-set" type="button" onClick={() => void browse()}><Plus size={13} /> Adicionar pastas</button></div></label>
        ) : (
          <label>{draft.kind === 'url' ? 'URL' : 'Destino'}<div className="inline-input"><input value={draft.target} onChange={(event) => setDraft({ ...draft, target: event.target.value })} placeholder={draft.kind === 'url' ? 'https://…' : 'Selecione um destino'} required />{draft.kind !== 'url' && <button type="button" onClick={() => void browse()}>Procurar</button>}</div></label>
        )}
        {draft.kind === 'url' && <label>Abrir site com<select value={draft.chromeProfile || ''} onChange={(event) => setDraft({ ...draft, chromeProfile: event.target.value || null })}><option value="">Navegador padrão</option>{profiles.map((profile) => <option key={profile.directory} value={profile.directory}>Chrome · {profile.name}</option>)}</select></label>}
        {(draft.kind === 'folder' || draft.kind === 'folder-set') && <label>Como abrir<select value={draft.folderOpenMode || 'reuse-tab'} onChange={(event) => setDraft({ ...draft, folderOpenMode: event.target.value as FolderOpenMode })}><option value="reuse-tab">Usar aba existente; senão criar aba</option><option value="new-tab">Sempre adicionar nova aba</option><option value="new-window">Sempre abrir nova janela</option></select></label>}
        <label>Grupo<select value={draft.groupId || ''} onChange={event => setDraft({ ...draft, groupId: event.target.value || null })}><option value="">Sem grupo</option>{groups.map(group => <option key={group.id} value={group.id}>{group.name}</option>)}</select></label>
        {draft.kind !== 'workspace' && <label>Monitor<select value={draft.displayId || ''} onChange={(event) => setDraft({ ...draft, displayId: event.target.value || null })}><option value="">Não mover a janela</option>{displays.map((display) => <option key={display.id} value={display.id}>{display.label}{display.primary ? ' (principal)' : ''}</option>)}</select></label>}
        {draft.kind !== 'workspace' && draft.kind !== 'folder' && draft.kind !== 'folder-set' && <Toggle label="Se já estiver aberto, apenas trazer para frente" checked={draft.reuseExisting ?? true} onChange={(value) => setDraft({ ...draft, reuseExisting: value })} />}
        <div className="modal-actions">{onDelete && <button type="button" className="delete-shortcut" onClick={() => void onDelete()}><Trash2 size={13} /> Excluir</button>}<span /><button type="button" onClick={onClose}>Cancelar</button><button className="primary-action" disabled={saving || !draft.name || !draft.target || (draft.kind === 'folder-set' && !(draft.targets || []).length) || (draft.kind === 'workspace' && !(draft.workspaceItemIds || []).length)}>{saving ? 'Salvando…' : initial ? 'Salvar' : 'Adicionar'}</button></div>
      </form>
    </Modal>
  )
}

function FocusLinkDialog({ selectedPlaylistId, playlists, onClose, onSave }: { selectedPlaylistId: string | null; playlists: MediaPlaylist[]; onClose(): void; onSave(draft: FocusLinkDraft): Promise<void> }) {
  const [draft, setDraft] = useState<FocusLinkDraft>({ playlistId: playlists.find(playlist => playlist.id === selectedPlaylistId)?.id || playlists[0]?.id || '', name: '', url: '', chromeProfile: null, displayId: null })
  const [saving, setSaving] = useState(false)
  return (
    <Modal title={'Adicionar vídeo'} onClose={onClose}>
      <form className="dialog-form" onSubmit={(event) => { event.preventDefault(); setSaving(true); void onSave(draft).finally(() => setSaving(false)) }}>
        <label>Playlist<select value={draft.playlistId} onChange={(event) => setDraft({ ...draft, playlistId: event.target.value })}>{playlists.map((playlist) => <option key={playlist.id} value={playlist.id}>{playlist.name}</option>)}</select></label>
        <label>Nome<input autoFocus value={draft.name} onChange={(event) => setDraft({ ...draft, name: event.target.value })} placeholder="Ex.: Lo-fi para estudar" required /></label>
        <label>Link do YouTube<input value={draft.url} onChange={(event) => setDraft({ ...draft, url: event.target.value })} placeholder="https://youtube.com/watch?v=…" type="url" required /></label>
        <div className="modal-actions"><button type="button" onClick={onClose}>Cancelar</button><button className="primary-action" disabled={saving || !draft.playlistId || !draft.name || !draft.url}>{saving ? 'Salvando…' : 'Adicionar'}</button></div>
      </form>
    </Modal>
  )
}

function PlaylistDialog({ initial, onClose, onSave, onDelete }: { initial: MediaPlaylist | null; onClose(): void; onSave(name: string): Promise<void>; onDelete?: () => Promise<void> }) {
  const [name, setName] = useState(initial?.name || '')
  const [saving, setSaving] = useState(false)
  return (
    <Modal title={initial ? 'Editar playlist' : 'Criar playlist'} onClose={onClose}>
      <form className="dialog-form" onSubmit={(event) => { event.preventDefault(); setSaving(true); void onSave(name).finally(() => setSaving(false)) }}>
        <label>Nome<input autoFocus value={name} onChange={(event) => setName(event.target.value)} placeholder="Ex.: Estudos de inglês" maxLength={60} required /></label>
        <div className="modal-actions">{onDelete && <button type="button" className="danger-action" onClick={() => { if (window.confirm('Excluir esta playlist e todos os itens dela?')) void onDelete() }}>Excluir</button>}<span /><button type="button" onClick={onClose}>Cancelar</button><button className="primary-action" disabled={saving || !name.trim()}>{saving ? 'Salvando…' : 'Salvar'}</button></div>
      </form>
    </Modal>
  )
}
