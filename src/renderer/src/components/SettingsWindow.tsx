import { useRef, useState, type KeyboardEvent } from 'react'
import { Check, Info, LayoutList, Monitor, Palette, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { CARDS } from '../../../shared/defaults'
import { accentColors, activeLook, palette, THEME_TOO_BIG } from '../../../shared/themes'
import type { CardId, Settings, ThemeColors } from '../../../shared/types'
import { useSystemDark } from '../lib/systemTheme'
import { useTexts } from '../lib/texts'
import { HiddenAudioAppsList } from './AudioMixer'
import { BrandMark, Toggle } from './Common'
import { HotkeyField } from './HotkeyField'
import { Choice, DragGroup, EdgeGroup, Group, MonitorGroup, Row, Segmented, settingsUpdater, useCloseOnEscape, type PageProps } from './SettingsParts'

interface SectionProps extends PageProps {
  update(patch: Partial<Settings>): Promise<void>
}

const sections = [
  { id: 'general', Icon: SlidersHorizontal, Section: GeneralSection },
  { id: 'position', Icon: Monitor, Section: PositionSection },
  { id: 'content', Icon: LayoutList, Section: ContentSection },
  { id: 'look', Icon: Palette, Section: AppearanceSection },
  { id: 'about', Icon: Info, Section: AboutSection }
] as const

/** The whole settings window: sections at the left, the chosen one at the right. */
export function SettingsWindow({ state, onState, onToast }: PageProps) {
  const [selected, setSelected] = useState(0)
  const tabs = useRef<HTMLDivElement>(null)
  const t = useTexts()
  const { id, Section } = sections[selected]!, name = t.settings.sections[id]
  useCloseOnEscape()
  const update = settingsUpdater({ onState, onToast }, t)
  const moveByKey = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (!step) return
    event.preventDefault()
    const next = (selected + step + sections.length) % sections.length
    setSelected(next)
    tabs.current?.querySelectorAll<HTMLElement>('[role=tab]')[next]?.focus()
  }
  return <div className="settings-window">
    <nav className="settings-nav">
      <h1>{t.common.settings}</h1>
      <div ref={tabs} role="tablist" aria-label={t.settings.sectionsLabel} aria-orientation="vertical" onKeyDown={moveByKey}>
        {sections.map(({ id, Icon }, index) => {
          const label = t.settings.sections[id], news = id === 'about' && state.newVersion
          return <button key={id} role="tab" aria-selected={index === selected} aria-label={news ? `${label}. ${t.common.newVersion(news)}` : undefined} tabIndex={index === selected ? 0 : -1} onClick={() => setSelected(index)}><Icon size={18} />{label}{news && <i className="news-dot" />}</button>
        })}
      </div>
    </nav>
    <header className="settings-title"><h2>{name}</h2><button className="ibtn" onClick={() => window.close()} aria-label={t.settings.close} title={t.common.close}><X size={18} /></button></header>
    <main className="settings-content" role="tabpanel" aria-label={name} key={id}><Section state={state} onState={onState} onToast={onToast} update={update} /></main>
  </div>
}

function GeneralSection({ state, update }: SectionProps) {
  const { common, settings: t } = useTexts()
  const { settings } = state
  return <>
    <Group>
      <Toggle label={common.startWithWindows} checked={settings.startWithWindows} onChange={startWithWindows => void update({ startWithWindows })} />
      <HotkeyField value={settings.globalHotkey} registered={state.hotkeyRegistered} onChange={globalHotkey => void update({ globalHotkey })} />
    </Group>
    <Group>
      <Row title={t.language} note={t.languageNote}><Segmented label={t.language} options={[['system', t.system], ['pt', 'Português'], ['en', 'English']]} value={settings.language} onChange={language => void update({ language })} /></Row>
    </Group>
    <Group>
      <Toggle label={t.checkUpdates} note={t.checkUpdatesNote} checked={settings.checkUpdates} onChange={checkUpdates => void update({ checkUpdates })} />
    </Group>
    <Group>
      <Row title={t.quit} note={t.quitNote}><button className="btn danger" onClick={() => void window.sidehum.quit()}>{t.quitButton}</button></Row>
    </Group>
  </>
}

function PositionSection({ state, update }: SectionProps) {
  return <>
    <EdgeGroup settings={state.settings} update={update} />
    <DragGroup settings={state.settings} update={update} />
    <MonitorGroup state={state} update={update} />
  </>
}

function ContentSection({ state, update }: SectionProps) {
  const { bar: { cards }, common, mixer, settings: t } = useTexts()
  const { settings } = state
  const show = (card: CardId, visible: boolean) => void update({ hiddenCards: visible ? settings.hiddenCards.filter(item => item !== card) : [...settings.hiddenCards, card] })
  return <>
    <Group title={t.cards}>
      {CARDS.map(card => <Toggle key={card} label={cards[card]} checked={!settings.hiddenCards.includes(card)} onChange={visible => show(card, visible)} />)}
    </Group>
    <Group title={t.inBar}>
      <Toggle label={t.batteries} note={t.batteriesNote} checked={settings.showBatteries} onChange={showBatteries => void update({ showBatteries })} />
    </Group>
    <Group title={common.lyricsTitle} note={common.lyricsPrivacy}>
      <Toggle label={t.panelLyrics} note={t.panelLyricsNote} checked={settings.panelLyrics} onChange={panelLyrics => void update({ panelLyrics })} />
      <Toggle label={common.sidebarLyrics} checked={settings.sidebarLyrics} onChange={sidebarLyrics => void update({ sidebarLyrics })} />
      {(settings.panelLyrics || settings.sidebarLyrics) && <Row title={t.panelView} note={t.panelViewNote}>
        <Segmented label={t.panelView} options={[['lyrics', t.lyrics], ['scenes', t.scenes]]} value={settings.panelView} onChange={panelView => void update({ panelView })} />
      </Row>}
    </Group>
    <Group title={mixer.hiddenTitle}>
      <HiddenAudioAppsList items={settings.hiddenAudioApps} onRestore={id => void update({ hiddenAudioApps: settings.hiddenAudioApps.filter(hidden => hidden.id !== id) })} />
    </Group>
  </>
}

function AppearanceSection({ state, onState, onToast, update }: SectionProps) {
  const { look: t, settings: { sections: { look: title }, system } } = useTexts()
  const { settings } = state
  const custom = settings.themePreset === 'custom' ? settings.customTheme?.name : undefined
  const look = activeLook(settings, useSystemDark())
  const importTheme = async () => {
    try {
      const next = await window.sidehum.importTheme()
      if (next) { onState(next); onToast(t.importedTheme(next.settings.customTheme?.name ?? '')) }
    } catch (error) { onToast(String(error).includes(THEME_TOO_BIG) ? t.fileTooBig : t.fileInvalid) }
  }
  const openEditor = async () => {
    const { ok } = await window.sidehum.openThemeEditor()
    if (!ok) onToast(t.editorFailed)
  }
  const remove = (name: string) => void update({ themeLibrary: settings.themeLibrary.filter(theme => theme.name !== name), ...(custom === name ? { themePreset: 'midnight' as const, customTheme: null } : {}) })
  return <>
    <Group note={t.note}>
      <div className="tiles" role="group" aria-label={title}>
        {([['system', system], ['light', t.light], ['dark', t.dark]] as const).map(([appearance, label]) => <button key={appearance} className="tile" aria-pressed={!custom && settings.appearance === appearance} onClick={() => void update({ themePreset: 'midnight', appearance })}>
          <span className="mini-look">{appearance !== 'dark' && <MiniLook colors={palette('light', settings.accentColor)} />}{appearance !== 'light' && <MiniLook colors={palette('dark', settings.accentColor)} />}</span>{label}
        </button>)}
      </div>
    </Group>
    <Group title={t.color} note={custom ? t.colorLeaves : t.colorNote}>
      <div className="tiles" role="group" aria-label={t.color}>
        {accentColors.map(color => {
          const { accent, accentText } = palette(look, color), chosen = !custom && settings.accentColor === color
          return <button key={color} className="tile" aria-pressed={chosen} onClick={() => void update({ themePreset: 'midnight', accentColor: color })}>
            <span className="color-dot" style={{ color: accentText, background: accent }}>{chosen && <Check size={16} />}</span>{t.colors[color]}
          </button>
        })}
      </div>
    </Group>
    <Group title={t.imported}>
      {settings.themeLibrary.map(theme => <div className="row-pair" key={theme.name}>
        <Choice label={theme.name} checked={custom === theme.name} onChoose={() => void update({ themePreset: 'custom', customTheme: theme })}><span className="swatches" aria-hidden="true">{[theme.colors.background, theme.colors.card, theme.colors.accent].map((color, index) => <i key={index} style={{ background: color }} />)}</span></Choice>
        <button className="ibtn" aria-label={t.removeTheme(theme.name)} title={t.remove} onClick={() => remove(theme.name)}><Trash2 size={16} /></button>
      </div>)}
      <Row title={t.create} note={t.createNote}>
        <button className="btn" onClick={() => void openEditor()}>{t.openEditor}</button>
        <button className="btn" onClick={() => void importTheme()}>{t.import}</button>
      </Row>
    </Group>
  </>
}

/** A small drawing of the sidebar in the given colours. */
function MiniLook({ colors }: { colors: ThemeColors }) {
  return <span style={{ background: colors.background }}>
    <i style={{ background: colors.card, borderColor: colors.border }}><b style={{ background: colors.accent }} /><b style={{ background: colors.muted }} /></i>
    <i style={{ background: colors.card, borderColor: colors.border }}><b style={{ background: colors.muted }} /></i>
  </span>
}

function AboutSection({ state, onToast }: SectionProps) {
  const { about: t, common } = useTexts()
  return <>
    <div className="about"><BrandMark size={52} /><div><strong>Sidehum</strong><small>{t.version(state.appVersion)}</small></div></div>
    {state.newVersion && <Group>
      <Row title={common.newVersion(state.newVersion)} note={t.downloadNote}><button className="btn primary" onClick={() => void window.sidehum.openDownload().catch(() => onToast(t.downloadFailed))}>{t.download}</button></Row>
    </Group>}
    <Group title={t.privacy}>
      <Row title={common.settings} note={t.settingsNote} />
      <Row title={t.lyrics} note={t.lyricsNote} />
      <Row title={t.scenes} note={t.scenesNote} />
      <Row title={common.newVersions} note={t.versionNote} />
    </Group>
  </>
}
