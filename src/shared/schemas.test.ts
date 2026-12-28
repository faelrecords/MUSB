import { createDefaultState } from './defaults'
import { hasDiscontinuedData, migrateState } from './migrate'
import { persistedStateSchema, settingsPatchSchema, themeDefinitionSchema } from './schemas'

describe('schemas persistidos', () => {
  it('aceita o estado inicial', () => {
    expect(persistedStateSchema.parse(createDefaultState()).version).toBe(3)
  })

  it('recusa preferências inválidas e recursos removidos', () => {
    expect(settingsPatchSchema.safeParse({ edge: 'bottom' }).success).toBe(true)
    expect(settingsPatchSchema.safeParse({ edge: 'centro' }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ videoVolume: 50 }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ cardOrder: ['media', 'market', 'calendar'] }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ cardOrder: ['media', 'media', 'calendar'] }).success).toBe(false)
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

  it('valida arquivos de tema e recusa cores fora do formato hexadecimal', () => {
    const theme = { schema: 'musb-theme/v1', name: 'Noite', colors: { background: '#080d18', backgroundSoft: '#0e1727', card: '#121d30', control: '#192741', text: '#f2f7ff', muted: '#aab9d0', accent: '#4da3ff', accentBright: '#87c2ff', danger: '#ff6f78' } }
    expect(themeDefinitionSchema.safeParse(theme).success).toBe(true)
    expect(themeDefinitionSchema.safeParse({ ...theme, visualStyle: 'pixel16' }).success).toBe(true)
    expect(themeDefinitionSchema.safeParse({ ...theme, visualStyle: 'celestialFantasy' }).success).toBe(true)
    expect(themeDefinitionSchema.safeParse({ ...theme, visualStyle: 'arcade-3d' }).success).toBe(false)
    expect(themeDefinitionSchema.safeParse({ ...theme, colors: { ...theme.colors, accent: 'orange' } }).success).toBe(false)
  })
})
