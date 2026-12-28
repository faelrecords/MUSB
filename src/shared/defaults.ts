import type { PersistedState, Settings } from './types'

export const EXPANDED_WIDTH = 320
export const BOTTOM_BAR_HEIGHT = 56
export const TOP_PANEL_HEIGHT = 170

export const defaultSettings: Settings = {
  edge: 'left',
  displayId: null,
  quickDisplaySwitch: false,
  startWithWindows: false,
  globalHotkey: null,
  cardOrder: ['media', 'shortcuts', 'audio', 'market', 'calendar'],
  collapsedCards: [],
  videoVolume: 100,
  videoMuted: false,
  videoRate: 1,
  selectedPlaylistId: null,
  themePreset: 'burgundy',
  customTheme: null,
  themeLibrary: [],
  hiddenAudioApps: []
}

export function createDefaultState(): PersistedState {
  return {
    version: 3,
    settings: structuredClone(defaultSettings),
    shortcuts: [],
    shortcutGroups: [],
    playlists: [],
    focusLinks: []
  }
}
