import { useEffect, useLayoutEffect, useState } from 'react'
import { X } from 'lucide-react'
import { isSpotify } from '../../shared/media'
import { themeCssVariables } from '../../shared/themes'
import type { AppSnapshot, AudioSnapshot, MediaSnapshot, PeripheralBatterySnapshot } from '../../shared/types'
import { QuickDisplaySwitch } from './components/DisplaySwitch'
import { ExpandedView } from './components/ExpandedView'
import { HorizontalPanel } from './components/HorizontalPanel'
import { PeripheralBatteryStrip } from './components/Peripherals'
import { SettingsWindow } from './components/SettingsWindow'
import { Welcome } from './components/Welcome'
import { useSystemDark } from './lib/systemTheme'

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
  const systemDark = useSystemDark()
  const settings = state?.settings

  useEffect(() => {
    void window.sidehum.getState().then(setState)
    void window.sidehum.getPeripheralBatteries().then(setPeripheralBatteries)
    const stops = [
      window.sidehum.onState(setState),
      window.sidehum.onMedia(setMedia),
      window.sidehum.onAudio(setAudio),
      window.sidehum.onPeripheralBatteries(setPeripheralBatteries)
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

  // Before the first paint, so the window never shows the wrong colours. Popups live outside the main element and use them too.
  useLayoutEffect(() => {
    if (!settings) return
    for (const [name, value] of Object.entries(themeCssVariables(settings, systemDark))) document.documentElement.style.setProperty(name, value)
  }, [settings, systemDark])

  if (!state) return <div className="loading" aria-label="Carregando Sidehum"><span /></div>

  const toastButton = toast && <button className="toast" onClick={() => setToast(null)} aria-label="Fechar aviso">{toast}<X size={16} /></button>
  // The settings and the first screen have windows of their own, which load this same page.
  const Page = { '#settings': SettingsWindow, '#welcome': Welcome }[window.location.hash]
  if (Page) return <>
    <Page state={state} onState={setState} onToast={setToast} />
    {toastButton}
  </>

  const batteries = state.settings.showBatteries ? peripheralBatteries : emptyPeripheralBatteries
  const sessions = media.sessions.filter(session => isSpotify(session.source))
  const session = sessions.find(item => item.id === media.currentSessionId) || sessions.find(item => item.playbackStatus === 'playing') || sessions[0] || null
  if (state.settings.edge === 'top' || state.settings.edge === 'bottom') return <>
    <HorizontalPanel state={state} session={session} peripherals={batteries} onState={setState} onToast={setToast} />
    {toastButton}
  </>

  return (
    <aside className={`sidebar edge-${state.settings.edge}`}>
      <ExpandedView
        state={state}
        audio={audio}
        session={session}
        now={now}
        onState={setState}
        onToast={setToast}
      />
      {(state.settings.quickDisplaySwitch || batteries.devices.length > 0) && <footer className="app-footer">
        {state.settings.quickDisplaySwitch && <QuickDisplaySwitch state={state} onState={setState} onToast={setToast} />}
        <PeripheralBatteryStrip snapshot={batteries} />
      </footer>}
      {toastButton}
    </aside>
  )
}
