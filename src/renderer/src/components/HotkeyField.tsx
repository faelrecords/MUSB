import { useEffect, useRef, useState } from 'react'
import { Trash2 } from 'lucide-react'
import { readShortcut, shortcutKeys } from '../lib/accelerator'
import { useTexts } from '../lib/texts'

/** Records the shortcut from the keyboard. Escape gives up. */
export function HotkeyField({ value, registered, onChange }: { value: string | null; registered: boolean; onChange(value: string | null): void }) {
  const { hotkey } = useTexts()
  const [recording, setRecording] = useState(false)
  const [held, setHeld] = useState<string[]>([])
  const [hint, setHint] = useState<'needsTwo' | 'otherKey' | null>(null)
  const change = useRef(onChange)
  change.current = onChange

  useEffect(() => {
    if (!recording) return
    setHeld([])
    setHint(null)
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
      } else if (key) setHint('needsTwo')
      else if (!['Control', 'Alt', 'AltGraph', 'Shift'].includes(event.key)) setHint('otherKey')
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

  const keys = recording ? held : value ? shortcutKeys(value, hotkey.space) : []
  const problem = recording ? hint && hotkey[hint] : value && !registered ? hotkey.taken : ''
  return <div className="row">
    <div className="row-text">
      <strong>{hotkey.title}</strong>
      <small className={problem && !recording ? 'problem' : ''} role="status">{problem || (recording ? hotkey.press : hotkey.purpose)}</small>
    </div>
    <div className="row-control">
      {keys.length > 0 && <span className="keys" aria-label={hotkey.current(keys.join(' + '))}>{keys.map(key => <kbd key={key}>{key}</kbd>)}</span>}
      <button className="btn" aria-pressed={recording} onClick={() => setRecording(current => !current)}>{recording ? hotkey.cancel : value ? hotkey.change : hotkey.record}</button>
      {value && !recording && <button className="ibtn" onClick={() => onChange(null)} aria-label={hotkey.remove} title={hotkey.remove}><Trash2 size={16} /></button>}
    </div>
  </div>
}
