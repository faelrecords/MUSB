import { vi } from 'vitest'
import type { SidehumApi } from '../shared/types'
const mocks = vi.hoisted(() => ({ expose: vi.fn(), invoke: vi.fn().mockResolvedValue(undefined), on: vi.fn(), removeListener: vi.fn() }))
vi.mock('electron', () => ({ contextBridge: { exposeInMainWorld: mocks.expose }, ipcRenderer: mocks }))

it('expõe somente a API atual e mantém payloads tipados dos novos comandos', async () => {
  await import('./index')
  const api = mocks.expose.mock.calls[0]![1] as SidehumApi
  expect(mocks.expose.mock.calls[0]![0]).toBe('sidehum')
  for (const old of ['openShortcut', 'getMarket', 'addPlaylist', 'openFloatingVideo', 'openBarPopup', 'onNavigate']) expect(api).not.toHaveProperty(old)
  await api.updateSettings({ edge: 'bottom' })
  expect(mocks.invoke).toHaveBeenLastCalledWith('settings:update', { edge: 'bottom' })
  await api.mediaSeek('spotify', 42)
  expect(mocks.invoke).toHaveBeenLastCalledWith('media:seek', { sessionId: 'spotify', positionSeconds: 42 })
  await api.importTheme()
  expect(mocks.invoke).toHaveBeenLastCalledWith('theme:import')
  await api.loadThemeFolder()
  expect(mocks.invoke).toHaveBeenLastCalledWith('theme:load-folder')
  await api.openThemeFolder()
  expect(mocks.invoke).toHaveBeenLastCalledWith('theme:open-folder')
  await api.openSettings()
  expect(mocks.invoke).toHaveBeenLastCalledWith('settings:open')
  await api.pauseHotkey(true)
  expect(mocks.invoke).toHaveBeenLastCalledWith('hotkey:pause', true)
  const callback = vi.fn(), stop = api.onState(callback)
  const handler = mocks.on.mock.lastCall![1]
  handler({}, 'estado')
  expect(callback).toHaveBeenCalledWith('estado')
  stop()
  expect(mocks.removeListener).toHaveBeenCalledWith('state:changed', handler)
})
