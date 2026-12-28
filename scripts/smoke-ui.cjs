// Isolated Electron renderer test: never loads the real main process or user data.
const { app, BrowserWindow } = require('electron')
const { mkdirSync, mkdtempSync, writeFileSync } = require('node:fs')
const { join } = require('node:path')
const { tmpdir } = require('node:os')
const assert = require('node:assert/strict')
const workspace = join(__dirname, '..')
app.setPath('userData', mkdtempSync(join(tmpdir(), 'musb-ui-smoke-')))
app.disableHardwareAcceleration()
app.whenReady().then(async () => {
  const win = new BrowserWindow({ width: 320, height: 720, show: false, frame: false, webPreferences: { preload: join(__dirname, 'smoke-ui-preload.cjs'), contextIsolation: true, nodeIntegration: false, backgroundThrottling: false, offscreen: true } })
  const errors = []
  win.webContents.on('console-message', (_event, details) => { if (details.level === 'error') errors.push(details.message) })
  await win.loadFile(join(workspace, 'out/renderer/index.html'))
  await new Promise(resolve => setTimeout(resolve, 600))
  await win.webContents.executeJavaScript(`document.querySelector('[title="Vídeos da MUSB"]').click()`)
  const inspect = () => win.webContents.executeJavaScript(`(() => {
    const footer = document.querySelector('.app-footer').getBoundingClientRect();
    const main = document.querySelector('main');
    return { footerBottom: footer.bottom, height: innerHeight, overflowX: document.documentElement.scrollWidth > innerWidth, cards: document.querySelectorAll('.card-slot').length, scrolls: [...document.querySelectorAll('*')].filter(el => getComputedStyle(el).overflowY === 'auto' && el.scrollHeight > el.clientHeight + 1).map(el => el.className) };
  })()`)
  const output = join(workspace, '.qa')
  mkdirSync(output, { recursive: true })
  const screenshotName = name => process.env.MUSB_SMOKE_THEME?.includes('pixel16')
    ? name.replace(/^0\.10/, 'reino-16-bits')
    : process.env.MUSB_SMOKE_THEME?.includes('celestialFantasy')
      ? name.replace(/^0\.10/, 'fantasia-celestial')
      : name
  const validate = async (name) => {
    const layout = await inspect()
    assert.equal(layout.cards, 5)
    assert.equal(layout.overflowX, false)
    assert.ok(layout.footerBottom <= layout.height)
    assert.deepEqual(layout.scrolls, ['content-scroll'])
    writeFileSync(join(output, screenshotName(name)), (await win.webContents.capturePage()).toPNG())
    return layout
  }
  const layouts = { compactHeight: await validate('0.10-library-720.png') }
  const quickDisplayPoint = await win.webContents.executeJavaScript(`(() => { const rect = document.querySelectorAll('.quick-display-monitor')[1].getBoundingClientRect(); return { x: Math.round(rect.x + rect.width / 2), y: Math.round(rect.y + rect.height / 2) }; })()`)
  win.webContents.sendInputEvent({ type: 'mouseMove', ...quickDisplayPoint })
  await new Promise(resolve => setTimeout(resolve, 180))
  assert.equal(await win.webContents.executeJavaScript(`getComputedStyle(document.querySelectorAll('.quick-display-edges')[1]).visibility`), 'visible')
  writeFileSync(join(output, '0.14-quick-switch-hover.png'), (await win.webContents.capturePage()).toPNG())
  win.webContents.sendInputEvent({ type: 'mouseMove', x: 300, y: 20 })
  win.setSize(320, 900)
  await new Promise(resolve => setTimeout(resolve, 100))
  layouts.standardHeight = await validate('0.10-library-900.png')
  win.webContents.setZoomFactor(1.25)
  win.setSize(400, 900)
  await new Promise(resolve => setTimeout(resolve, 100))
  layouts.dpi125 = await validate('0.10-library-125pct.png')
  win.webContents.setZoomFactor(1)
  win.setSize(320, 900)
  await new Promise(resolve => setTimeout(resolve, 100))
  await win.webContents.executeJavaScript(`document.querySelector('[aria-label="Abrir configurações"]').click()`)
  await new Promise(resolve => setTimeout(resolve, 100))
  assert.equal(await win.webContents.executeJavaScript(`document.querySelector('[role="dialog"]').getAttribute('aria-label')`), 'Configurações')
  writeFileSync(join(output, '0.14-settings-bar.png'), (await win.webContents.capturePage()).toPNG())
  await win.webContents.executeJavaScript(`[...document.querySelectorAll('[role="tab"]')].find(el => el.textContent === 'Tema').click()`)
  await new Promise(resolve => setTimeout(resolve, 50))
  assert.equal(await win.webContents.executeJavaScript(`document.querySelectorAll('.theme-presets > button').length`), 7)
  await win.webContents.executeJavaScript(`[...document.querySelectorAll('.theme-presets > button')].find(el => el.textContent.includes('macOS Light')).click()`)
  await new Promise(resolve => setTimeout(resolve, 100))
  const lightLayout = await win.webContents.executeJavaScript(`(() => {
    const icon = document.querySelector('.audio-app-icon');
    const image = document.createElement('img');
    image.src = 'data:image/svg+xml,' + encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="23" height="23"><circle cx="11.5" cy="11.5" r="11" fill="#1ed760"/></svg>');
    icon.replaceChildren(image);
    const a = icon.getBoundingClientRect(), b = image.getBoundingClientRect();
    return { dx: Math.abs(a.x + a.width / 2 - b.x - b.width / 2), dy: Math.abs(a.y + a.height / 2 - b.y - b.height / 2), scheme: getComputedStyle(document.documentElement).colorScheme, control: getComputedStyle(document.querySelector('.audio-session-row')).backgroundColor };
  })()`)
  assert.ok(lightLayout.dx < 1 && lightLayout.dy < 1, JSON.stringify(lightLayout))
  assert.equal(lightLayout.scheme, 'light')
  assert.notEqual(lightLayout.control, 'rgba(0, 0, 0, 0)')
  writeFileSync(join(output, 'macos-light-settings.png'), (await win.webContents.capturePage()).toPNG())
  await win.webContents.executeJavaScript(`document.querySelector('[role="dialog"]').style.visibility = 'hidden'`)
  await new Promise(resolve => setTimeout(resolve, 100))
  writeFileSync(join(output, 'macos-light-sidebar.png'), (await win.webContents.capturePage()).toPNG())
  await win.webContents.executeJavaScript(`document.querySelector('[role="dialog"]').style.visibility = ''`)

  await win.webContents.executeJavaScript(`[...document.querySelectorAll('.theme-presets > button')].find(el => el.textContent.includes('Meia-noite')).click()`)
  await new Promise(resolve => setTimeout(resolve, 50))
  assert.equal(await win.webContents.executeJavaScript(`document.querySelector('.sidebar').style.getPropertyValue('--bg')`), '#080d18')
  assert.equal(await win.webContents.executeJavaScript(`getComputedStyle(document.querySelector('.modal')).backgroundColor`), 'rgb(16, 26, 44)')
  const dialogLayout = await win.webContents.executeJavaScript(`(() => { const dialog = document.querySelector('[role="dialog"]'); const modal = dialog.querySelector('.modal'); const rect = modal.getBoundingClientRect(); const style = getComputedStyle(modal); return { width: rect.width, height: rect.height, top: rect.top, display: style.display, visibility: style.visibility, opacity: style.opacity }; })()`)
  assert.ok(dialogLayout.width > 250 && dialogLayout.height > 180 && dialogLayout.top >= 0, JSON.stringify(dialogLayout))
  win.webContents.invalidate()
  await new Promise(resolve => setTimeout(resolve, 100))
  writeFileSync(join(output, '0.10-settings-theme.png'), (await win.webContents.capturePage()).toPNG())
  await win.webContents.executeJavaScript(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  await new Promise(resolve => setTimeout(resolve, 100))
  assert.equal(await win.webContents.executeJavaScript(`document.activeElement.getAttribute('aria-label')`), 'Abrir configurações')
  await win.webContents.executeJavaScript(`document.querySelector('.manage-groups').click()`)
  await new Promise(resolve => setTimeout(resolve, 50))
  assert.equal(await win.webContents.executeJavaScript(`getComputedStyle(document.querySelector('.modal form')).gap`), '12px')
  writeFileSync(join(output, '0.10-group-spacing.png'), (await win.webContents.capturePage()).toPNG())
  await win.webContents.executeJavaScript(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  await win.webContents.executeJavaScript(`document.querySelector('#shortcuts .text-action').click()`)
  await new Promise(resolve => setTimeout(resolve, 50))
  const shortcutForm = await win.webContents.executeJavaScript(`(() => {
    const input = document.querySelector('.modal form input:not([type="checkbox"])').getBoundingClientRect();
    const select = document.querySelector('.modal form select').getBoundingClientRect();
    const toggle = document.querySelector('.modal form .toggle-row');
    const switchRect = toggle.querySelector('i').getBoundingClientRect();
    return { inputHeight: input.height, selectHeight: select.height, toggleDirection: getComputedStyle(toggle).flexDirection, switchWidth: switchRect.width, switchHeight: switchRect.height };
  })()`)
  assert.deepEqual(shortcutForm, { inputHeight: 40, selectHeight: 40, toggleDirection: 'row', switchWidth: 38, switchHeight: 22 })
  writeFileSync(join(output, '0.10-shortcut-form.png'), (await win.webContents.capturePage()).toPNG())
  await win.webContents.executeJavaScript(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`)
  assert.deepEqual(errors, [])
  const editor = new BrowserWindow({ width: 1000, height: 760, show: false, webPreferences: { offscreen: true, contextIsolation: true, nodeIntegration: false } })
  await editor.loadFile(join(workspace, 'theme-editor.html'))
  const editorState = await editor.webContents.executeJavaScript(`(() => { const inputs = document.querySelectorAll('[data-key]'); const accent = document.querySelector('[data-key="accent"]'); accent.value = '#12abef'; accent.dispatchEvent(new Event('input', { bubbles: true })); document.querySelector('#name').value = 'Smoke'; document.querySelector('#save').click(); return { inputs: inputs.length, accent: getComputedStyle(document.documentElement).getPropertyValue('--accent').trim(), library: document.querySelectorAll('#library button').length }; })()`)
  assert.deepEqual(editorState, { inputs: 20, accent: '#12abef', library: 1 })
  writeFileSync(join(output, '0.10-theme-editor.png'), (await editor.webContents.capturePage()).toPNG())
  editor.destroy()
  console.log(JSON.stringify({ ok: true, layouts, dialogLayout, shortcutForm, editorState, screenshots: output }))
  win.destroy(); app.quit()
}).catch(error => { console.error(error); app.exit(1) })
