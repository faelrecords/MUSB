import { useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { readShortcut, shortcutKeys } from '../lib/accelerator'

/** Records the shortcut from the keyboard. Escape gives up. */
export function HotkeyField({ value, registered, onChange }: { value: string | null; registered: boolean; onChange(value: string | null): void }) {
  const [recording, setRecording] = useState(false)
  const [held, setHeld] = useState<string[]>([])
  const [hint, setHint] = useState('')
  const change = useRef(onChange)
  change.current = onChange

  useEffect(() => {
    if (!recording) return
    setHeld([])
    setHint('')
    void window.sidehum.pauseHotkey(true)
    const stop = () => setRecording(false)
    const press = (event: KeyboardEvent) => {
      event.preventDefault()
      event.stopPropagation()
      if (event.key === 'Escape') return stop()
      const { modifiers, key, shortcut } = readShortcut(event)
      setHeld(modifiers)
      if (event.type === 'keyup') return
      if (shortcut) {
        setRecording(false)
        change.current(shortcut)
      } else if (key) setHint('Use pelo menos duas destas: Ctrl, Alt e Shift.')
      else if (!['Control', 'Alt', 'AltGraph', 'Shift'].includes(event.key)) setHint('Use uma letra, um número, uma seta ou uma tecla F.')
    }
    window.addEventListener('keydown', press, true)
    window.addEventListener('keyup', press, true)
    window.addEventListener('blur', stop)
    return () => {
      window.removeEventListener('keydown', press, true)
      window.removeEventListener('keyup', press, true)
      window.removeEventListener('blur', stop)
      // Registers again whatever is saved by now, the old shortcut or the new one.
      void window.sidehum.pauseHotkey(false)
    }
  }, [recording])

  const keys = recording ? held : value ? shortcutKeys(value) : []
  const problem = recording ? hint : value && !registered ? 'Outro programa já usa este atalho. Grave outro.' : ''
  return <div className="row">
    <div className="row-text">
      <strong>Atalho do teclado</strong>
      <small className={problem && !recording ? 'problem' : ''} role="status">{problem || (recording ? 'Pressione as teclas. Esc cancela.' : 'Mostra e oculta a Sidehum.')}</small>
    </div>
    <div className="row-control">
      {keys.length > 0 && <span className="keys" aria-label={`Atalho: ${keys.join(' + ')}`}>{keys.map(key => <kbd key={key}>{key}</kbd>)}</span>}
      <button className="btn" aria-pressed={recording} onClick={() => setRecording(current => !current)}>{recording ? 'Cancelar' : value ? 'Trocar' : 'Gravar'}</button>
      {value && !recording && <button className="ibtn" onClick={() => onChange(null)} aria-label="Remover atalho" title="Remover"><Trash2 size={16} /></button>}
    </div>
  </div>
}
