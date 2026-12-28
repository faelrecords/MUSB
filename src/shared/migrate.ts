import { randomUUID } from 'node:crypto'
import { defaultSettings } from './defaults'

const cards = ['media', 'shortcuts', 'audio', 'market', 'calendar']

function normalizeCardOrder(value: unknown): string[] {
  const order = [...new Set((Array.isArray(value) ? value : cards).filter(card => cards.includes(String(card))).map(String))]
  if (!order.includes('audio')) {
    const calendarIndex = order.indexOf('calendar')
    order.splice(calendarIndex < 0 ? order.length : calendarIndex, 0, 'audio')
  }
  if (!order.includes('market')) {
    const calendarIndex = order.indexOf('calendar')
    order.splice(calendarIndex < 0 ? order.length : calendarIndex, 0, 'market')
  }
  for (const card of cards) if (!order.includes(card)) order.push(card)
  return order
}

export function migrateState(raw: Record<string, unknown>): unknown {
  if (raw.version === 3) {
    const settings = (raw.settings || {}) as Record<string, unknown>
    const collapsed = Array.isArray(settings.collapsedCards) ? settings.collapsedCards : []
    return {
      ...raw,
      settings: {
        ...settings,
        cardOrder: normalizeCardOrder(settings.cardOrder),
        collapsedCards: collapsed.filter(card => cards.includes(String(card)))
      }
    }
  }
  if (raw.version !== 1 && raw.version !== 2) throw new Error('Versão de dados não suportada.')
  const settings = (raw.settings || {}) as Record<string, unknown>
  let links = (Array.isArray(raw.focusLinks) ? raw.focusLinks : []) as Array<Record<string, unknown>>
  let playlists = raw.playlists || []
  if (raw.version === 1) {
    const names: Record<string, string> = { focus: 'Foco', study: 'Estudo', work: 'Trabalho' }
    const ids = new Map<string, string>()
    playlists = [...new Set(links.map(item => String(item.category || 'focus')))].map(category => {
      const id = randomUUID()
      ids.set(category, id)
      return { id, name: names[category] || category, createdAt: Date.now() }
    })
    links = links.map(item => ({ ...item, playlistId: ids.get(String(item.category || 'focus')), videoId: null, startAtSeconds: 0, durationSeconds: 0 }))
  }
  const collapsed = Array.isArray(settings.collapsedCards) ? settings.collapsedCards : []
  return {
    ...raw, version: 3, playlists, focusLinks: links, shortcutGroups: [],
    shortcuts: (Array.isArray(raw.shortcuts) ? raw.shortcuts : []).map(item => ({ ...item, groupId: null })),
    settings: {
      ...defaultSettings, ...settings,
      cardOrder: normalizeCardOrder(settings.cardOrder),
      collapsedCards: collapsed.filter(card => cards.includes(card)),
      videoVolume: 100, videoMuted: false, videoRate: 1, selectedPlaylistId: null
    }
  }
}
