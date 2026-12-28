import { useEffect, useRef, useState } from 'react'
import { X } from 'lucide-react'
import { isSpotify } from '../../shared/media'
import { activeThemeVisualStyle, themeCssVariables } from '../../shared/themes'
import type { AppSnapshot, AudioSnapshot, MediaSnapshot, PeripheralBatterySnapshot } from '../../shared/types'
import { QuickDisplaySwitch } from './components/DisplaySwitch'
import { ExpandedView } from './components/ExpandedView'
import { HorizontalPanel } from './components/HorizontalPanel'
import { PeripheralBatteryStrip } from './components/Peripherals'
import { SettingsModal } from './components/Settings'

const emptyMedia: MediaSnapshot = { available: false, currentSessionId: null, sessions: [] }
const emptyAudio: AudioSnapshot = { available: false, sessions: [] }
const emptyPeripheralBatteries: PeripheralBatterySnapshot = { available: false, devices: [], updatedAt: 0 }

export function App() {
  const [state, setState] = useState<AppSnapshot | null>(null)
  const [media, setMedia] = useState<MediaSnapshot>(emptyMedia)
  const [audio, setAudio] = useState<AudioSnapshot>(emptyAudio)
  const [peripheralBatteries, setPeripheralBatteries] = useState<PeripheralBatterySnapshot>(emptyPeripheralBatteries)
  const [now, setNow] = useState(Date.now())
  const [toast, setToast] = useState<string | null>(null)
  const [settingsOpen, setSettingsOpen] = useState(false)
  const settingsButton = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    void window.musb.getState().then(setState)
    void window.musb.getPeripheralBatteries().then(setPeripheralBatteries)
    const stops = [
      window.musb.onState(setState),
      window.musb.onMedia(setMedia),
      window.musb.onAudio(setAudio),
      window.musb.onPeripheralBatteries(setPeripheralBatteries),
      window.musb.onNavigate((section) => { if (section === 'settings') setSettingsOpen(true) })
    ]
    // The interface only shows hours and minutes, so it is redrawn when the minute changes.
    const timer = window.setInterval(() => setNow(current => Math.floor(Date.now() / 60_000) === Math.floor(current / 60_000) ? current : Date.now()), 1_000)
    return () => {
      stops.forEach(stop => stop())
      window.clearInterval(timer)
    }
  }, [])

  useEffect(() => {
    if (!toast) return
    const timer = window.setTimeout(() => setToast(null), 3_500)
    return () => window.clearTimeout(timer)
  }, [toast])

  useEffect(() => {
    if (!state) return
    for (const [name, value] of Object.entries(themeCssVariables(state.settings))) {
      if (typeof value === 'string' || typeof value === 'number') document.documentElement.style.setProperty(name, String(value))
    }
    document.documentElement.dataset.themeStyle = activeThemeVisualStyle(state.settings)
  }, [state?.settings])

  if (!state) return <div className="loading" aria-label="Carregando MUSB"><span /></div>

  const toastButton = toast && <button className="toast" onClick={() => setToast(null)} aria-label="Fechar aviso">{toast}<X size={14} /></button>
  // Settings opened from the tray while the panel is at the top or at the bottom.
  if (window.location.hash === '#settings') return <div className="popup-shell" style={themeCssVariables(state.settings)}>
    <SettingsModal state={state} onState={setState} onToast={setToast} onClose={() => window.close()} />
    {toastButton}
  </div>

  const sessions = media.sessions.filter(session => isSpotify(session.source))
  const session = sessions.find(item => item.id === media.currentSessionId) || sessions.find(item => item.playbackStatus === 'playing') || sessions[0] || null
  if (state.settings.edge === 'top' || state.settings.edge === 'bottom') return <>
    <HorizontalPanel state={state} session={session} peripherals={peripheralBatteries} onState={setState} onToast={setToast} />
    {toastButton}
  </>

  return (
    <aside className={`sidebar expanded edge-${state.settings.edge}`} style={themeCssVariables(state.settings)}>
      <div className="surface">
        <ExpandedView
          state={state}
          audio={audio}
          session={session}
          now={now}
          onState={setState}
          onToast={setToast}
          onHide={() => void window.musb.hideSidebar()}
          onOpenSettings={() => setSettingsOpen(true)}
          settingsButtonRef={settingsButton}
        />
        <footer className={`app-footer${state.settings.quickDisplaySwitch ? ' quick-display-enabled' : ''}`}>
          {state.settings.quickDisplaySwitch && <QuickDisplaySwitch state={state} onState={setState} onToast={setToast} />}
          <PeripheralBatteryStrip snapshot={peripheralBatteries} />
        </footer>
        {settingsOpen && <SettingsModal state={state} onState={setState} onToast={setToast} onClose={() => { setSettingsOpen(false); requestAnimationFrame(() => settingsButton.current?.focus()) }} />}
        {toastButton}
      </div>
    </aside>
  )
}
