import { createDefaultState } from './defaults'
import { hasDiscontinuedData, migrateState } from './migrate'
import { persistedStateSchema, settingsPatchSchema, themeDefinitionSchema } from './schemas'
import { activeTheme, builtInThemes } from './themes'

describe('schemas persistidos', () => {
  it('aceita o estado inicial', () => {
    expect(persistedStateSchema.parse(createDefaultState()).version).toBe(3)
  })

  it('recusa preferências inválidas e recursos removidos', () => {
    expect(settingsPatchSchema.safeParse({ edge: 'bottom' }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ edge: 'centro' }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ videoVolume: 50 }).success).toBe(false)
    expect(settingsPatchSchema.parse({ panelView: 'scenes' })).toEqual({ panelView: 'scenes' })
    expect(settingsPatchSchema.safeParse({ panelView: 'capa' }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ cardOrder: ['media', 'market', 'calendar'] }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ cardOrder: ['media', 'media', 'calendar'] }).success).toBe(false)
  })

  it('mostra a letra em arquivos salvos antes de existir a escolha', () => {
    const { panelView: _, ...settings } = createDefaultState().settings
    expect(persistedStateSchema.parse(migrateState({ version: 3, settings })).settings.panelView).toBe('lyrics')
  })

  it('abre um arquivo da 0.15 mantendo as preferências e a ordem dos cards que ficaram', () => {
    const settings = { ...createDefaultState().settings, edge: 'top', displayId: 'monitor-2', startWithWindows: true, cardOrder: ['shortcuts', 'audio', 'calendar', 'market', 'media'], collapsedCards: ['shortcuts', 'market', 'calendar'], videoVolume: 80, selectedPlaylistId: null }
    const saved = { version: 3, settings, shortcutGroups: [], shortcuts: [{ name: 'Pasta' }], playlists: [], focusLinks: [] }
    const migrated = persistedStateSchema.parse(migrateState(saved))
    expect(Object.keys(migrated)).toEqual(['version', 'settings'])
    expect(migrated.settings).toMatchObject({ edge: 'top', displayId: 'monitor-2', startWithWindows: true, cardOrder: ['audio', 'calendar', 'media'], collapsedCards: ['calendar'] })
    expect(migrated.settings).not.toHaveProperty('videoVolume')
    expect(hasDiscontinuedData(saved)).toBe(true)
    expect(hasDiscontinuedData({ ...saved, shortcuts: [] })).toBe(false)
  })

  describe('temas retirados na 0.17', () => {
    const colors = { ...builtInThemes.midnight.colors }
    const shipped = { schema: 'musb-theme/v1', name: 'Spotify', visualStyle: 'standard', colors }
    const pixel = { schema: 'musb-theme/v1', name: 'Reino 16-Bits', visualStyle: 'pixel16', colors: { ...colors, background: '#07113f', accent: '#22d7eb' } }
    const mine = { schema: 'musb-theme/v1', name: 'Steam', visualStyle: 'pixel16', colors: { ...colors, background: '#101010', accent: '#ff00aa' } }
    const open = (settings: object) => persistedStateSchema.parse(migrateState({ version: 3, settings: { ...createDefaultState().settings, ...settings } })).settings

    it.each(['burgundy', 'midnight', 'plum', 'forest', 'macosLight', 'pixel16', 'celestialFantasy'])('abre com o tema padrão quem usava %s', themePreset => {
      expect(open({ themePreset }).themePreset).toBe('midnight')
    })

    it('troca o tema que vinha com a MUSB pelo padrão, com as mesmas cores, e tira os outros da lista', () => {
      const settings = open({ themePreset: 'custom', customTheme: shipped, themeLibrary: [shipped, pixel, mine] })
      expect(settings).toMatchObject({ themePreset: 'midnight', customTheme: null, themeLibrary: [mine] })
      expect(activeTheme(settings)).toEqual(shipped.colors)
    })

    it('mantém o tema criado pela pessoa, mesmo com nome igual e depois de abrir de novo', () => {
      const once = open({ themePreset: 'custom', customTheme: mine, themeLibrary: [mine] })
      expect(once).toMatchObject({ themePreset: 'custom', customTheme: mine, themeLibrary: [mine] })
      expect(open(once)).toEqual(once)
    })
  })

  it('valida arquivos de tema e recusa cores fora do formato hexadecimal', () => {
    const theme = { schema: 'musb-theme/v1', name: 'Noite', colors: { background: '#080d18', backgroundSoft: '#0e1727', card: '#121d30', control: '#192741', text: '#f2f7ff', muted: '#aab9d0', accent: '#4da3ff', accentBright: '#87c2ff', danger: '#ff6f78' } }
    expect(themeDefinitionSchema.safeParse(theme).success).toBe(true)
    expect(themeDefinitionSchema.safeParse({ ...theme, visualStyle: 'pixel16' }).success).toBe(true)
    expect(themeDefinitionSchema.safeParse({ ...theme, visualStyle: 'celestialFantasy' }).success).toBe(true)
    expect(themeDefinitionSchema.safeParse({ ...theme, visualStyle: 'arcade-3d' }).success).toBe(false)
    expect(themeDefinitionSchema.safeParse({ ...theme, colors: { ...theme.colors, accent: 'orange' } }).success).toBe(false)
  })
})
