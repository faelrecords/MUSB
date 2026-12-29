import { useEffect, useLayoutEffect, useState } from 'react'
import { X } from 'lucide-react'
import { activeLanguage, texts } from '../../shared/i18n'
import { isSpotify } from '../../shared/media'
import { isHorizontal } from '../../shared/defaults'
import { themeCssVariables } from '../../shared/themes'
import type { AppSnapshot, AudioSnapshot, MediaSnapshot, PeripheralBatterySnapshot } from '../../shared/types'
import { BarFrame } from './components/BarFrame'
import { ExpandedView } from './components/ExpandedView'
import { HorizontalPanel } from './components/HorizontalPanel'
import { PeripheralBatteryStrip } from './components/Peripherals'
import { SettingsWindow } from './components/SettingsWindow'
import { Welcome } from './components/Welcome'
import { hearApps, type HeardApps } from './lib/audioApps'
import { useSystemDark } from './lib/systemTheme'
import { TextsContext } from './lib/texts'

const emptyMedia: MediaSnapshot = { available: false, currentSessionId: null, sessions: [] }
const emptyAudio: AudioSnapshot = { available: false, sessions: [] }
const emptyPeripheralBatteries: PeripheralBatterySnapshot = { available: false, devices: [], updatedAt: 0 }

export function App() {
  const [state, setState] = useState<AppSnapshot | null>(null)
  const [media, setMedia] = useState<MediaSnapshot>(emptyMedia)
  const [audio, setAudio] = useState<AudioSnapshot>(emptyAudio)
  // Kept here because the mixer is not on screen all the time: it leaves when the bar goes to the top, for example.
  const [heard, setHeard] = useState<HeardApps>(new Map())
  const [peripheralBatteries, setPeripheralBatteries] = useState<PeripheralBatterySnapshot>(emptyPeripheralBatteries)
  const [now, setNow] = useState(Date.now())
  const [toast, setToast] = useState<string | null>(null)
  const systemDark = useSystemDark()
  const settings = state?.settings
  const language = state && activeLanguage(state.settings.language, state.systemLanguage)

  useEffect(() => {
    void window.sidehum.getState().then(setState)
    void window.sidehum.getPeripheralBatteries().then(setPeripheralBatteries)
    const stops = [
      window.sidehum.onState(setState),
      window.sidehum.onMedia(setMedia),
      window.sidehum.onAudio(snapshot => {
        setAudio(snapshot)
        setHeard(current => hearApps(current, snapshot.sessions))
      }),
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

  useLayoutEffect(() => {
    if (language) document.documentElement.lang = language === 'pt' ? 'pt-BR' : 'en'
  }, [language])

  if (!state || !language) return <div className="loading" aria-label="Sidehum"><span /></div>

  const t = texts[language]

  const toastButton = toast && <button className="toast" onClick={() => setToast(null)} aria-label={t.common.closeNotice}>{toast}<X size={16} /></button>
  // The settings and the first screen have windows of their own, which load this same page.
  const Page = { '#settings': SettingsWindow, '#welcome': Welcome }[window.location.hash]
  if (Page) return <TextsContext value={t}>
    <Page state={state} onState={setState} onToast={setToast} />
    {toastButton}
  </TextsContext>

  const batteries = state.settings.showBatteries ? peripheralBatteries : emptyPeripheralBatteries
  const sessions = media.sessions.filter(session => isSpotify(session.source))
  const session = sessions.find(item => item.id === media.currentSessionId) || sessions.find(item => item.playbackStatus === 'playing') || sessions[0] || null
  return <TextsContext value={t}>
    <BarFrame settings={state.settings} onToast={setToast}>{size => <>
      {isHorizontal(state.settings.edge)
        ? <HorizontalPanel height={size} state={state} audio={audio} heard={heard} session={session} peripherals={batteries} now={now} onState={setState} onToast={setToast} />
        : <aside className={`sidebar edge-${state.settings.edge}`}>
          <ExpandedView state={state} audio={audio} heard={heard} session={session} now={now} onState={setState} onToast={setToast} />
          {batteries.devices.length > 0 && <footer className="app-footer"><PeripheralBatteryStrip snapshot={batteries} /></footer>}
        </aside>}
      {toastButton}
    </>}</BarFrame>
  </TextsContext>
}
