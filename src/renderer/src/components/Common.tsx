import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Minus, Settings, X } from 'lucide-react'

export function BrandMark({ size = 20 }: { size?: number }) {
  return <svg className="musb-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" /><path d="M5.5 23.5v-15h4l5 7.1 5-7.1h3.6v15h-4V15l-4.6 6.2L9.8 15v8.5z" /><path className="mark-rail" d="M26 5.5h2.8v21H26z" /></svg>
}

export function SettingsButton() {
  return <button className="ibtn" onClick={() => void window.musb.openSettings()} aria-label="Abrir configurações" title="Configurações"><Settings size={18} /></button>
}

export function HideButton() {
  return <button className="ibtn" onClick={() => void window.musb.hideSidebar()} aria-label="Ocultar MUSB" title="Ocultar. Para voltar, clique no ícone da MUSB perto do relógio."><Minus size={18} /></button>
}

export function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose(): void }) {
  const ref = useRef<HTMLDivElement>(null)
  const closeRef = useRef(onClose)
  closeRef.current = onClose
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const root = document.getElementById('root')
    if (root) root.inert = true
    ref.current?.querySelector<HTMLElement>('button, input, select')?.focus()
    const keydown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeRef.current(); return }
      if (event.key !== 'Tab') return
      const nodes = Array.from(ref.current?.querySelectorAll<HTMLElement>('button:not(:disabled), input:not(:disabled), select:not(:disabled), textarea, [tabindex="0"]') || []).filter(node => node.getClientRects().length)
      const first = nodes[0], last = nodes[nodes.length - 1]
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last?.focus() }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first?.focus() }
    }
    document.addEventListener('keydown', keydown)
    return () => { document.removeEventListener('keydown', keydown); if (root) root.inert = false; previous?.focus() }
  }, [])
  return createPortal(<div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title}><div ref={ref} className="modal"><div className="section-heading"><span>{title}</span><button className="ibtn" onClick={onClose} aria-label="Fechar janela"><X size={18} /></button></div>{children}</div></div>, document.body)
}

/** The name goes on the input, so that the note is not read as part of it. */
export function Toggle({ label, note, checked, onChange }: { label: string; note?: string; checked: boolean; onChange(value: boolean): void }) {
  return <label className="row toggle-row"><span className="row-text"><strong>{label}</strong>{note && <small>{note}</small>}</span><input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(event) => onChange(event.target.checked)} /><i /></label>
}
