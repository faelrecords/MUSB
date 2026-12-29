import type { Rectangle } from 'electron'

/**
 * The bar only leaves the chosen monitor while it is disconnected, and comes back when it returns.
 * Without a choice, it follows the primary monitor of Windows.
 */
export function chooseDisplay<T extends { id: number }>(displays: T[], primary: T, chosenId: string | null): T {
  return displays.find(display => String(display.id) === chosenId) ?? primary
}

/** From left to right and then from top to bottom, so that the numbers match what the person sees on the desk. */
export function inDeskOrder<T extends { bounds: Rectangle }>(displays: T[]): T[] {
  return [...displays].sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y)
}

export const sameBounds = (a: Rectangle, b: Rectangle) => a.x === b.x && a.y === b.y && a.width === b.width && a.height === b.height

/** Moves a window into the free area of the screen, and only shrinks it when it does not fit. */
export function fitInside(bounds: Rectangle, area: Rectangle): Rectangle {
  const width = Math.min(bounds.width, area.width), height = Math.min(bounds.height, area.height)
  return {
    x: Math.round(Math.max(area.x, Math.min(bounds.x, area.x + area.width - width))),
    y: Math.round(Math.max(area.y, Math.min(bounds.y, area.y + area.height - height))),
    width,
    height
  }
}
