import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import { Minus, Settings, X } from 'lucide-react'
import { useTexts } from '../lib/texts'

export function BrandMark({ size = 20 }: { size?: number }) {
  return <svg className="brand-mark" width={size} height={size} viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" /><path d="M17.6 11.3C16.6 9.3 14.6 8.3 12.3 8.3 9.1 8.3 7 10 7 12.3 7 18 18.2 14 18.2 19.7 18.2 22 16 23.7 12.6 23.7 9.9 23.7 7.7 22.6 6.7 20.6M25 6.9v18.2" /></svg>
}

export function SettingsButton({ newVersion = null }: { newVersion?: string | null }) {
  const { common } = useTexts()
  const news = newVersion && common.newVersion(newVersion)
  return <button className="ibtn settings-button" onClick={() => void window.sidehum.openSettings()} aria-label={news ? `${common.openSettings}. ${news}` : common.openSettings} title={news || common.settings}><Settings size={18} />{news && <i className="news-dot" />}</button>
}

export function HideButton() {
  const { common } = useTexts()
  return <button className="ibtn" onClick={() => void window.sidehum.hideSidebar()} aria-label={common.hide} title={common.hideHint}><Minus size={18} /></button>
}

export function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose(): void }) {
  const { common } = useTexts()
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
  return createPortal(<div className="modal-backdrop" role="dialog" aria-modal="true" aria-label={title}><div ref={ref} className="modal"><div className="section-heading"><span>{title}</span><button className="ibtn" onClick={onClose} aria-label={common.closeWindow}><X size={18} /></button></div>{children}</div></div>, document.body)
}

/** The name goes on the input, so that the note is not read as part of it. */
export function Toggle({ label, note, checked, onChange }: { label: string; note?: string; checked: boolean; onChange(value: boolean): void }) {
  return <label className="row toggle-row"><span className="row-text"><strong>{label}</strong>{note && <small>{note}</small>}</span><input type="checkbox" role="switch" aria-label={label} checked={checked} onChange={(event) => onChange(event.target.checked)} /><i /></label>
}
