import type { Point, Rectangle } from 'electron'
import { BAR_SIZES, barSize, clampSize, isHorizontal, sizeKey } from '../shared/defaults'
import type { BarDragStep, BarDragView, Settings, SidebarEdge } from '../shared/types'

export interface Screen { id: number; bounds: Rectangle; workArea: Rectangle }

/** Moves smaller than this are a shaky click on the border, not a new size. */
const SHAKE = 3

const inside = ({ x, y }: Point, area: Rectangle) => x >= area.x && x < area.x + area.width && y >= area.y && y < area.y + area.height

/** How much a bar at this edge grows when the mouse goes from one point to the other. */
export function growth(edge: SidebarEdge, from: Point, to: Point): number {
  const along = isHorizontal(edge) ? to.y - from.y : to.x - from.x
  return edge === 'top' || edge === 'left' ? along : -along
}

/** The edge nearest to the mouse. Distances are parts of the screen, so that a wide one does not favour the top and the bottom. */
export function nearestEdge({ x, y }: Point, { bounds }: Screen): SidebarEdge {
  const across = (x - bounds.x) / bounds.width, down = (y - bounds.y) / bounds.height
  const distances: [SidebarEdge, number][] = [['top', down], ['bottom', 1 - down], ['left', across], ['right', 1 - across]]
  return distances.reduce((nearest, item) => item[1] < nearest[1] ? item : nearest)[0]
}

/** The strip of an area that a bar takes at one of its edges. */
export function strip(area: Rectangle, edge: SidebarEdge, size: number): Rectangle {
  if (isHorizontal(edge)) return { ...area, y: edge === 'top' ? area.y : area.y + area.height - size, height: size }
  return { ...area, x: edge === 'left' ? area.x : area.x + area.width - size, width: size }
}

/** The free area as it will be when the bar leaves the edge where it is now. */
export function areaWithoutBar(area: Rectangle, edge: SidebarEdge, size: number): Rectangle {
  if (isHorizontal(edge)) return { ...area, y: edge === 'top' ? area.y - size : area.y, height: area.height + size }
  return { ...area, x: edge === 'left' ? area.x - size : area.x, width: area.width + size }
}

/** What the drag needs from the app, so that it can be tested without windows. */
export interface DragHost {
  settings(): Settings
  bar(): { screen: Screen; bounds: Rectangle }
  cursor(): Point
  screenAt(point: Point): Screen
  /** Gives the window the size of the bar, or the largest one while `stretched`. */
  fit(): void
  /** Shows where the bar will be, or nothing. */
  shadow(bounds: Rectangle | null): void
  tell(drag: BarDragView | null): void
  save(patch: Partial<Settings>): Promise<void>
}

type Target = { edge: SidebarEdge; displayId?: string }
type Drag = { kind: 'size'; from: number; size: number; at: Point } | { kind: 'place'; target: Target | null }

/**
 * Dragging the bar to another place, or its inner border to change its size.
 * The page only says when something happens: the mouse is read here, because the window changes under it.
 */
export class BarDrag {
  private drag: Drag | null = null
  /**
   * While the size changes, the window has the largest size and only its content follows the mouse.
   * Changing the window at each move makes the bar blink at the bottom and at the right.
   */
  stretched = false

  constructor(private readonly host: DragHost) {}

  async step(step: BarDragStep, by = 0): Promise<void> {
    if (step === 'size' || step === 'place') this.start(step)
    else if (step === 'move') this.follow()
    else if (step === 'nudge') this.nudge(by)
    else if (step === 'drop') await this.drop()
    else this.cancel()
  }

  private start(kind: Drag['kind']): void {
    if (this.drag || this.host.settings().barLocked) return
    const from = barSize(this.host.settings())
    this.drag = kind === 'size' ? { kind, from, size: from, at: this.host.cursor() } : { kind, target: null }
    this.host.tell(kind === 'size' ? { kind, size: from } : { kind })
  }

  private follow(): void {
    const { drag, host } = this
    if (!drag) return
    const point = host.cursor()
    if (drag.kind === 'size') {
      const more = growth(host.settings().edge, drag.at, point)
      if (this.stretched || Math.abs(more) >= SHAKE) this.resize(drag, drag.from + more)
      return
    }
    const bar = host.bar()
    // Over itself the bar stays. The mouse starts there, and near a corner another edge would already be the nearest.
    if (inside(point, bar.bounds)) {
      if (drag.target) host.shadow(null)
      drag.target = null
      return
    }
    const screen = host.screenAt(point), settings = host.settings()
    const edge = nearestEdge(point, screen), here = screen.id === bar.screen.id
    drag.target = here && edge === settings.edge ? null : { edge, ...(here ? {} : { displayId: String(screen.id) }) }
    host.shadow(drag.target && strip(here ? areaWithoutBar(screen.workArea, settings.edge, barSize(settings)) : screen.workArea, edge, barSize(settings, edge)))
  }

  /** The same change by the keyboard. It is saved when the key is released, so that the other windows move only once. */
  private nudge(by: number): void {
    this.start('size')
    if (this.drag?.kind === 'size') this.resize(this.drag, this.drag.size + by)
  }

  private resize(drag: Extract<Drag, { kind: 'size' }>, wanted: number): void {
    const size = clampSize(this.host.settings().edge, wanted)
    if (size === drag.size) return
    drag.size = size
    this.host.tell({ kind: 'size', size })
    if (this.stretched) return
    this.stretched = true
    this.host.fit()
  }

  private async drop(): Promise<void> {
    const { drag, host } = this
    if (!drag) return
    this.drag = null
    host.shadow(null)
    const patch: Partial<Settings> | null = drag.kind === 'place' ? drag.target : drag.size === drag.from ? null : { [sizeKey(host.settings().edge)]: drag.size }
    try {
      const saving = patch && host.save(patch)
      // The new size is already in the settings, and the window has not been placed yet.
      this.stretched = false
      await saving
    } finally {
      if (!this.drag) {
        host.tell(null)
        host.fit()
      }
    }
  }

  /** Any end that is not a drop: nothing is saved, and the bar goes back to how it was. */
  cancel(): void {
    if (!this.drag) return
    this.drag = null
    this.stretched = false
    this.host.shadow(null)
    this.host.tell(null)
    this.host.fit()
  }
}

/** The size of the window, which is larger than the bar while its size changes. */
export function windowSize(settings: Settings, stretched: boolean): number {
  return stretched ? BAR_SIZES[sizeKey(settings.edge)].max : barSize(settings)
}
