export type MediaSourceKind = 'spotify' | 'chrome' | 'edge' | 'firefox' | 'brave' | 'opera' | 'vivaldi' | 'unknown'

export interface ClassifiedMediaSource {
  kind: MediaSourceKind
  label: string
  browser: boolean
}

export function classifyMediaSource(source: string): ClassifiedMediaSource {
  const value = source.toLocaleLowerCase('en-US').replace(/[^a-z0-9]+/g, '')
  if (value.includes('spotify')) return { kind: 'spotify', label: 'Spotify', browser: false }
  if (value.includes('msedge') || value.includes('microsoftedge')) return { kind: 'edge', label: 'Microsoft Edge', browser: true }
  if (value.includes('googlechrome') || value.includes('chrome')) return { kind: 'chrome', label: 'Google Chrome', browser: true }
  if (value.includes('firefox')) return { kind: 'firefox', label: 'Firefox', browser: true }
  if (value.includes('brave')) return { kind: 'brave', label: 'Brave', browser: true }
  if (value.includes('vivaldi')) return { kind: 'vivaldi', label: 'Vivaldi', browser: true }
  if (value.includes('opera')) return { kind: 'opera', label: 'Opera', browser: true }
  return { kind: 'unknown', label: source.split(/[_.!]/)[0] || 'Mídia', browser: false }
}

export function isChromeMediaSource(source: string): boolean {
  return classifyMediaSource(source).kind === 'chrome'
}
