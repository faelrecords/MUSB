import type { CSSProperties } from 'react'
import type { Settings, ThemeColors, ThemePreset, ThemeVisualStyle } from './types'

export const builtInThemes: Record<Exclude<ThemePreset, 'custom'>, { name: string; colors: ThemeColors }> = {
  macosLight: { name: 'macOS Light', colors: {"background":"#f5f5f7","backgroundSoft":"#ececee","card":"#ffffff","control":"#f0f0f2","text":"#1d1d1f","muted":"#636366","accent":"#007aff","accentBright":"#0066d6","danger":"#d93025","border":"#dcdce0","scrollbar":"#a1a1a6","notification":"#e5f0ff","notificationText":"#003e83","popup":"#ffffff","input":"#ffffff","hover":"#e5e5ea","overlay":"#1d1d1f","accentText":"#ffffff","mediaBackground":"#f0f0f2","placeholder":"#76767b"} },
  pixel16: { name: 'Reino 16-Bits', colors: { background: '#07113f', backgroundSoft: '#0d1852', card: '#111d69', control: '#182976', text: '#fff4c7', muted: '#a5c9ff', accent: '#22d7eb', accentBright: '#6cecff', danger: '#ff416c', border: '#7058f4', scrollbar: '#25d8ec', notification: '#30216f', notificationText: '#fff1a6', popup: '#10175b', input: '#081442', hover: '#263e9a', overlay: '#020720', accentText: '#06103a', mediaBackground: '#070e37', placeholder: '#86aadd' } },
  celestialFantasy: { name: 'Fantasia Celestial', colors: { background: '#e9e3d5', backgroundSoft: '#d8d2c4', card: '#f7f1e4', control: '#e9e1d2', text: '#343947', muted: '#6e7480', accent: '#477f86', accentBright: '#70aeb0', danger: '#b85555', border: '#b99b5e', scrollbar: '#7b9b9d', notification: '#e3d4a9', notificationText: '#453a24', popup: '#f8f2e6', input: '#fffaf0', hover: '#ddd4c0', overlay: '#152138', accentText: '#fff8e8', mediaBackground: '#18263a', placeholder: '#888477' } },
  burgundy: { name: 'Bordô', colors: { background: '#1a0b0d', backgroundSoft: '#241013', card: '#2a1214', control: '#351719', text: '#fff5ef', muted: '#c9ada5', accent: '#ff8b3d', accentBright: '#ffad69', danger: '#ff776e', border: '#4a2929', scrollbar: '#ff8b3d', notification: '#5b251b', notificationText: '#ffe5d3', popup: '#2a1214', input: '#180b0d', hover: '#422326', overlay: '#0d0405', accentText: '#2a100c', mediaBackground: '#090909', placeholder: '#856e69' } },
  midnight: { name: 'Meia-noite', colors: { background: '#080d18', backgroundSoft: '#0e1727', card: '#121d30', control: '#192741', text: '#f2f7ff', muted: '#aab9d0', accent: '#4da3ff', accentBright: '#87c2ff', danger: '#ff6f78', border: '#293d5e', scrollbar: '#4da3ff', notification: '#173258', notificationText: '#e8f3ff', popup: '#101a2c', input: '#080f1c', hover: '#243754', overlay: '#030712', accentText: '#061321', mediaBackground: '#03060c', placeholder: '#71819a' } },
  plum: { name: 'Ameixa', colors: { background: '#160b18', backgroundSoft: '#211025', card: '#2b1530', control: '#381b3f', text: '#fff4ff', muted: '#ceb0d1', accent: '#d879ff', accentBright: '#e9adff', danger: '#ff778f', border: '#56305d', scrollbar: '#d879ff', notification: '#51265d', notificationText: '#ffedff', popup: '#301735', input: '#180b1b', hover: '#4a2851', overlay: '#0d040f', accentText: '#210825', mediaBackground: '#09040a', placeholder: '#927495' } },
  forest: { name: 'Floresta', colors: { background: '#09130f', backgroundSoft: '#102019', card: '#14291f', control: '#1b3529', text: '#f2fff8', muted: '#a9c8b7', accent: '#55c98a', accentBright: '#8ce5b3', danger: '#ff786f', border: '#2d4e3d', scrollbar: '#55c98a', notification: '#17462e', notificationText: '#eafff2', popup: '#11251b', input: '#091710', hover: '#274737', overlay: '#030a06', accentText: '#061a0f', mediaBackground: '#030907', placeholder: '#6f907d' } }
}

export function activeTheme(settings: Settings): ThemeColors {
  if (settings.themePreset === 'custom' && settings.customTheme) return settings.customTheme.colors
  return builtInThemes[settings.themePreset === 'custom' ? 'burgundy' : settings.themePreset].colors
}

export function activeThemeVisualStyle(settings: Settings): ThemeVisualStyle {
  if (settings.themePreset === 'pixel16') return 'pixel16'
  if (settings.themePreset === 'celestialFantasy') return 'celestialFantasy'
  return settings.themePreset === 'custom' ? settings.customTheme?.visualStyle ?? 'standard' : 'standard'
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
    '--media-background': colors.mediaBackground,
    '--placeholder': colors.placeholder
  } as CSSProperties
}
