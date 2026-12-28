export type SidebarEdge = 'left' | 'right' | 'top' | 'bottom'
export type ShortcutKind = 'app' | 'file' | 'folder' | 'folder-set' | 'url' | 'chrome-profile' | 'workspace'
export type FolderOpenMode = 'reuse-tab' | 'new-tab' | 'new-window'
export type CardId = 'media' | 'shortcuts' | 'audio' | 'market' | 'calendar'
export type MediaCommand = 'previous' | 'toggle' | 'next'
export type ThemePreset = 'burgundy' | 'midnight' | 'plum' | 'forest' | 'macosLight' | 'pixel16' | 'celestialFantasy' | 'custom'
export type ThemeVisualStyle = 'standard' | 'pixel16' | 'celestialFantasy'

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
  schema: 'musb-theme/v1'
  name: string
  visualStyle?: ThemeVisualStyle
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
  videoVolume: number
  videoMuted: boolean
  videoRate: number
  selectedPlaylistId: string | null
  themePreset: ThemePreset
  customTheme: ThemeDefinition | null
  themeLibrary: ThemeDefinition[]
  hiddenAudioApps: HiddenAudioApp[]
}

export interface ShortcutGroup {
  id: string
  name: string
}

export interface ShortcutItem {
  id: string
  name: string
  kind: ShortcutKind
  target: string
  iconDataUrl: string | null
  chromeProfile?: string | null
  displayId?: string | null
  reuseExisting?: boolean
  targets?: string[]
  groupId?: string | null
  folderOpenMode?: FolderOpenMode
  workspaceItemIds?: string[]
}

export interface ChromeProfile {
  directory: string
  name: string
}

export interface FocusLink {
  id: string
  playlistId: string
  name: string
  url: string
  chromeProfile: string | null
  displayId: string | null
  mediaKey?: string | null
  appUrl?: string | null
  videoId?: string | null
  thumbnailUrl?: string | null
  startAtSeconds?: number
  durationSeconds?: number
}

export interface FocusLinkDraft {
  playlistId: string
  name: string
  url: string
  chromeProfile: string | null
  displayId: string | null
  mediaKey?: string | null
  appUrl?: string | null
  videoId?: string | null
  thumbnailUrl?: string | null
  startAtSeconds?: number
  durationSeconds?: number
}

export interface MediaPlaylist {
  id: string
  name: string
  createdAt: number
}

export interface PersistedState {
  version: 3
  settings: Settings
  shortcutGroups: ShortcutGroup[]
  shortcuts: ShortcutItem[]
  playlists: MediaPlaylist[]
  focusLinks: FocusLink[]
}

export interface MarketCycle {
  id: number
  limitCents: number
  spentCents: number
  balanceCents: number
  openedAt: string
}

export interface MarketPurchase {
  id: number
  saleId: number | null
  cycleId: number
  product: string
  unitValueCents: number
  quantity: number
  totalCents: number
  occurredAt: string
}

export interface MarketProduct {
  id: number
  name: string
  unitValueCents: number
  active: boolean
}

export interface MarketSaleDraft {
  occurredAt: string
  items: Array<{ productId: number; quantity: number }>
}

export interface MarketSnapshot {
  defaultLimitCents: number
  currentCycle: MarketCycle
  purchases: MarketPurchase[]
  products: MarketProduct[]
}

export interface MarketPurchaseDraft {
  product: string
  unitValueCents: number
  quantity: number
  occurredAt: string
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
  playerUrl: string | null
}

export interface ShortcutDraft {
  name: string
  kind: ShortcutKind
  target: string
  chromeProfile?: string | null
  displayId?: string | null
  reuseExisting?: boolean
  targets?: string[]
  groupId?: string | null
  folderOpenMode?: FolderOpenMode
  workspaceItemIds?: string[]
}

export interface PickedTarget {
  target: string
  suggestedName: string
}

export interface BrowserExtensionResult {
  ok: boolean
  error?: string
  extensionPath?: string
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

export interface MusbApi {
  getState(): Promise<AppSnapshot>
  updateSettings(patch: Partial<Settings>): Promise<AppSnapshot>
  toggleSidebar(): Promise<void>
  hideSidebar(): Promise<void>
  openBarPopup(section: 'shortcuts' | 'market' | 'market-add' | 'calendar' | 'audio' | 'playlists' | 'settings' | 'volume'): Promise<void>
  openFloatingVideo(id: string): Promise<void>
  closeFloatingVideo(): Promise<void>
  pickShortcutTarget(kind: 'app' | 'file' | 'folder'): Promise<PickedTarget | null>
  pickShortcutFolders(): Promise<PickedTarget[]>
  getChromeProfiles(): Promise<ChromeProfile[]>
  addShortcut(draft: ShortcutDraft): Promise<AppSnapshot>
  updateShortcut(item: ShortcutItem): Promise<AppSnapshot>
  removeShortcut(id: string): Promise<AppSnapshot>
  moveShortcut(id: string, direction: -1 | 1): Promise<AppSnapshot>
  openShortcut(id: string): Promise<{ ok: boolean; error?: string }>
  saveShortcutGroup(id: string | null, name: string): Promise<AppSnapshot>
  removeShortcutGroup(id: string): Promise<AppSnapshot>
  updateFocusLink(id: string, patch: { name?: string; playlistId?: string }): Promise<AppSnapshot>
  restoreFocusLink(id: string): Promise<AppSnapshot>
  addFocusLink(draft: FocusLinkDraft): Promise<AppSnapshot>
  addPlaylist(name: string): Promise<AppSnapshot>
  renamePlaylist(id: string, name: string): Promise<AppSnapshot>
  removePlaylist(id: string): Promise<AppSnapshot>
  removeFocusLink(id: string): Promise<AppSnapshot>
  moveFocusLink(id: string, direction: -1 | 1): Promise<AppSnapshot>
  openFocusLink(id: string): Promise<{ ok: boolean; error?: string }>
  mediaControl(sessionId: string | null, command: MediaCommand): Promise<boolean>
  mediaSeek(sessionId: string, positionSeconds: number): Promise<boolean>
  getLyrics(track: LyricsTrack): Promise<LyricsResult>
  setAudioVolume(sessionId: string, volume: number): Promise<boolean>
  setAudioMuted(sessionId: string, muted: boolean): Promise<boolean>
  getMarket(): Promise<MarketSnapshot>
  getPeripheralBatteries(): Promise<PeripheralBatterySnapshot>
  setMarketLimit(limitCents: number): Promise<MarketSnapshot>
  renewMarketLimit(): Promise<MarketSnapshot>
  addMarketPurchase(draft: MarketPurchaseDraft): Promise<MarketSnapshot>
  updateMarketPurchase(id: number, draft: MarketPurchaseDraft): Promise<MarketSnapshot>
  removeMarketPurchase(id: number): Promise<MarketSnapshot>
  saveMarketProduct(product: { id?: number; name: string; unitValueCents: number }): Promise<MarketSnapshot>
  removeMarketProduct(id: number): Promise<MarketSnapshot>
  addMarketSale(draft: MarketSaleDraft): Promise<MarketSnapshot>
  updateFocusLinkProgress(id: string, positionSeconds: number, durationSeconds?: number): Promise<AppSnapshot>
  importTheme(): Promise<AppSnapshot | null>
  loadThemeFolder(): Promise<{ state: AppSnapshot; loaded: number; ignored: number }>
  openThemeFolder(): Promise<{ ok: boolean; error?: string }>
  openThemeEditor(): Promise<{ ok: boolean; error?: string }>
  setupBrowserExtension(): Promise<BrowserExtensionResult>
  quit(): Promise<void>
  onState(callback: (state: AppSnapshot) => void): () => void
  onMedia(callback: (snapshot: MediaSnapshot) => void): () => void
  onAudio(callback: (snapshot: AudioSnapshot) => void): () => void
  onMarket(callback: (snapshot: MarketSnapshot) => void): () => void
  onPeripheralBatteries(callback: (snapshot: PeripheralBatterySnapshot) => void): () => void
  onNavigate(callback: (section: string) => void): () => void
  onFloatingCloseRequest(callback: () => void): () => void
}
