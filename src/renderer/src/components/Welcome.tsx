import { X } from 'lucide-react'
import { useTexts } from '../lib/texts'
import { BrandMark, Toggle } from './Common'
import { EdgeGroup, Group, MonitorGroup, Row, settingsUpdater, useCloseOnEscape, type PageProps } from './SettingsParts'

/** First screen of a new installation. Closing the window, in any way, is what marks it as seen. */
export function Welcome({ state, onState, onToast }: PageProps) {
  const t = useTexts(), { common, welcome } = t
  const update = settingsUpdater({ onState, onToast }, t)
  useCloseOnEscape()
  return <div className="welcome">
    <header>
      <BrandMark size={44} />
      <div><h1>{welcome.title}</h1><p>{welcome.subtitle}</p></div>
      <button className="ibtn" onClick={() => window.close()} aria-label={welcome.close} title={common.close}><X size={18} /></button>
    </header>
    <main>
      <EdgeGroup settings={state.settings} update={update} />
      {state.displays.length > 1 && <MonitorGroup state={state} update={update} />}
      <Group>
        <Toggle label={common.startWithWindows} checked={state.settings.startWithWindows} onChange={startWithWindows => void update({ startWithWindows })} />
      </Group>
      <Group title={common.lyricsTitle} note={`${common.lyricsPrivacy} ${welcome.nothingSent}`}>
        <Toggle label={t.lyrics.showLyrics} note={welcome.everywhere} checked={state.settings.panelLyrics && state.settings.sidebarLyrics} onChange={show => void update({ panelLyrics: show, sidebarLyrics: show })} />
      </Group>
      <Group title={welcome.goodToKnow}>
        <Row title={welcome.hideAndShow} note={welcome.hideAndShowNote} />
        <Row title={common.newVersions} note={welcome.versionNote} />
      </Group>
    </main>
    <footer><small>{welcome.later}</small><button className="btn primary" onClick={() => window.close()}>{welcome.start}</button></footer>
  </div>
}
