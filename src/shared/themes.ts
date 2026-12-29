import type { Settings, ThemeColors } from './types'

/** Error code of the import. Errors cross to the page as text, so the page finds this code in it and shows its own words. */
export const THEME_TOO_BIG = 'theme-too-big'

/** The two looks that come with Sidehum. Settings call both "midnight", the id that every version accepts. */
export const builtInPalettes: Record<'light' | 'dark', ThemeColors> = {
  light: {
    background: '#f5f6f7', backgroundSoft: '#ffffff', card: '#ffffff', control: '#eceff1', text: '#0b0f12',
    muted: '#5b6770', accent: '#12803c', accentBright: '#0f6b33', danger: '#b42318', border: '#e3e7ea',
    scrollbar: '#c3cbd0', notification: '#ffffff', notificationText: '#0b0f12', popup: '#ffffff', input: '#ffffff',
    hover: '#dfe4e7', overlay: '#0b0f12', accentText: '#ffffff', mediaBackground: '#ffffff', placeholder: '#6b7780'
  },
  dark: {
    background: '#0e1113', backgroundSoft: '#171b1e', card: '#171b1e', control: '#22282c', text: '#eef2f4',
    muted: '#9ba7ae', accent: '#1ed760', accentBright: '#4be17a', danger: '#ff8a80', border: '#2a3136',
    scrollbar: '#3a4349', notification: '#22282c', notificationText: '#eef2f4', popup: '#171b1e', input: '#0e1113',
    hover: '#2c3439', overlay: '#000000', accentText: '#07150c', mediaBackground: '#0e1113', placeholder: '#828e95'
  }
}

type ThemeChoice = Pick<Settings, 'themePreset' | 'customTheme' | 'appearance'>

/** `systemDark` is what Windows uses, and only matters while the person has not chosen a look. */
export function activeTheme(settings: ThemeChoice, systemDark: boolean): ThemeColors {
  if (settings.themePreset === 'custom' && settings.customTheme) return settings.customTheme.colors
  const dark = settings.appearance === 'system' ? systemDark : settings.appearance === 'dark'
  return builtInPalettes[dark ? 'dark' : 'light']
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
    '--danger': colors.danger,
    '--border': colors.border,
    '--scrollbar': colors.scrollbar,
    '--notification': colors.notification,
    '--notification-text': colors.notificationText,
    '--popup': colors.popup,
    '--input': colors.input,
    '--hover': colors.hover,
    '--overlay': colors.overlay,
    '--accent-text': colors.accentText,
    '--placeholder': colors.placeholder
  }
}
