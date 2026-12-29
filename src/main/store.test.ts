// @vitest-environment node
import { mkdir, mkdtemp, readFile, writeFile, readdir, rm, rmdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { vi } from 'vitest'
import { createDefaultState } from '../shared/defaults'
import { builtInPalettes } from '../shared/themes'
import { StateStore, UnreadableDataError } from './store'
vi.mock('electron', () => ({ app: { getPath: () => { throw new Error('Use an isolated test directory') } } }))

describe('dados salvos', () => {
  let root: string
  let directory: string
  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'sidehum-test-'))
    directory = join(root, 'sidehum')
    await mkdir(directory)
  })
  afterEach(async () => { await rm(root, { recursive: true, force: true }) })

  it.each([2, 3])('versão %i: guarda uma cópia completa do arquivo antigo antes de tirar atalhos e playlists', async version => {
    const id = '00000000-0000-4000-8000-000000000001'
    const legacy = { ...createDefaultState(), version,
      settings: { ...createDefaultState().settings, mode: 'compact', edge: 'right', displayId: 'monitor-2', cardOrder: ['notes', 'calendar', 'pomodoro', 'shortcuts', 'media', 'settings'], collapsedCards: ['notes', 'shortcuts', 'calendar', 'media'] },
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
    expect(result.settings).toMatchObject({ edge: 'right', displayId: 'monitor-2', collapsedCards: ['media'], hiddenAudioApps: [] })
    for (const removed of ['mode', 'cardOrder']) expect(result.settings).not.toHaveProperty(removed)
    expect(result).not.toHaveProperty('pomodoro')
    expect(Object.keys(result)).toEqual(['version', 'settings'])
    expect(JSON.parse(await readFile(join(directory, 'state.json'), 'utf8'))).toEqual(result)
    const archives = (await readdir(directory)).filter(name => name.startsWith('state.antigo-'))
    expect(archives).toHaveLength(1)
    expect(await readFile(join(directory, archives[0]!), 'utf8')).toBe(source)
    expect(await new StateStore(directory).load()).toEqual(result)
    expect((await readdir(directory)).filter(name => name.startsWith('state.antigo-'))).toHaveLength(1)
  })

  describe('configurações guardadas com o nome anterior do app', () => {
    const colors = { ...builtInPalettes.dark, accent: '#7aa2ff' }
    const theme = { schema: 'musb-theme/v1', name: 'Noite azul', colors }
    const { welcomeDone: _, ...settings } = { ...createDefaultState().settings, edge: 'top', globalHotkey: 'Ctrl+Alt+M', themePreset: 'custom', customTheme: theme, themeLibrary: [theme] }
    const source = JSON.stringify({ version: 3, settings, shortcuts: [] })
    const previous = (name: string) => join(root, 'musb', name)
    beforeEach(async () => { await mkdir(join(root, 'musb')) })

    it('vêm na primeira vez, com os temas, e a pasta antiga fica como estava', async () => {
      await writeFile(previous('state.json'), source)
      await writeFile(previous('state.backup.json'), source)
      await writeFile(previous('outro-programa.txt'), 'não é da barra')
      const store = new StateStore(directory)
      const kept = { ...theme, schema: 'sidehum-theme/v1' }
      expect((await store.load()).settings).toMatchObject({ edge: 'top', globalHotkey: 'Ctrl+Alt+M', welcomeDone: true, themePreset: 'custom', customTheme: kept, themeLibrary: [kept] })
      expect((await readdir(directory)).sort()).toEqual(['state.backup.json', 'state.json'])
      store.update(state => { state.settings.edge = 'left' })
      await store.flush()
      expect((await new StateStore(directory).load()).settings.edge).toBe('left')
      expect((await readdir(join(root, 'musb'))).sort()).toEqual(['outro-programa.txt', 'state.backup.json', 'state.json'])
      for (const name of ['state.json', 'state.backup.json']) expect(await readFile(previous(name), 'utf8')).toBe(source)
    })

    it('vêm da cópia de segurança quando só ela existe', async () => {
      await writeFile(previous('state.backup.json'), source)
      expect((await new StateStore(directory).load()).settings.edge).toBe('top')
    })

    it('se a cópia falhar, o app para em vez de começar do zero, e a vez seguinte dá certo', async () => {
      await mkdir(previous('state.json'))
      await expect(new StateStore(directory).load()).rejects.toThrow()
      expect(await readdir(directory)).toEqual([])
      await rmdir(previous('state.json'))
      await writeFile(previous('state.json'), source)
      expect((await new StateStore(directory).load()).settings.edge).toBe('top')
    })
  })

  it('mostra as boas-vindas só em instalação nova, até serem fechadas', async () => {
    const store = new StateStore(directory)
    expect((await store.load()).settings.welcomeDone).toBe(false)
    // Turned off before the first screen was closed.
    expect((await new StateStore(directory).load()).settings.welcomeDone).toBe(false)
    store.update(state => { state.settings.welcomeDone = true })
    await store.flush()
    expect((await new StateStore(directory).load()).settings.welcomeDone).toBe(true)
  })

  it.each([1, 2, 3])('não mostra as boas-vindas a quem já tinha um arquivo da versão %i', async version => {
    const { welcomeDone: _, ...settings } = createDefaultState().settings
    await writeFile(join(directory, 'state.json'), JSON.stringify({ version, settings, shortcuts: [] }))
    expect((await new StateStore(directory).load()).settings.welcomeDone).toBe(true)
  })

  it('persiste preferências e recupera o backup quando o arquivo principal está corrompido', async () => {
    const store = new StateStore(directory)
    await store.load()
    store.update(state => { state.settings.globalHotkey = 'Ctrl+Alt+M'; state.settings.edge = 'top' })
    await store.flush()
    expect((await new StateStore(directory).load()).settings).toMatchObject({ globalHotkey: 'Ctrl+Alt+M', edge: 'top' })
    await store.flush()
    await writeFile(store.filePath, '{broken')
    expect((await new StateStore(directory).load()).settings.globalHotkey).toBe('Ctrl+Alt+M')
  })

  // A folder in place of the temporary file makes every save fail until it is removed.
  const savedHotkey = async (store: StateStore) => JSON.parse(await readFile(store.filePath, 'utf8')).settings.globalHotkey
  const setHotkey = (store: StateStore, hotkey: string) => store.update(state => { state.settings.globalHotkey = hotkey })

  it('volta a salvar sozinho após uma falha temporária e avisa uma vez', async () => {
    const store = new StateStore(directory, [20])
    const status = vi.fn()
    store.onSaveStatus = status
    await store.load()
    await mkdir(store.filePath + '.tmp')
    setHotkey(store, 'F41')
    await vi.waitFor(() => expect(status).toHaveBeenCalledWith(expect.any(Error)))
    await new Promise(resolve => setTimeout(resolve, 80))
    expect(status).toHaveBeenCalledTimes(1)
    await rmdir(store.filePath + '.tmp')
    await vi.waitFor(async () => expect(await savedHotkey(store)).toBe('F41'))
    await vi.waitFor(() => expect(status).toHaveBeenLastCalledWith(null))
    expect(status).toHaveBeenCalledTimes(2)
  })

  it('uma gravação que falhou não impede as seguintes', async () => {
    const store = new StateStore(directory)
    await store.load()
    await mkdir(store.filePath + '.tmp')
    setHotkey(store, 'F42')
    await expect(store.flush()).rejects.toThrow()
    await rmdir(store.filePath + '.tmp')
    setHotkey(store, 'F43')
    await store.flush()
    expect(await savedHotkey(store)).toBe('F43')
  })

  it('ao encerrar, insiste enquanto o arquivo está bloqueado', async () => {
    const store = new StateStore(directory)
    await store.load()
    await mkdir(store.filePath + '.tmp')
    setHotkey(store, 'F44')
    const closing = store.insist()
    await new Promise(resolve => setTimeout(resolve, 100))
    await rmdir(store.filePath + '.tmp')
    await closing
    expect(await savedHotkey(store)).toBe('F44')
  })

  it('na primeira abertura, também insiste enquanto o arquivo está bloqueado', async () => {
    const store = new StateStore(directory)
    await mkdir(store.filePath + '.tmp')
    const opening = store.load()
    await new Promise(resolve => setTimeout(resolve, 100))
    await rmdir(store.filePath + '.tmp')
    expect(await opening).toEqual(createDefaultState())
    expect(await savedHotkey(store)).toBe(null)
  })

  it('não substitui arquivos ilegíveis por dados vazios ao encerrar', async () => {
    await writeFile(join(directory, 'state.json'), '{principal quebrado')
    await writeFile(join(directory, 'state.backup.json'), '{backup quebrado')
    const store = new StateStore(directory)
    await expect(store.load()).rejects.toThrow(UnreadableDataError)
    await store.insist()
    expect(await readFile(store.filePath, 'utf8')).toBe('{principal quebrado')
    expect(await readFile(store.backupPath, 'utf8')).toBe('{backup quebrado')
  })

  it('abre um arquivo da versão 1 sem preferências', async () => {
    await writeFile(join(directory, 'state.json'), JSON.stringify({ version: 1, settings: {}, shortcuts: [], focusLinks: [] }))
    const initial = createDefaultState()
    expect(await new StateStore(directory).load()).toEqual({ ...initial, settings: { ...initial.settings, welcomeDone: true, sidebarLyrics: false } })
  })
})
