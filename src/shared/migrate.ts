import { defaultSettings } from './defaults'
import type { ThemeDefinition } from './types'

const cards: string[] = defaultSettings.cardOrder
const knownCards = (value: unknown) => [...new Set(Array.isArray(value) ? value.map(String) : [])].filter(card => cards.includes(card))

// Themes that came with MUSB up to 0.16. The colours are compared too, so a theme of the user's own with one of these names stays.
const retiredThemes = [
  'Airbnb #f7f7f7 #d91449', 'Fantasia Celestial #e9e3d5 #477f86', 'macOS Dark #1c1c1e #0a84ff', 'macOS Light #f5f5f7 #007aff',
  'Reino 16-Bits #07113f #22d7eb', 'Spotify #090909 #1ed760', 'Steam #171d25 #66c0f4', 'Twitch #0e0e10 #a970ff'
]
const isRetired = (theme: Partial<ThemeDefinition> | null | undefined) => retiredThemes.includes(`${theme?.name} ${theme?.colors?.background} ${theme?.colors?.accent}`)

function currentThemes(settings: Record<string, unknown>) {
  const customTheme = settings.customTheme as Partial<ThemeDefinition> | null | undefined
  const keepCustom = settings.themePreset === 'custom' && !!customTheme && !isRetired(customTheme)
  return {
    themePreset: keepCustom ? 'custom' : defaultSettings.themePreset,
    customTheme: isRetired(customTheme) ? null : customTheme,
    themeLibrary: Array.isArray(settings.themeLibrary) ? settings.themeLibrary.filter(theme => !isRetired(theme)) : settings.themeLibrary
  }
}

/**
 * Up to 1.0 the mixer could hide a single sound source, with an id that changes when the app opens again:
 * `session:{device}|\Device\…\msrdc.exe%b{…}|1%b35764`. Each one becomes its app, whose id is the process name.
 */
function hiddenApps(saved: unknown): unknown {
  if (!Array.isArray(saved)) return saved
  const apps = new Map<string, { id: string; name: string }>()
  for (const item of saved) {
    const id = String(item?.id ?? '')
    const program = id.startsWith('session:') ? /\\([^\\|]+?)(?:\.exe)?%b/i.exec(id)?.[1] : id
    // Without a program there is nothing to recognise the app by.
    if (!program) continue
    const app = program.toLocaleLowerCase('pt-BR')
    const name = String(item.name ?? '').replace(/ · Sessão \d+$/, '')
    // Names that start with @ are references to texts inside Windows.
    if (!apps.has(app)) apps.set(app, { id: app, name: name && !name.startsWith('@') ? name : program.charAt(0).toLocaleUpperCase('pt-BR') + program.slice(1) })
  }
  return [...apps.values()]
}

/** Brings settings saved by older versions to the current format. */
export function migrateState(raw: Record<string, unknown>): unknown {
  if (raw.version !== 1 && raw.version !== 2 && raw.version !== 3) throw new Error('Versão de dados não suportada.')
  const settings = (raw.settings || {}) as Record<string, unknown>
  const order = knownCards(settings.cardOrder)
  return {
    version: 3,
    settings: {
      ...(raw.version === 3 ? {} : { ...defaultSettings, welcomeDone: true, sidebarLyrics: false }),
      ...settings,
      ...currentThemes(settings),
      cardOrder: [...order, ...cards.filter(card => !order.includes(card))],
      collapsedCards: knownCards(settings.collapsedCards),
      hiddenCards: knownCards(settings.hiddenCards),
      hiddenAudioApps: hiddenApps(settings.hiddenAudioApps)
    }
  }
}

/** True when the file has shortcuts, playlists or other data that this version no longer reads. */
export function hasDiscontinuedData(raw: Record<string, unknown>): boolean {
  return raw.version !== 3 || ['shortcuts', 'shortcutGroups', 'playlists', 'focusLinks'].some(key => Array.isArray(raw[key]) && raw[key].length > 0)
}
