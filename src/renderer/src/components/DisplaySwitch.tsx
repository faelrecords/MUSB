import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Monitor, PanelBottom, PanelLeft, PanelRight, PanelTop } from 'lucide-react'
import type { AppSnapshot, Settings } from '../../../shared/types'

interface SwitchProps { state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void }

function useMove({ state, onState, onToast }: SwitchProps) {
  // Where the bar is now: without a chosen monitor, or while it is disconnected, that is the primary one.
  const selectedId = (state.displays.find(display => display.id === state.settings.displayId) ?? state.displays.find(display => display.primary))?.id
  const move = async (patch: Partial<Pick<Settings, 'displayId' | 'edge'>>) => {
    try { onState(await window.sidehum.updateSettings(patch)) }
    catch (error) { onToast(error instanceof Error ? error.message : String(error)) }
  }
  return { selectedId, move }
}

/** Numbered monitors in the sidebar footer. The arrows of each monitor appear on hover. */
export function QuickDisplaySwitch(props: SwitchProps) {
  const { state } = props
  const { selectedId, move } = useMove(props)
  return <div className="quick-display-switch" role="group" aria-label="Troca rápida de monitor">
    {state.displays.map((display, index) => <div className="quick-display-target" key={display.id}>
      <button className={`quick-display-monitor${selectedId === display.id ? ' selected' : ''}`} aria-label={`Mover para o monitor ${index + 1}`} title={`Monitor ${index + 1}${display.primary ? ' · principal' : ''}`} onClick={() => void move({ displayId: display.id })}><Monitor size={20} /><b>{index + 1}</b></button>
      <div className="quick-display-edges" role="group" aria-label={`Posição no monitor ${index + 1}`}>
        {([
          ['top', ArrowUp, 'em cima'],
          ['left', ArrowLeft, 'à esquerda'],
          ['right', ArrowRight, 'à direita'],
          ['bottom', ArrowDown, 'embaixo']
        ] as const).map(([edge, Icon, label]) => <button key={edge} className={`${edge} ${selectedId === display.id && state.settings.edge === edge ? 'selected' : ''}`} aria-label={`Mover para monitor ${index + 1} ${label}`} title={`${label} no monitor ${index + 1}`} onClick={() => void move(selectedId === display.id ? { edge } : { displayId: display.id, edge })}><Icon size={14} /></button>)}
        <span><Monitor size={22} /><b>{index + 1}</b></span>
      </div>
    </div>)}
  </div>
}

/** Icons in the panel: the four positions and, with more than one screen, the monitors. */
export function PanelPositionSwitch(props: SwitchProps) {
  const { state } = props
  const { selectedId, move } = useMove(props)
  return <div className="panel-switch">
    <div className="panel-positions" role="group" aria-label="Posição da Sidehum">
      {([
        ['top', PanelTop, 'Em cima'],
        ['bottom', PanelBottom, 'Embaixo'],
        ['left', PanelLeft, 'Lateral esquerda'],
        ['right', PanelRight, 'Lateral direita']
      ] as const).map(([edge, Icon, label]) => <button key={edge} aria-pressed={state.settings.edge === edge} aria-label={label} title={label} onClick={() => void move({ edge })}><Icon size={18} /></button>)}
    </div>
    {state.displays.length > 1 && <div className="panel-monitors" role="group" aria-label="Monitor da Sidehum">
      {state.displays.map((display, index) => <button key={display.id} aria-pressed={selectedId === display.id} aria-label={`Monitor ${index + 1}`} title={`${display.label}${display.primary ? ' · principal' : ''}`} onClick={() => void move({ displayId: display.id })}><Monitor size={18} /><b>{index + 1}</b></button>)}
    </div>}
  </div>
}
