import type { PersistedState, Settings } from './types'

export const EXPANDED_WIDTH = 320
export const PANEL_HEIGHT = 170

export const defaultSettings: Settings = {
  edge: 'left',
  displayId: null,
  quickDisplaySwitch: false,
  startWithWindows: false,
  globalHotkey: null,
  cardOrder: ['media', 'audio', 'calendar'],
  collapsedCards: [],
  hiddenCards: [],
  showBatteries: true,
  themePreset: 'midnight',
  appearance: 'system',
  customTheme: null,
  themeLibrary: [],
  hiddenAudioApps: [],
  panelView: 'lyrics',
  welcomeDone: false
}

export function createDefaultState(): PersistedState {
  return {
    version: 3,
    settings: structuredClone(defaultSettings)
  }
}
