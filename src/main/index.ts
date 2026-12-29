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
  type Display,
  type Rectangle
} from 'electron'
import { join } from 'node:path'
import { readFile, stat } from 'node:fs/promises'
import { z } from 'zod'
import { barSize, isHorizontal } from '../shared/defaults'
import { activeLanguage, languageOfWindows, texts, type Texts } from '../shared/i18n'
import { showsLyrics } from '../shared/lyrics'
import { isSpotify } from '../shared/media'
import { activeTheme, THEME_TOO_BIG } from '../shared/themes'
import { lyricsTrackSchema, settingsPatchSchema, settingsSchema, themeDefinitionSchema } from '../shared/schemas'
import type {
  AppSnapshot,
  AudioSnapshot,
  LyricsResult,
  MediaCommand,
  MediaSnapshot,
  PeripheralBatterySnapshot,
  Settings
} from '../shared/types'
import { BarDrag, windowSize } from './barDrag'
import { NativeBridge, type FullscreenPayload } from './nativeBridge'
import { chooseDisplay, fitInside, inDeskOrder, sameBounds } from './windowBounds'
import { StateStore, UnreadableDataError } from './store'
import { announce, givesPlaceTo, takePlace, withdraw } from './instance'
import { LyricsService } from './lyrics'
import { MediaClock } from './mediaClock'
import { PeripheralBatteryReader } from './peripheralBattery'
import { DOWNLOAD_PAGE, UpdateWatcher } from './updates'

const APPBAR_CALLBACK = 0x8001
const barDragSchema = z.object({ step: z.enum(['size', 'place', 'move', 'nudge', 'drop', 'cancel']), by: z.number().int().min(-50).max(50).optional() }).strict()
const mediaCommandSchema = z.enum(['previous', 'toggle', 'next', 'shuffle', 'repeat'])

let mainWindow: BrowserWindow | null = null
const pageWindows = new Map<keyof typeof PAGES, BrowserWindow>()
let shadow: BrowserWindow | null = null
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
const updates = new UpdateWatcher(app.getVersion(), () => {
  publishState()
  rebuildTrayMenu()
})
let peripheralBatteryTimer: NodeJS.Timeout | null = null
let displayChangeTimer: NodeJS.Timeout | null = null
let displayMetricsSuppressedUntil = 0
let dockQueue: Promise<void> = Promise.resolve()
let taskbarInset = 0

function systemLanguage() { return languageOfWindows(app.getPreferredSystemLanguages()[0]) }

/** Texts in the language of the interface. */
function t(): Texts { return texts[activeLanguage(store.get().settings.language, systemLanguage())] }

function markOwnWorkAreaChange(durationMs = 1_500): void {
  displayMetricsSuppressedUntil = Date.now() + durationMs
}

function selectedDisplay(): Display {
  return chooseDisplay(screen.getAllDisplays(), screen.getPrimaryDisplay(), store.get().settings.displayId)
}

/** `inset` is the space already taken on that edge by the Windows taskbar. */
function fallbackBounds(display = selectedDisplay(), inset = 0) {
  const { edge } = store.get().settings
  const size = windowSize(store.get().settings, barDrag.stretched)
  if (isHorizontal(edge)) return {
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
          widthDip: barSize(store.get().settings),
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
    const next = fallbackBounds(selectedDisplay(), taskbarInset)
    if (!sameBounds(mainWindow.getBounds(), next)) mainWindow.setBounds(next, false)
  })
}

const barDrag = new BarDrag({
  settings: () => store.get().settings,
  bar: () => ({ screen: selectedDisplay(), bounds: mainWindow!.getBounds() }),
  cursor: () => screen.getCursorScreenPoint(),
  screenAt: point => screen.getDisplayNearestPoint(point),
  fit: checkBounds,
  shadow: showShadow,
  tell: drag => { if (mainWindow && !mainWindow.isDestroyed()) mainWindow.webContents.send('bar:drag', drag) },
  save: updateSettings
})

/** Shows where the bar will be when it is dropped. It is a window without a page, only with the colour of the theme. */
function showShadow(bounds: Rectangle | null): void {
  if (!bounds) {
    shadow?.destroy()
    shadow = null
    return
  }
  if (shadow && sameBounds(shadow.getBounds(), bounds)) return
  shadow ??= new BrowserWindow({
    ...bounds,
    show: false,
    frame: false,
    backgroundColor: activeTheme(store.get().settings, nativeTheme.shouldUseDarkColors).accent,
    opacity: 0.4,
    hasShadow: false,
    alwaysOnTop: true,
    skipTaskbar: true,
    focusable: false,
    movable: false,
    resizable: false
  })
  shadow.setIgnoreMouseEvents(true)
  // In a monitor with another scale, Windows only accepts the size once the window is there.
  shadow.setBounds(bounds)
  shadow.setBounds(bounds)
  if (!shadow.isVisible()) shadow.showInactive()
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
  barDrag.cancel()
  userVisible = false
  await releaseDock()
  mainWindow?.hide()
}

function snapshot(): AppSnapshot {
  return {
    ...store.get(),
    appVersion: app.getVersion(),
    displays: inDeskOrder(screen.getAllDisplays()).map((display, index) => ({
      id: String(display.id),
      number: index + 1,
      label: `Monitor ${index + 1}`,
      primary: display.id === screen.getPrimaryDisplay().id,
      // The size is given after the Windows scale, and people know their screen by the real one.
      width: Math.round(display.size.width * display.scaleFactor),
      height: Math.round(display.size.height * display.scaleFactor)
    })),
    nativeAvailable: bridge.available,
    hotkeyRegistered,
    newVersion: updates.newVersion,
    systemLanguage: systemLanguage(),
    region: app.getSystemLocale()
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
  if (attempt === 3) tray?.displayBalloon({ iconType: 'warning', title: 'Sidehum', content: t().notices.helperStopped })
}

async function handleBridgeRestored(): Promise<void> {
  console.log('[native] auxiliar reiniciado.')
  await dockWindow()
  publishState()
  await refreshPeripheralBatteries()
}

function notifySaveStatus(error: Error | null): void {
  if (error) console.error('Falha ao salvar os dados:', error)
  const { notices } = t()
  tray?.displayBalloon(error
    ? { iconType: 'warning', title: notices.notSaving, content: notices.notSavingNote }
    : { iconType: 'info', title: 'Sidehum', content: notices.savedAgain })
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
  // Windows keeps one entry per app id, so a development run would change the one of the installed Sidehum.
  if (!app.isPackaged) return
  // The entry of MUSB, the previous name, would open a second bar.
  app.setLoginItemSettings({ openAtLogin: false, name: 'com.musb.sidebar' })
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

/** Like the lyrics, it waits until the first screen, which tells about it, is closed. */
function applyUpdateChecks({ checkUpdates, welcomeDone }: Settings): void {
  if (checkUpdates && welcomeDone) updates.start()
  else updates.stop()
}

async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const current = store.get().settings
  const candidate = settingsSchema.parse({
    ...current,
    ...patch
  })
  const dockChanged = candidate.edge !== current.edge || candidate.displayId !== current.displayId
  const resized = !dockChanged && barSize(candidate) !== barSize(current)
  // Changed somewhere else while the bar is dragged, such as in the settings window.
  if (dockChanged || resized || candidate.barLocked) barDrag.cancel()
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
  for (const [page, win] of pageWindows) win.setTitle(t()[page].title)
  applyUpdateChecks(candidate)
  if (candidate.showBatteries && !current.showBatteries) void refreshPeripheralBatteries()
  if (candidate.globalHotkey !== current.globalHotkey) registerHotkey(candidate.globalHotkey)
  // The page first, so that the bar is already drawn with the new size when the window gets it.
  if (resized) publishState()
  if (dockChanged || resized) await dockWindow()
  publishState()
  rebuildTrayMenu()
}

function createTrayIcon() {
  const iconPath = app.isPackaged
    ? join(process.resourcesPath, 'tray-16.png')
    : join(app.getAppPath(), 'build', 'tray-16.png')
  return nativeImage.createFromPath(iconPath)
}

const DOCK_EDGES: Array<Settings['edge']> = ['top', 'bottom', 'left', 'right']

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
  const { common, position, settings, tray: menu } = t()
  const { edge: current } = store.get().settings
  const displays = snapshot().displays
  const displayId = String(selectedDisplay().id)
  tray.setContextMenu(Menu.buildFromTemplate([
    ...(updates.newVersion ? [{ label: menu.download(updates.newVersion), click: () => void shell.openExternal(DOWNLOAD_PAGE) }, { type: 'separator' as const }] : []),
    {
      label: mainWindow?.isVisible() ? common.hide : menu.show,
      click: () => (mainWindow?.isVisible() ? void hideSidebar() : void showSidebar())
    },
    {
      label: common.openSettings,
      click: () => openPage('settings')
    },
    { type: 'separator' },
    ...DOCK_EDGES.map((edge) => ({ label: menu.edges[edge], type: 'radio' as const, checked: edge === current, click: () => void changeDock({ edge }) })),
    { type: 'separator' },
    ...(displays.length > 1 ? [{
      label: position.monitor,
      submenu: displays.map((display) => ({ label: `${display.label} — ${display.width} × ${display.height}`, type: 'radio' as const, checked: display.id === displayId, click: () => void changeDock({ displayId: display.id }) }))
    }, { type: 'separator' as const }] : []),
    {
      label: settings.quitButton,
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
      sandbox: true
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
    barDrag.cancel()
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

/** Windows besides the bar. They load the same page, which shows the part named in the hash. Their titles are with the other texts. */
const PAGES = {
  settings: { width: 720, height: 560, minWidth: 600 },
  welcome: { width: 560, height: 740, minWidth: 480 }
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
    if (!sameBounds(bounds, next)) win.setBounds(next)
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
  const { width, minWidth } = PAGES[page]
  // With more than one monitor, the first screen also lists them.
  const height = PAGES[page].height + (page === 'welcome' && screen.getAllDisplays().length > 1 ? 235 : 0)
  const win = new BrowserWindow({
    ...fitInside({ x: workArea.x + (workArea.width - width) / 2, y: workArea.y + (workArea.height - height) / 2, width, height }, workArea),
    minWidth,
    minHeight: 360,
    show: false,
    frame: false,
    maximizable: false,
    fullscreenable: false,
    title: t()[page].title,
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
      // Where the browser leaves the file made in the editor.
      defaultPath: app.getPath('downloads'),
      filters: [{ name: t().look.fileType, extensions: ['json', 'sidehum-theme', 'musb-theme'] }]
    })
    if (result.canceled || !result.filePaths[0]) return null
    if ((await stat(result.filePaths[0])).size > 64 * 1024) throw new Error(THEME_TOO_BIG)
    const theme = themeDefinitionSchema.parse(JSON.parse(await readFile(result.filePaths[0], 'utf8')))
    const library = store.get().settings.themeLibrary.filter((item) => item.name.toLocaleLowerCase('pt-BR') !== theme.name.toLocaleLowerCase('pt-BR'))
    library.push(theme)
    await updateSettings({ themePreset: 'custom', customTheme: theme, themeLibrary: library })
    return snapshot()
  })
  ipcMain.handle('theme:open-editor', async () => {
    const editorPath = app.isPackaged ? join(process.resourcesPath, 'theme-editor.html') : join(app.getAppPath(), 'theme-editor.html')
    const error = await shell.openPath(editorPath)
    return error ? { ok: false, error } : { ok: true }
  })
  ipcMain.handle('sidebar:hide', () => hideSidebar())
  ipcMain.handle('bar:drag', (_event, raw) => {
    const { step, by } = barDragSchema.parse(raw)
    return barDrag.step(step, by)
  })
  ipcMain.handle('settings:open', () => openPage('settings'))
  // The page already asks only while the lyrics are on the screen. What leaves the computer is decided here.
  ipcMain.handle('lyrics:get', (_event, raw): Promise<LyricsResult> | LyricsResult => showsLyrics(store.get().settings) ? lyrics.get(lyricsTrackSchema.parse(raw)) : { status: 'error', lines: [] })
  ipcMain.handle('update:open', () => shell.openExternal(DOWNLOAD_PAGE))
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
  barDrag.cancel()
  if (displayChangeTimer) clearTimeout(displayChangeTimer)
  displayChangeTimer = setTimeout(() => {
    displayChangeTimer = null
    rebuildTrayMenu()
    void releaseDock().then(dockWindow).then(publishState)
  }, 350)
}

async function bootstrap(): Promise<void> {
  app.setAppUserModelId('com.sidehum.app')
  store = new StateStore()
  store.onSaveStatus = notifySaveStatus
  await store.load()
  nativeTheme.themeSource = store.get().settings.appearance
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
      barDrag.cancel()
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
  tray.setToolTip('Sidehum')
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
  applyUpdateChecks(store.get().settings)
  // Last, because reading the levels can take a few seconds.
  peripheralBatteryTimer = setInterval(() => void refreshPeripheralBatteries(), 60_000)
  await refreshPeripheralBatteries()
}

const askForPlace = () => app.requestSingleInstanceLock({ version: app.getVersion() })

/** The only Sidehum open, from here on. */
function begin(): void {
  announce(app.getPath('userData'), app.getVersion())
  app.on('second-instance', (_event, _args, _directory, data) => {
    if (quitting) return
    if (!givesPlaceTo(data, app.getVersion())) return void showSidebar()
    quitting = true
    app.quit()
  })
  app.whenReady().then(bootstrap).catch((error) => {
    // The settings may not have been read, so the language is the one of Windows.
    const { notices } = texts[systemLanguage()]
    dialog.showErrorBox(notices.cannotStart, error instanceof UnreadableDataError ? notices.unreadableData : error instanceof Error ? error.stack || error.message : String(error))
    app.quit()
  })
}

/** The language is the one of Windows, because the settings belong to the Sidehum that is open. */
async function askToCloseOlder(): Promise<boolean> {
  const { notices } = texts[systemLanguage()]
  const { response } = await dialog.showMessageBox({
    type: 'info', title: 'Sidehum', message: notices.olderOpen(app.getVersion()), detail: notices.olderOpenNote,
    buttons: [notices.tryAgain, notices.cancel], defaultId: 0, cancelId: 1, noLink: true
  })
  return response === 0
}

if (askForPlace()) begin()
else void app.whenReady()
  .then(() => takePlace({ version: app.getVersion(), directory: app.getPath('userData'), lock: askForPlace, ask: askToCloseOlder }))
  // Nothing was opened here, so there is nothing to put away.
  .then(taken => taken ? begin() : app.exit(0), error => { console.error('Falha ao esperar a outra Sidehum:', error); app.exit(1) })

app.on('before-quit', (event) => {
  if ((app as typeof app & { __cleanupStarted?: boolean }).__cleanupStarted) return
  ;(app as typeof app & { __cleanupStarted?: boolean }).__cleanupStarted = true
  quitting = true
  event.preventDefault()
  showShadow(null)
  globalShortcut.unregisterAll()
  if (peripheralBatteryTimer) clearInterval(peripheralBatteryTimer)
  updates.stop()
  void (async () => {
    // Each step runs even if an earlier one fails, so the data is always saved.
    for (const step of [releaseDock, () => bridge?.stop(), () => store?.insist(), () => withdraw(app.getPath('userData'))]) {
      try { await step() } catch (error) { console.error('Falha ao encerrar:', error) }
    }
    app.exit(0)
  })()
})

app.on('window-all-closed', () => {
  // The tray owns the lifecycle on Windows.
})
