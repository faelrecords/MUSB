import { createDefaultState } from './defaults'
import { hasDiscontinuedData, migrateState } from './migrate'
import { persistedStateSchema, settingsPatchSchema, themeDefinitionSchema } from './schemas'
import { activeTheme, builtInPalettes } from './themes'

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
    const colors = { ...builtInPalettes.dark, background: '#090909' }
    const shipped = { schema: 'musb-theme/v1', name: 'Spotify', visualStyle: 'standard', colors }
    const pixel = { schema: 'musb-theme/v1', name: 'Reino 16-Bits', visualStyle: 'pixel16', colors: { ...colors, background: '#07113f', accent: '#22d7eb' } }
    const mine = { schema: 'musb-theme/v1', name: 'Steam', visualStyle: 'pixel16', colors: { ...colors, background: '#101010', accent: '#ff00aa' } }
    const kept = { ...mine, schema: 'sidehum-theme/v1' }
    const open = (settings: object) => persistedStateSchema.parse(migrateState({ version: 3, settings: { ...createDefaultState().settings, ...settings } })).settings

    it.each(['burgundy', 'midnight', 'plum', 'forest', 'macosLight', 'pixel16', 'celestialFantasy'])('abre com o tema padrão quem usava %s', themePreset => {
      expect(open({ themePreset }).themePreset).toBe('midnight')
    })

    it('troca o tema que vinha com o app pelo padrão e tira os outros da lista', () => {
      const settings = open({ themePreset: 'custom', customTheme: shipped, themeLibrary: [shipped, pixel, mine] })
      expect(settings).toMatchObject({ themePreset: 'midnight', customTheme: null, themeLibrary: [kept] })
      expect(activeTheme(settings, true)).toEqual(builtInPalettes.dark)
    })

    it('mantém o tema criado pela pessoa, mesmo com nome igual e depois de abrir de novo', () => {
      const once = open({ themePreset: 'custom', customTheme: mine, themeLibrary: [mine] })
      expect(once).toMatchObject({ themePreset: 'custom', customTheme: kept, themeLibrary: [kept] })
      expect(open(once)).toEqual(once)
    })
  })

  it('arquivo da 0.18 abre sem perder nada: segue o Windows, mostra tudo e não repete as boas-vindas', () => {
    const { appearance: _a, hiddenCards: _h, showBatteries: _b, welcomeDone: _w, ...saved } = { ...createDefaultState().settings, edge: 'bottom' as const, quickDisplaySwitch: true, globalHotkey: 'Ctrl+Alt+M' }
    expect(persistedStateSchema.parse(migrateState({ version: 3, settings: saved })).settings).toEqual({ ...saved, appearance: 'system', hiddenCards: [], showBatteries: true, welcomeDone: true })
  })

  it('guarda os cards escondidos e descarta os que não existem', () => {
    const open = (hiddenCards: string[]) => persistedStateSchema.parse(migrateState({ version: 3, settings: { ...createDefaultState().settings, hiddenCards } })).settings.hiddenCards
    expect(open(['audio', 'market', 'calendar'])).toEqual(['audio', 'calendar'])
    expect(settingsPatchSchema.parse({ hiddenCards: ['media', 'audio', 'calendar'], showBatteries: false })).toEqual({ hiddenCards: ['media', 'audio', 'calendar'], showBatteries: false })
    expect(settingsPatchSchema.safeParse({ hiddenCards: ['market'] }).success).toBe(false)
  })

  it('os textos das duas paletas são legíveis em todos os fundos em que aparecem', () => {
    const luminance = (hex: string) => {
      const [r, g, b] = hex.slice(1).match(/../g)!.map(value => parseInt(value, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4) as [number, number, number]
      return r * 0.2126 + g * 0.7152 + b * 0.0722
    }
    const contrast = (a: string, b: string) => { const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]; return (high + 0.05) / (low + 0.05) }
    for (const [name, colors] of Object.entries(builtInPalettes)) {
      const pairs = [
        ...([colors.text, colors.muted] as const).flatMap(ink => [colors.background, colors.backgroundSoft, colors.card, colors.control, colors.popup].map(paper => [ink, paper])),
        [colors.text, colors.hover], [colors.accentText, colors.accent], [colors.accentText, colors.accentBright], [colors.accent, colors.card],
        [colors.danger, colors.popup], [colors.danger, colors.control], [colors.placeholder, colors.input], [colors.notificationText, colors.notification]
      ] as [string, string][]
      for (const [ink, paper] of pairs) expect(contrast(ink, paper), `${name}: ${ink} sobre ${paper}`).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('valida arquivos de tema e recusa cores fora do formato hexadecimal', () => {
    const theme = { schema: 'sidehum-theme/v1', name: 'Noite', colors: { background: '#080d18', backgroundSoft: '#0e1727', card: '#121d30', control: '#192741', text: '#f2f7ff', muted: '#aab9d0', accent: '#4da3ff', accentBright: '#87c2ff', danger: '#ff6f78' } }
    expect(themeDefinitionSchema.safeParse(theme).success).toBe(true)
    expect(themeDefinitionSchema.parse({ ...theme, schema: 'musb-theme/v1' })).toEqual(themeDefinitionSchema.parse(theme))
    expect(themeDefinitionSchema.safeParse({ ...theme, schema: 'outro-theme/v1' }).success).toBe(false)
    expect(themeDefinitionSchema.safeParse({ ...theme, visualStyle: 'pixel16' }).success).toBe(true)
    expect(themeDefinitionSchema.safeParse({ ...theme, visualStyle: 'celestialFantasy' }).success).toBe(true)
    expect(themeDefinitionSchema.safeParse({ ...theme, visualStyle: 'arcade-3d' }).success).toBe(false)
    expect(themeDefinitionSchema.safeParse({ ...theme, colors: { ...theme.colors, accent: 'orange' } }).success).toBe(false)
  })
})
