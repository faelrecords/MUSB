import { z } from 'zod'
import { BAR_SIZES } from './defaults'
import { accentColors } from './themes'

const hexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Use uma cor hexadecimal no formato #RRGGBB.')
export const themeDefinitionSchema = z.object({
  // The first themes were saved with the previous name of the app. They still open, and are saved again with this one.
  schema: z.enum(['sidehum-theme/v1', 'musb-theme/v1']).transform(() => 'sidehum-theme/v1' as const),
  name: z.string().trim().min(1).max(60),
  // Not used since the 16-bit and fantasy looks were removed; kept so that older theme files still open.
  visualStyle: z.enum(['standard', 'pixel16', 'celestialFantasy']).optional(),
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
    border: hexColorSchema.default('#333333'),
    scrollbar: hexColorSchema.default('#1ed760'),
    notification: hexColorSchema.default('#173d25'),
    notificationText: hexColorSchema.default('#ecfff3'),
    popup: hexColorSchema.default('#202020'),
    input: hexColorSchema.default('#121212'),
    hover: hexColorSchema.default('#303030'),
    overlay: hexColorSchema.default('#050505'),
    accentText: hexColorSchema.default('#07150c'),
    // Not used since the videos were removed; kept so that older theme files still open.
    mediaBackground: hexColorSchema.default('#090909'),
    placeholder: hexColorSchema.default('#777777')
  }).strict()
}).strict()

/** A size out of the limits goes back to the standard one, instead of refusing the whole file. */
const sizeSchema = ({ min, standard, max }: { min: number; standard: number; max: number }) => z.number().int().min(min).max(max).catch(standard)

const cardSchema = z.enum(['media', 'audio'])

export const settingsSchema = z.object({
  edge: z.enum(['left', 'right', 'top', 'bottom']),
  displayId: z.string().nullable(),
  panelHeight: sizeSchema(BAR_SIZES.panelHeight),
  sidebarWidth: sizeSchema(BAR_SIZES.sidebarWidth),
  barLocked: z.boolean().catch(false),
  startWithWindows: z.boolean(),
  language: z.enum(['system', 'pt', 'en']).default('system'),
  globalHotkey: z.string().trim().min(1).max(80).nullable(),
  collapsedCards: z.array(cardSchema).max(cardSchema.options.length).default([]),
  hiddenCards: z.array(cardSchema).max(cardSchema.options.length).default([]),
  showBatteries: z.boolean().default(true),
  // Older versions refuse a file with a preset they do not know, so new looks go in keys of their own.
  themePreset: z.enum(['midnight', 'custom']).default('midnight'),
  appearance: z.enum(['system', 'light', 'dark']).default('system'),
  // A colour of a later version becomes green, instead of refusing the whole file.
  accentColor: z.enum(accentColors).catch('green'),
  customTheme: themeDefinitionSchema.nullable().default(null),
  themeLibrary: z.array(themeDefinitionSchema).max(50).default([]),
  hiddenAudioApps: z.array(z.object({
    id: z.string().trim().min(1).max(2048),
    name: z.string().trim().min(1).max(120)
  }).strict()).max(100).default([]),
  panelView: z.enum(['lyrics', 'scenes']).default('lyrics'),
  panelLyrics: z.boolean().default(true),
  // People who already used the app were told that the bar at the sides sends nothing, so they turn it on themselves.
  sidebarLyrics: z.boolean().default(false),
  checkUpdates: z.boolean().default(true),
  // Files saved before this key existed belong to people who already use the app.
  welcomeDone: z.boolean().default(true)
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
