import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Image, MicVocal } from 'lucide-react'
import { activeLyricsLine } from '../../../shared/lyrics'
import { extrapolatedPosition } from '../../../shared/media'
import type { AppSnapshot, LyricsLine, LyricsResult, MediaSession, PanelView } from '../../../shared/types'
import { useCoverColor } from '../lib/coverColor'
import type { Scene } from '../lib/pixelScenes'
import { scenesForSong, songId } from '../lib/sceneChoice'
import { PixelScene } from './PixelScene'

const messages = {
  loading: 'Buscando a letra…',
  missing: 'Não encontrei a letra desta música.',
  instrumental: 'Música instrumental.',
  error: 'Sem conexão com o serviço de letras.'
}

/** Lyrics of the song. Pixel art takes their place when there are none, or when the panel is clicked. */
export function LyricsPanel({ session, view, onState, onToast }: { session: MediaSession | null; view: PanelView; onState(state: AppSnapshot): void; onToast(message: string): void }) {
  const result = useLyrics(session)
  const background = useCoverColor(session?.artworkDataUrl ?? null)
  const withoutLyrics = result?.status === 'missing' || result?.status === 'instrumental'
  const scenes = useSongScenes(session, session?.artworkDataUrl ? background : undefined, view === 'scenes', withoutLyrics)
  let content = <p className="lyrics-message">{session ? messages[result?.status as keyof typeof messages] || messages.loading : 'A letra aparece aqui quando uma música tocar.'}</p>
  if (session && result?.status === 'synced') content = <SyncedLyrics session={session} lines={result.lines} />
  if (session && result?.status === 'plain') content = <div className="lyrics-plain" key={session.title}>{result.lines.map((line, index) => <p key={index}>{line.text || '\u00a0'}</p>)}</div>
  if (session && scenes) content = <PixelScene scenes={scenes.list} waiting={scenes.waiting} session={session} label={`${withoutLyrics ? messages[result.status as keyof typeof messages] : 'Letra escondida.'} Cena lo-fi em pixel art.`} />
  // Without lyrics there is nothing to switch to.
  const canSwitch = !!session && !withoutLyrics
  const switchView = async () => {
    try { onState(await window.sidehum.updateSettings({ panelView: view === 'scenes' ? 'lyrics' : 'scenes' })) }
    catch (error) { onToast(error instanceof Error ? error.message : String(error)) }
  }
  const switchLabel = view === 'scenes' ? 'Mostrar a letra' : 'Mostrar cena lo-fi'
  return <section className={`lyrics-panel${background || scenes ? ' tinted' : ''}${canSwitch ? ' can-switch' : ''}`} aria-label="Letra da música" style={background ? { backgroundColor: background } : undefined} onClick={canSwitch ? () => void switchView() : undefined}>
    {content}
    {/* The click reaches the panel, so the button only has to exist for the keyboard and to show what the click does. */}
    {canSwitch && <button className="lyrics-switch" type="button" aria-label={switchLabel} title={switchLabel}>{view === 'scenes' ? <MicVocal size={16} /> : <Image size={16} />}</button>}
  </section>
}

function SyncedLyrics({ session, lines }: { session: MediaSession; lines: LyricsLine[] }) {
  const [, redraw] = useState(0)
  const [offset, setOffset] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  const active = activeLyricsLine(lines, extrapolatedPosition(session))
  // Wakes up only when the next line starts.
  useEffect(() => {
    if (session.playbackStatus !== 'playing') return
    const next = lines[active + 1]
    if (!next) return
    const timer = window.setTimeout(() => redraw(value => value + 1), Math.max(20, (next.at - extrapolatedPosition(session)) * 1000 + 10))
    return () => window.clearTimeout(timer)
  })
  // Long lines wrap, so the position is measured instead of calculated.
  useLayoutEffect(() => {
    const measure = () => setOffset((list.current?.children[Math.max(active, 0)] as HTMLElement | undefined)?.offsetTop ?? 0)
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [active, lines])
  return <div className="lyrics-lines" ref={list} style={{ transform: `translateY(${-offset}px)` }}>
    {lines.map((line, index) => <p key={index} className={index === active ? 'active' : index < active ? 'past' : ''} aria-current={index === active || undefined}>{line.text || '♪'}</p>)}
  </div>
}

/** Scenes of the current song, or null while the lyrics should be shown. */
function useSongScenes(session: MediaSession | null, coverColor: string | undefined, always: boolean, withoutLyrics: boolean): { list: Scene[]; waiting: boolean } | null {
  const [chosen, setChosen] = useState<{ song: string; scenes: Scene[] } | null>(null)
  const [settled, setSettled] = useState<string | null>(null)
  const song = session?.title ? songId(session) : null
  // The title, the length and the cover of a new song can arrive apart, and songs can be skipped quickly.
  useEffect(() => {
    if (!song) return
    const timer = window.setTimeout(() => setSettled(song), 900)
    return () => window.clearTimeout(timer)
  }, [song])
  const latest = useRef({ session, coverColor })
  latest.current = { session, coverColor }
  const wanted = always || withoutLyrics
  useEffect(() => {
    if (!song || !wanted || settled !== song || chosen?.song === song) return
    setChosen({ song, scenes: scenesForSong(latest.current.session!, latest.current.coverColor) })
  }, [song, wanted, settled, chosen])
  // With the scenes always on, the last one stays until the next song has its own.
  return wanted && chosen && (always || chosen.song === song) ? { list: chosen.scenes, waiting: chosen.song !== song } : null
}

function useLyrics(session: MediaSession | null): LyricsResult | null {
  const [loaded, setLoaded] = useState<{ key: string; result: LyricsResult } | null>(null)
  const [visible, setVisible] = useState(() => !document.hidden)
  useEffect(() => {
    const update = () => setVisible(!document.hidden)
    document.addEventListener('visibilitychange', update)
    return () => document.removeEventListener('visibilitychange', update)
  }, [])
  const key = session?.title && session.durationSeconds > 0 ? JSON.stringify([session.title, session.artist, session.albumTitle, Math.round(session.durationSeconds)]) : null
  const ready = loaded?.key === key && loaded?.result.status !== 'error'
  useEffect(() => {
    if (!key || !visible || ready) return
    const [title, artist, album, durationSeconds] = JSON.parse(key) as [string, string, string, number]
    let stopped = false
    const load = async () => {
      const result = await window.sidehum.getLyrics({ title, artist, album, durationSeconds }).catch((): LyricsResult => ({ status: 'error', lines: [] }))
      if (stopped) return
      setLoaded({ key, result })
      if (result.status === 'error') timer = window.setTimeout(load, 30_000)
    }
    // The title and the length of a new song can arrive apart, and songs can be skipped quickly.
    let timer = window.setTimeout(load, 900)
    return () => { stopped = true; window.clearTimeout(timer) }
  }, [key, visible, ready])
  return loaded?.key === key ? loaded?.result ?? null : null
}
