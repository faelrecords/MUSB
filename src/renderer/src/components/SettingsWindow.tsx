import { useRef, useState, type KeyboardEvent } from 'react'
import { ArrowDown, ArrowUp, Info, LayoutList, Monitor, Palette, SlidersHorizontal, Trash2, X } from 'lucide-react'
import { builtInPalettes } from '../../../shared/themes'
import type { Appearance, CardId, Settings, ThemeColors } from '../../../shared/types'
import { HiddenAudioAppsList } from './AudioMixer'
import { BrandMark, Toggle } from './Common'
import { HotkeyField } from './HotkeyField'
import { Choice, EdgeGroup, Group, messageOf, MonitorGroup, Row, settingsUpdater, useCloseOnEscape, type PageProps } from './SettingsParts'

interface SectionProps extends PageProps {
  update(patch: Partial<Settings>): Promise<void>
}

const sections = [
  { name: 'Geral', Icon: SlidersHorizontal, Section: GeneralSection },
  { name: 'Posição', Icon: Monitor, Section: PositionSection },
  { name: 'Conteúdo', Icon: LayoutList, Section: ContentSection },
  { name: 'Aparência', Icon: Palette, Section: AppearanceSection },
  { name: 'Sobre', Icon: Info, Section: AboutSection }
]
const cardNames: Record<CardId, string> = { media: 'Agora tocando', audio: 'Mixer de volume', calendar: 'Calendário' }

/** The whole settings window: sections at the left, the chosen one at the right. */
export function SettingsWindow({ state, onState, onToast }: PageProps) {
  const [selected, setSelected] = useState(0)
  const tabs = useRef<HTMLDivElement>(null)
  const { name, Section } = sections[selected]!
  useCloseOnEscape()
  const update = settingsUpdater({ onState, onToast })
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
      <h1>Configurações</h1>
      <div ref={tabs} role="tablist" aria-label="Seções" aria-orientation="vertical" onKeyDown={moveByKey}>
        {sections.map((section, index) => <button key={section.name} role="tab" aria-selected={index === selected} tabIndex={index === selected ? 0 : -1} onClick={() => setSelected(index)}><section.Icon size={18} />{section.name}</button>)}
      </div>
    </nav>
    <header className="settings-title"><h2>{name}</h2><button className="ibtn" onClick={() => window.close()} aria-label="Fechar configurações" title="Fechar"><X size={18} /></button></header>
    <main className="settings-content" role="tabpanel" aria-label={name} key={name}><Section state={state} onState={onState} onToast={onToast} update={update} /></main>
  </div>
}

function GeneralSection({ state, update }: SectionProps) {
  const { settings } = state
  return <>
    <Group>
      <Toggle label="Abrir com o Windows" checked={settings.startWithWindows} onChange={startWithWindows => void update({ startWithWindows })} />
      <HotkeyField value={settings.globalHotkey} registered={state.hotkeyRegistered} onChange={globalHotkey => void update({ globalHotkey })} />
    </Group>
    <Group>
      <Row title="Sair da Sidehum" note="Fecha a barra e o ícone perto do relógio."><button className="btn danger" onClick={() => void window.sidehum.quit()}>Sair</button></Row>
    </Group>
  </>
}

function PositionSection({ state, update }: SectionProps) {
  return <>
    <EdgeGroup settings={state.settings} update={update} />
    <MonitorGroup state={state} update={update} />
    <Group>
      <Toggle label="Troca rápida na lateral" note="Mostra os monitores no rodapé. Passe o mouse em um deles para escolher também o lado." checked={state.settings.quickDisplaySwitch} onChange={quickDisplaySwitch => void update({ quickDisplaySwitch })} />
    </Group>
  </>
}

function ContentSection({ state, update }: SectionProps) {
  const { settings } = state
  const move = (index: number, step: number) => {
    const cardOrder = [...settings.cardOrder]
    ;[cardOrder[index], cardOrder[index + step]] = [cardOrder[index + step]!, cardOrder[index]!]
    void update({ cardOrder })
  }
  const show = (card: CardId, visible: boolean) => void update({ hiddenCards: visible ? settings.hiddenCards.filter(item => item !== card) : [...settings.hiddenCards, card] })
  return <>
    <Group title="Cards da lateral" note="A ordem aqui é a ordem na barra.">
      {settings.cardOrder.map((card, index) => <div className="row" key={card}>
        <button className="ibtn" disabled={!index} aria-label={`Subir ${cardNames[card]}`} onClick={() => move(index, -1)}><ArrowUp size={16} /></button>
        <button className="ibtn" disabled={index === settings.cardOrder.length - 1} aria-label={`Descer ${cardNames[card]}`} onClick={() => move(index, 1)}><ArrowDown size={16} /></button>
        <Toggle label={cardNames[card]} checked={!settings.hiddenCards.includes(card)} onChange={visible => show(card, visible)} />
      </div>)}
    </Group>
    <Group title="Na barra">
      <Toggle label="Baterias" note="Mouse, teclado e fone Bluetooth." checked={settings.showBatteries} onChange={showBatteries => void update({ showBatteries })} />
      <Row title="Em cima e embaixo, mostrar" note="Sem letra disponível, a cena aparece sozinha.">
        <div className="segmented" role="group" aria-label="Em cima e embaixo, mostrar">{([['lyrics', 'Letra'], ['scenes', 'Cenas']] as const).map(([panelView, label]) => <button key={panelView} aria-pressed={settings.panelView === panelView} onClick={() => void update({ panelView })}>{label}</button>)}</div>
      </Row>
    </Group>
    <Group title="Apps ocultos do mixer">
      <HiddenAudioAppsList items={settings.hiddenAudioApps} onRestore={id => void update({ hiddenAudioApps: settings.hiddenAudioApps.filter(hidden => hidden.id !== id) })} />
    </Group>
  </>
}

const looks: [Appearance, string][] = [['system', 'Sistema'], ['light', 'Claro'], ['dark', 'Escuro']]

function AppearanceSection({ state, onState, onToast, update }: SectionProps) {
  const { settings } = state
  const custom = settings.themePreset === 'custom' ? settings.customTheme?.name : undefined
  const importTheme = async () => {
    try {
      const next = await window.sidehum.importTheme()
      if (next) { onState(next); onToast(`Tema “${next.settings.customTheme?.name}” importado.`) }
    } catch (error) { onToast(messageOf(error, 'Arquivo de tema inválido.')) }
  }
  const loadFolder = async () => {
    try {
      const { state: next, loaded, ignored } = await window.sidehum.loadThemeFolder()
      onState(next)
      onToast(`${loaded === 1 ? '1 tema carregado' : `${loaded} temas carregados`}${ignored ? `; ${ignored === 1 ? '1 arquivo não é um tema' : `${ignored} arquivos não são temas`}` : ''}.`)
    } catch (error) { onToast(messageOf(error, 'Não foi possível ler a pasta de temas.')) }
  }
  const open = async (action: () => Promise<{ ok: boolean; error?: string }>, failure: string) => {
    const result = await action()
    if (!result.ok) onToast(result.error || failure)
  }
  const remove = (name: string) => void update({ themeLibrary: settings.themeLibrary.filter(theme => theme.name !== name), ...(custom === name ? { themePreset: 'midnight' as const, customTheme: null } : {}) })
  return <>
    <Group note="Sistema acompanha o claro e o escuro do Windows.">
      <div className="tiles" role="group" aria-label="Aparência">
        {looks.map(([appearance, label]) => <button key={appearance} className="tile" aria-pressed={!custom && settings.appearance === appearance} onClick={() => void update({ themePreset: 'midnight', appearance })}>
          <span className="mini-look">{appearance !== 'dark' && <MiniLook colors={builtInPalettes.light} />}{appearance !== 'light' && <MiniLook colors={builtInPalettes.dark} />}</span>{label}
        </button>)}
      </div>
    </Group>
    <Group title="Temas importados">
      {settings.themeLibrary.map(theme => <div className="row-pair" key={theme.name}>
        <Choice label={theme.name} checked={custom === theme.name} onChoose={() => void update({ themePreset: 'custom', customTheme: theme })}><span className="swatches" aria-hidden="true">{[theme.colors.background, theme.colors.card, theme.colors.accent].map((color, index) => <i key={index} style={{ background: color }} />)}</span></Choice>
        <button className="ibtn" aria-label={`Excluir tema ${theme.name}`} title="Excluir" onClick={() => remove(theme.name)}><Trash2 size={16} /></button>
      </div>)}
      <Row title="Criar ou importar" note="Escolha as cores no editor, baixe o arquivo e importe aqui.">
        <button className="btn" onClick={() => void open(window.sidehum.openThemeEditor, 'Não foi possível abrir o editor de temas.')}>Abrir editor</button>
        <button className="btn" onClick={() => void importTheme()}>Importar</button>
      </Row>
      <Row title="Pasta de temas" note="Os arquivos desta pasta entram na lista quando a Sidehum abre.">
        <button className="btn" onClick={() => void open(window.sidehum.openThemeFolder, 'Não foi possível abrir a pasta de temas.')}>Abrir pasta</button>
        <button className="btn" onClick={() => void loadFolder()}>Recarregar</button>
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

function AboutSection({ state }: SectionProps) {
  return <>
    <div className="about"><BrandMark size={52} /><div><strong>Sidehum</strong><small>Versão {state.appVersion}</small></div></div>
    <Group title="Privacidade">
      <Row title="Configurações" note="Ficam só neste computador." />
      <Row title="Letras" note="Com a barra em cima ou embaixo, a Sidehum envia ao site LRCLIB o título, o artista, o álbum e a duração da música. As letras não são guardadas." />
      <Row title="Cor da capa e cenas" note="São feitas neste computador. Para não repetir cenas, ficam guardados códigos das últimas 400 músicas, sem os nomes." />
    </Group>
  </>
}
