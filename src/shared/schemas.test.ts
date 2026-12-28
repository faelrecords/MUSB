import { createDefaultState } from './defaults'
import { focusLinkDraftSchema, persistedStateSchema, settingsPatchSchema, shortcutDraftSchema, themeDefinitionSchema } from './schemas'

describe('schemas persistidos', () => {
  it('aceita o estado inicial', () => {
    expect(persistedStateSchema.parse(createDefaultState()).version).toBe(3)
  })

  it('recusa preferências inválidas e recursos removidos', () => {
    expect(settingsPatchSchema.safeParse({ videoVolume: 101 }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ videoRate: 0 }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ mode: 'compact' }).success).toBe(false)
    expect(settingsPatchSchema.safeParse({ pomodoro: {} }).success).toBe(false)
  })

  it('migra estados antigos adicionando cards, playlists e calendário', () => {
    const legacy = createDefaultState() as unknown as Record<string, unknown>
    const settings = legacy.settings as Record<string, unknown>
    delete settings.cardOrder
    delete settings.collapsedCards
    delete settings.quickDisplaySwitch
    delete legacy.focusLinks
    delete legacy.shortcutGroups
    const migrated = persistedStateSchema.parse(legacy)
    expect(migrated.focusLinks).toEqual([])
    expect(migrated.shortcutGroups).toEqual([])
    expect(migrated.settings.cardOrder).toHaveLength(5)
    expect(migrated.settings.cardOrder).toContain('market')
    expect(migrated.settings.quickDisplaySwitch).toBe(false)
  })

  it('aceita links de mídia HTTP e recusa protocolos locais', () => {
    const base = { playlistId: '00000000-0000-4000-8000-000000000001', name: 'Foco', chromeProfile: null, displayId: null }
    expect(focusLinkDraftSchema.safeParse({ ...base, url: 'https://www.youtube.com/playlist?list=123' }).success).toBe(true)
    expect(focusLinkDraftSchema.safeParse({ ...base, url: 'https://open.spotify.com/search/teste', appUrl: 'spotify:search:teste' }).success).toBe(true)
    expect(focusLinkDraftSchema.safeParse({ ...base, url: 'https://example.com', appUrl: 'file:///c:/arquivo' }).success).toBe(false)
    expect(focusLinkDraftSchema.safeParse({ ...base, url: 'file:///c:/musica.mp3' }).success).toBe(false)
  })
  it('valida conjuntos de pastas e o modo de abertura', () => {
    const base = { name: 'Projeto', kind: 'folder-set', target: 'C:\\Projetos', targets: ['C:\\Projetos', 'C:\\Documentos'] }
    expect(shortcutDraftSchema.safeParse({ ...base, folderOpenMode: 'new-tab' }).success).toBe(true)
    expect(shortcutDraftSchema.safeParse({ ...base, targets: [] }).success).toBe(false)
    expect(shortcutDraftSchema.safeParse({ ...base, folderOpenMode: 'janela-misteriosa' }).success).toBe(false)
  })
  it('valida workspaces com ao menos um atalho', () => {
    const id = '00000000-0000-4000-8000-000000000001'
    expect(shortcutDraftSchema.safeParse({ name: 'Trabalho', kind: 'workspace', target: 'workspace', workspaceItemIds: [id] }).success).toBe(true)
    expect(shortcutDraftSchema.safeParse({ name: 'Vazio', kind: 'workspace', target: 'workspace', workspaceItemIds: [] }).success).toBe(false)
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
