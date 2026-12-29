import type { CardId, PersistedState, Settings, SidebarEdge } from './types'

/** Height of the bar at the top and at the bottom, and its width at the sides. */
export const BAR_SIZES = {
  panelHeight: { min: 60, standard: 170, max: 280 },
  sidebarWidth: { min: 240, standard: 320, max: 520 }
}
export const isHorizontal = (edge: SidebarEdge) => edge === 'top' || edge === 'bottom'
/** The setting with the size of the bar at this edge. */
export const sizeKey = (edge: SidebarEdge) => isHorizontal(edge) ? 'panelHeight' : 'sidebarWidth'
export const barSize = (settings: Settings, edge = settings.edge) => settings[sizeKey(edge)]
export function clampSize(edge: SidebarEdge, size: number): number {
  const { min, max } = BAR_SIZES[sizeKey(edge)]
  return Math.max(min, Math.min(max, Math.round(size)))
}

/** The cards of the sidebar, from top to bottom. */
export const CARDS: CardId[] = ['media', 'audio']

export const defaultSettings: Settings = {
  edge: 'left',
  displayId: null,
  panelHeight: BAR_SIZES.panelHeight.standard,
  sidebarWidth: BAR_SIZES.sidebarWidth.standard,
  barLocked: false,
  startWithWindows: false,
  language: 'system',
  globalHotkey: null,
  collapsedCards: [],
  hiddenCards: [],
  showBatteries: true,
  themePreset: 'midnight',
  appearance: 'system',
  accentColor: 'green',
  customTheme: null,
  themeLibrary: [],
  hiddenAudioApps: [],
  panelView: 'lyrics',
  panelLyrics: true,
  sidebarLyrics: true,
  checkUpdates: true,
  welcomeDone: false
}

export function createDefaultState(): PersistedState {
  return {
    version: 3,
    settings: structuredClone(defaultSettings)
  }
}
