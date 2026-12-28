import {
  app,
  BrowserWindow,
  clipboard,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  screen,
  shell,
  Tray,
  type Display
} from 'electron'
import { basename, dirname, extname, isAbsolute, join } from 'node:path'
import { randomBytes, randomUUID } from 'node:crypto'
import { existsSync } from 'node:fs'
import { cp, mkdir, readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { spawn } from 'node:child_process'
import { z } from 'zod'
import { BOTTOM_BAR_HEIGHT, EXPANDED_WIDTH, TOP_PANEL_HEIGHT } from '../shared/defaults'
import { safeVideoResumePosition } from '../shared/media'
import { classifyMediaSource } from '../shared/mediaSource'
import { focusLinkDraftSchema, lyricsTrackSchema, marketProductDraftSchema, marketPurchaseDraftSchema, marketSaleDraftSchema, settingsPatchSchema, settingsSchema, shortcutDraftSchema, shortcutSchema, themeDefinitionSchema } from '../shared/schemas'
import type {
  AppSnapshot,
  AudioSnapshot,
  ChromeProfile,
  FolderOpenMode,
  FocusLinkDraft,
  MediaCommand,
  MediaSnapshot,
  MarketSnapshot,
  PeripheralBatterySnapshot,
  Settings,
  ShortcutItem,
  ShortcutKind,
} from '../shared/types'
import { NativeBridge, type FullscreenPayload } from './nativeBridge'
import { StateStore } from './store'
import { MusbLocalServer } from './localServer'
import { LyricsService } from './lyrics'
import { MarketStore } from './marketStore'
import { MediaClock } from './mediaClock'
import { PeripheralBatteryReader } from './peripheralBattery'

const APPBAR_CALLBACK = 0x8001
const mediaCommandSchema = z.enum(['previous', 'toggle', 'next'])
const idSchema = z.string().uuid()

let mainWindow: BrowserWindow | null = null
let popupWindow: BrowserWindow | null = null
let floatingVideoWindow: BrowserWindow | null = null
let tray: Tray | null = null
let store: StateStore
let bridge: NativeBridge
let quitting = false
let userVisible = true
let fullscreenSuppressed = false
let hotkeyRegistered = false
let lastMedia: MediaSnapshot = { available: false, currentSessionId: null, sessions: [] }
let lastAudio: AudioSnapshot = { available: false, sessions: [] }
let lastPeripheralBatteries: PeripheralBatterySnapshot = { available: false, devices: [], updatedAt: 0 }
const mediaClock = new MediaClock()
const batteryReader = new PeripheralBatteryReader()
const lyrics = new LyricsService()
let peripheralBatteryTimer: NodeJS.Timeout | null = null
let displayChangeTimer: NodeJS.Timeout | null = null
let displayMetricsSuppressedUntil = 0
let preferredPrimaryUntil = 0
let lastPrimaryDisplayId: string | null = null
let dockQueue: Promise<void> = Promise.resolve()
let localServer: MusbLocalServer | null = null
let marketStore: MarketStore
let localServerPort: number | null = null
let extensionToken = ''

function markOwnWorkAreaChange(durationMs = 1_500): void {
  displayMetricsSuppressedUntil = Date.now() + durationMs
}

function selectedDisplay(): Display {
  const displays = screen.getAllDisplays()
  const selectedId = store.get().settings.displayId
  const selected = displays.find((display) => String(display.id) === selectedId)
  if (selected) return selected
  // Keep the unavailable monitor id stored. This lets the sidebar use the
  // laptop temporarily and return to the chosen external display when it reconnects.
  return screen.getPrimaryDisplay()
}



function horizontal(): boolean { return store.get().settings.edge === 'top' || store.get().settings.edge === 'bottom' }
function barThickness(): number {
  const { edge } = store.get().settings
  return edge === 'top' ? TOP_PANEL_HEIGHT : edge === 'bottom' ? BOTTOM_BAR_HEIGHT : EXPANDED_WIDTH
}

function fallbackBounds(display = selectedDisplay()) {
  const { edge } = store.get().settings
  const size = barThickness()
  if (edge === 'top' || edge === 'bottom') return {
    x: display.bounds.x,
    y: edge === 'top' ? display.bounds.y : display.bounds.y + display.bounds.height - size,
    width: display.bounds.width,
    height: size
  }
  return {
    x: edge === 'left' ? display.bounds.x : display.bounds.x + display.bounds.width - size,
    y: display.workArea.y,
    width: size,
    height: display.workArea.height
  }
}

function enqueueDock<T>(operation: () => Promise<T>): Promise<T> {
  const next = dockQueue.then(operation, operation)
  dockQueue = next.then(() => undefined, () => undefined)
  return next
}

function nativeHandleString(win: BrowserWindow): string {
  const handle = win.getNativeWindowHandle()
  return process.arch === 'x64' ? handle.readBigUInt64LE(0).toString() : String(handle.readUInt32LE(0))
}

async function dockWindow(): Promise<void> {
  await enqueueDock(async () => {
    if (!mainWindow || mainWindow.isDestroyed() || fullscreenSuppressed || !userVisible) return
    const display = selectedDisplay()
    const targetBounds = fallbackBounds(display)
    mainWindow.setBounds(targetBounds, false)
    mainWindow.setAlwaysOnTop(true, 'floating')
    if (bridge.available) {
      try {
        markOwnWorkAreaChange()
        await bridge.request('appbar.register', {
          hwnd: nativeHandleString(mainWindow),
          edge: store.get().settings.edge,
          widthDip: barThickness(),
          callbackMessage: APPBAR_CALLBACK
        })
        // SetWindowPos runs in the native bridge process and can be virtualized
        // differently on mixed-DPI monitors. Reapply the stable Electron bounds
        // captured before Windows changes the work area so horizontal bars stay
        // attached to the selected top/bottom edge instead of drifting onscreen.
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setBounds(targetBounds, false)
      } catch (error) {
        console.error('Falha ao registrar AppBar:', error)
      }
    }
  })
}

async function releaseDock(): Promise<void> {
  await enqueueDock(async () => {
    if (!bridge.available) return
    try {
      markOwnWorkAreaChange()
      await bridge.request('appbar.remove', {})
    } catch (error) {
      console.error('Falha ao remover AppBar:', error)
    }
  })
}

async function showSidebar(): Promise<void> {
  if (!mainWindow || fullscreenSuppressed) return
  userVisible = true
  mainWindow.showInactive()
  await dockWindow()
}

async function hideSidebar(): Promise<void> {
  userVisible = false
  popupWindow?.close()
  await releaseDock()
  mainWindow?.hide()
}

function snapshot(): AppSnapshot {
  return {
    ...store.get(),
    appVersion: app.getVersion(),
    displays: screen.getAllDisplays().map((display, index) => ({
      id: String(display.id),
      label: `Monitor ${index + 1} — ${display.size.width} × ${display.size.height}`,
      primary: display.id === screen.getPrimaryDisplay().id
    })),
    nativeAvailable: bridge.available,
    hotkeyRegistered,
    playerUrl: localServerPort ? `http://127.0.0.1:${localServerPort}/player.html` : null
  }
}

function publishState(): void {
  for (const win of [mainWindow, popupWindow, floatingVideoWindow]) if (win && !win.isDestroyed()) win.webContents.send('state:changed', snapshot())
}

function publishMedia(media: MediaSnapshot): void {
  const sessions = media.sessions.filter((session) => classifyMediaSource(session.source).kind === 'spotify')
  const filtered: MediaSnapshot = {
    ...media,
    available: sessions.length > 0,
    currentSessionId: sessions.some((session) => session.id === media.currentSessionId) ? media.currentSessionId : sessions[0]?.id || null,
    sessions
  }
  lastMedia = filtered
  for (const win of [mainWindow, popupWindow, floatingVideoWindow]) if (win && !win.isDestroyed()) win.webContents.send('media:changed', filtered)
}

function publishAudio(audio: AudioSnapshot): void {
  lastAudio = audio
  for (const win of [mainWindow, popupWindow, floatingVideoWindow]) if (win && !win.isDestroyed()) win.webContents.send('audio:changed', audio)
}

function handleBridgeLost(attempt: number): void {
  console.error(`[native] auxiliar encerrado; tentativa ${attempt} de reinício.`)
  // Only the helper reports leaving fullscreen, so without it the bar would stay hidden.
  if (fullscreenSuppressed) {
    fullscreenSuppressed = false
    if (userVisible) mainWindow?.showInactive()
    floatingVideoWindow?.showInactive()
  }
  publishMedia({ available: false, currentSessionId: null, sessions: [] })
  publishAudio({ available: false, sessions: [] })
  publishState()
  if (attempt === 3) tray?.displayBalloon({ iconType: 'warning', title: 'MUSB', content: 'O auxiliar do Windows parou. Spotify, mixer e encaixe na tela ficam indisponíveis enquanto a MUSB tenta reiniciá-lo.' })
}

async function handleBridgeRestored(): Promise<void> {
  console.log('[native] auxiliar reiniciado.')
  await dockWindow()
  publishState()
  await refreshPeripheralBatteries()
}

function notifySaveStatus(error: Error | null): void {
  if (error) console.error('Falha ao salvar os dados:', error)
  tray?.displayBalloon(error
    ? { iconType: 'warning', title: 'A MUSB não conseguiu salvar', content: 'Suas últimas alterações ainda não estão no disco. A MUSB vai continuar tentando; evite encerrá-la agora.' }
    : { iconType: 'info', title: 'MUSB', content: 'Alterações salvas novamente.' })
}

function publishPeripheralBatteries(snapshot: PeripheralBatterySnapshot): void {
  lastPeripheralBatteries = snapshot
  mainWindow?.webContents.send('peripheral-battery:changed', snapshot)
  popupWindow?.webContents.send('peripheral-battery:changed', snapshot)
}

async function refreshPeripheralBatteries(): Promise<void> {
  const connected = await bridge.request<Array<{ id?: string; name?: string }>>('bluetooth.connected', {}).catch(() => [])
  publishPeripheralBatteries(await batteryReader.refresh(connected))
}

function publishMarket(market: MarketSnapshot = marketStore.snapshot()): void {
  for (const win of [mainWindow, popupWindow, floatingVideoWindow]) if (win && !win.isDestroyed()) win.webContents.send('market:changed', market)
}

function applyLoginItem(settings: Settings): void {
  const executable = process.env.PORTABLE_EXECUTABLE_FILE || process.execPath
  app.setLoginItemSettings({
    openAtLogin: settings.startWithWindows,
    path: executable,
    args: []
  })
}

function registerHotkey(accelerator: string | null): boolean {
  globalShortcut.unregisterAll()
  hotkeyRegistered = false
  if (!accelerator) return true
  try {
    hotkeyRegistered = globalShortcut.register(accelerator, () => {
      if (mainWindow?.isVisible()) void hideSidebar()
      else void showSidebar()
    })
  } catch {
    hotkeyRegistered = false
  }
  return hotkeyRegistered
}

async function updateSettings(patch: Partial<Settings>): Promise<void> {
  if ('displayId' in patch || 'edge' in patch) preferredPrimaryUntil = 0
  const current = store.get().settings
  const candidate = settingsSchema.parse({
    ...current,
    ...patch
  })
  const dockChanged = candidate.edge !== current.edge || candidate.displayId !== current.displayId
  if (dockChanged) { popupWindow?.close(); await requestFloatingClose() }
  if (dockChanged) await releaseDock()
  store.update((draft) => {
    draft.settings = candidate
  })
  if (candidate.startWithWindows !== current.startWithWindows) applyLoginItem(candidate)
  if (candidate.globalHotkey !== current.globalHotkey) registerHotkey(candidate.globalHotkey)
  if (dockChanged) await dockWindow()
  publishState()
  rebuildTrayMenu()
}

function createTrayIcon() {
  const iconPath = app.isPackaged
    ? join(process.resourcesPath, 'tray-16.png')
    : join(app.getAppPath(), 'build', 'tray-16.png')
  const packagedIcon = nativeImage.createFromPath(iconPath)
  if (!packagedIcon.isEmpty()) {
    return packagedIcon
  }

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="32" height="32">
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#220c0e"/>
      <path d="M5.5 23.5v-15h4l5 7.1 5-7.1h3.6v15h-4V15l-4.6 6.2L9.8 15v8.5zM26 5.5h2.8v21H26z" fill="#ff8b3d"/>
    </svg>`
  return nativeImage.createFromDataURL(`data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`).resize({ width: 16, height: 16 })
}

function themeDirectory(): string {
  const executableDir = process.env.PORTABLE_EXECUTABLE_DIR || dirname(process.env.PORTABLE_EXECUTABLE_FILE || process.execPath)
  const candidates = [join(executableDir, 'Temas'), join(dirname(executableDir), 'Temas'), join(app.getAppPath(), 'Temas')]
  return candidates.find(candidate => existsSync(candidate)) || candidates[0]!
}

async function themesFromDirectory(): Promise<{ themes: z.infer<typeof themeDefinitionSchema>[]; ignored: number }> {
  const directory = themeDirectory()
  await mkdir(directory, { recursive: true })
  const themes: z.infer<typeof themeDefinitionSchema>[] = []
  let ignored = 0
  for (const entry of (await readdir(directory, { withFileTypes: true })).filter(entry => entry.isFile() && /\.(?:json|musb-theme)$/i.test(entry.name)).slice(0, 100)) {
    try {
      const path = join(directory, entry.name)
      if ((await stat(path)).size > 64 * 1024) throw new Error('large')
      themes.push(themeDefinitionSchema.parse(JSON.parse(await readFile(path, 'utf8'))))
    } catch { ignored += 1 }
  }
  return { themes: themes.slice(0, 50), ignored }
}

async function syncThemesFromDirectory(): Promise<{ loaded: number; ignored: number }> {
  const { themes, ignored } = await themesFromDirectory()
  if (!themes.length) return { loaded: 0, ignored }

  const currentSettings = store.get().settings
  const byName = new Map(currentSettings.themeLibrary.map(theme => [theme.name.toLocaleLowerCase('pt-BR'), theme]))
  themes.forEach(theme => byName.set(theme.name.toLocaleLowerCase('pt-BR'), theme))
  const activeThemeName = currentSettings.customTheme?.name.toLocaleLowerCase('pt-BR')
  const refreshedActiveTheme = currentSettings.themePreset === 'custom' && activeThemeName
    ? byName.get(activeThemeName) ?? currentSettings.customTheme
    : currentSettings.customTheme

  store.update(draft => {
    draft.settings.themeLibrary = [...byName.values()].slice(0, 50)
    draft.settings.customTheme = refreshedActiveTheme
  })
  return { loaded: themes.length, ignored }
}

const DOCK_MODES: Array<{ edge: Settings['edge']; label: string }> = [
  { edge: 'top', label: 'Painel no topo, com letra' },
  { edge: 'bottom', label: 'Barra embaixo' },
  { edge: 'left', label: 'Lateral esquerda' },
  { edge: 'right', label: 'Lateral direita' }
]

async function changeDock(patch: Partial<Settings>): Promise<void> {
  try {
    await updateSettings(patch)
    if (!mainWindow?.isVisible()) await showSidebar()
  } catch (error) {
    console.error('Falha ao trocar o modo:', error)
  }
}

function rebuildTrayMenu(): void {
  if (!tray || tray.isDestroyed()) return
  const { edge } = store.get().settings
  const displays = snapshot().displays
  const displayId = String(selectedDisplay().id)
  tray.setContextMenu(Menu.buildFromTemplate([
    {
      label: mainWindow?.isVisible() ? 'Ocultar MUSB' : 'Mostrar MUSB',
      click: () => (mainWindow?.isVisible() ? void hideSidebar() : void showSidebar())
    },
    {
      label: 'Abrir configurações',
      click: () => {
        // The horizontal modes have no room for the settings, so they open in their own window.
        void showSidebar().then(() => horizontal() ? openBarPopup('settings') : mainWindow?.webContents.send('sidebar:navigate', 'settings'))
      }
    },
    { type: 'separator' },
    ...DOCK_MODES.map((mode) => ({ label: mode.label, type: 'radio' as const, checked: mode.edge === edge, click: () => void changeDock({ edge: mode.edge }) })),
    { type: 'separator' },
    ...(displays.length > 1 ? [{
      label: 'Monitor',
      submenu: displays.map((display) => ({ label: display.label, type: 'radio' as const, checked: display.id === displayId, click: () => void changeDock({ displayId: display.id }) }))
    }, { type: 'separator' as const }] : []),
    {
      label: 'Sair',
      click: () => {
        quitting = true
        app.quit()
      }
    }
  ]))
}

function createWindow(): BrowserWindow {
  const win = new BrowserWindow({
    ...fallbackBounds(),
    show: false,
    frame: false,
    transparent: true,
    backgroundColor: '#00000000',
    alwaysOnTop: true,
    skipTaskbar: true,
    movable: false,
    resizable: false,
    maximizable: false,
    minimizable: false,
    fullscreenable: false,
    hasShadow: false,
    autoHideMenuBar: true,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      nodeIntegration: false,
      contextIsolation: true,
      sandbox: true,
      spellcheck: true
    }
  })
  win.setMovable(false)
  win.on('will-move', (event) => event.preventDefault())
  win.on('close', (event) => {
    if (quitting) return
    event.preventDefault()
    void hideSidebar()
  })
  win.on('show', rebuildTrayMenu)
  win.on('hide', rebuildTrayMenu)
  win.on('ready-to-show', () => {
    if (userVisible && !fullscreenSuppressed) {
      win.showInactive()
      void dockWindow()
    }
  })
  win.webContents.on('did-finish-load', () => {
    publishState()
    publishMedia(lastMedia)
    publishAudio(lastAudio)
    publishPeripheralBatteries(lastPeripheralBatteries)
    publishMarket()
    if (userVisible && !fullscreenSuppressed) {
      win.showInactive()
      void dockWindow()
    }
  })
  win.webContents.on('did-fail-load', (_event, code, description) => console.error('[renderer-load]', code, description))
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(process.env.ELECTRON_RENDERER_URL)
  else void win.loadFile(join(__dirname, '../renderer/index.html'))
  return win
}

function loadAuxiliaryWindow(win: BrowserWindow, hash: string): void {
  win.webContents.on('did-finish-load', () => {
    win.webContents.send('state:changed', snapshot())
    win.webContents.send('media:changed', lastMedia)
    win.webContents.send('audio:changed', lastAudio)
    win.webContents.send('peripheral-battery:changed', lastPeripheralBatteries)
    win.webContents.send('market:changed', marketStore.snapshot())
  })
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}#${hash}`)
  else void win.loadFile(join(__dirname, '../renderer/index.html'), { hash })
}

function openBarPopup(section: 'shortcuts' | 'market' | 'market-add' | 'calendar' | 'audio' | 'playlists' | 'settings' | 'volume'): void {
  if (!horizontal() || !mainWindow || !mainWindow.isVisible()) return
  popupWindow?.close()
  const display = selectedDisplay()
  const bar = mainWindow.getBounds()
  const point = screen.getCursorScreenPoint()
  const width = Math.min(340, display.workArea.width)
  const height = Math.min(540, Math.max(300, display.workArea.height - bar.height - 12))
  const x = Math.max(display.workArea.x, Math.min(point.x - width / 2, display.workArea.x + display.workArea.width - width))
  const y = store.get().settings.edge === 'top' ? bar.y + bar.height + 4 : bar.y - height - 4
  const win = new BrowserWindow({ x: Math.round(x), y: Math.round(y), width, height, show: false, frame: false, resizable: false, skipTaskbar: true, alwaysOnTop: true, backgroundColor: '#1a0b0d', webPreferences: { preload: join(__dirname, '../preload/index.js'), nodeIntegration: false, contextIsolation: true, sandbox: true } })
  popupWindow = win
  win.on('closed', () => { if (popupWindow === win) popupWindow = null })
  win.on('blur', () => { if (!win.isDestroyed() && !win.webContents.isDevToolsOpened()) win.close() })
  win.once('ready-to-show', () => win.show())
  loadAuxiliaryWindow(win, `popup=${section}`)
}

async function requestFloatingClose(): Promise<void> {
  const win = floatingVideoWindow
  if (!win || win.isDestroyed()) return
  await new Promise<void>(resolve => {
    const timer = setTimeout(() => { if (!win.isDestroyed()) win.close(); resolve() }, 1500)
    win.once('closed', () => { clearTimeout(timer); resolve() })
    win.webContents.send('bar:close-video-request')
  })
}

async function openFloatingVideo(id: string): Promise<void> {
  if (!horizontal() || !store.get().focusLinks.some(item => item.id === id && item.videoId)) return
  popupWindow?.close()
  await requestFloatingClose()
  const display = selectedDisplay()
  const width = Math.min(480, display.workArea.width)
  const height = Math.min(500, display.workArea.height)
  const win = new BrowserWindow({ width, height, x: display.workArea.x + Math.max(0, display.workArea.width - width - 16), y: display.workArea.y + Math.min(16, Math.max(0, display.workArea.height - height)), minWidth: 340, minHeight: 350, show: false, frame: false, movable: true, resizable: true, skipTaskbar: true, alwaysOnTop: true, backgroundColor: '#1a0b0d', webPreferences: { preload: join(__dirname, '../preload/index.js'), nodeIntegration: false, contextIsolation: true, sandbox: true } })
  floatingVideoWindow = win
  win.on('closed', () => { if (floatingVideoWindow === win) floatingVideoWindow = null })
  win.once('ready-to-show', () => win.show())
  loadAuxiliaryWindow(win, `floating=${encodeURIComponent(id)}`)
}

async function iconForTarget(target: string): Promise<string | null> {
  try {
    if (!existsSync(target)) return null
    return (await app.getFileIcon(target, { size: 'normal' })).toDataURL()
  } catch {
    return null
  }
}

function validateShortcutTarget(kind: ShortcutKind, target: string, targets: string[] = [], workspaceItemIds: string[] = [], editingId?: string): void {
  if (kind === 'workspace') {
    if (!workspaceItemIds.length) throw new Error('Escolha ao menos um atalho para o workspace.')
    const shortcuts = store.get().shortcuts
    if (workspaceItemIds.some(id => id === editingId || !shortcuts.some(item => item.id === id && item.kind !== 'workspace'))) throw new Error('O workspace contém um atalho inválido.')
    return
  }
  if (kind === 'url') {
    const url = new URL(target)
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Use uma URL HTTP ou HTTPS.')
    return
  }
  if (kind === 'chrome-profile') {
    if (!/^[^\\/:*?"<>|]{1,120}$/.test(target)) throw new Error('Perfil do Chrome inválido.')
    return
  }
  if (kind === 'folder-set') {
    if (!targets.length) throw new Error('Adicione ao menos uma pasta ao conjunto.')
    if (targets.some((item) => !isAbsolute(item) || !existsSync(item))) throw new Error('Uma das pastas do conjunto não é válida.')
    return
  }
  if (!isAbsolute(target)) throw new Error('Selecione um caminho absoluto.')
}

function chromeExecutable(): string | null {
  const roots = [process.env.LOCALAPPDATA, process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)']].filter(Boolean) as string[]
  for (const root of roots) {
    const candidate = join(root, 'Google', 'Chrome', 'Application', 'chrome.exe')
    if (existsSync(candidate)) return candidate
  }
  return null
}

async function chromeProfiles(): Promise<ChromeProfile[]> {
  const localAppData = process.env.LOCALAPPDATA
  if (!localAppData) return []
  try {
    const raw = JSON.parse(await readFile(join(localAppData, 'Google', 'Chrome', 'User Data', 'Local State'), 'utf8')) as {
      profile?: { info_cache?: Record<string, { name?: string }> }
    }
    return Object.entries(raw.profile?.info_cache || {})
      .filter(([directory]) => /^[^\\/:*?"<>|]{1,120}$/.test(directory))
      .map(([directory, profile]) => ({ directory, name: profile.name?.trim() || directory }))
      .sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'))
  } catch {
    return []
  }
}

function launchChrome(profileDirectory: string, url?: string, newWindow = false): void {
  const executable = chromeExecutable()
  if (!executable) throw new Error('Google Chrome não foi encontrado neste computador.')
  if (!/^[^\\/:*?"<>|]{1,120}$/.test(profileDirectory)) throw new Error('Perfil do Chrome inválido.')
  const child = spawn(executable, [`--profile-directory=${profileDirectory}`, ...(newWindow ? ['--new-window'] : []), ...(url ? [url] : [])], {
    detached: true,
    stdio: 'ignore'
  })
  child.unref()
}

function chromeExtensionDestination(): string {
  return join(app.getPath('userData'), 'chrome-extension')
}

async function ensureExtensionToken(): Promise<string> {
  const tokenPath = join(app.getPath('userData'), 'extension-token.txt')
  try {
    const existing = (await readFile(tokenPath, 'utf8')).trim()
    if (/^[a-f0-9]{64}$/.test(existing)) return existing
  } catch {
    // A token is created on first use.
  }
  const token = randomBytes(32).toString('hex')
  await mkdir(app.getPath('userData'), { recursive: true })
  await writeFile(tokenPath, token, { encoding: 'utf8', mode: 0o600 })
  return token
}

async function ensureChromeExtension(): Promise<string> {
  const source = app.isPackaged ? join(process.resourcesPath, 'chrome-extension') : join(app.getAppPath(), 'chrome-extension')
  const destination = chromeExtensionDestination()
  if (!existsSync(source)) throw new Error('Os arquivos da extensão não foram encontrados nesta versão da MUSB.')
  await mkdir(destination, { recursive: true })
  await cp(source, destination, { recursive: true, force: true })
  if (!localServerPort || !extensionToken) throw new Error('A integração local ainda não foi iniciada.')
  await writeFile(
    join(destination, 'config.js'),
    `globalThis.MUSB_CONFIG = ${JSON.stringify({ port: localServerPort, token: extensionToken })};\n`,
    'utf8'
  )
  return destination
}

function openChromeExtensionsPage(): void {
  const executable = chromeExecutable()
  if (!executable) throw new Error('Google Chrome não foi encontrado neste computador.')
  const child = spawn(executable, ['chrome://extensions/'], { detached: true, stdio: 'ignore' })
  child.unref()
}

function youtubeVideoId(value: string): string | null {
  try {
    const url = new URL(value)
    if (url.hostname === 'youtu.be') return /^[A-Za-z0-9_-]{11}$/.test(url.pathname.slice(1)) ? url.pathname.slice(1) : null
    if (!/(^|\.)youtube\.com$/i.test(url.hostname)) return null
    const candidate = url.searchParams.get('v') || url.pathname.match(/^\/(?:shorts|live)\/([A-Za-z0-9_-]{11})/)?.[1] || ''
    return /^[A-Za-z0-9_-]{11}$/.test(candidate) ? candidate : null
  } catch {
    return null
  }
}

function saveVideoFromExtension(draft: FocusLinkDraft): void {
  const parsed = focusLinkDraftSchema.parse(draft)
  const playlistExists = store.get().playlists.some((playlist) => playlist.id === parsed.playlistId)
  if (!playlistExists) throw new Error('A playlist selecionada não existe mais.')
  store.update((state) => {
    const existing = state.focusLinks.findIndex((item) => item.playlistId === parsed.playlistId && item.videoId === parsed.videoId)
    if (existing >= 0) state.focusLinks[existing] = { ...state.focusLinks[existing]!, ...parsed }
    else state.focusLinks.push({ ...parsed, id: randomUUID() })
  })
  publishState()
}

async function activateExistingShortcut(item: ShortcutItem): Promise<boolean> {
  if (!bridge.available) return false
  if (item.kind === 'chrome-profile') {
    const profile = (await chromeProfiles()).find((entry) => entry.directory === item.target)
    if (!profile) return false
    try {
      return await bridge.request<boolean>('browser.activateProfile', { profileName: profile.name })
    } catch {
      return false
    }
  }
  if (item.kind === 'url' && item.chromeProfile) {
    const profile = (await chromeProfiles()).find((entry) => entry.directory === item.chromeProfile)
    if (!profile) return false
    try {
      return await bridge.request<boolean>('browser.activateTab', { profileName: profile.name, url: item.target })
    } catch {
      return false
    }
  }
  let processName = ''
  let titleHint = item.name
  let requireTitle = false
  if (item.kind === 'app' && extname(item.target).toLowerCase() === '.exe') processName = basename(item.target, extname(item.target))
  else if (item.kind === 'file' || item.kind === 'url') requireTitle = true
  try {
    return await bridge.request<boolean>('window.activate', { processName, titleHint, requireTitle })
  } catch {
    return false
  }
}

async function openFolderShortcut(item: ShortcutItem): Promise<void> {
  const targets = item.kind === 'folder-set' && item.targets?.length ? item.targets : [item.target]
  const mode: FolderOpenMode = item.folderOpenMode || (item.reuseExisting === false ? 'new-window' : 'reuse-tab')
  for (const target of targets) {
    if (bridge.available) {
      const opened = await bridge.request<boolean>('explorer.open', { path: target, mode })
      if (!opened) throw new Error(`Não foi possível abrir a pasta: ${target}`)
    } else {
      const error = await shell.openPath(target)
      if (error) throw new Error(error)
    }
    await moveOpenedWindow(item.displayId)
  }
}

async function openShortcutItem(item: ShortcutItem): Promise<void> {
  if (item.kind === 'folder' || item.kind === 'folder-set') {
    await openFolderShortcut(item)
    return
  }
  if (item.reuseExisting && await activateExistingShortcut(item)) {
    await moveOpenedWindow(item.displayId)
    return
  }
  if (item.kind === 'url' && item.chromeProfile) launchChrome(item.chromeProfile, item.target, !item.reuseExisting)
  else if (item.kind === 'url') await shell.openExternal(item.target)
  else if (item.kind === 'chrome-profile') launchChrome(item.target, undefined, !item.reuseExisting)
  else {
    const error = await shell.openPath(item.target)
    if (error) throw new Error(error)
  }
  await moveOpenedWindow(item.displayId)
}

async function openFocusLink(draft: FocusLinkDraft): Promise<void> {
  if (draft.chromeProfile) launchChrome(draft.chromeProfile, draft.url)
  else if (draft.appUrl) {
    try {
      await shell.openExternal(draft.appUrl)
    } catch {
      await shell.openExternal(draft.url)
    }
  } else await shell.openExternal(draft.url)
}

async function moveOpenedWindow(displayId: string | null | undefined): Promise<void> {
  if (!displayId || !bridge.available) return
  const display = screen.getAllDisplays().find((item) => String(item.id) === displayId)
  if (!display) return
  try {
    await bridge.request('window.moveForeground', { ...display.workArea })
  } catch {
    // Some applications do not expose a movable top-level window immediately.
  }
}

function registerIpc(): void {
  ipcMain.handle('state:get', () => snapshot())
  ipcMain.handle('settings:update', async (_event, raw) => {
    await updateSettings(settingsPatchSchema.parse(raw))
    return snapshot()
  })
  ipcMain.handle('theme:import', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: ['openFile'],
      defaultPath: themeDirectory(),
      filters: [{ name: 'Tema da MUSB', extensions: ['json', 'musb-theme'] }]
    })
    if (result.canceled || !result.filePaths[0]) return null
    if ((await stat(result.filePaths[0])).size > 64 * 1024) throw new Error('O arquivo de tema é grande demais.')
    let theme: z.infer<typeof themeDefinitionSchema>
    try {
      theme = themeDefinitionSchema.parse(JSON.parse(await readFile(result.filePaths[0], 'utf8')))
    } catch {
      throw new Error('O arquivo selecionado não é um tema MUSB válido.')
    }
    const library = store.get().settings.themeLibrary.filter((item) => item.name.toLocaleLowerCase('pt-BR') !== theme.name.toLocaleLowerCase('pt-BR'))
    library.push(theme)
    await updateSettings({ themePreset: 'custom', customTheme: theme, themeLibrary: library })
    return snapshot()
  })
  ipcMain.handle('theme:load-folder', async () => {
    const result = await syncThemesFromDirectory()
    publishState()
    return { state: snapshot(), ...result }
  })
  ipcMain.handle('theme:open-folder', async () => {
    const directory = themeDirectory()
    await mkdir(directory, { recursive: true })
    const error = await shell.openPath(directory)
    return error ? { ok: false, error } : { ok: true }
  })
  ipcMain.handle('theme:open-editor', async () => {
    const editorPath = app.isPackaged ? join(process.resourcesPath, 'theme-editor.html') : join(app.getAppPath(), 'theme-editor.html')
    const error = await shell.openPath(editorPath)
    return error ? { ok: false, error } : { ok: true }
  })
  ipcMain.handle('sidebar:toggle', async () => {
    if (mainWindow?.isVisible()) await hideSidebar()
    else await showSidebar()
  })
  ipcMain.handle('sidebar:hide', () => hideSidebar())
  ipcMain.handle('lyrics:get', (_event, raw) => lyrics.get(lyricsTrackSchema.parse(raw)))
  ipcMain.handle('bar:popup', (_event, raw) => {
    const section = z.enum(['shortcuts', 'market', 'market-add', 'calendar', 'audio', 'playlists', 'settings', 'volume']).parse(raw)
    openBarPopup(section)
  })
  ipcMain.handle('bar:video', (_event, raw) => openFloatingVideo(idSchema.parse(raw)))
  ipcMain.handle('bar:video-close', () => floatingVideoWindow?.close())
  ipcMain.handle('shortcut:pick', async (_event, raw) => {
    const kind = z.enum(['app', 'file', 'folder']).parse(raw)
    const result = await dialog.showOpenDialog(mainWindow!, {
      properties: kind === 'folder' ? ['openDirectory'] : ['openFile'],
      filters: kind === 'app' ? [{ name: 'Aplicativos', extensions: ['exe', 'lnk', 'bat', 'cmd'] }] : undefined
    })
    if (result.canceled || !result.filePaths[0]) return null
    const target = result.filePaths[0]
    return { target, suggestedName: basename(target, extname(target)) }
  })
  ipcMain.handle('shortcut:pick-folders', async () => {
    const result = await dialog.showOpenDialog(mainWindow!, { properties: ['openDirectory', 'multiSelections'] })
    if (result.canceled) return []
    return result.filePaths.map((target) => ({ target, suggestedName: basename(target) }))
  })
  ipcMain.handle('chrome:profiles', () => chromeProfiles())
  ipcMain.handle('shortcut-group:save', (_event, raw) => {
    const { id, name } = z.object({ id: idSchema.nullable(), name: z.string().trim().min(1).max(40) }).parse(raw)
    store.update(state => {
      if (state.shortcutGroups.some(group => group.id !== id && group.name.toLocaleLowerCase('pt-BR') === name.toLocaleLowerCase('pt-BR'))) throw new Error('Já existe um grupo com esse nome.')
      if (id) {
        const group = state.shortcutGroups.find(group => group.id === id)
        if (!group) throw new Error('Grupo não encontrado.')
        group.name = name
      } else state.shortcutGroups.push({ id: randomUUID(), name })
    })
    publishState()
    return snapshot()
  })
  ipcMain.handle('shortcut-group:remove', (_event, raw) => {
    const id = idSchema.parse(raw)
    store.update(state => {
      state.shortcutGroups = state.shortcutGroups.filter(group => group.id !== id)
      state.shortcuts.forEach(item => { if (item.groupId === id) item.groupId = null })
    })
    publishState()
    return snapshot()
  })
  ipcMain.handle('shortcut:add', async (_event, raw) => {
    const draft = shortcutDraftSchema.parse(raw)
    if (draft.groupId && !store.get().shortcutGroups.some(group => group.id === draft.groupId)) throw new Error('Grupo não encontrado.')
    validateShortcutTarget(draft.kind, draft.target, draft.targets, draft.workspaceItemIds)
    const iconDataUrl = draft.kind === 'workspace' || draft.kind === 'url' ? null : draft.kind === 'chrome-profile' ? await iconForTarget(chromeExecutable() || '') : await iconForTarget(draft.kind === 'folder-set' ? draft.targets[0]! : draft.target)
    store.update((state) => {
      state.shortcuts.push({ ...draft, id: randomUUID(), iconDataUrl })
    })
    publishState()
    return snapshot()
  })
  ipcMain.handle('shortcut:update', async (_event, raw) => {
    const item = shortcutSchema.parse(raw)
    if (item.groupId && !store.get().shortcutGroups.some(group => group.id === item.groupId)) throw new Error('Grupo não encontrado.')
    validateShortcutTarget(item.kind, item.target, item.targets, item.workspaceItemIds, item.id)
    const iconDataUrl = item.kind === 'workspace' || item.kind === 'url' ? null : item.kind === 'chrome-profile' ? await iconForTarget(chromeExecutable() || '') : await iconForTarget(item.kind === 'folder-set' ? item.targets?.[0] || item.target : item.target)
    store.update((state) => {
      const index = state.shortcuts.findIndex((shortcut) => shortcut.id === item.id)
      if (index < 0) throw new Error('Atalho não encontrado.')
      state.shortcuts[index] = { ...item, iconDataUrl }
    })
    publishState()
    return snapshot()
  })
  ipcMain.handle('shortcut:remove', (_event, raw) => {
    const id = idSchema.parse(raw)
    store.update((state) => {
      state.shortcuts = state.shortcuts.filter((shortcut) => shortcut.id !== id)
      state.shortcuts.forEach(shortcut => { if (shortcut.kind === 'workspace') shortcut.workspaceItemIds = (shortcut.workspaceItemIds || []).filter(itemId => itemId !== id) })
    })
    publishState()
    return snapshot()
  })
  ipcMain.handle('shortcut:move', (_event, raw) => {
    const { id, direction } = z.object({ id: idSchema, direction: z.union([z.literal(-1), z.literal(1)]) }).parse(raw)
    store.update((state) => {
      const from = state.shortcuts.findIndex((shortcut) => shortcut.id === id)
      const to = from + direction
      if (from >= 0 && to >= 0 && to < state.shortcuts.length) {
        const [item] = state.shortcuts.splice(from, 1)
        if (item) state.shortcuts.splice(to, 0, item)
      }
    })
    publishState()
    return snapshot()
  })
  ipcMain.handle('shortcut:open', async (_event, raw) => {
    const id = idSchema.parse(raw)
    const item = store.get().shortcuts.find((shortcut) => shortcut.id === id)
    if (!item) return { ok: false, error: 'Atalho não encontrado.' }
    try {
      if (item.kind === 'workspace') {
        const all = store.get().shortcuts
        const children = (item.workspaceItemIds || []).map(childId => all.find(shortcut => shortcut.id === childId)).filter((child): child is ShortcutItem => Boolean(child && child.kind !== 'workspace'))
        if (!children.length) throw new Error('Este workspace não possui atalhos válidos.')
        for (const child of children) {
          await openShortcutItem(child)
          await new Promise(resolve => setTimeout(resolve, 180))
        }
      } else {
        await openShortcutItem(item)
      }
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  })
  ipcMain.handle('focus-link:add', (_event, raw) => {
    const input = focusLinkDraftSchema.parse(raw)
    const videoId = input.videoId || youtubeVideoId(input.url)
    const draft = {
      ...input,
      videoId,
      thumbnailUrl: input.thumbnailUrl || (videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null)
    }
    if (!store.get().playlists.some((playlist) => playlist.id === draft.playlistId)) throw new Error('Playlist não encontrada.')
    store.update((state) => {
      state.focusLinks.push({ ...draft, id: randomUUID() })
    })
    publishState()
    return snapshot()
  })
  ipcMain.handle('playlist:add', (_event, raw) => {
    const name = z.string().trim().min(1).max(60).parse(raw)
    store.update((state) => {
      if (state.playlists.some((item) => item.name.localeCompare(name, 'pt-BR', { sensitivity: 'accent' }) === 0)) throw new Error('Já existe uma playlist com esse nome.')
      state.playlists.push({ id: randomUUID(), name, createdAt: Date.now() })
    })
    publishState()
    return snapshot()
  })
  ipcMain.handle('playlist:rename', (_event, raw) => {
    const { id, name } = z.object({ id: idSchema, name: z.string().trim().min(1).max(60) }).parse(raw)
    store.update((state) => {
      const playlist = state.playlists.find((item) => item.id === id)
      if (!playlist) throw new Error('Playlist não encontrada.')
      if (state.playlists.some((item) => item.id !== id && item.name.localeCompare(name, 'pt-BR', { sensitivity: 'accent' }) === 0)) throw new Error('Já existe uma playlist com esse nome.')
      playlist.name = name
    })
    publishState()
    return snapshot()
  })
  ipcMain.handle('playlist:remove', (_event, raw) => {
    const id = idSchema.parse(raw)
    store.update((state) => {
      state.playlists = state.playlists.filter((item) => item.id !== id)
      if (state.settings.selectedPlaylistId === id) state.settings.selectedPlaylistId = state.playlists[0]?.id || null
      state.focusLinks = state.focusLinks.filter((item) => item.playlistId !== id)
    })
    publishState()
    return snapshot()
  })
  const removedLinks = new Map<string, { item: import('../shared/types').FocusLink; index: number }>()
  ipcMain.handle('focus-link:update', (_event, raw) => {
    const { id, patch } = z.object({ id: idSchema, patch: z.object({ name: z.string().trim().min(1).max(80).optional(), playlistId: idSchema.optional() }).strict() }).parse(raw)
    store.update(state => {
      const item = state.focusLinks.find(item => item.id === id)
      if (!item) throw new Error('Vídeo não encontrado.')
      if (patch.playlistId && !state.playlists.some(playlist => playlist.id === patch.playlistId)) throw new Error('Playlist não encontrada.')
      Object.assign(item, patch)
    })
    publishState()
    return snapshot()
  })
  ipcMain.handle('focus-link:restore', (_event, raw) => {
    const id = idSchema.parse(raw)
    const removed = removedLinks.get(id)
    if (!removed) throw new Error('Não há exclusão para desfazer.')
    store.update(state => {
      if (!state.playlists.some(playlist => playlist.id === removed.item.playlistId)) throw new Error('A playlist original foi excluída.')
      if (!state.focusLinks.some(item => item.id === id)) state.focusLinks.splice(Math.min(removed.index, state.focusLinks.length), 0, removed.item)
    })
    removedLinks.delete(id)
    publishState()
    return snapshot()
  })
  ipcMain.handle('focus-link:remove', (_event, raw) => {
    const id = idSchema.parse(raw)
    const index = store.get().focusLinks.findIndex(item => item.id === id)
    const item = store.get().focusLinks[index]
    if (item) {
      removedLinks.clear()
      removedLinks.set(id, { item, index })
    }
    store.update((state) => {
      state.focusLinks = state.focusLinks.filter((item) => item.id !== id)
    })
    publishState()
    return snapshot()
  })
  ipcMain.handle('focus-link:move', (_event, raw) => {
    const { id, direction } = z.object({ id: idSchema, direction: z.union([z.literal(-1), z.literal(1)]) }).parse(raw)
    store.update((state) => {
      const item = state.focusLinks.find((entry) => entry.id === id)
      if (!item) return
      const siblings = state.focusLinks.filter((entry) => entry.playlistId === item.playlistId)
      const siblingIndex = siblings.findIndex((entry) => entry.id === id)
      const targetSibling = siblings[siblingIndex + direction]
      if (!targetSibling) return
      const from = state.focusLinks.findIndex((entry) => entry.id === id)
      const to = state.focusLinks.findIndex((entry) => entry.id === targetSibling.id)
      state.focusLinks.splice(from, 1)
      state.focusLinks.splice(to, 0, item)
    })
    publishState()
    return snapshot()
  })
  ipcMain.handle('focus-link:progress', (_event, raw) => {
    const { id, positionSeconds, durationSeconds } = z.object({ id: idSchema, positionSeconds: z.number().finite().min(0).max(24 * 60 * 60), durationSeconds: z.number().finite().min(0).max(24 * 60 * 60).optional() }).parse(raw)
    store.update((state) => {
      const item = state.focusLinks.find((entry) => entry.id === id)
      if (item) {
        if (durationSeconds && durationSeconds > 0) item.durationSeconds = durationSeconds
        item.startAtSeconds = safeVideoResumePosition(positionSeconds, item.durationSeconds || 0)
      }
    })
    return snapshot()
  })
  ipcMain.handle('focus-link:open', async (_event, raw) => {
    const id = idSchema.parse(raw)
    const item = store.get().focusLinks.find((entry) => entry.id === id)
    if (!item) return { ok: false, error: 'Link não encontrado.' }
    try {
      await openFocusLink(item)
      await moveOpenedWindow(item.displayId)
      return { ok: true }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  })
  ipcMain.handle('media:control', async (_event, raw) => {
    const { sessionId, command } = z.object({ sessionId: z.string().nullable(), command: mediaCommandSchema }).parse(raw)
    try {
      if (bridge.available && sessionId) {
        return await bridge.request<boolean>('media.control', { sessionId, command: command as MediaCommand })
      }
      if (bridge.available) return await bridge.request<boolean>('media.key', { command })
      return false
    } catch {
      return false
    }
  })
  ipcMain.handle('media:seek', async (_event, raw) => {
    const { sessionId, positionSeconds } = z.object({ sessionId: z.string(), positionSeconds: z.number().min(0) }).parse(raw)
    try {
      return bridge.available
        ? await bridge.request<boolean>('media.seek', { sessionId, positionSeconds })
        : false
    } catch {
      return false
    }
  })
  ipcMain.handle('audio:set-volume', async (_event, raw) => {
    const { sessionId, volume } = z.object({ sessionId: z.string().min(1).max(2048), volume: z.number().int().min(0).max(100) }).parse(raw)
    try {
      return bridge.available ? await bridge.request<boolean>('audio.setVolume', { sessionId, volume }) : false
    } catch { return false }
  })
  ipcMain.handle('audio:set-muted', async (_event, raw) => {
    const { sessionId, muted } = z.object({ sessionId: z.string().min(1).max(2048), muted: z.boolean() }).parse(raw)
    try {
      return bridge.available ? await bridge.request<boolean>('audio.setMuted', { sessionId, muted }) : false
    } catch { return false }
  })
  ipcMain.handle('market:get', () => marketStore.snapshot())
  ipcMain.handle('peripheral-battery:get', () => lastPeripheralBatteries)
  ipcMain.handle('market:set-limit', (_event, raw) => {
    const limitCents = z.number().int().min(0).max(100_000_000).parse(raw)
    const result = marketStore.setLimit(limitCents)
    publishMarket(result)
    return result
  })
  ipcMain.handle('market:renew', () => {
    const result = marketStore.renew()
    publishMarket(result)
    return result
  })
  ipcMain.handle('market:add', (_event, raw) => {
    const result = marketStore.add(marketPurchaseDraftSchema.parse(raw))
    publishMarket(result)
    return result
  })
  ipcMain.handle('market:update', (_event, raw) => {
    const { id, draft } = z.object({ id: z.number().int().positive(), draft: marketPurchaseDraftSchema }).parse(raw)
    const result = marketStore.update(id, draft)
    publishMarket(result)
    return result
  })
  ipcMain.handle('market:remove', (_event, raw) => {
    const result = marketStore.remove(z.number().int().positive().parse(raw))
    publishMarket(result)
    return result
  })
  ipcMain.handle('market:product-save', (_event, raw) => {
    const result = marketStore.saveProduct(marketProductDraftSchema.parse(raw))
    publishMarket(result)
    return result
  })
  ipcMain.handle('market:product-remove', (_event, raw) => {
    const result = marketStore.removeProduct(z.number().int().positive().parse(raw))
    publishMarket(result)
    return result
  })
  ipcMain.handle('market:sale-add', (_event, raw) => {
    const result = marketStore.addSale(marketSaleDraftSchema.parse(raw))
    publishMarket(result)
    return result
  })
  ipcMain.handle('extension:setup', async () => {
    try {
      const extensionPath = await ensureChromeExtension()
      clipboard.writeText(extensionPath)
      shell.showItemInFolder(join(extensionPath, 'manifest.json'))
      openChromeExtensionsPage()
      return { ok: true, extensionPath }
    } catch (error) {
      return { ok: false, error: error instanceof Error ? error.message : String(error) }
    }
  })
  ipcMain.handle('app:quit', () => {
    quitting = true
    app.quit()
  })
}

function scheduleDisplayRefresh(force = false, preferNewPrimary = false): void {
  if (!force && Date.now() < displayMetricsSuppressedUntil) return
  if (preferNewPrimary) preferredPrimaryUntil = Date.now() + 5_000
  if (displayChangeTimer) clearTimeout(displayChangeTimer)
  displayChangeTimer = setTimeout(() => {
    displayChangeTimer = null
    const primaryId = String(screen.getPrimaryDisplay().id)
    const primaryChanged = lastPrimaryDisplayId !== null && primaryId !== lastPrimaryDisplayId
    if (primaryChanged && Date.now() < preferredPrimaryUntil && screen.getAllDisplays().length > 1) {
      store.update((draft) => {
        draft.settings.displayId = primaryId
        draft.settings.edge = 'left'
      })
      preferredPrimaryUntil = 0
    }
    lastPrimaryDisplayId = primaryId
    rebuildTrayMenu()
    void releaseDock().then(dockWindow).then(publishState)
  }, 350)
}

async function bootstrap(): Promise<void> {
  app.setAppUserModelId('com.musb.sidebar')
  store = new StateStore()
  store.onSaveStatus = notifySaveStatus
  await store.load()
  lastPrimaryDisplayId = String(screen.getPrimaryDisplay().id)
  marketStore = new MarketStore()
  await syncThemesFromDirectory()
  extensionToken = await ensureExtensionToken()
  localServer = new MusbLocalServer(
    extensionToken,
    () => {
      const state = store.get()
      return state.playlists.map((playlist) => ({ ...playlist, count: state.focusLinks.filter((item) => item.playlistId === playlist.id).length }))
    },
    (draft) => saveVideoFromExtension(draft)
  )
  // Without the local server only the videos and the Chrome extension stop working.
  localServerPort = await localServer.start().catch((error) => {
    console.error('Falha ao iniciar o servidor local:', error)
    return null
  })
  bridge = new NativeBridge()
  bridge.on('lost', handleBridgeLost)
  bridge.on('restored', () => void handleBridgeRestored())
  bridge.on('media', (media: MediaSnapshot) => publishMedia(mediaClock.anchor(media)))
  bridge.on('audio', (audio: AudioSnapshot) => publishAudio(audio))
  bridge.on('fullscreen', (payload: FullscreenPayload) => {
    if (!app.isPackaged) console.log('[fullscreen]', payload.fullscreen)
    if (payload.fullscreen === fullscreenSuppressed) return
    fullscreenSuppressed = payload.fullscreen
    if (payload.fullscreen) {
      popupWindow?.close()
      floatingVideoWindow?.hide()
      void releaseDock().then(() => mainWindow?.hide())
    } else if (userVisible) {
      mainWindow?.showInactive()
      void dockWindow()
      floatingVideoWindow?.showInactive()
    }
  })
  bridge.on('error-message', (message) => console.error(`[native] ${message}`))
  registerIpc()
  registerHotkey(store.get().settings.globalHotkey)
  applyLoginItem(store.get().settings)
  mainWindow = createWindow()
  tray = new Tray(createTrayIcon())
  tray.setToolTip('MUSB — Most Useful Sidebar')
  tray.on('click', () => (mainWindow?.isVisible() ? void hideSidebar() : void showSidebar()))
  rebuildTrayMenu()
  await bridge.start()
  await ensureChromeExtension().catch((error) => console.error('Falha ao preparar extensão do Chrome:', error))
  if (userVisible && !fullscreenSuppressed) await dockWindow()
  publishMedia(lastMedia)
  publishAudio(lastAudio)
  publishState()
  publishMarket()
  await refreshPeripheralBatteries()
  peripheralBatteryTimer = setInterval(() => void refreshPeripheralBatteries(), 60_000)
  screen.on('display-added', () => scheduleDisplayRefresh(true, true))
  screen.on('display-removed', () => scheduleDisplayRefresh(true))
  screen.on('display-metrics-changed', () => scheduleDisplayRefresh(false))
}

const hasLock = app.requestSingleInstanceLock()
if (!hasLock) app.quit()
else {
  app.on('second-instance', () => void showSidebar())
  app.whenReady().then(bootstrap).catch((error) => {
    dialog.showErrorBox('Não foi possível iniciar o MUSB', error instanceof Error ? error.stack || error.message : String(error))
    app.quit()
  })
}

app.on('before-quit', (event) => {
  if ((app as typeof app & { __cleanupStarted?: boolean }).__cleanupStarted) return
  ;(app as typeof app & { __cleanupStarted?: boolean }).__cleanupStarted = true
  quitting = true
  event.preventDefault()
  globalShortcut.unregisterAll()
  if (peripheralBatteryTimer) clearInterval(peripheralBatteryTimer)
  void (async () => {
    // Each step runs even if an earlier one fails, so the data is always saved.
    for (const step of [releaseDock, () => bridge?.stop(), () => localServer?.stop(), () => store?.close()]) {
      try { await step() } catch (error) { console.error('Falha ao encerrar:', error) }
    }
    app.exit(0)
  })()
})

app.on('quit', () => marketStore?.close())

app.on('window-all-closed', () => {
  // The tray owns the lifecycle on Windows.
})
