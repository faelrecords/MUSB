import { useEffect, useMemo, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { classifyMediaSource } from '../../shared/mediaSource'
import { activeThemeVisualStyle, themeCssVariables } from '../../shared/themes'
import type {
  AppSnapshot,
  AudioSnapshot,
  MediaPlaylist,
  MediaSnapshot,
  MarketSnapshot,
  PeripheralBatterySnapshot,
  ShortcutItem
} from '../../shared/types'
import { QuickVolumePanel, AudioMixerCard } from './components/AudioMixer'
import { CalendarCard } from './components/Calendar'
import { BrandMark } from './components/Common'
import { QuickDisplaySwitch } from './components/DisplaySwitch'
import { ExpandedView } from './components/ExpandedView'
import { HorizontalBar } from './components/HorizontalBar'
import { MarketCard } from './components/Market'
import { PeripheralBatteryStrip } from './components/Peripherals'
import { SettingsModal } from './components/Settings'
import { LauncherCard, ShortcutDialog } from './components/Shortcuts'
import { TopPanel } from './components/TopPanel'
import { YoutubePlayerPane, FocusLinksPanel, FocusLinkDialog, PlaylistDialog } from './components/Videos'

const emptyMedia: MediaSnapshot = { available: false, currentSessionId: null, sessions: [] }
const emptyAudio: AudioSnapshot = { available: false, sessions: [] }
const emptyMarket: MarketSnapshot = { defaultLimitCents: 10000, currentCycle: { id: 0, limitCents: 10000, spentCents: 0, balanceCents: 10000, openedAt: new Date(0).toISOString() }, purchases: [], products: [] }
const emptyPeripheralBatteries: PeripheralBatterySnapshot = { available: false, devices: [], updatedAt: 0 }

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
    if (state.settings.edge === 'top') return <TopPanel state={state} session={spotifySession} peripherals={peripheralBatteries} onToast={setToast} />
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
