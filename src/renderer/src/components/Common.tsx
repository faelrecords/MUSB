import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Music2, X } from 'lucide-react'
import { classifyMediaSource } from '../../../shared/mediaSource'

export function BrandMark({ size = 20 }: { size?: number }) {
  return <svg className="musb-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" /><path d="M5.5 23.5v-15h4l5 7.1 5-7.1h3.6v15h-4V15l-4.6 6.2L9.8 15v8.5z" /><path className="mark-rail" d="M26 5.5h2.8v21H26z" /></svg>
}

export function TrafficControls({ onClose }: { onClose(): void }) {
  return <div className="traffic-lights" aria-label="Controles da MUSB"><button className="traffic-close" onClick={onClose} aria-label="Ocultar MUSB" title="Ocultar para a bandeja" /></div>
}

export function SourceGlyph({ source }: { source: string }) {
  const kind = classifyMediaSource(source).kind
  if (kind === 'spotify') return <svg className="spotify-glyph" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" /><path d="M6.5 9.2c3.9-1.1 8.3-.7 11.1.9M7.2 12.3c3.3-.8 7-.5 9.6.8M8 15.3c2.7-.6 5.6-.3 7.8.7" /></svg>
  if (kind === 'chrome') return <svg className="chrome-glyph" viewBox="0 0 24 24" aria-hidden="true"><path className="chrome-red" d="M12 2a10 10 0 0 1 8.7 5H11.4a5 5 0 0 0-4.3 2.5L4.2 4.7A10 10 0 0 1 12 2Z" /><path className="chrome-green" d="M20.7 7A10 10 0 0 1 12 22l4.7-8.1A5 5 0 0 0 16.4 7Z" /><path className="chrome-yellow" d="M12 22A10 10 0 0 1 4.2 4.7l4.7 8.1A5 5 0 0 0 12 17Z" /><circle cx="12" cy="12" r="4" /></svg>
  if (kind !== 'unknown') return <span className={`source-letter source-${kind}`} aria-hidden="true">{{ edge: 'e', firefox: 'f', brave: 'B', opera: 'O', vivaldi: 'V' }[kind]}</span>
  return <Music2 size={16} />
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
  return createPortal(<div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title}><div ref={ref} className="modal"><div className="section-heading"><span>{title}</span><button onClick={onClose} aria-label="Fechar janela"><X size={17} /></button></div>{children}</div></div>, document.body)
}

export function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange(value: boolean): void }) {
  return <label className="toggle-row"><span>{label}</span><input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} /><i /></label>
}
