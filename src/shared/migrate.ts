import { defaultSettings } from './defaults'

const cards: string[] = defaultSettings.cardOrder
const knownCards = (value: unknown) => [...new Set(Array.isArray(value) ? value.map(String) : [])].filter(card => cards.includes(card))

/** Brings settings saved by older versions to the current format. */
export function migrateState(raw: Record<string, unknown>): unknown {
  if (raw.version !== 1 && raw.version !== 2 && raw.version !== 3) throw new Error('Versão de dados não suportada.')
  const settings = (raw.settings || {}) as Record<string, unknown>
  const order = knownCards(settings.cardOrder)
  return {
    version: 3,
    settings: {
      ...(raw.version === 3 ? {} : defaultSettings),
      ...settings,
      cardOrder: [...order, ...cards.filter(card => !order.includes(card))],
      collapsedCards: knownCards(settings.collapsedCards)
    }
  }
}

/** True when the file has shortcuts, playlists or other data that this version no longer reads. */
export function hasDiscontinuedData(raw: Record<string, unknown>): boolean {
  return raw.version !== 3 || ['shortcuts', 'shortcutGroups', 'playlists', 'focusLinks'].some(key => Array.isArray(raw[key]) && raw[key].length > 0)
}
