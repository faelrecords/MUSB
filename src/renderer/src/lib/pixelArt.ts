/** Colours are plain numbers, 0xRRGGBB. */
export type Color = number

const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map(value => (value + 0.5) / 16)
/** Threshold from 0 to 1 of the ordered pattern that mixes two colours in pixel art. */
export const dither = (x: number, y: number) => BAYER[(y & 3) * 4 + (x & 3)]!

export const clamp = (value: number, min = 0, max = 1) => Math.min(max, Math.max(min, value))
export const wrap = (value: number, size: number) => ((value % size) + size) % size

export function mix(a: Color, b: Color, amount: number): Color {
  const channel = (shift: number) => Math.round(((a >> shift) & 255) + (((b >> shift) & 255) - ((a >> shift) & 255)) * clamp(amount))
  return (channel(16) << 16) | (channel(8) << 8) | channel(0)
}

/** Colour of a surface under a coloured light. */
export function shade(color: Color, light: Color): Color {
  const channel = (shift: number) => Math.round(((color >> shift) & 255) * ((light >> shift) & 255) / 255)
  return (channel(16) << 16) | (channel(8) << 8) | channel(0)
}

/** Always the same number from 0 to 1 for the same pair, so a scene can be drawn again at any moment. */
export function noise(seed: number, index: number): number {
  let value = Math.imul(seed ^ Math.imul(Math.floor(index) + 0x9e3779b9, 0x85ebca6b), 0xc2b2ae35)
  value = Math.imul(value ^ (value >>> 15), 0x2c1b3c6d)
  value = Math.imul(value ^ (value >>> 12), 0x297a2d39)
  return ((value ^ (value >>> 15)) >>> 0) / 4294967296
}

export function hashText(text: string): number {
  let hash = 2166136261
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619)
  return hash >>> 0
}

/** A small picture in memory. Drawing outside of it, or outside of the current window, is ignored. */
export class Pixels {
  readonly data: Uint8ClampedArray
  private left = 0
  private top = 0
  private right: number
  private bottom: number

  constructor(readonly width: number, readonly height: number) {
    this.data = new Uint8ClampedArray(width * height * 4).fill(255)
    this.right = width
    this.bottom = height
  }

  /** Limits the drawing to a rectangle, such as the glass of a window. */
  within(x: number, y: number, width: number, height: number, draw: () => void): void {
    const before = [this.left, this.top, this.right, this.bottom] as const
    this.left = Math.max(this.left, Math.floor(x))
    this.top = Math.max(this.top, Math.floor(y))
    this.right = Math.min(this.right, Math.floor(x) + Math.floor(width))
    this.bottom = Math.min(this.bottom, Math.floor(y) + Math.floor(height))
    draw()
    ;[this.left, this.top, this.right, this.bottom] = before
  }

  set(x: number, y: number, color: Color, alpha = 1): void {
    x = Math.floor(x); y = Math.floor(y)
    if (x < this.left || y < this.top || x >= this.right || y >= this.bottom) return
    const at = (y * this.width + x) * 4
    const data = this.data
    data[at] = data[at]! + (((color >> 16) & 255) - data[at]!) * alpha
    data[at + 1] = data[at + 1]! + (((color >> 8) & 255) - data[at + 1]!) * alpha
    data[at + 2] = data[at + 2]! + ((color & 255) - data[at + 2]!) * alpha
  }

  rect(x: number, y: number, width: number, height: number, color: Color, alpha = 1): void {
    x = Math.floor(x); y = Math.floor(y)
    const right = Math.min(this.right, x + Math.round(width)), bottom = Math.min(this.bottom, y + Math.round(height))
    for (let row = Math.max(y, this.top); row < bottom; row += 1) for (let column = Math.max(x, this.left); column < right; column += 1) this.set(column, row, color, alpha)
  }

  disc(x: number, y: number, radius: number, color: Color, alpha = 1): void {
    x = Math.floor(x); y = Math.floor(y)
    const reach = Math.ceil(radius)
    for (let row = -reach; row <= reach; row += 1) for (let column = -reach; column <= reach; column += 1) {
      if (row * row + column * column <= radius * radius + radius * 0.6) this.set(x + column, y + row, color, alpha)
    }
  }

  /** Light around a lamp, in three steps so that it still looks like pixel art. */
  glow(x: number, y: number, radius: number, color: Color, strength = 0.3): void {
    for (const step of [1, 0.66, 0.36]) this.disc(x, y, radius * step, color, strength / 3)
  }

  line(x0: number, y0: number, x1: number, y1: number, color: Color, alpha = 1): void {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1)
    for (let step = 0; step <= steps; step += 1) this.set(Math.round(x0 + (x1 - x0) * step / steps), Math.round(y0 + (y1 - y0) * step / steps), color, alpha)
  }

  /** Draws rows of text, where each letter is a colour of the list and everything else is transparent. */
  sprite(x: number, y: number, rows: string[], colors: Record<string, Color>, flip = false): void {
    rows.forEach((row, line) => {
      for (let column = 0; column < row.length; column += 1) {
        const color = colors[row[column]!]
        if (color !== undefined) this.set(x + (flip ? row.length - 1 - column : column), y + line, color)
      }
    })
  }

  /** Vertical fade between colours, with the dotted pattern only where one band meets the next. */
  fade(top: number, bottom: number, stops: Color[]): void {
    const bands = stops.flatMap((color, index) => index + 1 < stops.length ? [color, mix(color, stops[index + 1]!, 0.5)] : [color])
    for (let y = Math.max(0, Math.floor(top)); y < Math.min(this.height, bottom); y += 1) {
      const position = clamp((y - top) / Math.max(1, bottom - top - 1)) * (bands.length - 1)
      const band = Math.min(bands.length - 2, Math.floor(position))
      const amount = (position - band - 0.5) * 1.7 + 0.5
      for (let x = 0; x < this.width; x += 1) this.set(x, y, amount > dither(x, y) ? bands[band + 1]! : bands[band]!)
    }
  }

  mirror(): void {
    const row = new Uint32Array(this.data.buffer)
    for (let y = 0; y < this.height; y += 1) row.subarray(y * this.width, (y + 1) * this.width).reverse()
  }
}
