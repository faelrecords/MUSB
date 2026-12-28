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

/** Brings settings saved by older versions to the current format. */
export function migrateState(raw: Record<string, unknown>): unknown {
  if (raw.version !== 1 && raw.version !== 2 && raw.version !== 3) throw new Error('Versão de dados não suportada.')
  const settings = (raw.settings || {}) as Record<string, unknown>
  const order = knownCards(settings.cardOrder)
  return {
    version: 3,
    settings: {
      ...(raw.version === 3 ? {} : { ...defaultSettings, welcomeDone: true }),
      ...settings,
      ...currentThemes(settings),
      cardOrder: [...order, ...cards.filter(card => !order.includes(card))],
      collapsedCards: knownCards(settings.collapsedCards),
      hiddenCards: knownCards(settings.hiddenCards)
    }
  }
}

/** True when the file has shortcuts, playlists or other data that this version no longer reads. */
export function hasDiscontinuedData(raw: Record<string, unknown>): boolean {
  return raw.version !== 3 || ['shortcuts', 'shortcutGroups', 'playlists', 'focusLinks'].some(key => Array.isArray(raw[key]) && raw[key].length > 0)
}
