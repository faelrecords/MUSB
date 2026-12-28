import {
  app,
  BrowserWindow,
  dialog,
  globalShortcut,
  ipcMain,
  Menu,
  nativeImage,
  nativeTheme,
  screen,
  shell,
  Tray,
  type Display
} from 'electron'
import { dirname, join } from 'node:path'
import { existsSync } from 'node:fs'
import { mkdir, readFile, readdir, stat } from 'node:fs/promises'
import { z } from 'zod'
import { EXPANDED_WIDTH, PANEL_HEIGHT } from '../shared/defaults'
import { isSpotify } from '../shared/media'
import { activeTheme } from '../shared/themes'
import { lyricsTrackSchema, settingsPatchSchema, settingsSchema, themeDefinitionSchema } from '../shared/schemas'
import type {
  AppSnapshot,
  AudioSnapshot,
  MediaCommand,
  MediaSnapshot,
  PeripheralBatterySnapshot,
  Settings
} from '../shared/types'
import { NativeBridge, type FullscreenPayload } from './nativeBridge'
import { chooseDisplay, fitInside } from './windowBounds'
import { StateStore } from './store'
import { LyricsService } from './lyrics'
import { MediaClock } from './mediaClock'
import { PeripheralBatteryReader } from './peripheralBattery'

const APPBAR_CALLBACK = 0x8001
const mediaCommandSchema = z.enum(['previous', 'toggle', 'next'])

let mainWindow: BrowserWindow | null = null
const pageWindows = new Map<keyof typeof PAGES, BrowserWindow>()
let tray: Tray | null = null
let store: StateStore
let bridge: NativeBridge
let quitting = false
let userVisible = true
let fullscreenSuppressed = false
let hotkeyRegistered = false
let hotkeyPaused = false
let lastMedia: MediaSnapshot = { available: false, currentSessionId: null, sessions: [] }
let lastAudio: AudioSnapshot = { available: false, sessions: [] }
let lastPeripheralBatteries: PeripheralBatterySnapshot = { available: false, devices: [], updatedAt: 0 }
const mediaClock = new MediaClock()
const batteryReader = new PeripheralBatteryReader()
const lyrics = new LyricsService()
let peripheralBatteryTimer: NodeJS.Timeout | null = null
let displayChangeTimer: NodeJS.Timeout | null = null
let displayMetricsSuppressedUntil = 0
let dockQueue: Promise<void> = Promise.resolve()
let taskbarInset = 0

function markOwnWorkAreaChange(durationMs = 1_500): void {
  displayMetricsSuppressedUntil = Date.now() + durationMs
}

function selectedDisplay(): Display {
  return chooseDisplay(screen.getAllDisplays(), screen.getPrimaryDisplay(), store.get().settings.displayId)
}

function horizontal(): boolean { return store.get().settings.edge === 'top' || store.get().settings.edge === 'bottom' }
function barThickness(): number { return horizontal() ? PANEL_HEIGHT : EXPANDED_WIDTH }

/** `inset` is the space already taken on that edge by the Windows taskbar. */
function fallbackBounds(display = selectedDisplay(), inset = 0) {
  const { edge } = store.get().settings
  const size = barThickness()
  if (edge === 'top' || edge === 'bottom') return {
    x: display.bounds.x,
    y: edge === 'top' ? display.bounds.y + inset : display.bounds.y + display.bounds.height - size - inset,
    width: display.bounds.width,
    height: size
  }
  return {
    x: edge === 'left' ? display.bounds.x + inset : display.bounds.x + display.bounds.width - size - inset,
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
    mainWindow.setBounds(fallbackBounds(display, taskbarInset), false)
    mainWindow.setAlwaysOnTop(true, 'floating')
    if (bridge.available) {
      try {
        markOwnWorkAreaChange()
        const placed = await bridge.request<{ inset?: number } | null>('appbar.register', {
          hwnd: nativeHandleString(mainWindow),
          edge: store.get().settings.edge,
          widthDip: barThickness(),
          callbackMessage: APPBAR_CALLBACK
        })
        taskbarInset = placed?.inset ?? 0
        // SetWindowPos runs in the native bridge process and can be virtualized
        // differently on mixed-DPI monitors. Reapply the bounds from Electron, next
        // to the taskbar when it is on the same edge, so the bar does not drift.
        if (mainWindow && !mainWindow.isDestroyed()) mainWindow.setBounds(fallbackBounds(display, taskbarInset), false)
      } catch (error) {
        console.error('Falha ao registrar AppBar:', error)
      }
    }
  })
}

/**
 * Puts the bar back in its place. When it takes an edge, Windows pushes the windows that are there, the bar included,
 * and Electron may hear about the new free area only after the bar was placed.
 */
function checkBounds(): void {
  void enqueueDock(async () => {
    if (!mainWindow || mainWindow.isDestroyed() || fullscreenSuppressed || !userVisible) return
    const bounds = mainWindow.getBounds(), next = fallbackBounds(selectedDisplay(), taskbarInset)
    if (next.x !== bounds.x || next.y !== bounds.y || next.width !== bounds.width || next.height !== bounds.height) mainWindow.setBounds(next, false)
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
    hotkeyRegistered
  }
}

function broadcast(channel: string, payload: unknown): void {
  for (const win of [mainWindow, ...pageWindows.values()]) if (win && !win.isDestroyed()) win.webContents.send(channel, payload)
}

function publishState(): void { broadcast('state:changed', snapshot()) }

function publishMedia(media: MediaSnapshot): void {
  const sessions = media.sessions.filter((session) => isSpotify(session.source))
  const filtered: MediaSnapshot = {
    ...media,
    available: sessions.length > 0,
    currentSessionId: sessions.some((session) => session.id === media.currentSessionId) ? media.currentSessionId : sessions[0]?.id || null,
    sessions
  }
  lastMedia = filtered
  broadcast('media:changed', filtered)
}

function publishAudio(audio: AudioSnapshot): void {
  lastAudio = audio
  broadcast('audio:changed', audio)
}

function handleBridgeLost(attempt: number): void {
  console.error(`[native] auxiliar encerrado; tentativa ${attempt} de reinício.`)
  // Only the helper reports leaving fullscreen, so without it the bar would stay hidden.
  if (fullscreenSuppressed) {
    fullscreenSuppressed = false
    if (userVisible) mainWindow?.showInactive()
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
  broadcast('peripheral-battery:changed', snapshot)
}

async function refreshPeripheralBatteries(): Promise<void> {
  if (!store.get().settings.showBatteries) return
  const connected = await bridge.request<Array<{ id?: string; name?: string }>>('bluetooth.connected', {}).catch(() => [])
  publishPeripheralBatteries(await batteryReader.refresh(connected))
}

function applyLoginItem(settings: Settings): void {
  // Windows keeps one entry per app id, so a development run would change the one of the installed MUSB.
  if (!app.isPackaged) return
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

/** While a new shortcut is recorded, the current one must reach the window instead of hiding the bar. */
function pauseHotkey(): void {
  hotkeyPaused = true
  globalShortcut.unregisterAll()
}

function resumeHotkey(): void {
  if (!hotkeyPaused) return
  hotkeyPaused = false
  registerHotkey(store.get().settings.globalHotkey)
}

async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const current = store.get().settings
  const candidate = settingsSchema.parse({
    ...current,
    ...patch
  })
  const dockChanged = candidate.edge !== current.edge || candidate.displayId !== current.displayId
  // Saved before anything is awaited, so that a second change made meanwhile starts from this one.
  store.update((draft) => {
    draft.settings = candidate
  })
  if (dockChanged) {
    await releaseDock()
    taskbarInset = 0
  }
  if (candidate.startWithWindows !== current.startWithWindows) applyLoginItem(candidate)
  if (candidate.appearance !== current.appearance) nativeTheme.themeSource = candidate.appearance
  updatePageBackgrounds()
  if (candidate.showBatteries && !current.showBatteries) void refreshPeripheralBatteries()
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
      <rect x="1" y="1" width="30" height="30" rx="8" fill="#0e1113"/>
      <path d="M5.5 23.5v-15h4l5 7.1 5-7.1h3.6v15h-4V15l-4.6 6.2L9.8 15v8.5zM26 5.5h2.8v21H26z" fill="#1ed760"/>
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
  { edge: 'bottom', label: 'Painel embaixo, com letra' },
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
      click: () => openPage('settings')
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
  win.on('move', checkBounds)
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

/** Windows besides the bar. They load the same page, which shows the part named in the hash. */
const PAGES = {
  settings: { title: 'Configurações da MUSB', width: 720, height: 560, minWidth: 600 },
  welcome: { title: 'Boas-vindas à MUSB', width: 560, height: 624, minWidth: 480 }
}

function pageBackground(): string {
  return activeTheme(store.get().settings, nativeTheme.shouldUseDarkColors).background
}

function updatePageBackgrounds(): void {
  for (const win of pageWindows.values()) win.setBackgroundColor(pageBackground())
}

/** The bar stays above every window, so the others must never end up under it. */
function fitPageWindows(): void {
  for (const win of pageWindows.values()) {
    const bounds = win.getBounds()
    const next = fitInside(bounds, screen.getDisplayMatching(bounds).workArea)
    if (next.x !== bounds.x || next.y !== bounds.y || next.width !== bounds.width || next.height !== bounds.height) win.setBounds(next)
  }
}

function openPage(page: keyof typeof PAGES): void {
  const open = pageWindows.get(page)
  if (open) {
    if (open.isMinimized()) open.restore()
    open.focus()
    return
  }
  const { workArea } = selectedDisplay()
  const { title, width, minWidth } = PAGES[page]
  const monitors = screen.getAllDisplays().length
  // With more than one monitor, the first screen also lists them.
  const height = PAGES[page].height + (page === 'welcome' && monitors > 1 ? 46 + 53 * (monitors + 1) : 0)
  const win = new BrowserWindow({
    ...fitInside({ x: workArea.x + (workArea.width - width) / 2, y: workArea.y + (workArea.height - height) / 2, width, height }, workArea),
    minWidth,
    minHeight: 360,
    show: false,
    frame: false,
    maximizable: false,
    fullscreenable: false,
    title,
    backgroundColor: pageBackground(),
    webPreferences: { preload: join(__dirname, '../preload/index.js'), nodeIntegration: false, contextIsolation: true, sandbox: true }
  })
  pageWindows.set(page, win)
  win.removeMenu()
  // The page is the same of the bar, and its title would replace the one above.
  win.on('page-title-updated', event => event.preventDefault())
  win.on('closed', () => {
    pageWindows.delete(page)
    if (page === 'settings') resumeHotkey()
    // Closing counts as seen, whichever way it was closed.
    else if (!quitting) void updateSettings({ welcomeDone: true }).catch(error => console.error('Falha ao concluir as boas-vindas:', error))
  })
  win.once('ready-to-show', () => win.show())
  if (process.env.ELECTRON_RENDERER_URL) void win.loadURL(`${process.env.ELECTRON_RENDERER_URL}#${page}`)
  else void win.loadFile(join(__dirname, '../renderer/index.html'), { hash: page })
}

function registerIpc(): void {
  ipcMain.handle('state:get', () => snapshot())
  ipcMain.handle('settings:update', async (_event, raw) => {
    await updateSettings(settingsPatchSchema.parse(raw))
    return snapshot()
  })
  ipcMain.handle('hotkey:pause', (_event, raw) => z.boolean().parse(raw) ? pauseHotkey() : resumeHotkey())
  ipcMain.handle('theme:import', async (event) => {
    const result = await dialog.showOpenDialog(BrowserWindow.fromWebContents(event.sender) ?? mainWindow!, {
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
  ipcMain.handle('sidebar:hide', () => hideSidebar())
  ipcMain.handle('settings:open', () => openPage('settings'))
  ipcMain.handle('lyrics:get', (_event, raw) => lyrics.get(lyricsTrackSchema.parse(raw)))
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
  ipcMain.handle('peripheral-battery:get', () => lastPeripheralBatteries)
  ipcMain.handle('app:quit', () => {
    quitting = true
    app.quit()
  })
}

function scheduleDisplayRefresh(force = false): void {
  if (!force && Date.now() < displayMetricsSuppressedUntil) return
  if (displayChangeTimer) clearTimeout(displayChangeTimer)
  displayChangeTimer = setTimeout(() => {
    displayChangeTimer = null
    rebuildTrayMenu()
    void releaseDock().then(dockWindow).then(publishState)
  }, 350)
}

async function bootstrap(): Promise<void> {
  app.setAppUserModelId('com.musb.sidebar')
  store = new StateStore()
  store.onSaveStatus = notifySaveStatus
  await store.load()
  nativeTheme.themeSource = store.get().settings.appearance
  await syncThemesFromDirectory()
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
      void releaseDock().then(() => mainWindow?.hide())
    } else if (userVisible) {
      mainWindow?.showInactive()
      void dockWindow()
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
  if (userVisible && !fullscreenSuppressed) await dockWindow()
  publishMedia(lastMedia)
  publishAudio(lastAudio)
  publishState()
  screen.on('display-added', () => scheduleDisplayRefresh(true))
  screen.on('display-removed', () => scheduleDisplayRefresh(true))
  screen.on('display-metrics-changed', () => {
    fitPageWindows()
    checkBounds()
    scheduleDisplayRefresh(false)
  })
  nativeTheme.on('updated', updatePageBackgrounds)
  if (!store.get().settings.welcomeDone) openPage('welcome')
  // Last, because reading the levels can take a few seconds.
  peripheralBatteryTimer = setInterval(() => void refreshPeripheralBatteries(), 60_000)
  await refreshPeripheralBatteries()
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
    for (const step of [releaseDock, () => bridge?.stop(), () => store?.close()]) {
      try { await step() } catch (error) { console.error('Falha ao encerrar:', error) }
    }
    app.exit(0)
  })()
})

app.on('window-all-closed', () => {
  // The tray owns the lifecycle on Windows.
})
