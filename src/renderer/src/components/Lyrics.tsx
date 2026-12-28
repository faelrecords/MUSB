import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { activeLyricsLine } from '../../../shared/lyrics'
import { extrapolatedPosition } from '../../../shared/media'
import type { LyricsLine, LyricsResult, MediaSession } from '../../../shared/types'
import { useCoverColor } from '../lib/coverColor'

const messages = {
  loading: 'Buscando a letra…',
  missing: 'Não encontrei a letra desta música.',
  instrumental: 'Música instrumental.',
  error: 'Sem conexão com o serviço de letras.'
}

export function LyricsPanel({ session }: { session: MediaSession | null }) {
  const result = useLyrics(session)
  const background = useCoverColor(session?.artworkDataUrl ?? null)
  let content = <p className="lyrics-message">{session ? messages[result?.status as keyof typeof messages] || messages.loading : 'A letra aparece aqui quando uma música tocar.'}</p>
  if (session && result?.status === 'synced') content = <SyncedLyrics session={session} lines={result.lines} />
  if (session && result?.status === 'plain') content = <div className="lyrics-plain" key={session.title}>{result.lines.map((line, index) => <p key={index}>{line.text || '\u00a0'}</p>)}</div>
  return <section className="lyrics-panel" aria-label="Letra da música" style={background ? { backgroundColor: background } : undefined}>{content}</section>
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
      const result = await window.musb.getLyrics({ title, artist, album, durationSeconds }).catch((): LyricsResult => ({ status: 'error', lines: [] }))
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
