import { vi } from 'vitest'
import type { MusbApi } from '../shared/types'
const mocks = vi.hoisted(() => ({ expose: vi.fn(), invoke: vi.fn().mockResolvedValue(undefined), on: vi.fn(), removeListener: vi.fn() }))
vi.mock('electron', () => ({ contextBridge: { exposeInMainWorld: mocks.expose }, ipcRenderer: mocks }))

it('expõe somente a API atual e mantém payloads tipados dos novos comandos', async () => {
  await import('./index')
  const api = mocks.expose.mock.calls[0]![1] as MusbApi
  expect(mocks.expose.mock.calls[0]![0]).toBe('musb')
  for (const old of ['setSidebarMode', 'pomodoroAction', 'updateScratchpad', 'saveDayEntry', 'onPomodoroCompleted', 'toggleMediaFavorite']) expect(api).not.toHaveProperty(old)
  await api.saveShortcutGroup(null, 'Trabalho')
  expect(mocks.invoke).toHaveBeenLastCalledWith('shortcut-group:save', { id: null, name: 'Trabalho' })
  await api.updateFocusLink('video', { name: 'Título', playlistId: 'playlist' })
  expect(mocks.invoke).toHaveBeenLastCalledWith('focus-link:update', { id: 'video', patch: { name: 'Título', playlistId: 'playlist' } })
  await api.restoreFocusLink('video')
  expect(mocks.invoke).toHaveBeenLastCalledWith('focus-link:restore', 'video')
  await api.updateSettings({ videoVolume: 45, videoMuted: true, videoRate: 1.5 })
  expect(mocks.invoke).toHaveBeenLastCalledWith('settings:update', { videoVolume: 45, videoMuted: true, videoRate: 1.5 })
  await api.updateFocusLinkProgress('video', 125, 3600)
  expect(mocks.invoke).toHaveBeenLastCalledWith('focus-link:progress', { id: 'video', positionSeconds: 125, durationSeconds: 3600 })
  await api.importTheme()
  expect(mocks.invoke).toHaveBeenLastCalledWith('theme:import')
  await api.loadThemeFolder()
  expect(mocks.invoke).toHaveBeenLastCalledWith('theme:load-folder')
  await api.openThemeFolder()
  expect(mocks.invoke).toHaveBeenLastCalledWith('theme:open-folder')
  const callback = vi.fn(), stop = api.onNavigate(callback)
  const handler = mocks.on.mock.lastCall![1]
  handler({}, 'settings')
  expect(callback).toHaveBeenCalledWith('settings')
  stop()
  expect(mocks.removeListener).toHaveBeenCalledWith('sidebar:navigate', handler)
})
