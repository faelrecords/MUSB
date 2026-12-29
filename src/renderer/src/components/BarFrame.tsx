import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { BAR_SIZES, barSize, isHorizontal, sizeKey } from '../../../shared/defaults'
import type { BarDragStep, BarDragView, Settings } from '../../../shared/types'
import { useTexts } from '../lib/texts'

/** The mouse moves this much before the bar comes along, so that a click never moves it. */
const DRAG_START = 8
const KEY_STEP = 10
/** The arrow that makes the bar larger, and the one that makes it smaller. */
const GROW_KEYS = { top: ['ArrowDown', 'ArrowUp'], bottom: ['ArrowUp', 'ArrowDown'], left: ['ArrowRight', 'ArrowLeft'], right: ['ArrowLeft', 'ArrowRight'] }

/** The cover, the title and the empty spaces move the bar. What is used with the mouse, and the text of the cards, does not. */
function movesTheBar({ target, nativeEvent }: PointerEvent): boolean {
  if (!(target instanceof Element) || target.closest('button, input')) return false
  if (target.closest('.media-main')) return true
  // The scrollbar is part of the element that scrolls.
  return !target.closest('.card, .lyrics-panel, .panel-mixer') && nativeEvent.offsetX <= (target.clientWidth || Infinity)
}

/** Holds the bar and lets the person drag it to another place, or drag its inner border. `children` receives its size at each moment. */
export function BarFrame({ settings, onToast, children }: { settings: Settings; onToast(message: string): void; children(size: number): ReactNode }) {
  const { bar, common } = useTexts()
  const { edge, barLocked } = settings
  const frame = useRef<HTMLDivElement>(null)
  const [drag, setDrag] = useState<BarDragView | null>(null)
  /** The button of the mouse is down. The bar is only dragged once `moving`. */
  const held = useRef<{ kind: BarDragView['kind']; x: number; y: number; moving: boolean; asking: boolean } | null>(null)
  const size = drag?.kind === 'size' ? drag.size : barSize(settings)
  const limits = BAR_SIZES[sizeKey(edge)]

  const send = (step: BarDragStep, by?: number) => window.sidehum.dragBar(step, by).catch(() => onToast(common.notSaved))
  const cancel = () => {
    held.current = null
    void send('cancel')
  }
  // It may also end outside this page, for example when the bar is hidden by the shortcut.
  useEffect(() => window.sidehum.onBarDrag(next => {
    if (!next) held.current = null
    setDrag(next)
  }), [])

  const hold = (kind: BarDragView['kind']) => (event: PointerEvent<HTMLElement>) => {
    if (event.button !== 0 || held.current || barLocked) return
    if (kind === 'place' && !movesTheBar(event)) return
    // The border is inside the frame, and must not also move the bar.
    event.stopPropagation()
    event.currentTarget.setPointerCapture?.(event.pointerId)
    held.current = { kind, x: event.screenX, y: event.screenY, moving: kind === 'size', asking: false }
    if (kind === 'size') void send('size')
  }
  const follow = (event: PointerEvent) => {
    const now = held.current
    if (!now) return
    if (!now.moving) {
      if (Math.hypot(event.screenX - now.x, event.screenY - now.y) < DRAG_START) return
      now.moving = true
      void send('place')
    }
    // One answer at a time is enough, because the position is read when the question arrives.
    if (now.asking) return
    now.asking = true
    void send('move').then(() => { now.asking = false })
  }
  const release = () => {
    const now = held.current
    held.current = null
    if (!now?.moving) return
    void send('move')
    void send('drop')
  }
  const pointer = { onPointerMove: follow, onPointerUp: release, onPointerCancel: () => { if (held.current) cancel() }, onLostPointerCapture: () => { if (held.current) cancel() } }

  useEffect(() => {
    if (!drag) return
    const stop = (event: globalThis.KeyboardEvent) => { if (event.key === 'Escape') cancel() }
    window.addEventListener('keydown', stop)
    return () => window.removeEventListener('keydown', stop)
  }, [drag !== null])

  const [grow, shrink] = GROW_KEYS[edge]
  const nudge = (event: KeyboardEvent) => {
    if (event.key !== grow && event.key !== shrink) return
    event.preventDefault()
    void send('nudge', event.key === grow ? KEY_STEP : -KEY_STEP)
  }
  const saveNudge = (event: KeyboardEvent) => { if (event.key === grow || event.key === shrink) void send('drop') }

  return <div ref={frame} className={`bar-frame edge-${edge}${drag ? ` dragging-${drag.kind}` : ''}${barLocked ? '' : ' movable'}`} style={{ '--bar-size': `${size}px` } as CSSProperties} onPointerDown={hold('place')} {...pointer}>
    {children(size)}
    {!barLocked && <div className="bar-handle" role="separator" tabIndex={0} aria-label={bar.size} title={bar.sizeHint} aria-orientation={isHorizontal(edge) ? 'horizontal' : 'vertical'}
      aria-valuenow={size} aria-valuemin={limits.min} aria-valuemax={limits.max}
      onPointerDown={hold('size')} onKeyDown={nudge} onKeyUp={saveNudge} onBlur={() => { if (!held.current) void send('drop') }}
      onDoubleClick={() => void window.sidehum.updateSettings({ [sizeKey(edge)]: limits.standard }).catch(() => onToast(common.notSaved))} />}
  </div>
}
