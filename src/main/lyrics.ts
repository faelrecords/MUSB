import { z } from 'zod'
import { parseSyncedLyrics } from '../shared/lyrics'
import type { LyricsResult, LyricsTrack } from '../shared/types'

const SERVICE = 'https://lrclib.net/api'
const CACHE_SIZE = 50
// Another recording of the same song has other timings, so the length has to match.
const DURATION_TOLERANCE_SECONDS = 2

const recordSchema = z.object({
  duration: z.number().nullish(),
  instrumental: z.boolean().nullish(),
  plainLyrics: z.string().max(100_000).nullish(),
  syncedLyrics: z.string().max(200_000).nullish()
})
type LyricsRecord = z.infer<typeof recordSchema>

/** Finds lyrics on lrclib.net. Only the title, artist, album and length of the song are sent. */
export class LyricsService {
  private cache = new Map<string, Promise<LyricsResult>>()

  constructor(private readonly request: typeof fetch = (input, init) => fetch(input, init), private readonly timeoutMs = 10_000) {}

  get(track: LyricsTrack): Promise<LyricsResult> {
    const key = JSON.stringify([track.title, track.artist, track.album, Math.round(track.durationSeconds)])
    const cached = this.cache.get(key)
    if (cached) return cached
    const result = this.load(track).catch((error): LyricsResult => {
      // A connection problem is temporary, so it is not remembered.
      this.cache.delete(key)
      console.error('Falha ao buscar a letra:', error instanceof Error ? error.message : error)
      return { status: 'error', lines: [] }
    })
    this.cache.set(key, result)
    if (this.cache.size > CACHE_SIZE) this.cache.delete(this.cache.keys().next().value!)
    return result
  }

  private async load(track: LyricsTrack): Promise<LyricsResult> {
    const exact = await this.fetchJson('get', {
      track_name: track.title, artist_name: track.artist, album_name: track.album, duration: String(Math.round(track.durationSeconds))
    })
    const record = exact === null ? null : recordSchema.parse(exact)
    if (record?.syncedLyrics || record?.instrumental) return toResult(record)
    // The catalogue may have the same recording under another album or a shorter title.
    const found = await this.fetchJson('search', { track_name: searchTitle(track.title), artist_name: track.artist.split(/[,;]/)[0]!.trim() })
    const candidates = (Array.isArray(found) ? found : [])
      .flatMap(item => { const parsed = recordSchema.safeParse(item); return parsed.success ? [parsed.data] : [] })
      .filter(item => Math.abs((item.duration ?? 0) - track.durationSeconds) <= DURATION_TOLERANCE_SECONDS)
    const best = candidates.find(item => item.syncedLyrics) || record || candidates.find(item => item.plainLyrics || item.instrumental)
    return best ? toResult(best) : { status: 'missing', lines: [] }
  }

  private async fetchJson(path: string, query: Record<string, string>): Promise<unknown> {
    const response = await this.request(`${SERVICE}/${path}?${new URLSearchParams(query)}`, {
      headers: { 'User-Agent': 'desktop-lyrics/1.0' }, signal: AbortSignal.timeout(this.timeoutMs)
    })
    if (response.status === 404 || response.status === 400) return null
    if (!response.ok) throw new Error(`o serviço de letras respondeu ${response.status}`)
    return response.json()
  }
}

function toResult(record: LyricsRecord): LyricsResult {
  const synced = parseSyncedLyrics(record.syncedLyrics || '')
  if (synced.length) return { status: 'synced', lines: synced }
  if (record.instrumental) return { status: 'instrumental', lines: [] }
  const plain = (record.plainLyrics || '').trim()
  if (!plain) return { status: 'missing', lines: [] }
  return { status: 'plain', lines: plain.split(/\r?\n/).map(text => ({ at: 0, text: text.trim() })) }
}

/** Drops notes that differ between catalogues, such as "- Remastered 2011" or "(feat. ...)". */
function searchTitle(title: string): string {
  return title.replace(/\s+-\s+.*$/, '').replace(/\s*[([](?:feat|ft|with)\b[^)\]]*[)\]]/gi, '').trim() || title
}
