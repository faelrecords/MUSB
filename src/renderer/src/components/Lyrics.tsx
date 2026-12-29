import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Image, MicVocal } from 'lucide-react'
import { activeLyricsLine } from '../../../shared/lyrics'
import { extrapolatedPosition } from '../../../shared/media'
import type { AppSnapshot, LyricsLine, LyricsResult, MediaSession, PanelView } from '../../../shared/types'
import { useCoverColor } from '../lib/coverColor'
import type { Scene } from '../lib/pixelScenes'
import { scenesForSong, songId } from '../lib/sceneChoice'
import { useTexts } from '../lib/texts'
import { PixelScene } from './PixelScene'

interface LyricsPanelProps {
  session: MediaSession | null
  view: PanelView
  /** The person does not want lyrics here: only the scenes, which are made in this computer. */
  off?: boolean
  /** Something else is in this place. Nothing is searched meanwhile, and what was here comes back at once. */
  covered?: boolean
  idle?: string
  onState(state: AppSnapshot): void
  onToast(message: string): void
}

/** Lyrics of the song. Pixel art takes their place when there are none, or when the panel is clicked. */
export function LyricsPanel({ session, view, off = false, covered = false, idle, onState, onToast }: LyricsPanelProps) {
  const t = useTexts()
  const result = useLyrics(off || covered ? null : session)
  const background = useCoverColor(session?.artworkDataUrl ?? null)
  const withoutLyrics = result?.status === 'missing' || result?.status === 'instrumental'
  const scenes = useSongScenes(covered ? null : session, session?.artworkDataUrl ? background : undefined, off || view === 'scenes', withoutLyrics)
  const message = result && result.status !== 'synced' && result.status !== 'plain' ? t.lyrics[result.status] : t.lyrics.loading
  if (covered) return null
  let content = <p className="lyrics-message">{session ? off ? '' : message : idle ?? (off ? t.lyrics.idleScene : t.lyrics.idle)}</p>
  if (session && result?.status === 'synced') content = <SyncedLyrics session={session} lines={result.lines} />
  if (session && result?.status === 'plain') content = <div className="lyrics-plain" key={session.title}>{result.lines.map((line, index) => <p key={index}>{line.text || '\u00a0'}</p>)}</div>
  if (session && scenes) content = <PixelScene scenes={scenes.list} waiting={scenes.waiting} session={session} label={off ? t.lyrics.scene : `${withoutLyrics ? message : t.lyrics.hidden} ${t.lyrics.scene}`} />
  // Without lyrics there is nothing to switch to.
  const canSwitch = !!session && !off && !withoutLyrics
  const switchView = async () => {
    try { onState(await window.sidehum.updateSettings({ panelView: view === 'scenes' ? 'lyrics' : 'scenes' })) }
    catch { onToast(t.common.notSaved) }
  }
  const switchLabel = view === 'scenes' ? t.lyrics.showLyrics : t.lyrics.showScene
  return <section className={`lyrics-panel${background || scenes ? ' tinted' : ''}${canSwitch ? ' can-switch' : ''}`} aria-label={off ? t.settings.scenes : t.lyrics.title} style={background ? { backgroundColor: background } : undefined} onClick={canSwitch ? () => void switchView() : undefined}>
    {content}
    {/* The click reaches the panel, so the button only has to exist for the keyboard and to show what the click does. */}
    {canSwitch && <button className="lyrics-switch" type="button" aria-label={switchLabel} title={switchLabel}>{view === 'scenes' ? <MicVocal size={16} /> : <Image size={16} />}</button>}
  </section>
}

function SyncedLyrics({ session, lines }: { session: MediaSession; lines: LyricsLine[] }) {
  const [, redraw] = useState(0)
  const [offset, setOffset] = useState(0)
  const list = useRef<HTMLDivElement>(null)
  /** The line where the list stops, which is the first one until the lyrics start. */
  const here = (index: number) => index === Math.max(active, 0) ? 'here' : index === Math.max(active, 0) + 1 ? 'next' : ''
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
    if (typeof ResizeObserver === 'undefined' || !list.current) return
    // The bar also changes size without any change in the window.
    const observer = new ResizeObserver(measure)
    observer.observe(list.current)
    return () => observer.disconnect()
  }, [active, lines])
  return <div className="lyrics-window"><div className="lyrics-lines" ref={list} style={{ transform: `translateY(${-offset}px)` }}>
    {lines.map((line, index) => <p key={index} className={`${index === active ? 'active' : index < active ? 'past' : ''} ${here(index)}`.trim()} aria-current={index === active || undefined}>{line.text || '♪'}</p>)}
  </div></div>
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
