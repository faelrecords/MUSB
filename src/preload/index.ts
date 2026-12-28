import { contextBridge, ipcRenderer } from 'electron'
import type {
  AppSnapshot,
  AudioSnapshot,
  FocusLinkDraft,
  MediaCommand,
  MediaSnapshot,
  MarketPurchaseDraft,
  MarketSaleDraft,
  MarketSnapshot,
  PeripheralBatterySnapshot,
  MusbApi,
  Settings,
  ShortcutDraft,
  ShortcutItem,
} from '../shared/types'

function listener<T>(channel: string, callback: (payload: T) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, payload: T) => callback(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api: MusbApi = {
  getState: () => ipcRenderer.invoke('state:get'),
  updateSettings: (patch: Partial<Settings>) => ipcRenderer.invoke('settings:update', patch),
  toggleSidebar: () => ipcRenderer.invoke('sidebar:toggle'),
  hideSidebar: () => ipcRenderer.invoke('sidebar:hide'),
  openBarPopup: (section) => ipcRenderer.invoke('bar:popup', section),
  openFloatingVideo: (id) => ipcRenderer.invoke('bar:video', id),
  closeFloatingVideo: () => ipcRenderer.invoke('bar:video-close'),
  pickShortcutTarget: (kind: 'app' | 'file' | 'folder') => ipcRenderer.invoke('shortcut:pick', kind),
  pickShortcutFolders: () => ipcRenderer.invoke('shortcut:pick-folders'),
  getChromeProfiles: () => ipcRenderer.invoke('chrome:profiles'),
  addShortcut: (draft: ShortcutDraft) => ipcRenderer.invoke('shortcut:add', draft),
  updateShortcut: (item: ShortcutItem) => ipcRenderer.invoke('shortcut:update', item),
  removeShortcut: (id: string) => ipcRenderer.invoke('shortcut:remove', id),
  moveShortcut: (id: string, direction: -1 | 1) => ipcRenderer.invoke('shortcut:move', { id, direction }),
  openShortcut: (id: string) => ipcRenderer.invoke('shortcut:open', id),
  saveShortcutGroup: (id, name) => ipcRenderer.invoke('shortcut-group:save', { id, name }),
  removeShortcutGroup: (id) => ipcRenderer.invoke('shortcut-group:remove', id),
  updateFocusLink: (id, patch) => ipcRenderer.invoke('focus-link:update', { id, patch }),
  restoreFocusLink: (id) => ipcRenderer.invoke('focus-link:restore', id),
  addFocusLink: (draft: FocusLinkDraft) => ipcRenderer.invoke('focus-link:add', draft),
  addPlaylist: (name: string) => ipcRenderer.invoke('playlist:add', name),
  renamePlaylist: (id: string, name: string) => ipcRenderer.invoke('playlist:rename', { id, name }),
  removePlaylist: (id: string) => ipcRenderer.invoke('playlist:remove', id),
  removeFocusLink: (id: string) => ipcRenderer.invoke('focus-link:remove', id),
  moveFocusLink: (id: string, direction: -1 | 1) => ipcRenderer.invoke('focus-link:move', { id, direction }),
  openFocusLink: (id: string) => ipcRenderer.invoke('focus-link:open', id),
  updateFocusLinkProgress: (id: string, positionSeconds: number, durationSeconds?: number) => ipcRenderer.invoke('focus-link:progress', { id, positionSeconds, durationSeconds }),
  importTheme: () => ipcRenderer.invoke('theme:import'),
  loadThemeFolder: () => ipcRenderer.invoke('theme:load-folder'),
  openThemeFolder: () => ipcRenderer.invoke('theme:open-folder'),
  openThemeEditor: () => ipcRenderer.invoke('theme:open-editor'),
  mediaControl: (sessionId: string | null, command: MediaCommand) => ipcRenderer.invoke('media:control', { sessionId, command }),
  mediaSeek: (sessionId: string, positionSeconds: number) => ipcRenderer.invoke('media:seek', { sessionId, positionSeconds }),
  getLyrics: (track) => ipcRenderer.invoke('lyrics:get', track),
  setAudioVolume: (sessionId: string, volume: number) => ipcRenderer.invoke('audio:set-volume', { sessionId, volume }),
  setAudioMuted: (sessionId: string, muted: boolean) => ipcRenderer.invoke('audio:set-muted', { sessionId, muted }),
  getMarket: () => ipcRenderer.invoke('market:get'),
  getPeripheralBatteries: () => ipcRenderer.invoke('peripheral-battery:get'),
  setMarketLimit: (limitCents: number) => ipcRenderer.invoke('market:set-limit', limitCents),
  renewMarketLimit: () => ipcRenderer.invoke('market:renew'),
  addMarketPurchase: (draft: MarketPurchaseDraft) => ipcRenderer.invoke('market:add', draft),
  updateMarketPurchase: (id: number, draft: MarketPurchaseDraft) => ipcRenderer.invoke('market:update', { id, draft }),
  removeMarketPurchase: (id: number) => ipcRenderer.invoke('market:remove', id),
  saveMarketProduct: (product) => ipcRenderer.invoke('market:product-save', product),
  removeMarketProduct: (id: number) => ipcRenderer.invoke('market:product-remove', id),
  addMarketSale: (draft: MarketSaleDraft) => ipcRenderer.invoke('market:sale-add', draft),
  setupBrowserExtension: () => ipcRenderer.invoke('extension:setup'),
  quit: () => ipcRenderer.invoke('app:quit'),
  onState: (callback: (state: AppSnapshot) => void) => listener('state:changed', callback),
  onMedia: (callback: (snapshot: MediaSnapshot) => void) => listener('media:changed', callback),
  onAudio: (callback: (snapshot: AudioSnapshot) => void) => listener('audio:changed', callback),
  onMarket: (callback: (snapshot: MarketSnapshot) => void) => listener('market:changed', callback),
  onPeripheralBatteries: (callback: (snapshot: PeripheralBatterySnapshot) => void) => listener('peripheral-battery:changed', callback),
  onNavigate: (callback: (section: string) => void) => listener('sidebar:navigate', callback),
  onFloatingCloseRequest: (callback: () => void) => listener('bar:close-video-request', callback),
}

contextBridge.exposeInMainWorld('musb', api)

declare global {
  interface Window {
    musb: MusbApi
  }
}
