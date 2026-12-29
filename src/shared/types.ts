export type SidebarEdge = 'left' | 'right' | 'top' | 'bottom'
export type CardId = 'media' | 'audio' | 'calendar'
export type MediaCommand = 'previous' | 'toggle' | 'next'
/** What the panel shows for a song that has lyrics. */
export type PanelView = 'lyrics' | 'scenes'
export type ThemePreset = 'midnight' | 'custom'
/** Light or dark look, used while no imported theme is active. */
export type Appearance = 'system' | 'light' | 'dark'

export interface ThemeColors {
  background: string
  backgroundSoft: string
  card: string
  control: string
  text: string
  muted: string
  accent: string
  accentBright: string
  danger: string
  border: string
  scrollbar: string
  notification: string
  notificationText: string
  popup: string
  input: string
  hover: string
  overlay: string
  accentText: string
  mediaBackground: string
  placeholder: string
}

export interface ThemeDefinition {
  schema: 'sidehum-theme/v1'
  name: string
  visualStyle?: string
  colors: ThemeColors
}

export interface HiddenAudioApp {
  id: string
  name: string
}

export interface Settings {
  edge: SidebarEdge
  displayId: string | null
  quickDisplaySwitch: boolean
  startWithWindows: boolean
  globalHotkey: string | null
  cardOrder: CardId[]
  collapsedCards: CardId[]
  hiddenCards: CardId[]
  showBatteries: boolean
  themePreset: ThemePreset
  appearance: Appearance
  customTheme: ThemeDefinition | null
  themeLibrary: ThemeDefinition[]
  hiddenAudioApps: HiddenAudioApp[]
  panelView: PanelView
  /** False only in a new installation, until the first screen is closed. */
  welcomeDone: boolean
}

export interface PersistedState {
  version: 3
  settings: Settings
}

export interface DisplayOption {
  id: string
  label: string
  primary: boolean
}

export interface MediaCapabilities {
  previous: boolean
  toggle: boolean
  next: boolean
  seek: boolean
}

export interface MediaSession {
  id: string
  source: string
  title: string
  artist: string
  albumTitle: string
  artworkDataUrl: string | null
  playbackStatus: 'playing' | 'paused' | 'stopped' | 'unknown'
  positionSeconds: number
  durationSeconds: number
  lastUpdatedAt: number
  capabilities: MediaCapabilities
}

export interface MediaSnapshot {
  available: boolean
  currentSessionId: string | null
  sessions: MediaSession[]
  error?: string
}

export interface AudioSession {
  id: string
  name: string
  processName: string
  processId: number
  volume: number
  muted: boolean
  iconDataUrl: string | null
}

export interface AudioSnapshot {
  available: boolean
  sessions: AudioSession[]
  error?: string
}

export type PeripheralKind = 'mouse' | 'keyboard' | 'headset' | 'other'

export interface PeripheralBatteryDevice {
  id: string
  name: string
  kind: PeripheralKind
  batteryLevel: number
}

export interface PeripheralBatterySnapshot {
  available: boolean
  devices: PeripheralBatteryDevice[]
  updatedAt: number
  error?: string
}

export interface AppSnapshot extends PersistedState {
  appVersion: string
  displays: DisplayOption[]
  nativeAvailable: boolean
  hotkeyRegistered: boolean
}

export interface LyricsTrack {
  title: string
  artist: string
  album: string
  durationSeconds: number
}

export interface LyricsLine {
  /** Second of the song when the line starts. Always 0 when the lyrics have no timing. */
  at: number
  text: string
}

export interface LyricsResult {
  status: 'synced' | 'plain' | 'instrumental' | 'missing' | 'error'
  lines: LyricsLine[]
}

export interface SidehumApi {
  getState(): Promise<AppSnapshot>
  updateSettings(patch: Partial<Settings>): Promise<AppSnapshot>
  hideSidebar(): Promise<void>
  openSettings(): Promise<void>
  /** Turns the global shortcut off while a new one is being recorded. */
  pauseHotkey(paused: boolean): Promise<void>
  mediaControl(sessionId: string | null, command: MediaCommand): Promise<boolean>
  mediaSeek(sessionId: string, positionSeconds: number): Promise<boolean>
  getLyrics(track: LyricsTrack): Promise<LyricsResult>
  setAudioVolume(sessionId: string, volume: number): Promise<boolean>
  setAudioMuted(sessionId: string, muted: boolean): Promise<boolean>
  getPeripheralBatteries(): Promise<PeripheralBatterySnapshot>
  importTheme(): Promise<AppSnapshot | null>
  loadThemeFolder(): Promise<{ state: AppSnapshot; loaded: number; ignored: number }>
  openThemeFolder(): Promise<{ ok: boolean; error?: string }>
  openThemeEditor(): Promise<{ ok: boolean; error?: string }>
  quit(): Promise<void>
  onState(callback: (state: AppSnapshot) => void): () => void
  onMedia(callback: (snapshot: MediaSnapshot) => void): () => void
  onAudio(callback: (snapshot: AudioSnapshot) => void): () => void
  onPeripheralBatteries(callback: (snapshot: PeripheralBatterySnapshot) => void): () => void
}
