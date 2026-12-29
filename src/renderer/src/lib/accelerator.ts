type Keys = Pick<KeyboardEvent, 'key' | 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'getModifierState'>

const namedKeys: Record<string, string> = {
  Space: 'Space', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
  Home: 'Home', End: 'End', PageUp: 'PageUp', PageDown: 'PageDown', Insert: 'Insert', Delete: 'Delete'
}

/** Only keys that are in the same place in every keyboard layout, or that have their own letter on them. */
function mainKey({ key, code }: Keys): string | null {
  if (/^[a-z]$/i.test(key)) return key.toUpperCase()
  // Ctrl+Alt can turn a letter into a symbol, as Q into / on Brazilian keyboards. The position still tells which one it is.
  const physical = /^(?:Key|Digit)([A-Z0-9])$/.exec(code)?.[1]
  if (physical) return physical
  return /^F(?:[1-9]|1\d|2[0-4])$/.test(code) ? code : namedKeys[code] ?? null
}

/**
 * Reads a pressed combination in the format of Electron. `shortcut` stays null until it is complete.
 * Two of Ctrl, Alt and Shift are required, because a global shortcut such as Ctrl+C would stop working in every other program.
 */
export function readShortcut(event: Keys): { modifiers: string[]; key: string | null; shortcut: string | null } {
  const altGraph = event.getModifierState('AltGraph')
  const modifiers = [(event.ctrlKey || altGraph) && 'Ctrl', (event.altKey || altGraph) && 'Alt', event.shiftKey && 'Shift'].filter(name => typeof name === 'string')
  const key = mainKey(event)
  return { modifiers, key, shortcut: key && modifiers.length >= 2 ? [...modifiers, key].join('+') : null }
}

const labels: Record<string, string> = {
  commandorcontrol: 'Ctrl', cmdorctrl: 'Ctrl', control: 'Ctrl', altgr: 'Ctrl Alt', super: 'Win', meta: 'Win',
  up: '↑', down: '↓', left: '←', right: '→', pageup: 'Page Up', pagedown: 'Page Down'
}

/** Keys of a saved shortcut, as they are written on the keyboard. Only the name of the space bar changes with the language. */
export function shortcutKeys(shortcut: string, space: string): string[] {
  return shortcut.split('+').map(part => part.trim()).filter(Boolean).map(part => part.toLowerCase() === 'space' ? space : labels[part.toLowerCase()] ?? part)
}
