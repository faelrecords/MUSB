import type { CSSProperties } from 'react'
import type { Settings, ThemeColors, ThemePreset } from './types'

export const builtInThemes: Record<Exclude<ThemePreset, 'custom'>, { name: string; colors: ThemeColors }> = {
  midnight: {
    name: 'Meia-noite',
    colors: {
      background: '#090909', backgroundSoft: '#121212', card: '#181818', control: '#242424', text: '#ffffff',
      muted: '#b3b3b3', accent: '#1ed760', accentBright: '#4be17a', danger: '#f15e6c', border: '#333333',
      scrollbar: '#1ed760', notification: '#173d25', notificationText: '#ecfff3', popup: '#202020', input: '#121212',
      hover: '#303030', overlay: '#050505', accentText: '#07150c', mediaBackground: '#000000', placeholder: '#777777'
    }
  }
}

export function activeTheme(settings: Settings): ThemeColors {
  return settings.themePreset === 'custom' && settings.customTheme ? settings.customTheme.colors : builtInThemes.midnight.colors
}

export function themeCssVariables(settings: Settings): CSSProperties {
  const colors = activeTheme(settings)
  // Match native form controls and surface contrast to imported themes too.
  const [r = 0, g = 0, b = 0] = colors.background.slice(1).match(/.{2}/g)!.map(value => parseInt(value, 16))
  const light = (r * 299 + g * 587 + b * 114) / 1000 > 160
  return {
    '--color-scheme': light ? 'light' : 'dark',
    '--card-shadow': light ? '0 2px 8px rgba(0,0,0,.045)' : 'inset 0 1px 0 rgba(255,255,255,.025), 0 8px 24px rgba(0,0,0,.12)',
    '--battery-healthy': light ? '#248a3d' : '#43d17a',
    '--battery-warning': light ? '#936000' : '#e7c84c',
    '--battery-critical': light ? '#d93025' : '#ff6262',
    '--bg': colors.background,
    '--bg-soft': colors.backgroundSoft,
    '--panel': colors.card,
    '--panel-strong': colors.control,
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
  } as CSSProperties
}
