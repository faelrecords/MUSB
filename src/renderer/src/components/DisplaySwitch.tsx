import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Monitor } from 'lucide-react'
import type { AppSnapshot, Settings } from '../../../shared/types'

export function QuickDisplaySwitch({ state, onState, onToast, showEdges = true }: { state: AppSnapshot; onState(state: AppSnapshot): void; onToast(message: string): void; showEdges?: boolean }) {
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
