import { useEffect, useRef } from 'react'
import { extrapolatedPosition } from '../../../shared/media'
import type { MediaSession } from '../../../shared/types'
import { dither, Pixels } from '../lib/pixelArt'
import { drawScene, type Scene } from '../lib/pixelScenes'
import { SCENE_SECONDS } from '../lib/sceneChoice'

const FRAME_MS = 100
const PIXEL_SIZE = 2
const CHANGE_SECONDS = 1.2

/**
 * Plays the scenes of a song. They move only while the song plays, and the part of the song decides which one is shown.
 * While `waiting`, the scenes still belong to the last song, so the one on the screen stays.
 */
export function PixelScene({ scenes, waiting, session, label }: { scenes: Scene[]; waiting: boolean; session: MediaSession; label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const latest = useRef({ session, waiting })
  latest.current = { session, waiting }
  // Kept between songs and pauses, so that one scene melts into the next.
  const view = useRef<{ clock: number; part: number; scene: Scene | null; before: Scene | null; changedAt: number }>({ clock: 0, part: 0, scene: null, before: null, changedAt: 0 })
  const playing = session.playbackStatus === 'playing'

  useEffect(() => {
    const element = canvas.current
    const panel = element?.parentElement
    const context = element?.getContext('2d')
    if (!element || !panel || !context) return
    const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
    const moving = playing && !still
    const state = view.current
    let front: Pixels | null = null, back: Pixels | null = null
    let timer = 0, last = performance.now()

    const measure = () => {
      const { width, height } = panel.getBoundingClientRect()
      if (!width || !height) { front = null; return }
      // Every square has the same number of real pixels, also when Windows enlarges the screen.
      const ratio = window.devicePixelRatio || 1, cell = Math.max(1, Math.round(PIXEL_SIZE * ratio))
      const columns = Math.ceil(width * ratio / cell), rows = Math.ceil(height * ratio / cell)
      if (front?.width !== columns || front.height !== rows) {
        front = new Pixels(columns, rows)
        back = new Pixels(columns, rows)
        element.width = columns
        element.height = rows
      }
      element.style.width = `${columns * cell / ratio}px`
      element.style.height = `${rows * cell / ratio}px`
      draw()
    }
    const draw = () => {
      if (!front || !back) return
      const position = extrapolatedPosition(latest.current.session), part = Math.floor(position / SCENE_SECONDS)
      // The position is corrected by a fraction of a second now and then, which must not bring the last scene back.
      if (!latest.current.waiting && (part > state.part || position < state.part * SCENE_SECONDS - 3)) state.part = part
      const scene = scenes[state.part % scenes.length]!
      if (scene !== state.scene) {
        state.before = moving ? state.scene : null
        state.scene = scene
        state.changedAt = state.clock
      }
      drawScene(front, scene, state.clock)
      const change = (state.clock - state.changedAt) / CHANGE_SECONDS
      if (state.before && change < 1) {
        drawScene(back, state.before, state.clock)
        const from = new Uint32Array(back.data.buffer), to = new Uint32Array(front.data.buffer)
        for (let index = 0; index < to.length; index += 1) if (dither(index % front.width, Math.floor(index / front.width)) > change) to[index] = from[index]!
      } else state.before = null
      const image = context.createImageData(front.width, front.height)
      image.data.set(front.data)
      context.putImageData(image, 0, 0)
    }
    const run = () => {
      window.clearInterval(timer)
      last = performance.now()
      if (!moving || document.hidden) return
      timer = window.setInterval(() => {
        const now = performance.now()
        state.clock += Math.min(0.25, (now - last) / 1000)
        last = now
        draw()
      }, FRAME_MS)
    }

    measure()
    run()
    // The panel also changes width when a battery appears, without any change in the window.
    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure)
    observer?.observe(panel)
    window.addEventListener('resize', measure)
    document.addEventListener('visibilitychange', run)
    return () => {
      window.clearInterval(timer)
      observer?.disconnect()
      window.removeEventListener('resize', measure)
      document.removeEventListener('visibilitychange', run)
    }
  }, [scenes, playing])

  return <canvas className="pixel-scene" ref={canvas} role="img" aria-label={label} />
}
