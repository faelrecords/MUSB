import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { createDefaultState } from './defaults'
import { hasDiscontinuedData, migrateState } from './migrate'
import { persistedStateSchema, settingsPatchSchema, themeDefinitionSchema } from './schemas'
import { accentColors, accentInk, activeTheme, builtInPalettes, palette } from './themes'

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
    expect(settingsPatchSchema.safeParse({ cardOrder: ['audio', 'media'] }).success).toBe(false)
  })

  it('mostra a letra em arquivos salvos antes de existir a escolha', () => {
    const { panelView: _, ...settings } = createDefaultState().settings
    expect(persistedStateSchema.parse(migrateState({ version: 3, settings })).settings.panelView).toBe('lyrics')
  })

  it('abre um arquivo da 0.15 mantendo as preferências dos cards que ficaram', () => {
    const settings = { ...createDefaultState().settings, edge: 'top', displayId: 'monitor-2', startWithWindows: true, cardOrder: ['shortcuts', 'audio', 'calendar', 'market', 'media'], collapsedCards: ['shortcuts', 'audio', 'calendar'], videoVolume: 80, selectedPlaylistId: null }
    const saved = { version: 3, settings, shortcutGroups: [], shortcuts: [{ name: 'Pasta' }], playlists: [], focusLinks: [] }
    const migrated = persistedStateSchema.parse(migrateState(saved))
    expect(Object.keys(migrated)).toEqual(['version', 'settings'])
    expect(migrated.settings).toMatchObject({ edge: 'top', displayId: 'monitor-2', startWithWindows: true, collapsedCards: ['audio'] })
    for (const removed of ['videoVolume', 'cardOrder']) expect(migrated.settings).not.toHaveProperty(removed)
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
    const { appearance: _a, hiddenCards: _h, showBatteries: _b, welcomeDone: _w, language: _l, sidebarLyrics: _s, panelLyrics: _p, checkUpdates: _c, panelHeight: _ph, sidebarWidth: _sw, barLocked: _bl, accentColor: _ac, ...saved } = { ...createDefaultState().settings, edge: 'bottom' as const, globalHotkey: 'Ctrl+Alt+M' }
    expect(persistedStateSchema.parse(migrateState({ version: 3, settings: { ...saved, quickDisplaySwitch: true } })).settings).toEqual({ ...saved, appearance: 'system', hiddenCards: [], showBatteries: true, welcomeDone: true, language: 'system', sidebarLyrics: false, panelLyrics: true, checkUpdates: true, panelHeight: 170, sidebarWidth: 320, barLocked: false, accentColor: 'green' })
  })

  it('uma cor que esta versão não conhece vira verde, sem perder o resto', () => {
    const open = (accentColor: unknown) => persistedStateSchema.parse(migrateState({ version: 3, settings: { ...createDefaultState().settings, edge: 'right', accentColor } })).settings
    for (const color of accentColors) expect(open(color).accentColor).toBe(color)
    for (const wrong of ['turquesa', '#ff0000', null, undefined]) expect(open(wrong)).toMatchObject({ edge: 'right', accentColor: 'green' })
  })

  it('o tamanho da barra fica nos limites, e um valor estranho volta ao padrão sem perder o resto', () => {
    const open = (settings: object) => persistedStateSchema.parse(migrateState({ version: 3, settings: { ...createDefaultState().settings, edge: 'right', ...settings } })).settings
    expect(open({ panelHeight: 60, sidebarWidth: 520, barLocked: true })).toMatchObject({ edge: 'right', panelHeight: 60, sidebarWidth: 520, barLocked: true })
    for (const wrong of [0, 59, 521, 99.5, '250', null]) expect(open({ panelHeight: wrong, sidebarWidth: wrong, barLocked: 'sim' })).toMatchObject({ edge: 'right', panelHeight: 170, sidebarWidth: 320, barLocked: false })
    expect(settingsPatchSchema.parse({ panelHeight: 100 })).toEqual({ panelHeight: 100 })
    expect(settingsPatchSchema.parse({})).toEqual({})
  })

  it('a letra na lateral só começa ligada em instalação nova; quem já usava liga quando quiser', () => {
    const open = (raw: Record<string, unknown>) => persistedStateSchema.parse(migrateState(raw)).settings.sidebarLyrics
    const { sidebarLyrics, ...saved } = createDefaultState().settings
    expect(sidebarLyrics).toBe(true)
    for (const version of [1, 2, 3]) expect(open({ version, settings: saved })).toBe(false)
    expect(open({ version: 1, settings: {} })).toBe(false)
    expect(open({ version: 3, settings: { ...saved, sidebarLyrics: true } })).toBe(true)
  })

  it('guarda os cards escondidos e descarta os que não existem', () => {
    const open = (hiddenCards: string[]) => persistedStateSchema.parse(migrateState({ version: 3, settings: { ...createDefaultState().settings, hiddenCards } })).settings.hiddenCards
    expect(open(['audio', 'market', 'calendar'])).toEqual(['audio'])
    expect(settingsPatchSchema.parse({ hiddenCards: ['media', 'audio'], showBatteries: false })).toEqual({ hiddenCards: ['media', 'audio'], showBatteries: false })
    expect(settingsPatchSchema.safeParse({ hiddenCards: ['market'] }).success).toBe(false)
  })

  it('cada fonte de som ocultada vira o app dela, sem repetir e sem perder nenhum', () => {
    const open = (hiddenAudioApps: unknown) => persistedStateSchema.parse(migrateState({ version: 3, settings: { ...createDefaultState().settings, hiddenAudioApps } })).settings.hiddenAudioApps
    const source = (path: string, rest: string) => `session:{0.0.0.00000000}.{4b2f0c5e-0000-4000-8000-000000000001}|${path}%b{00000000-0000-0000-0000-000000000000}|${rest}`
    const folder = '\\Device\\HarddiskVolume3\\Program Files'
    const windowsText = '@%SystemRoot%\\System32\\AudioSrv.Dll,-202'
    const saved = [
      { id: 'steam', name: 'Steam' },
      { id: source(`${folder}\\Google\\chrome.exe`, '23%b57488'), name: 'Google Chrome · Sessão 1' },
      { id: 'adobe premiere pro', name: 'Adobe Premiere Pro 2024' },
      { id: 'chrome', name: 'Google Chrome' },
      { id: source(`${folder}\\Adobe\\Adobe Premiere Pro.exe`, '37%b72864'), name: 'Adobe Premiere 2026 · Sessão 1' },
      { id: source('#', '37%b#'), name: 'Adobe Premiere 2026 · Sessão 2' },
      { id: 'shellhost', name: windowsText },
      { id: source(`${folder}\\WSL\\msrdc.exe`, '1%b35764'), name: 'Áudio do RemoteApp · Sessão 1' },
      { id: source(`${folder}\\WSL\\msrdc.exe`, '5%b40140'), name: 'Áudio do RemoteApp · Sessão 2' },
      { id: source(`${folder}\\Jogos\\Meu.Jogo.EXE`, '2%b99'), name: windowsText }
    ]
    const apps = open(saved)
    expect(apps).toEqual([
      { id: 'steam', name: 'Steam' }, { id: 'chrome', name: 'Google Chrome' }, { id: 'adobe premiere pro', name: 'Adobe Premiere Pro 2024' },
      { id: 'shellhost', name: 'Shellhost' }, { id: 'msrdc', name: 'Áudio do RemoteApp' }, { id: 'meu.jogo', name: 'Meu.Jogo' }
    ])
    expect(open(apps)).toEqual(apps)
    expect(open(undefined)).toEqual([])
    expect(open([null, {}])).toEqual([])
  })

  it('os textos são legíveis em todos os fundos em que aparecem, no claro e no escuro e em cada cor', () => {
    const luminance = (hex: string) => {
      const [r, g, b] = hex.slice(1).match(/../g)!.map(value => parseInt(value, 16) / 255).map(value => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4) as [number, number, number]
      return r * 0.2126 + g * 0.7152 + b * 0.0722
    }
    const contrast = (a: string, b: string) => { const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]; return (high + 0.05) / (low + 0.05) }
    // What is selected has the colour of the app as ink, and a little of it as paper.
    const share = Number(/--selected: color-mix\(in srgb, var\(--accent\) (\d+)%, transparent\)/.exec(readFileSync(join(process.cwd(), 'src/renderer/src/styles/tokens.css'), 'utf8'))![1]) / 100
    const mix = (ink: string, paper: string) => `#${[1, 3, 5].map(at => Math.round(parseInt(ink.slice(at, at + 2), 16) * share + parseInt(paper.slice(at, at + 2), 16) * (1 - share)).toString(16).padStart(2, '0')).join('')}`
    for (const [look, color] of (['light', 'dark'] as const).flatMap(look => accentColors.map(color => [look, color] as const))) {
      const name = `${look} ${color}`, colors = palette(look, color), ink = accentInk(look, color)
      // Lines and buttons are not read, so they need less.
      for (const paper of [colors.background, colors.backgroundSoft, colors.card]) expect(contrast(colors.accent, paper), `${name}: destaque sobre ${paper}`).toBeGreaterThanOrEqual(3)
      const pairs = [
        ...[colors.background, colors.backgroundSoft, colors.card].map(paper => [ink, paper]),
        ...[colors.backgroundSoft, colors.card].map(paper => [ink, mix(colors.accent, paper)]),
        ...([colors.text, colors.muted] as const).flatMap(ink => [colors.background, colors.backgroundSoft, colors.card, colors.control, colors.popup].map(paper => [ink, paper])),
        [colors.text, colors.hover], [colors.accentText, colors.accent], [colors.accentText, colors.accentBright],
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
