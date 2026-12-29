import { useEffect, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import type { AppSnapshot, Settings, SidebarEdge } from '../../../shared/types'

export interface PageProps {
  state: AppSnapshot
  onState(state: AppSnapshot): void
  onToast(message: string): void
}
type Update = (patch: Partial<Settings>) => Promise<void>

export const messageOf = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback

/** Saves a change and shows the result, or says why it could not be saved. */
export function settingsUpdater({ onState, onToast }: Omit<PageProps, 'state'>): Update {
  return async patch => {
    try { onState(await window.sidehum.updateSettings(patch)) }
    catch (error) { onToast(messageOf(error, 'Não foi possível salvar a mudança.')) }
  }
}

export function useCloseOnEscape(): void {
  useEffect(() => {
    // While a shortcut is recorded, Escape stops there and does not get here.
    const close = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') window.close() }
    window.addEventListener('keydown', close)
    return () => window.removeEventListener('keydown', close)
  }, [])
}

export function Group({ title, note, children }: { title?: string; note?: string; children: ReactNode }) {
  return <section className="group" aria-label={title}>
    {title && <h3>{title}</h3>}
    <div className="group-box">{children}</div>
    {note && <p>{note}</p>}
  </section>
}

export function Row({ title, note, children }: { title: string; note?: string; children?: ReactNode }) {
  return <div className="row"><div className="row-text"><strong>{title}</strong>{note && <small>{note}</small>}</div>{children && <div className="row-control">{children}</div>}</div>
}

export function Choice({ label, note, checked, onChoose, children }: { label: string; note?: string; checked: boolean; onChoose(): void; children?: ReactNode }) {
  return <button className="row choice" aria-pressed={checked} onClick={onChoose}>{children}<span className="row-text"><strong>{label}</strong>{note && <small>{note}</small>}</span>{checked && <Check size={18} />}</button>
}

const edges: [SidebarEdge, string][] = [['left', 'Esquerda'], ['right', 'Direita'], ['top', 'Em cima'], ['bottom', 'Embaixo']]

/** Where the bar stays. It moves at each click. */
export function EdgeGroup({ settings, update }: { settings: Settings; update: Update }) {
  return <Group title="Onde a Sidehum fica" note="Dos lados: música, mixer e calendário. Em cima e embaixo: música e letra.">
    <div className="tiles" role="group" aria-label="Posição da barra">
      {edges.map(([edge, label]) => <button key={edge} className="tile" aria-pressed={settings.edge === edge} onClick={() => void update({ edge })}><span className={`mini-screen ${edge}`}><i /></span>{label}</button>)}
    </div>
  </Group>
}

export function MonitorGroup({ state, update }: { state: AppSnapshot; update: Update }) {
  const { displays, settings } = state
  const missing = settings.displayId !== null && !displays.some(display => display.id === settings.displayId)
  return <Group title="Monitor">
    <Choice label="Seguir o principal" note="Vai para o monitor principal do Windows, mesmo que ele mude." checked={settings.displayId === null} onChoose={() => void update({ displayId: null })} />
    {displays.map(display => <Choice key={display.id} label={display.label} note={display.primary ? 'Principal agora' : undefined} checked={settings.displayId === display.id} onChoose={() => void update({ displayId: display.id })} />)}
    {missing && <Choice label="Monitor desconectado" note="A Sidehum volta para ele quando for ligado de novo." checked onChoose={() => undefined} />}
  </Group>
}
