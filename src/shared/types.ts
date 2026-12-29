export type SidebarEdge = 'left' | 'right' | 'top' | 'bottom'
export type CardId = 'media' | 'audio'
export type MediaCommand = 'previous' | 'toggle' | 'next' | 'shuffle' | 'repeat'
/** What the panel shows for a song that has lyrics. */
export type PanelView = 'lyrics' | 'scenes'
export type ThemePreset = 'midnight' | 'custom'
/** The languages the app is written in. */
export type Language = 'pt' | 'en'
export type LanguageChoice = 'system' | Language
/** Light or dark look, used while no imported theme is active. */
export type Appearance = 'system' | 'light' | 'dark'
/** Colour of what is on, selected or can be played, in both looks. */
export type AccentColor = 'green' | 'blue' | 'orange' | 'purple' | 'pink'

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
  /** Height of the bar at the top or at the bottom. */
  panelHeight: number
  /** Width of the bar at the left or at the right. */
  sidebarWidth: number
  /** The mouse neither moves the bar nor changes its size. */
  barLocked: boolean
  startWithWindows: boolean
  language: LanguageChoice
  globalHotkey: string | null
  collapsedCards: CardId[]
  hiddenCards: CardId[]
  showBatteries: boolean
  themePreset: ThemePreset
  appearance: Appearance
  accentColor: AccentColor
  customTheme: ThemeDefinition | null
  themeLibrary: ThemeDefinition[]
  hiddenAudioApps: HiddenAudioApp[]
  panelView: PanelView
  /** Lyrics in the bar at the top or at the bottom. Without them, only the scenes, and nothing is sent. */
  panelLyrics: boolean
  /** Lyrics, or the scenes, also in the bar at the left or at the right. */
  sidebarLyrics: boolean
  /** Asks GitHub once a day if there is a new version. */
  checkUpdates: boolean
  /** False only in a new installation, until the first screen is closed. */
  welcomeDone: boolean
}

export interface PersistedState {
  version: 3
  settings: Settings
}

export interface DisplayOption {
  id: string
  /** Order on the desk, from left to right. */
  number: number
  label: string
  primary: boolean
  width: number
  height: number
}

export interface MediaCapabilities {
  previous: boolean
  toggle: boolean
  next: boolean
  seek: boolean
  shuffle: boolean
  repeat: boolean
}

export type RepeatMode = 'none' | 'list' | 'track'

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
  shuffle: boolean
  repeat: RepeatMode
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
  /** Playing right now. */
  active: boolean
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
  /** A version newer than this one, when there is one to download. */
  newVersion: string | null
  /** Used while the person has not chosen a language. */
  systemLanguage: Language
  /** Region set in Windows, such as pt-BR, for the way the time and the date are written. */
  region: string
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

/**
 * What the page tells while the person drags the bar (`place`) or its inner border (`size`).
 * `move` follows the mouse, `nudge` is the keyboard, and `drop` and `cancel` end it.
 */
export type BarDragStep = 'size' | 'place' | 'move' | 'nudge' | 'drop' | 'cancel'
/** What the bar shows meanwhile. */
export type BarDragView = { kind: 'size'; size: number } | { kind: 'place' }

export interface SidehumApi {
  getState(): Promise<AppSnapshot>
  updateSettings(patch: Partial<Settings>): Promise<AppSnapshot>
  hideSidebar(): Promise<void>
  dragBar(step: BarDragStep, by?: number): Promise<void>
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
  openThemeEditor(): Promise<{ ok: boolean; error?: string }>
  /** Opens the download page in the browser. */
  openDownload(): Promise<void>
  quit(): Promise<void>
  /** Null when the drag ends, whichever way it ended. */
  onBarDrag(callback: (drag: BarDragView | null) => void): () => void
  onState(callback: (state: AppSnapshot) => void): () => void
  onMedia(callback: (snapshot: MediaSnapshot) => void): () => void
  onAudio(callback: (snapshot: AudioSnapshot) => void): () => void
  onPeripheralBatteries(callback: (snapshot: PeripheralBatterySnapshot) => void): () => void
}
