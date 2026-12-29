import { useEffect, type ReactNode } from 'react'
import { Check } from 'lucide-react'
import { barSize, BAR_SIZES } from '../../../shared/defaults'
import type { Texts } from '../../../shared/i18n'
import type { AppSnapshot, Settings, SidebarEdge } from '../../../shared/types'
import { useTexts } from '../lib/texts'
import { Toggle } from './Common'

export interface PageProps {
  state: AppSnapshot
  onState(state: AppSnapshot): void
  onToast(message: string): void
}
type Update = (patch: Partial<Settings>) => Promise<void>

/** Saves a change and shows the result, or says that it could not be saved. */
export function settingsUpdater({ onState, onToast }: Omit<PageProps, 'state'>, { common }: Texts): Update {
  return async patch => {
    try { onState(await window.sidehum.updateSettings(patch)) }
    catch { onToast(common.notSaved) }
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

export function Segmented<Value extends string>({ label, options, value, onChange }: { label: string; options: [Value, string][]; value: Value; onChange(value: Value): void }) {
  return <div className="segmented" role="group" aria-label={label}>{options.map(([option, name]) => <button key={option} aria-pressed={value === option} onClick={() => onChange(option)}>{name}</button>)}</div>
}

const edges: SidebarEdge[] = ['left', 'right', 'top', 'bottom']

/** Where the bar stays. It moves at each click. */
export function EdgeGroup({ settings, update }: { settings: Settings; update: Update }) {
  const { position } = useTexts()
  return <Group title={position.title} note={position.note}>
    <div className="tiles" role="group" aria-label={position.label}>
      {edges.map(edge => <button key={edge} className="tile" aria-pressed={settings.edge === edge} onClick={() => void update({ edge })}><span className={`mini-screen ${edge}`}><i /></span>{position.edges[edge]}</button>)}
    </div>
  </Group>
}

/** Dragging with the mouse happens in the bar itself, so here it is only explained, locked and undone. */
export function DragGroup({ settings, update }: { settings: Settings; update: Update }) {
  const { bar, position } = useTexts()
  const { panelHeight: { standard: panelHeight }, sidebarWidth: { standard: sidebarWidth } } = BAR_SIZES
  const standard = barSize(settings, 'top') === panelHeight && barSize(settings, 'left') === sidebarWidth
  return <Group title={position.drag} note={position.dragNote}>
    <Toggle label={bar.lock} note={position.lockNote} checked={settings.barLocked} onChange={barLocked => void update({ barLocked })} />
    <Row title={bar.size} note={position.sizeNote}><button className="btn" disabled={standard} onClick={() => void update({ panelHeight, sidebarWidth })}>{position.standardSize}</button></Row>
  </Group>
}

/** The monitors, in the order they have on the desk. The one with the bar is marked, also when it was not chosen by name. */
export function MonitorGroup({ state, update }: { state: AppSnapshot; update: Update }) {
  const { position } = useTexts()
  const { displays, settings } = state
  const primary = displays.find(display => display.primary)
  const chosen = displays.find(display => display.id === settings.displayId)
  const here = chosen ?? primary
  return <Group title={position.monitor} note={settings.displayId && !chosen ? position.monitorOff : undefined}>
    <div className="tiles" role="group" aria-label={position.monitorLabel}>
      {displays.map(display => <button key={display.id} className="tile" aria-pressed={display === here} onClick={() => void update({ displayId: display.id })}>
        <span className="mini-screen monitor" style={{ aspectRatio: `${display.width} / ${display.height}` }}><b>{display.number}</b></span>
        <span>{display.label}<small>{display.width} × {display.height}{display.primary && ` · ${position.primary}`}</small></span>
      </button>)}
    </div>
    <Toggle label={position.follow} note={position.followNote} checked={settings.displayId === null} onChange={follow => void update({ displayId: follow ? null : primary?.id ?? null })} />
  </Group>
}
