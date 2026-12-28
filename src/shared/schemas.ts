import { z } from 'zod'

const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor hexadecimal no formato #RRGGBB.')
export const themeDefinitionSchema = z.object({
  schema: z.literal('musb-theme/v1'),
  name: z.string().trim().min(1).max(60),
  visualStyle: z.enum(['standard', 'pixel16', 'celestialFantasy']).optional().default('standard'),
  colors: z.object({
    background: hexColorSchema,
    backgroundSoft: hexColorSchema,
    card: hexColorSchema,
    control: hexColorSchema,
    text: hexColorSchema,
    muted: hexColorSchema,
    accent: hexColorSchema,
    accentBright: hexColorSchema,
    danger: hexColorSchema,
    border: hexColorSchema.default('#4a2929'),
    scrollbar: hexColorSchema.default('#ff8b3d'),
    notification: hexColorSchema.default('#5b251b'),
    notificationText: hexColorSchema.default('#ffe5d3'),
    popup: hexColorSchema.default('#2a1214'),
    input: hexColorSchema.default('#180b0d'),
    hover: hexColorSchema.default('#422326'),
    overlay: hexColorSchema.default('#0d0405'),
    accentText: hexColorSchema.default('#2a100c'),
    mediaBackground: hexColorSchema.default('#090909'),
    placeholder: hexColorSchema.default('#856e69')
  }).strict()
}).strict()

export const settingsSchema = z.object({
  edge: z.enum(['left', 'right', 'top', 'bottom']),
  displayId: z.string().nullable(),
  quickDisplaySwitch: z.boolean().default(false),
  startWithWindows: z.boolean(),
  globalHotkey: z.string().trim().min(1).max(80).nullable(),
  cardOrder: z.array(z.enum(['media', 'shortcuts', 'audio', 'market', 'calendar'])).length(5).refine((items) => new Set(items).size === 5, 'A ordem não pode conter repetições.').default(['media', 'shortcuts', 'audio', 'market', 'calendar']),
  collapsedCards: z.array(z.enum(['media', 'shortcuts', 'audio', 'market', 'calendar'])).max(5).default([]),
  videoVolume: z.number().int().min(0).max(100).default(100),
  videoMuted: z.boolean().default(false),
  videoRate: z.number().finite().min(0.25).max(4).default(1),
  selectedPlaylistId: z.string().uuid().nullable().default(null),
  themePreset: z.enum(['burgundy', 'midnight', 'plum', 'forest', 'macosLight', 'pixel16', 'celestialFantasy', 'custom']).default('burgundy'),
  customTheme: themeDefinitionSchema.nullable().default(null),
  themeLibrary: z.array(themeDefinitionSchema).max(50).default([]),
  hiddenAudioApps: z.array(z.object({
    id: z.string().trim().min(1).max(2048),
    name: z.string().trim().min(1).max(120)
  }).strict()).max(100).default([])
})

export const shortcutSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(80),
  kind: z.enum(['app', 'file', 'folder', 'folder-set', 'url', 'chrome-profile', 'workspace']),
  target: z.string().trim().min(1).max(4096),
  iconDataUrl: z.string().nullable(),
  chromeProfile: z.string().trim().min(1).max(120).nullable().optional().default(null),
  displayId: z.string().nullable().optional().default(null),
  reuseExisting: z.boolean().optional().default(true),
  targets: z.array(z.string().trim().min(1).max(4096)).max(30).optional().default([]),
  groupId: z.string().uuid().nullable().optional().default(null),
  folderOpenMode: z.enum(['reuse-tab', 'new-tab', 'new-window']).optional().default('reuse-tab'),
  workspaceItemIds: z.array(z.string().uuid()).max(30).optional().default([])
})

export const focusLinkDraftSchema = z.object({
  playlistId: z.string().uuid(),
  name: z.string().trim().min(1).max(80),
  url: z.string().url().max(4096).refine((value) => ['http:', 'https:'].includes(new URL(value).protocol), 'Use um link HTTP ou HTTPS válido.'),
  chromeProfile: z.string().trim().min(1).max(120).nullable(),
  displayId: z.string().nullable().default(null),
  mediaKey: z.string().max(500).nullable().optional().default(null),
  appUrl: z.string().max(4096).regex(/^spotify:search:[^\r\n]+$/).nullable().optional().default(null),
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/).nullable().optional().default(null),
  thumbnailUrl: z.string().url().max(4096).nullable().optional().default(null),
  startAtSeconds: z.number().finite().min(0).max(24 * 60 * 60).optional().default(0),
  durationSeconds: z.number().finite().min(0).max(24 * 60 * 60).optional().default(0)
})

export const focusLinkSchema = focusLinkDraftSchema.extend({ id: z.string().uuid() })

export const mediaPlaylistSchema = z.object({
  id: z.string().uuid(),
  name: z.string().trim().min(1).max(60),
  createdAt: z.number().int().nonnegative()
})

export const shortcutGroupSchema = z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(40) })

export const persistedStateSchema = z.object({
  version: z.literal(3),
  settings: settingsSchema,
  shortcutGroups: z.array(shortcutGroupSchema).max(50).default([]),
  shortcuts: z.array(shortcutSchema).max(100),
  playlists: z.array(mediaPlaylistSchema).max(50).default([]),
  focusLinks: z.array(focusLinkSchema).max(500).default([])
})

export const settingsPatchSchema = settingsSchema.partial().strict()
export const shortcutDraftSchema = z.object({
  name: z.string().trim().min(1).max(80),
  kind: z.enum(['app', 'file', 'folder', 'folder-set', 'url', 'chrome-profile', 'workspace']),
  target: z.string().trim().min(1).max(4096),
  chromeProfile: z.string().trim().min(1).max(120).nullable().optional().default(null),
  displayId: z.string().nullable().optional().default(null),
  reuseExisting: z.boolean().optional().default(true),
  targets: z.array(z.string().trim().min(1).max(4096)).max(30).optional().default([]),
  groupId: z.string().uuid().nullable().optional().default(null),
  folderOpenMode: z.enum(['reuse-tab', 'new-tab', 'new-window']).optional().default('reuse-tab'),
  workspaceItemIds: z.array(z.string().uuid()).max(30).optional().default([])
}).superRefine((value, context) => {
  if (value.kind === 'folder-set' && value.targets.length === 0) context.addIssue({ code: z.ZodIssueCode.custom, path: ['targets'], message: 'Adicione ao menos uma pasta.' })
  if (value.kind === 'workspace' && value.workspaceItemIds.length === 0) context.addIssue({ code: z.ZodIssueCode.custom, path: ['workspaceItemIds'], message: 'Escolha ao menos um atalho.' })
})

export const lyricsTrackSchema = z.object({
  title: z.string().trim().min(1).max(500),
  artist: z.string().trim().max(500),
  album: z.string().trim().max(500),
  durationSeconds: z.number().finite().positive().max(24 * 60 * 60)
}).strict()

export const marketPurchaseDraftSchema = z.object({
  product: z.string().trim().min(1).max(120),
  unitValueCents: z.number().int().min(1).max(100_000_000),
  quantity: z.number().int().min(1).max(10_000),
  occurredAt: z.string().datetime({ offset: true })
}).strict()

export const marketProductDraftSchema = z.object({
  id: z.number().int().positive().optional(),
  name: z.string().trim().min(1).max(120),
  unitValueCents: z.number().int().min(1).max(100_000_000)
}).strict()

export const marketSaleDraftSchema = z.object({
  occurredAt: z.string().datetime({ offset: true }),
  items: z.array(z.object({ productId: z.number().int().positive(), quantity: z.number().int().min(1).max(10_000) }).strict()).min(1).max(100)
}).strict()
