import type { AccentColor, Settings, ThemeColors } from './types'

/** Error code of the import. Errors cross to the page as text, so the page finds this code in it and shows its own words. */
export const THEME_TOO_BIG = 'theme-too-big'

type Accent = Pick<ThemeColors, 'accent' | 'accentBright' | 'accentText'>
type AccentTones = Accent & {
  /** For texts and icons in this colour, when the one of the buttons is too light for them. */
  ink?: string
}

/** The colours the person can choose. Each one has its own tone for the light and for the dark look, so that it can always be read. */
const accents: Record<AccentColor, Record<'light' | 'dark', AccentTones>> = {
  green: { light: { accent: '#107737', accentBright: '#0d612d', accentText: '#ffffff' }, dark: { accent: '#1ed760', accentBright: '#4be17a', accentText: '#07150c' } },
  blue: { light: { accent: '#1a63cf', accentBright: '#154fa6', accentText: '#ffffff' }, dark: { accent: '#5aa9ff', accentBright: '#85c0ff', accentText: '#06121f' } },
  orange: { light: { accent: '#dd6503', accentBright: '#f07a18', accentText: '#1c0f03', ink: '#a04c00' }, dark: { accent: '#ff9a3d', accentBright: '#ffb26b', accentText: '#1c0f03' } },
  purple: { light: { accent: '#7c3fd4', accentBright: '#6732b3', accentText: '#ffffff' }, dark: { accent: '#b794ff', accentBright: '#cbb0ff', accentText: '#120a21' } },
  pink: { light: { accent: '#bd2173', accentBright: '#9c1a5f', accentText: '#ffffff' }, dark: { accent: '#ff7eb3', accentBright: '#ffa0c8', accentText: '#210813' } }
}
export const accentColors = Object.keys(accents) as [AccentColor, ...AccentColor[]]

const neutrals: Record<'light' | 'dark', Omit<ThemeColors, keyof Accent>> = {
  light: {
    background: '#f5f6f7', backgroundSoft: '#ffffff', card: '#ffffff', control: '#eceff1', text: '#0b0f12',
    muted: '#5b6770', danger: '#b42318', border: '#e3e7ea', scrollbar: '#c3cbd0', notification: '#ffffff',
    notificationText: '#0b0f12', popup: '#ffffff', input: '#ffffff', hover: '#dfe4e7', overlay: '#0b0f12',
    mediaBackground: '#ffffff', placeholder: '#6b7780'
  },
  dark: {
    background: '#0e1113', backgroundSoft: '#171b1e', card: '#171b1e', control: '#22282c', text: '#eef2f4',
    muted: '#9ba7ae', danger: '#ff8a80', border: '#2a3136', scrollbar: '#3a4349', notification: '#22282c',
    notificationText: '#eef2f4', popup: '#171b1e', input: '#0e1113', hover: '#2c3439', overlay: '#000000',
    mediaBackground: '#0e1113', placeholder: '#828e95'
  }
}

export function palette(look: 'light' | 'dark', color: AccentColor): ThemeColors {
  const { ink: _, ...accent } = accents[color][look]
  return { ...neutrals[look], ...accent }
}
export const accentInk = (look: 'light' | 'dark', color: AccentColor) => accents[color][look].ink ?? accents[color][look].accent

/** The two looks as they come with Sidehum. Settings call both "midnight", the id that every version accepts. */
export const builtInPalettes = { light: palette('light', 'green'), dark: palette('dark', 'green') }

/** `systemDark` is what Windows uses, and only matters while the person has not chosen a look. */
export const activeLook = ({ appearance }: Pick<Settings, 'appearance'>, systemDark: boolean) => appearance === 'dark' || (appearance === 'system' && systemDark) ? 'dark' : 'light'

type ThemeChoice = Pick<Settings, 'themePreset' | 'customTheme' | 'appearance' | 'accentColor'>

const usesImported = (settings: ThemeChoice) => settings.themePreset === 'custom' && !!settings.customTheme

export function activeTheme(settings: ThemeChoice, systemDark: boolean): ThemeColors {
  if (usesImported(settings)) return settings.customTheme!.colors
  return palette(activeLook(settings, systemDark), settings.accentColor)
}

export function themeCssVariables(settings: ThemeChoice, systemDark: boolean): Record<string, string> {
  const colors = activeTheme(settings, systemDark)
  // Match native form controls and shadows to imported themes too.
  const [r = 0, g = 0, b = 0] = colors.background.slice(1).match(/.{2}/g)!.map(value => parseInt(value, 16))
  const light = (r * 299 + g * 587 + b * 114) / 1000 > 160
  return {
    '--color-scheme': light ? 'light' : 'dark',
    '--shadow': light ? '0 12px 32px rgba(11,15,18,.14), 0 1px 3px rgba(11,15,18,.08)' : '0 12px 32px rgba(0,0,0,.5)',
    '--battery-healthy': light ? '#12803c' : '#4be17a',
    '--battery-warning': light ? '#8a5a00' : '#e7c84c',
    '--battery-critical': light ? '#b42318' : '#ff8a80',
    '--bg': colors.background,
    '--bg-soft': colors.backgroundSoft,
    '--panel': colors.card,
    '--control': colors.control,
    '--text': colors.text,
    '--muted': colors.muted,
    '--accent': colors.accent,
    '--accent-bright': colors.accentBright,
    '--accent-ink': usesImported(settings) ? colors.accent : accentInk(activeLook(settings, systemDark), settings.accentColor),
    '--danger': colors.danger,
    '--border': colors.border,
    '--scrollbar': colors.scrollbar,
    '--notification': colors.notification,
    '--notification-text': colors.notificationText,
    '--popup': colors.popup,
    '--input': colors.input,
    '--hover': colors.hover,
    '--accent-text': colors.accentText,
    '--placeholder': colors.placeholder
  }
}
