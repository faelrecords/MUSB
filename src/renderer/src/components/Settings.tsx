import { useState } from 'react'
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, ExternalLink, Folder, Monitor, Palette, Trash2 } from 'lucide-react'
import { builtInThemes } from '../../../shared/themes'
import type { AppSnapshot, CardId, Settings, ThemePreset } from '../../../shared/types'
import { HiddenAudioAppsList } from './AudioMixer'
import { BrandMark, Modal, Toggle } from './Common'

export function SettingsModal({ state, onState, onToast, onClose }: { state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void; onClose(): void }) {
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
