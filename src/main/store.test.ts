// @vitest-environment node
import { mkdir, mkdtemp, readFile, writeFile, readdir, rm, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { vi } from 'vitest'
import { createDefaultState } from '../shared/defaults'
import { StateStore } from './store'
vi.mock('electron', () => ({ app: { getPath: () => { throw new Error('Use an isolated test directory') } } }))

describe('migração 0.8 e persistência', () => {
  let directory: string
  beforeEach(async () => { directory = await mkdtemp(join(tmpdir(), 'musb-test-')) })
  afterEach(async () => { await rm(directory, { recursive: true, force: true }) })

  it('arquiva integralmente v2 com Pomodoro ativo antes de migrar e preserva os dados úteis', async () => {
    const id = '00000000-0000-4000-8000-000000000001'
    const legacy = { ...createDefaultState(), version: 2,
      settings: { ...createDefaultState().settings, mode: 'compact', edge: 'right', displayId: 'monitor-2', cardOrder: ['notes', 'calendar', 'pomodoro', 'shortcuts', 'media', 'settings'], collapsedCards: ['notes', 'shortcuts'] },
      pomodoro: { status: 'running', phaseIndex: 2, endsAt: 999999 }, scratchpad: { text: 'Não perder esta nota' }, dayEntries: { '2026-09-01': { notes: 'Registro antigo' } },
      playlists: [{ id, name: 'Aulas', createdAt: 1 }],
      focusLinks: [{ id, name: 'Aula', chromeProfile: null, playlistId: id, url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ', videoId: 'dQw4w9WgXcQ', startAtSeconds: 1521, durationSeconds: 5400 }],
      shortcuts: [{ id, name: 'Chrome', iconDataUrl: null, kind: 'chrome-profile', target: 'Profile 2', chromeProfile: 'Profile 2', displayId: 'monitor-2', reuseExisting: true }]
    }
    const source = JSON.stringify(legacy)
    await writeFile(join(directory, 'state.json'), source)
    const store = new StateStore(directory)
    const result = await store.load()
    expect(result.version).toBe(3)
    expect(result.settings).toMatchObject({ edge: 'right', displayId: 'monitor-2', cardOrder: ['audio', 'market', 'calendar', 'shortcuts', 'media'], collapsedCards: ['shortcuts'], videoVolume: 100, videoRate: 1, videoMuted: false, hiddenAudioApps: [] })
    expect(result.settings).not.toHaveProperty('mode')
    expect(result).not.toHaveProperty('pomodoro')
    expect(result.focusLinks[0]).toMatchObject({ id, startAtSeconds: 1521, durationSeconds: 5400 })
    expect(result.shortcuts[0]).toMatchObject({ groupId: null, chromeProfile: 'Profile 2', displayId: 'monitor-2', reuseExisting: true })
    const archives = (await readdir(directory)).filter(name => name.startsWith('state.pre-v3-'))
    expect(archives).toHaveLength(1)
    expect(await readFile(join(directory, archives[0]!), 'utf8')).toBe(source)
    expect(await new StateStore(directory).load()).toEqual(result)
    expect((await readdir(directory)).filter(name => name.startsWith('state.pre-v3-'))).toHaveLength(1)
  })

  it('persiste preferências e recupera o backup quando o arquivo principal está corrompido', async () => {
    const store = new StateStore(directory)
    await store.load()
    store.update(state => { state.settings.videoVolume = 37; state.settings.videoMuted = true; state.settings.videoRate = 1.5 })
    await store.flush()
    expect((await new StateStore(directory).load()).settings).toMatchObject({ videoVolume: 37, videoMuted: true, videoRate: 1.5 })
    await store.flush()
    await writeFile(store.filePath, '{broken')
    expect((await new StateStore(directory).load()).settings.videoVolume).toBe(37)
  })

  // A folder in place of the temporary file makes every save fail until it is removed.
  const savedVolume = async (store: StateStore) => JSON.parse(await readFile(store.filePath, 'utf8')).settings.videoVolume
  const setVolume = (store: StateStore, volume: number) => store.update(state => { state.settings.videoVolume = volume })

  it('volta a salvar sozinho após uma falha temporária e avisa uma vez', async () => {
    const store = new StateStore(directory, [20])
    const status = vi.fn()
    store.onSaveStatus = status
    await store.load()
    await mkdir(store.filePath + '.tmp')
    setVolume(store, 41)
    await vi.waitFor(() => expect(status).toHaveBeenCalledWith(expect.any(Error)))
    await new Promise(resolve => setTimeout(resolve, 80))
    expect(status).toHaveBeenCalledTimes(1)
    await rmdir(store.filePath + '.tmp')
    await vi.waitFor(async () => expect(await savedVolume(store)).toBe(41))
    await vi.waitFor(() => expect(status).toHaveBeenLastCalledWith(null))
    expect(status).toHaveBeenCalledTimes(2)
  })

  it('uma gravação que falhou não impede as seguintes', async () => {
    const store = new StateStore(directory)
    await store.load()
    await mkdir(store.filePath + '.tmp')
    setVolume(store, 42)
    await expect(store.flush()).rejects.toThrow()
    await rmdir(store.filePath + '.tmp')
    setVolume(store, 43)
    await store.flush()
    expect(await savedVolume(store)).toBe(43)
  })

  it('ao encerrar, insiste enquanto o arquivo está bloqueado', async () => {
    const store = new StateStore(directory)
    await store.load()
    await mkdir(store.filePath + '.tmp')
    setVolume(store, 44)
    const closing = store.close()
    await new Promise(resolve => setTimeout(resolve, 100))
    await rmdir(store.filePath + '.tmp')
    await closing
    expect(await savedVolume(store)).toBe(44)
  })

  it('não substitui arquivos ilegíveis por dados vazios ao encerrar', async () => {
    await writeFile(join(directory, 'state.json'), '{principal quebrado')
    await writeFile(join(directory, 'state.backup.json'), '{backup quebrado')
    const store = new StateStore(directory)
    await expect(store.load()).rejects.toThrow('Os dados locais não puderam ser validados')
    await store.close()
    expect(await readFile(store.filePath, 'utf8')).toBe('{principal quebrado')
    expect(await readFile(store.backupPath, 'utf8')).toBe('{backup quebrado')
  })

  it('migra categorias da versão 1 para playlists nomeadas', async () => {
    await writeFile(join(directory, 'state.json'), JSON.stringify({ version: 1, settings: {}, shortcuts: [], focusLinks: [{ id: '00000000-0000-4000-8000-000000000001', name: 'Estudo', chromeProfile: null, category: 'study', url: 'https://youtube.com/watch?v=dQw4w9WgXcQ' }] }))
    const result = await new StateStore(directory).load()
    expect(result.playlists[0]?.name).toBe('Estudo')
    expect(result.focusLinks[0]?.playlistId).toBe(result.playlists[0]?.id)
  })
})
