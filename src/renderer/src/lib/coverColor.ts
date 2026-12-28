import { useEffect, useState } from 'react'

const HUES = 24
// The lyrics are white and partly transparent, so the background has to stay dark enough to read them.
const MAX_LUMINANCE = 0.07
const MIN_LUMINANCE = 0.012
// Pure blue and red look dark to the formula above but glow on the screen.
const MAX_CHANNEL = 0.25

const toLinear = (value: number) => value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4
const toHex = (value: number) => Math.round((value <= 0.0031308 ? value * 12.92 : 1.055 * value ** (1 / 2.4) - 0.055) * 255).toString(16).padStart(2, '0')

/** Main colour of a cover (RGBA pixels), dark enough for white text. Null when there is nothing to see in it. */
export function coverColor(pixels: Uint8ClampedArray): string | null {
  // One group per hue, plus one with every pixel for covers that have almost no colour.
  const groups = Array.from({ length: HUES + 1 }, () => ({ weight: 0, r: 0, g: 0, b: 0 }))
  const everything = groups[HUES]!
  for (let index = 0; index + 3 < pixels.length; index += 4) {
    if (pixels[index + 3]! < 128) continue
    const r = pixels[index]! / 255, g = pixels[index + 1]! / 255, b = pixels[index + 2]! / 255
    const max = Math.max(r, g, b), chroma = max - Math.min(r, g, b)
    const add = (group: typeof everything, weight: number) => { group.weight += weight; group.r += r * weight; group.g += g * weight; group.b += b * weight }
    add(everything, 1)
    if (!chroma) continue
    const sector = max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4
    // Vivid pixels count more, but a large area still wins over a small bright detail.
    add(groups[Math.round(sector * HUES / 6) % HUES]!, chroma)
  }
  if (!everything.weight) return null
  // Neighbours are counted together, so a colour that falls between two groups is not split.
  const hues = groups.slice(0, HUES).map((group, index, all) => [all[(index + HUES - 1) % HUES]!, group, all[(index + 1) % HUES]!].reduce((sum, item) => ({ weight: sum.weight + item.weight, r: sum.r + item.r, g: sum.g + item.g, b: sum.b + item.b })))
  const strongest = hues.reduce((best, group) => group.weight > best.weight ? group : best)
  const chosen = strongest.weight / everything.weight >= 0.02 ? strongest : everything
  const linear = [chosen.r, chosen.g, chosen.b].map(value => toLinear(value / chosen.weight))
  const luminance = linear[0]! * 0.2126 + linear[1]! * 0.7152 + linear[2]! * 0.0722
  const darken = Math.min(1, MAX_LUMINANCE / luminance, MAX_CHANNEL / Math.max(...linear))
  const lighten = Math.max(0, MIN_LUMINANCE - luminance)
  return `#${linear.map(value => toHex(Math.min(1, value * darken + lighten))).join('')}`
}

/** Colour of the current cover. Undefined when there is no cover, so the style sheet decides. */
export function useCoverColor(artworkDataUrl: string | null): string | undefined {
  const [color, setColor] = useState<string>()
  useEffect(() => {
    if (!artworkDataUrl) {
      // The cover can arrive a little after the title: keep the last colour instead of blinking.
      const timer = window.setTimeout(() => setColor(undefined), 2500)
      return () => window.clearTimeout(timer)
    }
    const image = new Image()
    image.onload = () => setColor(readImage(image) ?? undefined)
    image.onerror = () => setColor(undefined)
    image.src = artworkDataUrl
    return () => { image.onload = image.onerror = null }
  }, [artworkDataUrl])
  return color
}

function readImage(image: HTMLImageElement): string | null {
  const size = 48
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return null
  context.drawImage(image, 0, 0, size, size)
  return coverColor(context.getImageData(0, 0, size, size).data)
}
