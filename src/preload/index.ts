import { contextBridge, ipcRenderer } from 'electron'
import type {
  AppSnapshot,
  AudioSnapshot,
  BarDragStep,
  BarDragView,
  MediaCommand,
  MediaSnapshot,
  PeripheralBatterySnapshot,
  SidehumApi,
  Settings,
} from '../shared/types'

function listener<T>(channel: string, callback: (payload: T) => void): () => void {
  const handler = (_event: Electron.IpcRendererEvent, payload: T) => callback(payload)
  ipcRenderer.on(channel, handler)
  return () => ipcRenderer.removeListener(channel, handler)
}

const api: SidehumApi = {
  getState: () => ipcRenderer.invoke('state:get'),
  updateSettings: (patch: Partial<Settings>) => ipcRenderer.invoke('settings:update', patch),
  hideSidebar: () => ipcRenderer.invoke('sidebar:hide'),
  dragBar: (step: BarDragStep, by?: number) => ipcRenderer.invoke('bar:drag', { step, by }),
  openSettings: () => ipcRenderer.invoke('settings:open'),
  pauseHotkey: (paused: boolean) => ipcRenderer.invoke('hotkey:pause', paused),
  importTheme: () => ipcRenderer.invoke('theme:import'),
  openThemeEditor: () => ipcRenderer.invoke('theme:open-editor'),
  mediaControl: (sessionId: string | null, command: MediaCommand) => ipcRenderer.invoke('media:control', { sessionId, command }),
  mediaSeek: (sessionId: string, positionSeconds: number) => ipcRenderer.invoke('media:seek', { sessionId, positionSeconds }),
  getLyrics: (track) => ipcRenderer.invoke('lyrics:get', track),
  setAudioVolume: (sessionId: string, volume: number) => ipcRenderer.invoke('audio:set-volume', { sessionId, volume }),
  setAudioMuted: (sessionId: string, muted: boolean) => ipcRenderer.invoke('audio:set-muted', { sessionId, muted }),
  getPeripheralBatteries: () => ipcRenderer.invoke('peripheral-battery:get'),
  openDownload: () => ipcRenderer.invoke('update:open'),
  quit: () => ipcRenderer.invoke('app:quit'),
  onBarDrag: (callback: (drag: BarDragView | null) => void) => listener('bar:drag', callback),
  onState: (callback: (state: AppSnapshot) => void) => listener('state:changed', callback),
  onMedia: (callback: (snapshot: MediaSnapshot) => void) => listener('media:changed', callback),
  onAudio: (callback: (snapshot: AudioSnapshot) => void) => listener('audio:changed', callback),
  onPeripheralBatteries: (callback: (snapshot: PeripheralBatterySnapshot) => void) => listener('peripheral-battery:changed', callback),
}

contextBridge.exposeInMainWorld('sidehum', api)

declare global {
  interface Window {
    sidehum: SidehumApi
  }
}
