import type { LyricsLine, Settings } from './types'

const TIMESTAMP = /\[(\d{1,3}):(\d{1,2}(?:[.:]\d{1,3})?)\]/g

/** Reads the LRC format: one or more [mm:ss.xx] marks followed by the text of the line. */
export function parseSyncedLyrics(source: string): LyricsLine[] {
  const lines: LyricsLine[] = []
  for (const row of source.split(/\r?\n/)) {
    const marks = [...row.matchAll(TIMESTAMP)]
    if (!marks.length) continue
    // Some files also mark each word, as <mm:ss.xx>.
    const text = row.replace(TIMESTAMP, '').replace(/<\d{1,3}:\d{1,2}(?:[.:]\d{1,3})?>/g, '').replace(/\s+/g, ' ').trim()
    for (const mark of marks) lines.push({ at: Number(mark[1]) * 60 + Number(mark[2]!.replace(':', '.')), text })
  }
  return lines.sort((a, b) => a.at - b.at)
}

/** Index of the line being sung, or -1 before the first one. */
export function activeLyricsLine(lines: LyricsLine[], positionSeconds: number): number {
  let active = -1
  while (active + 1 < lines.length && lines[active + 1]!.at <= positionSeconds) active += 1
  return active
}

/** Whether the lyrics have a place on the screen. Only then may the song be sent to the lyrics service. */
export function showsLyrics({ welcomeDone, edge, panelLyrics, sidebarLyrics, hiddenCards, collapsedCards }: Settings): boolean {
  if (!welcomeDone) return false
  if (edge === 'top' || edge === 'bottom') return panelLyrics
  return sidebarLyrics && !hiddenCards.includes('media') && !collapsedCards.includes('media')
}
