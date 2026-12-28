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
    // Not used since the videos were removed; kept so that older theme files still open.
    mediaBackground: hexColorSchema.default('#090909'),
    placeholder: hexColorSchema.default('#856e69')
  }).strict()
}).strict()

const cardSchema = z.enum(['media', 'audio', 'calendar'])

export const settingsSchema = z.object({
  edge: z.enum(['left', 'right', 'top', 'bottom']),
  displayId: z.string().nullable(),
  quickDisplaySwitch: z.boolean().default(false),
  startWithWindows: z.boolean(),
  globalHotkey: z.string().trim().min(1).max(80).nullable(),
  cardOrder: z.array(cardSchema).length(cardSchema.options.length).refine((items) => new Set(items).size === items.length, 'A ordem não pode conter repetições.').default(cardSchema.options),
  collapsedCards: z.array(cardSchema).max(cardSchema.options.length).default([]),
  themePreset: z.enum(['burgundy', 'midnight', 'plum', 'forest', 'macosLight', 'pixel16', 'celestialFantasy', 'custom']).default('burgundy'),
  customTheme: themeDefinitionSchema.nullable().default(null),
  themeLibrary: z.array(themeDefinitionSchema).max(50).default([]),
  hiddenAudioApps: z.array(z.object({
    id: z.string().trim().min(1).max(2048),
    name: z.string().trim().min(1).max(120)
  }).strict()).max(100).default([])
})

export const persistedStateSchema = z.object({
  version: z.literal(3),
  settings: settingsSchema
})

export const settingsPatchSchema = settingsSchema.partial().strict()
export const lyricsTrackSchema = z.object({
  title: z.string().trim().min(1).max(500),
  artist: z.string().trim().max(500),
  album: z.string().trim().max(500),
  durationSeconds: z.number().finite().positive().max(24 * 60 * 60)
}).strict()
