// Isolated horizontal renderer smoke: no AppBar registration or real user data.
const { app, BrowserWindow } = require('electron')
const { mkdirSync, mkdtempSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const assert = require('node:assert/strict')

process.env.MUSB_SMOKE_EDGE = 'top'
const workspace = join(__dirname, '..')
const output = join(workspace, '.qa')
app.setPath('userData', mkdtempSync(join(tmpdir(), 'musb-horizontal-smoke-')))
app.disableHardwareAcceleration()

async function create(width, height, hash = '') {
  const win = new BrowserWindow({ width, height, show: false, frame: false, webPreferences: { preload: join(__dirname, 'smoke-ui-preload.cjs'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, offscreen: true } })
  await win.loadFile(join(workspace, 'out/renderer/index.html'), hash ? { hash } : undefined)
  await new Promise(resolve => setTimeout(resolve, 350))
  return win
}

app.whenReady().then(async () => {
  mkdirSync(output, { recursive: true })
  const bar = await create(1200, 56)
  const barState = await bar.webContents.executeJavaScript(`(() => { const center = document.querySelector('.bar-center').getBoundingClientRect(); return { edge: document.querySelector('.horizontal-bar')?.className, overflow: document.documentElement.scrollWidth > innerWidth, height: document.querySelector('.horizontal-surface')?.getBoundingClientRect().height, icons: document.querySelectorAll('.bar-actions button').length, monitors: document.querySelectorAll('.horizontal-display-switch .quick-display-monitor').length, order: [...document.querySelector('.bar-center').children].map(child => child.className), noMixer: !document.querySelector('[aria-label="Abrir mixer de volume"], [aria-label="Abrir volume"]'), centered: Math.abs((center.left + center.right) / 2 - innerWidth / 2) < 3, dateButton: document.querySelector('.bar-date')?.tagName }; })()`)
  assert.equal(barState.overflow, false)
  assert.equal(barState.icons, 4)
  assert.equal(barState.monitors, 2)
  assert.deepEqual(barState.order, ['bar-track', 'bar-timeline', 'bar-media-controls', 'bar-actions', 'quick-display-switch horizontal-display-switch', 'peripheral-batteries compact'])
  assert.equal(barState.noMixer, true)
  assert.equal(barState.centered, true)
  assert.equal(barState.dateButton, 'BUTTON')
  await bar.webContents.executeJavaScript(`document.querySelector('[aria-label="Mover para o monitor 2"]').click()`)
  await new Promise(resolve => setTimeout(resolve, 80))
  assert.equal(await bar.webContents.executeJavaScript(`document.querySelector('[aria-label="Mover para o monitor 2"]').classList.contains('selected')`), true)
  writeFileSync(join(output, '0.12-horizontal-top.png'), (await bar.webContents.capturePage()).toPNG())

  const narrow = await create(800, 56)
  assert.equal(await narrow.webContents.executeJavaScript(`document.documentElement.scrollWidth > innerWidth`), false)
  writeFileSync(join(output, '0.12-horizontal-800.png'), (await narrow.webContents.capturePage()).toPNG())

  process.env.MUSB_SMOKE_EDGE = 'bottom'
  const bottom = await create(1200, 56)
  assert.equal(await bottom.webContents.executeJavaScript(`document.querySelector('.horizontal-bar')?.classList.contains('edge-bottom')`), true)
  writeFileSync(join(output, '0.12-horizontal-bottom.png'), (await bottom.webContents.capturePage()).toPNG())
  process.env.MUSB_SMOKE_EDGE = 'top'

  const playlists = await create(340, 540, 'popup=playlists')
  assert.equal(await playlists.webContents.executeJavaScript(`document.querySelectorAll('.focus-link-row').length`), 3)
  writeFileSync(join(output, '0.12-playlists-popup.png'), (await playlists.webContents.capturePage()).toPNG())

  const market = await create(340, 540, 'popup=market')
  assert.equal(await market.webContents.executeJavaScript(`Boolean(document.querySelector('.market-balance'))`), true)
  writeFileSync(join(output, '0.12-market-popup.png'), (await market.webContents.capturePage()).toPNG())

  const marketAdd = await create(340, 540, 'popup=market-add')
  assert.equal(await marketAdd.webContents.executeJavaScript(`document.querySelector('[role="dialog"]')?.getAttribute('aria-label')`), 'Nova venda')
  writeFileSync(join(output, '0.12-market-add.png'), (await marketAdd.webContents.capturePage()).toPNG())

  const volume = await create(340, 220, 'popup=volume')
  assert.equal(await volume.webContents.executeJavaScript(`document.querySelectorAll('.quick-volume input[type="range"]').length`), 1)
  writeFileSync(join(output, '0.12-volume-popup.png'), (await volume.webContents.capturePage()).toPNG())

  const floating = await create(480, 500, 'floating=00000000-0000-4000-8000-000000000010')
  assert.equal(await floating.webContents.executeJavaScript(`Boolean(document.querySelector('.floating-drag') && document.querySelector('.youtube-player-pane'))`), true)
  writeFileSync(join(output, '0.12-floating-player.png'), (await floating.webContents.capturePage()).toPNG())

  console.log(JSON.stringify({ ok: true, barState, screenshots: output }))
  floating.destroy(); volume.destroy(); marketAdd.destroy(); market.destroy(); playlists.destroy(); bottom.destroy(); narrow.destroy(); bar.destroy(); app.quit()
}).catch(error => { console.error(error); app.exit(1) })
