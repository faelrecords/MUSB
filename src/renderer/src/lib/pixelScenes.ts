import { clamp, dither, mix, noise, shade, wrap, type Color, type Pixels } from './pixelArt'

export const places = ['city', 'cabin', 'sea', 'room', 'train', 'street', 'space', 'tree', 'road', 'camp'] as const
export const dayTimes = ['day', 'sunset', 'night'] as const
export const weathers = ['clear', 'rain', 'snow', 'petals', 'leaves'] as const
export type Place = typeof places[number]
export type DayTime = typeof dayTimes[number]
export type Weather = typeof weathers[number]

/** The seed decides everything else: shapes, positions, colours and details. */
export interface Scene { place: Place; time: DayTime; weather: Weather; seed: number }

interface Stage {
  p: Pixels
  w: number
  h: number
  /** Seconds since the scene started. */
  t: number
  seed: number
  time: DayTime
  weather: Weather
  sky: Color[]
  /** Colour of the air near the horizon. Distant things fade into it. */
  haze: Color
  snowy: boolean
  /** Random number from 0 to 1 that belongs to this scene. */
  r(index: number): number
  pick<T>(index: number, options: readonly T[]): T
  /** Colour under the light of the hour. The second value is the distance, from 0 to 1. */
  lit(color: Color, distance?: number): Color
  /** Same, for people and animals, which keep part of their own colour to stand out in the dark. */
  seen(color: Color): Color
}

const SKIES: Record<DayTime, Color[][]> = {
  night: [
    [0x0a0d28, 0x141b47, 0x28336f, 0x4c539c],
    [0x120a2b, 0x2a1650, 0x4e2a78, 0x87509a],
    [0x06131f, 0x0d293c, 0x18495a, 0x3a7c80],
    [0x0b0a1c, 0x1c1a3c, 0x3a2f5e, 0x7a4a6c]
  ],
  sunset: [
    [0x2b1b4e, 0x6b2f6b, 0xc2536f, 0xf2936a, 0xffcf87],
    [0x243b63, 0x5f5b8a, 0xb9789a, 0xf2a79a, 0xffdcb0],
    [0x3a1a35, 0x7d2a3f, 0xcf4f3f, 0xf08c45, 0xffd070],
    [0x1f2a55, 0x51407e, 0x9a5a96, 0xe8848f, 0xffc4a0]
  ],
  day: [
    [0x3a78a8, 0x63a3c4, 0x9accd6, 0xdcecdc],
    [0x3f8296, 0x79b4b2, 0xbcdac2, 0xf3ebc8],
    [0x5a74b0, 0x8f9fd0, 0xc8c3e0, 0xf3dfe2],
    [0x2f6aa0, 0x5a9ccb, 0xa6d3e8, 0xf4f1e1]
  ]
}
const LIGHT: Record<DayTime, Color> = { night: 0x5a659f, sunset: 0xcf929a, day: 0xffffff }
const OVERCAST: Record<DayTime, Color> = { night: 0x1d2536, sunset: 0x5c566c, day: 0x8797a2 }
const WINTER: Record<DayTime, Color> = { night: 0x3b4875, sunset: 0xa58fae, day: 0xc6d3df }
const LAMP = 0xffd08a
const SNOW = 0xf2f6ff
const CATS = [0x3a3242, 0xe0914a, 0xe9e3da, 0x7d7887]

export function drawScene(p: Pixels, scene: Scene, t: number): void {
  const { seed, time, weather } = scene
  const r = (index: number) => noise(seed, index)
  const pick = <T,>(index: number, options: readonly T[]) => options[Math.floor(r(index) * options.length)]!
  const ambient = weather === 'rain' ? shade(LIGHT[time], 0xc4ccd8) : LIGHT[time]
  const sky = pick(1, SKIES[time]).map(color => weather === 'rain' ? mix(color, OVERCAST[time], 0.6) : weather === 'snow' ? mix(color, WINTER[time], 0.32) : color)
  const haze = mix(sky[sky.length - 1]!, sky[sky.length - 2]!, 0.35)
  const s: Stage = { p, w: p.width, h: p.height, t, seed, time, weather, sky, haze, r, pick, snowy: weather === 'snow', seen: color => mix(shade(color, ambient), color, time === 'night' ? 0.42 : 0.2), lit: (color, distance = 0) => mix(shade(color, ambient), haze, distance) }
  painters[scene.place](s)
  if (r(0) < 0.5) p.mirror()
}

const painters: Record<Place, (s: Stage) => void> = { city, cabin, sea, room, train, street, space, tree, road, camp }

// ---------------------------------------------------------------- sky and weather

function backdrop(s: Stage, horizon: number, x = s.w * (0.14 + s.r(2) * 0.66)): void {
  const { p, w, h, t } = s
  p.fade(0, horizon, s.sky)
  if (s.time === 'night' && s.weather !== 'rain') stars(s, horizon * 0.85, s.snowy ? 0.5 : 1)
  if (s.weather !== 'rain') {
    const y = h * (0.16 + s.r(3) * 0.14)
    if (s.time === 'night') moon(s, x, y, 4 + s.r(4) * 3)
    if (s.time === 'day') { p.glow(x, y, 12, 0xfff6d5, 0.45); p.disc(x, y, 4, 0xfffbe6) }
    if (s.time === 'sunset') {
      const radius = 7 + s.r(4) * 4
      const sun = horizon - radius * (0.2 + s.r(5) * 0.9)
      p.glow(x, sun, radius * 2.1, 0xffe0a0, 0.4)
      p.disc(x, sun, radius, 0xfff0c0)
      // Thin clouds cross the sun.
      for (let bar = 0; bar < 3; bar += 1) p.rect(x - radius - 3, sun + radius * (0.1 + bar * 0.32), radius * 2 + 6, 1, s.sky[s.sky.length - 2]!, 0.75)
    }
  }
  const amount = s.weather === 'rain' ? 7 : 2 + Math.floor(s.r(6) * 3)
  const light = mix(s.haze, s.time === 'day' ? 0xffffff : s.sky[s.sky.length - 1]!, s.time === 'day' ? 0.75 : 0.45)
  for (let index = 0; index < amount * Math.max(1, w / 180); index += 1) {
    const size = 5 + s.r(20 + index) * 9
    const range = w + size * 8
    cloud(s, wrap(s.r(40 + index) * range + t * (0.5 + s.r(60 + index) * 0.9), range) - size * 4, h * (0.08 + s.r(80 + index) * 0.34), size, mix(light, s.sky[1]!, s.weather === 'rain' ? 0.45 : 0.15), index)
  }
}

function cloud(s: Stage, x: number, y: number, size: number, color: Color, index: number): void {
  const { p } = s
  const puffs = 4
  for (const [lift, tone, alpha] of [[0, mix(color, s.sky[1]!, 0.35), 0.75], [1, color, 0.85]] as const) p.within(0, 0, s.w, y + 1 - lift, () => {
    for (let puff = 0; puff < puffs; puff += 1) p.disc(x + (puff - (puffs - 1) / 2) * size * 0.75, y - lift, size * (0.22 + 0.3 * Math.sin((puff + 0.7) / puffs * Math.PI) * (0.7 + s.r(100 + index * 7 + puff) * 0.6)), tone, alpha)
  })
}

function stars(s: Stage, bottom: number, amount: number): void {
  const { p, w, t } = s
  for (let index = 0; index < w * bottom / 75 * amount; index += 1) {
    const x = s.r(200 + index * 3) * w, y = s.r(201 + index * 3) ** 1.4 * bottom, kind = s.r(202 + index * 3)
    const shine = 0.35 + 0.55 * kind + 0.25 * Math.sin(t * (0.6 + kind * 1.6) + index * 2.4)
    p.set(x, y, 0xeaf0ff, clamp(shine))
    if (kind > 0.95) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) p.set(x + dx, y + dy, 0xcfdcff, clamp(shine) * 0.4)
  }
  // A shooting star now and then.
  const turn = Math.floor(t / 11), age = (t - turn * 11) / 0.9
  if (age < 1 && amount === 1) {
    const x = noise(s.seed, 9000 + turn) * w * 0.8 + age * 22, y = noise(s.seed, 9500 + turn) * bottom * 0.4 + age * 9
    p.line(x - 7, y - 3, x, y, 0xffffff, 0.75 * (1 - age))
  }
}

function moon(s: Stage, x: number, y: number, radius: number): void {
  const { p } = s
  x = Math.floor(x); y = Math.floor(y)
  p.glow(x, y, radius * 2.6, 0xcdd6ff, 0.32)
  const crescent = s.r(7) < 0.45
  const reach = Math.ceil(radius)
  for (let row = -reach; row <= reach; row += 1) for (let column = -reach; column <= reach; column += 1) {
    if (row * row + column * column > radius * radius + radius * 0.6) continue
    const shadow = (column - radius * 0.55) ** 2 + (row + radius * 0.25) ** 2
    if (crescent && shadow <= radius * radius * 0.85) continue
    p.set(x + column, y + row, !crescent && column + row > radius * 0.7 ? 0xd9d3bd : 0xf8f1d8)
  }
  if (!crescent) { p.disc(x - 2, y - 1, 0.8, 0xddd6bf); p.set(x + 1, y + 2, 0xddd6bf); p.set(x + 1, y - 2, 0xe4ddc6) }
}

function weatherLayer(s: Stage, width = s.w, height = s.h, left = 0, top = 0): void {
  const { p, t } = s
  const area = width * height
  if (s.weather === 'snow') for (let index = 0; index < area / 85; index += 1) {
    const depth = s.r(1000 + index), speed = 3.5 + depth * 6
    const x = wrap(s.r(1500 + index) * width - t * (1 + depth * 2) + Math.sin(t * 0.8 + index) * 1.8, width)
    const y = wrap(s.r(2000 + index) * height + t * speed, height + 3) - 2
    p.set(left + x, top + y, SNOW, 0.45 + depth * 0.55)
    if (depth > 0.86) { p.set(left + x + 1, top + y, SNOW, 0.8); p.set(left + x, top + y + 1, SNOW, 0.8); p.set(left + x + 1, top + y + 1, SNOW, 0.6) }
  }
  if (s.weather === 'rain') for (let index = 0; index < area / 110; index += 1) {
    const depth = s.r(1000 + index), length = 2 + Math.floor(depth * 4)
    const y = wrap(s.r(2000 + index) * (height + 8) + t * (48 + depth * 34), height + 8) - 8
    const x = wrap(s.r(1500 + index) * width - y * 0.22, width)
    for (let step = 0; step < length; step += 1) p.set(left + x - step * 0.22, top + y + step, 0xb9cdea, 0.2 + depth * 0.35)
  }
  if (s.weather === 'petals' || s.weather === 'leaves') {
    const colors = s.weather === 'petals' ? [0xffc9dc, 0xffa3c4, 0xffe6ee] : [0xe8893a, 0xd4552f, 0xf2bd55]
    for (let index = 0; index < area / 300; index += 1) {
      const speed = 3 + s.r(1000 + index) * 4
      const x = wrap(s.r(1500 + index) * width - t * (5 + speed) + Math.sin(t + index * 1.7) * 3, width + 4) - 2
      const y = wrap(s.r(2000 + index) * height + t * speed + Math.sin(t * 1.3 + index), height + 3) - 2
      const color = shade(colors[index % 3]!, s.time === 'night' ? 0xb0b4e0 : 0xffffff)
      p.set(left + x, top + y, color)
      const turn = Math.floor(t * 2.5 + index) % 3
      if (turn === 0) p.set(left + x + 1, top + y, color)
      if (turn === 1) p.set(left + x + 1, top + y + 1, color)
    }
  }
}

function fireflies(s: Stage, top: number, bottom: number): void {
  for (let index = 0; index < s.w / 16; index += 1) {
    const shine = Math.sin(s.t * (0.7 + s.r(3000 + index)) + index * 2)
    if (shine < 0) continue
    const x = s.r(3100 + index) * s.w + Math.sin(s.t * 0.4 + index) * 5, y = top + s.r(3200 + index) * (bottom - top) + Math.cos(s.t * 0.55 + index * 3) * 3
    s.p.disc(x, y, 1, 0xd8f07a, shine * 0.25)
    s.p.set(x, y, 0xf3ffb0, shine)
  }
}

// ---------------------------------------------------------------- pieces of landscape

interface RidgeOptions { salt: number; scroll?: number; round?: boolean; cap?: boolean; dark?: Color }
/** A line of hills or mountains, filled down to the bottom of the picture. */
function ridge(s: Stage, base: number, height: number, spacing: number, color: Color, { salt, scroll = 0, round = false, cap = false, dark = color }: RidgeOptions): void {
  for (let x = 0; x < s.w; x += 1) {
    const at = (x + scroll) / spacing, step = Math.floor(at), part = at - step
    const from = s.r(salt + step), to = s.r(salt + step + 1)
    const level = from + (to - from) * (round ? part * part * (3 - 2 * part) : part)
    const y = Math.round(base - height * level - (round ? 0 : s.r(salt + 500 + Math.floor(x + scroll)) * 0.9))
    const side = !round && to < from ? dark : color
    s.p.rect(x, y, 1, s.h - y, side)
    if (cap) {
      const snow = height * (level - 0.45) * 0.5 + s.r(salt + 700 + Math.floor(x + scroll)) * 2
      if (level > 0.45) s.p.rect(x, y, 1, Math.max(1, snow), mix(side, s.lit(SNOW, 0.2), side === dark ? 0.6 : 0.85))
    } else if (s.snowy) s.p.rect(x, y, 1, 1 + Math.floor(s.r(salt + 700 + Math.floor(x + scroll)) * 2), mix(side, s.lit(SNOW), 0.65))
  }
}

function pine(s: Stage, x: number, base: number, height: number, color: Color): void {
  x = Math.floor(x); base = Math.floor(base); height = Math.floor(height)
  s.p.rect(x, base - 2, 1, 2, mix(color, 0x1a1018, 0.5))
  for (let row = 0; row < height - 1; row += 1) {
    const half = Math.floor(row * 0.17 + (row % 4) * 0.7), y = base - height + row
    s.p.rect(x - half, y, half * 2 + 1, 1, color)
    s.p.rect(x + Math.ceil(half * 0.3), y, half - Math.ceil(half * 0.3) + 1, 1, mix(color, 0x0a0a18, 0.22))
    if (s.snowy && row % 4 < 2) s.p.rect(x - half, y, Math.max(1, half + (row % 4 ? 0 : 1)), 1, mix(color, s.lit(SNOW), 0.85))
  }
}

function pines(s: Stage, base: number, min: number, max: number, spacing: number, color: Color, salt: number, scroll = 0): void {
  for (let index = Math.floor(scroll / spacing) - 1; index * spacing - scroll < s.w + spacing; index += 1) {
    pine(s, index * spacing + s.r(salt + index) * spacing * 0.8 - scroll, base + s.r(salt + 300 + index) * 2, min + s.r(salt + 600 + index) * (max - min), color)
  }
}

interface SkylineOptions { salt: number; scroll?: number; width?: number; lights?: number; detail?: boolean }
function skyline(s: Stage, base: number, min: number, max: number, color: Color, { salt, scroll = 0, width = 11, lights = 0.3, detail = false }: SkylineOptions): void {
  const { p, t } = s
  const share = s.time === 'day' ? lights * 0.25 : s.time === 'sunset' ? lights * 0.7 : lights
  for (let index = Math.floor(scroll / width) - 1; index * width - scroll < s.w + width; index += 1) {
    const x = Math.floor(index * width - scroll), across = Math.floor(width * (0.75 + s.r(salt + index) * 0.6)), tall = Math.floor(min + s.r(salt + 200 + index) ** 1.4 * (max - min)), top = Math.floor(base - tall)
    const tone = mix(color, 0x0a0a18, s.r(salt + 400 + index) * 0.18)
    p.rect(x, top, across, s.h - top, tone)
    p.rect(x, top, 1, s.h - top, mix(tone, s.haze, 0.18))
    if (s.snowy) p.rect(x, top, across, 1, mix(tone, s.lit(SNOW), 0.8))
    const roof = s.r(salt + 600 + index)
    if (roof > 0.72) {
      p.rect(x + across / 2, top - 4, 1, 4, tone)
      if (Math.sin(t * 2.2 + index) > 0.2) p.set(x + across / 2, top - 5, 0xff5a5a)
    } else if (roof > 0.45) p.rect(x + 2, top - 2, across - 5, 2, tone)
    for (let y = top + 3; y < Math.min(base, s.h) - 1; y += 3) for (let column = x + 2; column < x + across - 1; column += detail ? 3 : 2) {
      const id = index * 977 + (column - x) * 31 + (y - top)
      // Each window turns on or off once in a while.
      if (s.r(salt + 5000 + id + Math.floor(t / 16 + s.r(id) * 9) * 101) > share) continue
      p.rect(column, y, detail ? 2 : 1, detail ? 2 : 1, mix(tone, s.r(id + 7) > 0.85 ? 0x9fd9ff : s.r(id + 7) > 0.4 ? LAMP : 0xffa85c, detail ? 0.95 : 0.75))
    }
  }
}

function smoke(s: Stage, x: number, y: number, color: Color, reach = 13): void {
  for (let puff = 0; puff < 6; puff += 1) {
    const age = wrap(s.t * 0.16 + puff / 6, 1)
    s.p.disc(x + age * reach * 0.6 + Math.sin(s.t * 0.8 + puff * 2) * age * 1.6, y - age * reach, 0.4 + age * reach * 0.15, color, 0.75 * (1 - age))
  }
}

function water(s: Stage, top: number, bottom: number, shineX: number | null, shine: Color): void {
  const { p, w, t } = s
  const deep = mix(s.sky[0]!, 0x0a1a30, 0.25), light = mix(s.sky[s.sky.length - 1]!, s.sky[1]!, 0.45)
  p.fade(top, bottom, [light, mix(light, deep, 0.6), deep])
  p.rect(0, top, w, 1, mix(light, 0xffffff, 0.2))
  for (let y = Math.floor(top) + 1; y < bottom; y += 1) {
    const near = (y - top) / (bottom - top)
    for (let index = 0; index < w / 26; index += 1) {
      const id = y * 57 + index
      const x = wrap(s.r(4000 + id) * (w + 12) + Math.sin(t * 0.5 + id) * 2 + t * (0.4 + near), w + 12) - 6
      if (Math.sin(t * 0.9 + id * 1.7) > 0.1) p.rect(x, y, 2 + near * 5 * s.r(4500 + id), 1, mix(light, 0xffffff, 0.25), 0.22 + 0.2 * near)
    }
    if (shineX === null) continue
    const half = 2 + near * 7
    for (let x = -Math.ceil(half); x <= half; x += 1) if (Math.sin(t * 2.1 + y * 1.9 + x * 0.55) + dither(x + 64, y) > 0.35 + Math.abs(x) / half * 0.75) p.set(shineX + x, y, shine, 0.85 - near * 0.3)
  }
}

// ---------------------------------------------------------------- people, animals and things

function cat(s: Stage, x: number, base: number, color: Color): void {
  x = Math.floor(x); base = Math.floor(base)
  const swing = Math.round(Math.sin(s.t * 1.4) * 1.4), blink = wrap(s.t, 5.2) < 0.3
  s.p.sprite(x, base - 9, [
    'x.....x',
    blink ? 'x.....x' : 'xx...xx',
    'xxxxxxx',
    'xxxxxxx',
    '.xxxxx.',
    '.xxxxxd',
    'xxxxxxd',
    'xxxxxxd',
    'xxxxxxd'
  ], { x: color, d: mix(color, 0x0a0a18, 0.25) })
  s.p.line(x + 7, base - 1, x + 9, base - 2, color)
  s.p.line(x + 9, base - 2, x + 10 + swing, base - 5, color)
}

function sleepingCat(s: Stage, x: number, base: number, color: Color): void {
  const breath = Math.sin(s.t * 1.3) > 0 ? 1 : 0
  const dark = mix(color, 0x0a0a18, 0.3)
  s.p.sprite(Math.floor(x), Math.floor(base) - 6, [
    breath ? 'x..x..xxxx...' : 'x..x.........',
    'xxxx.xxxxxxx..',
    'dxxdxxxxxxxxx.',
    'xxxxxxxxxxxxxd',
    'xxxxxxxxxxxxxd',
    '.xxxxddddddddd'
  ], { x: color, d: dark })
}

/** Someone with headphones, seen from behind. */
function listener(s: Stage, x: number, base: number): void {
  const nod = Math.sin(s.t * 3.4) > 0.55 ? 1 : 0
  const hair = s.seen(s.pick(301, [0x3a2530, 0x6b3a2a, 0x252a48, 0xa4603a])), coat = s.seen(s.pick(302, [0xd9574f, 0x3f8f7f, 0xe0a13c, 0x5a6fc4, 0xc06a9a]))
  x = Math.floor(x); base = Math.floor(base)
  s.p.sprite(x, base - 7, ['..ccccc..', '.ccccccd.', '.ccccccd.', 'cccccccdd', 'cccccccdd', 'cccccccdd', 'cccccccdd'], { c: coat, d: mix(coat, 0x0a0a18, 0.3) })
  s.p.sprite(x, base - 14 + nod, ['...www...', '..whhhw..', '.whhhhhw.', '.phhhhhp.', '.phhhhhp.', '..hhhhh..', '...hhh...'], { h: hair, w: s.seen(0xe6e8f0), p: s.seen(0xf0626a) })
}

function walker(s: Stage, x: number, base: number, umbrella: boolean, left: boolean): void {
  const step = Math.floor(s.t * 3) % 2
  const coat = s.seen(s.pick(311, [0xd8b04a, 0x7a86d8, 0xc8605a, 0x5aa08a]))
  const colors = { h: s.seen(0x4a2f36), k: s.seen(0xf0c3a0), c: coat, d: mix(coat, 0x0a0a18, 0.3), p: s.seen(0x34344e) }
  x = Math.floor(x); base = Math.floor(base)
  s.p.sprite(x, base - 11, ['.hhh.', '.hkk.', '.hkk.', '.ccc.', 'cccd.', 'cccd.', 'cccd.', '.ccd.', '.pp..', step ? '.pp..' : 'p..p.', step ? '.pp..' : 'p..p.'], colors, left)
  if (!umbrella) return
  const cloth = s.seen(s.pick(312, [0xe05a5a, 0xf0c050, 0x58b0c8, 0xe88ab0]))
  s.p.rect(x + 2, base - 14, 1, 8, s.lit(0xcfd3dd))
  s.p.sprite(x - 3, base - 17, ['....uu.....', '..uuuuuuu..', '.uuuuuuudd.', 'uuuuuuuuddd'], { u: cloth, d: mix(cloth, 0x0a0a18, 0.25) }, left)
}

function lampPost(s: Stage, x: number, base: number, height: number, arm = 3): void {
  const metal = s.lit(0x3a3a4a)
  x = Math.floor(x); base = Math.floor(base)
  s.p.rect(x, base - height, 1, height, metal)
  s.p.rect(x - 1, base - 2, 3, 2, metal)
  s.p.rect(Math.min(x, x + arm), base - height, Math.abs(arm) + 1, 1, metal)
  s.p.rect(x + arm - 1, base - height + 1, 3, 1, metal)
  if (s.time === 'day') return
  s.p.rect(x + arm - 1, base - height + 2, 3, 1, 0xfff0c0)
  s.p.glow(x + arm, base - height + 3, 10, LAMP, 0.4)
}

// ---------------------------------------------------------------- scenes

function city(s: Stage): void {
  const { p, w, h, t } = s
  const ledge = h - 7
  backdrop(s, h * 0.9)
  skyline(s, h, h * 0.35, h * 0.72, s.lit(0x6a78a0, 0.62), { salt: 10_000, width: 9, lights: 0.16 })
  skyline(s, h, h * 0.24, h * 0.6, s.lit(0x4c5480, 0.24), { salt: 20_000, width: 15, lights: 0.42, detail: true })
  if (s.r(320) < 0.6 && s.time !== 'day') {
    const x = Math.floor(w * (0.42 + s.r(321) * 0.16)), color = s.pick(322, [0xff5a9a, 0x4fe0e0, 0xffa04a, 0xb07aff])
    const on = wrap(t, 7) > 0.35 || wrap(t * 9, 2) > 1
    p.rect(x, h * 0.42, 5, 15, 0x14101f)
    if (on) { p.glow(x + 2, h * 0.42 + 7, 13, color, 0.32); for (let mark = 0; mark < 4; mark += 1) p.sprite(x + 1, h * 0.42 + 1 + mark * 3.5, s.pick(330 + mark, [['xxx', 'x.x'], ['.x.', 'xxx'], ['x.x', '.x.'], ['xx.', '.xx']]), { x: color }) }
  }
  // Rooftop in front.
  const roof = s.lit(0x2f2b40)
  p.rect(0, ledge, w, h - ledge, roof)
  p.rect(0, ledge, w, 1, s.snowy ? s.lit(SNOW) : mix(roof, s.haze, 0.35))
  if (s.snowy) p.rect(0, ledge - 1, w, 1, s.lit(SNOW))
  p.rect(0, ledge + 2, w, 1, mix(roof, 0x05050c, 0.4))
  if (w > 100) {
    const tower = Math.floor(w * (0.74 + s.r(323) * 0.1)), wood = s.lit(0x6a4a48)
    if (s.r(324) < 0.6) {
      for (const leg of [0, 5, 10]) p.rect(tower + leg, ledge - 9, 1, 9, roof)
      p.rect(tower - 1, ledge - 21, 13, 12, wood)
      for (let plank = 0; plank < 6; plank += 1) p.rect(tower + plank * 2, ledge - 21, 1, 12, mix(wood, 0x0a0a18, 0.25))
      p.rect(tower - 1, ledge - 17, 13, 1, roof); p.rect(tower - 1, ledge - 12, 13, 1, roof)
      for (let row = 0; row < 4; row += 1) p.rect(tower + 4 - row * 1.6, ledge - 25 + row, 3 + row * 3.2, 1, s.snowy ? s.lit(SNOW) : mix(roof, 0x05050c, 0.2))
    } else {
      p.rect(tower, ledge - 7, 11, 7, s.lit(0x7c8296)); p.rect(tower, ledge - 7, 11, 1, s.lit(s.snowy ? SNOW : 0x9aa0b4)); p.disc(tower + 5, ledge - 3, 2, s.lit(0x3c4054))
      p.line(tower + 5 + Math.cos(t * 5) * 2, ledge - 3 + Math.sin(t * 5) * 2, tower + 5 - Math.cos(t * 5) * 2, ledge - 3 - Math.sin(t * 5) * 2, s.lit(0x9aa0b4))
      p.rect(tower + 16, ledge - 16, 1, 16, roof); for (const [row, half] of [[15, 3], [12, 4], [9, 2]] as const) p.rect(tower + 16 - half, ledge - row, half * 2 + 1, 1, roof)
    }
  }
  const seat = w * (0.2 + s.r(325) * 0.16)
  if (s.r(326) < 0.6) { listener(s, seat, ledge); if (w > 80) cat(s, seat + 14, ledge, s.seen(s.pick(327, CATS))) } else cat(s, seat, ledge, s.seen(s.pick(327, CATS)))
  weatherLayer(s)
}

function cabin(s: Stage): void {
  const { p, w, h, t } = s
  const ground = Math.floor(h * 0.8)
  backdrop(s, h * 0.8)
  const rock = s.lit(0x6b7a9c, 0.42)
  ridge(s, h * 0.74, h * 0.46, 23, rock, { salt: 11_000, cap: true, dark: mix(rock, s.sky[0]!, 0.3) })
  const wood = s.pick(340, s.weather === 'leaves' ? [0xb5652c, 0x9a4a2a] : [0x2f6b52, 0x3a6b4a, 0x2c5f66])
  pines(s, ground - 1, h * 0.14, h * 0.3, 6, s.lit(wood, 0.36), 12_000)
  const soil = s.lit(s.snowy ? 0xdfe7f6 : s.weather === 'leaves' ? 0x8a5a34 : 0x3f6b46)
  ridge(s, ground + 3, 5, 40, soil, { salt: 13_000, round: true })
  // Cabin.
  const x = Math.floor(w * (0.5 + s.r(341) * 0.14)), base = ground + 4, wide = 25, wall = s.lit(s.pick(342, [0x8a5636, 0x7a4238, 0x6f5a4a])), roof = s.lit(s.pick(343, [0x4a3040, 0x37405e, 0x7a3034]))
  smoke(s, x + wide - 5, base - 21, s.lit(0xd6d8e4, 0.2))
  p.rect(x + wide - 7, base - 20, 4, 8, s.lit(0x6a6472))
  p.rect(x, base - 10, wide, 10, wall)
  for (let row = 0; row < 10; row += 2) p.rect(x, base - row - 1, wide, 1, mix(wall, 0x0a0a18, 0.22))
  for (let row = 0; row < 8; row += 1) p.rect(x - 3 + row, base - 10 - row, wide + 6 - row * 2, 1, row > 4 || !s.snowy ? mix(roof, 0x0a0a18, row % 2 ? 0.15 : 0) : s.lit(SNOW))
  if (s.snowy) for (let row = 5; row < 8; row += 1) p.rect(x - 3 + row, base - 10 - row, wide + 6 - row * 2, 1, s.lit(0xe4ebfa))
  const fire = 0.85 + 0.15 * Math.sin(t * 5.3) * Math.sin(t * 2.1)
  for (const offset of [3, 18]) {
    p.rect(x + offset - 1, base - 9, 6, 6, mix(wall, 0x0a0a18, 0.5))
    p.rect(x + offset, base - 8, 4, 4, mix(0xc0703a, 0xffd98c, fire))
    p.rect(x + offset + 2, base - 8, 1, 4, mix(wall, 0x0a0a18, 0.35))
    if (s.time !== 'day') { p.glow(x + offset + 2, base - 5, 9, LAMP, 0.34 * fire); p.rect(x + offset - 1, base + 1, 6, 1, LAMP, 0.3); p.rect(x + offset - 2, base + 3, 8, 1, LAMP, 0.16) }
  }
  p.rect(x + 11, base - 7, 5, 7, mix(wall, 0x0a0a18, 0.45)); p.set(x + 14, base - 4, LAMP)
  if (s.r(344) < 0.5 && w > 90) { p.rect(x - 11, base - 3, 8, 3, s.lit(0x7a5038)); for (const log of [0, 3, 6]) p.disc(x - 10 + log, base - 2, 1, s.lit(0xc09468)) }
  // Trees in front frame the picture.
  const near = s.lit(mix(wood, 0x101828, 0.35))
  for (let index = 0; index < Math.max(3, w / 24); index += 1) {
    const place = s.r(350 + index) * w
    if (place > x - 9 && place < x + wide + 9) continue
    pine(s, place, h - 1 + s.r(360 + index) * 3, h * (0.42 + s.r(370 + index) * 0.36), near)
  }
  if (s.time === 'night' && s.weather === 'clear') fireflies(s, h * 0.5, h * 0.95)
  weatherLayer(s)
}

function sea(s: Stage): void {
  const { p, w, h, t } = s
  const horizon = Math.floor(h * (0.46 + s.r(380) * 0.08)), light = w * (0.3 + s.r(381) * 0.2), focal = Math.floor(s.r(382) * 3) === 1 && s.weather !== 'clear' ? 2 : Math.floor(s.r(382) * 3)
  backdrop(s, horizon + 1, light)
  if (s.r(383) < 0.7) p.within(0, 0, w, horizon, () => ridge(s, horizon + 2, 9, 19, s.lit(0x6f86a8, 0.6), { salt: 14_000, round: s.r(384) < 0.5 }))
  const shore = Math.floor(h * 0.86)
  water(s, horizon, h, s.weather === 'rain' ? null : light, s.time === 'night' ? 0xf4efd6 : 0xfff0c0)
  // Sailing boat.
  const boat = wrap(s.r(385) * w + t * 1.3, w + 30) - 15, deck = horizon + 5 + Math.round(Math.sin(t * 1.1) * 0.7), sail = s.lit(s.pick(386, [0xf6efe2, 0xf0a070, 0xe06a6a]), 0.1)
  for (let row = 0; row < 9; row += 1) { p.rect(boat - Math.floor(row * 0.55), deck - 11 + row, Math.floor(row * 0.55), 1, mix(sail, 0x0a0a18, 0.12)); p.rect(boat + 1, deck - 11 + row, Math.floor(row * 0.75), 1, sail) }
  p.rect(boat, deck - 12, 1, 12, s.lit(0x4a3540)); p.rect(boat - 6, deck - 1, 14, 1, s.lit(0x8a4a3e)); p.rect(boat - 5, deck, 12, 1, s.lit(0x6a3438)); p.rect(boat - 5, deck + 1, 12, 1, 0x0a1428, 0.35)
  if (s.time === 'night') { p.set(boat, deck - 13, 0xffe0a0); p.glow(boat, deck - 13, 4, LAMP, 0.3) }
  if (focal === 0) {
    const x = Math.floor(w * 0.8), base = horizon + 9, stone = s.lit(0x51506a)
    for (let row = 0; row < 11; row += 1) p.rect(x - 9 - row * 1.3 + s.r(390 + row) * 2, base - 5 + row, w, 1, mix(stone, 0x0a0a18, row % 3 * 0.09))
    for (let row = 0; row < 22; row += 1) { const half = 2 + Math.floor(row / 9); p.rect(x - half, base - 27 + row, half * 2 + 1, 1, s.lit(Math.floor(row / 5) % 2 ? 0xd8544e : 0xf2ece2)); p.rect(x + half, base - 27 + row, 1, 1, s.lit(0x8a5a68)) }
    p.rect(x - 3, base - 28, 7, 1, s.lit(0x33324a)); p.rect(x - 1, base - 31, 3, 3, s.time === 'day' ? s.lit(0xbfd6e0) : 0xffe9a8); p.rect(x - 2, base - 32, 5, 1, s.lit(0xb84444)); p.rect(x - 1, base - 33, 3, 1, s.lit(0xb84444))
    if (s.time !== 'day') {
      const turn = Math.cos(t * 0.55), reach = Math.abs(turn) * w * 0.7, side = Math.sign(turn)
      for (let step = 2; step < reach; step += 1) { const half = Math.floor(step * 0.09); p.rect(x + side * step, base - 30 - half, 1, half * 2 + 1, 0xffeeb8, 0.2 * (1 - step / reach) + 0.03) }
      p.glow(x, base - 30, 7, 0xffeeb8, 0.5)
    }
  } else {
    const sand = s.lit(0xe0bf92)
    // The pier stands in the water, so only the palms have a beach.
    if (focal === 1) for (let x = 0; x < w; x += 1) {
      const edge = Math.round(shore + Math.sin(x * 0.07 + s.r(387) * 6) * 1.6 + Math.sin(t * 0.7 + x * 0.03) * 1.3)
      p.rect(x, edge, 1, h - edge, sand); p.set(x, edge, mix(sand, 0xffffff, 0.65)); p.set(x, edge + 1, mix(sand, 0x2a2a48, 0.18))
    }
    if (focal === 1) {
      for (const [root, tall, lean] of [[w * 0.84, h * 0.62, -7], [w * 0.92, h * 0.46, 5]] as const) palm(s, root, h - 2, tall, lean)
      if (w > 90) { const x = w * 0.6, cloth = s.lit(s.pick(388, [0xe86a5a, 0x4fa8b8, 0xf0b04a])); p.rect(x, h - 14, 1, 11, s.lit(0xe8e0d0)); for (let row = 0; row < 4; row += 1) for (let column = -3 - row * 2; column <= 3 + row * 2; column += 1) p.set(x + column, h - 17 + row, Math.floor((column + 20) / 3) % 2 ? cloth : s.lit(0xf6efe2)); p.rect(x + 3, h - 4, 10, 1, cloth) }
    } else {
      const deckY = shore - 5, plank = s.lit(0x7a5548), end = Math.floor(w * 0.52)
      for (let x = end; x < w; x += 9) p.rect(x + 1, deckY, 2, h - deckY, mix(plank, 0x0a0a18, 0.4))
      p.rect(end, deckY, w - end, 2, plank); p.rect(end, deckY, w - end, 1, s.snowy ? s.lit(SNOW) : mix(plank, 0xffffff, 0.18))
      listener(s, end + 6, deckY); lampPost(s, end + 28, deckY, 17, -3)
    }
  }
  if (s.time === 'day' || s.time === 'sunset') for (let bird = 0; bird < 4; bird += 1) { const x = wrap(s.r(395 + bird) * w + t * 3.2, w + 10) - 5, y = h * 0.1 + s.r(400 + bird) * h * 0.22, wing = Math.sin(t * 5 + bird * 2) > 0 ? -1 : 1; p.set(x, y, s.lit(0x3a3a58)); p.set(x - 1, y + wing, s.lit(0x3a3a58)); p.set(x + 1, y + wing, s.lit(0x3a3a58)) }
  weatherLayer(s)
}

function palm(s: Stage, x: number, base: number, height: number, lean: number): void {
  const bark = s.lit(0x6a4a42), leaf = s.lit(0x2f7a5a)
  let top = x
  for (let row = 0; row < height; row += 1) { top = x + lean * (row / height) ** 2; s.p.rect(top, base - row, row < 5 ? 3 : 2, 1, row % 3 ? bark : mix(bark, 0x0a0a18, 0.3)) }
  const sway = Math.sin(s.t * 1.1) * 0.7
  for (const [reach, drop] of [[-11, 6], [-9, 0], [-5, -4], [5, -4], [10, 0], [12, 6]] as const) for (let step = 0; step <= Math.abs(reach); step += 1) {
    const part = step / Math.abs(reach), y = base - height - Math.sin(part * Math.PI * 0.75) * 4 + drop * part * part + sway * part
    s.p.rect(top + Math.sign(reach) * step, y, 1, 2 + (part > 0.2 && part < 0.8 ? step % 2 : 0), step % 3 ? leaf : mix(leaf, 0x0a0a18, 0.25))
  }
}

function room(s: Stage): void {
  const { p, w, h, t } = s
  const cozy = s.time !== 'day', wall = shade(s.pick(410, [0x6a4a72, 0x4a5a7a, 0x7a5058, 0x3f6a68, 0x86684e]), cozy ? 0xa08ca8 : 0xffffff), desk = h - 10
  p.rect(0, 0, w, h, wall)
  const style = Math.floor(s.r(411) * 3)
  for (let y = 0; y < desk; y += 1) for (let x = 0; x < w; x += 1) if (style === 0 ? x % 8 === 0 : style === 1 ? (x + (y >> 2) * 4) % 8 === 0 && y % 4 === 1 : y === Math.floor(h * 0.62) || (y > h * 0.62 && x % 6 === 0)) p.set(x, y, mix(wall, 0x0a0a18, 0.16))
  // Window with the world outside.
  const glass = Math.floor(clamp(w * (0.32 + s.r(412) * 0.12), 30, 92)), left = Math.floor(w * (0.05 + s.r(413) * 0.05)) + 3, top = 4, tall = desk - top - 4
  p.within(left, top, glass, tall, () => {
    backdrop(s, desk, left + glass * (0.25 + s.r(2) * 0.5))
    const view = Math.floor(s.r(414) * 3)
    if (view === 0) { skyline(s, desk, 9, 27, s.lit(0x5a6890, 0.5), { salt: 15_000, width: 8, lights: 0.25 }); skyline(s, desk, 5, 19, s.lit(0x40466c, 0.12), { salt: 16_000, width: 12, lights: 0.5, detail: true }) }
    if (view === 1) { ridge(s, desk, 25, 17, s.lit(0x6b7a9c, 0.45), { salt: 15_000, cap: true, dark: s.lit(0x55628a, 0.4) }); pines(s, desk, 8, 17, 6, s.lit(0x2f6b52, 0.15), 16_000) }
    if (view === 2) { ridge(s, desk - 4, 10, 16, s.lit(0x6f86a8, 0.55), { salt: 15_000, round: true }); water(s, desk - 13, desk, left + glass / 2, 0xfff0c0) }
    weatherLayer(s, glass, tall, left, top)
    // Drops run down the glass.
    if (s.weather === 'rain') for (let drop = 0; drop < glass / 7; drop += 1) { const y = wrap(s.r(420 + drop) * tall + t * (1.5 + s.r(440 + drop) * 3), tall + 6) - 5, x = left + s.r(460 + drop) * glass; p.rect(x, top + y, 1, 4, 0xdbe8ff, 0.32); p.set(x, top + y + 4, 0xffffff, 0.7) }
  })
  const frame = shade(s.pick(415, [0xe8dcc8, 0x7a5040, 0xf0e8e4]), cozy ? 0xb09ab0 : 0xffffff), frameDark = mix(frame, 0x0a0a18, 0.3)
  p.rect(left - 2, top - 2, glass + 4, 2, frame); p.rect(left - 2, top, 2, tall, frame); p.rect(left + glass, top, 2, tall, frameDark)
  for (let bar = 1; bar < Math.round(glass / 26); bar += 1) p.rect(left + Math.round(glass * bar / Math.round(glass / 26)), top, 1, tall, frame)
  p.rect(left - 4, top + tall, glass + 8, 2, frame); p.rect(left - 4, top + tall + 2, glass + 8, 1, frameDark)
  const cloth = shade(s.pick(416, [0xc86a6a, 0x6a8ac0, 0xd8a860, 0x7aa88a, 0xb88ac0]), cozy ? 0xc0a8b8 : 0xffffff)
  for (const [x, side] of [[left - 3, 1], [left + glass + 2, -1]] as const) for (let y = 0; y < tall + 1; y += 1) { const wide = 3 + Math.round(4 * (1 - y / tall) ** 2); for (let step = 0; step < wide; step += 1) p.set(x + side * step, top - 2 + y, step % 2 ? cloth : mix(cloth, 0x0a0a18, 0.2)) }
  p.rect(left - 6, top - 3, glass + 12, 1, frameDark)
  if (s.r(417) < 0.7) sleepingCat(s, left + glass * (0.3 + s.r(418) * 0.3), top + tall, shade(s.pick(419, CATS), cozy ? 0xd0bcc8 : 0xffffff)); else cat(s, left + glass * (0.3 + s.r(418) * 0.3), top + tall, shade(s.pick(419, CATS), cozy ? 0xd0bcc8 : 0xffffff))
  // Desk.
  const wood = shade(s.pick(421, [0x9a6244, 0x7a4a40, 0xb8865a]), cozy ? 0xc4a4a4 : 0xffffff)
  p.rect(0, desk, w, h - desk, mix(wood, 0x0a0a18, 0.3)); p.rect(0, desk, w, 2, wood); p.rect(0, desk, w, 1, mix(wood, 0xffffff, 0.2))
  for (let x = Math.floor(s.r(422) * 20); x < w; x += 34) { p.rect(x, desk + 4, 24, 5, mix(wood, 0x0a0a18, 0.18)); p.rect(x + 10, desk + 6, 4, 1, 0xe0c080) }
  // Things on the desk, from the window to the right.
  const start = left + glass + 8, free = w - start
  const things = [0, 1, 2, 3].sort((a, b) => s.r(430 + a) - s.r(430 + b))
  const slots = Math.max(1, Math.min(4, Math.floor(free / 27)))
  for (let slot = 0; slot < slots; slot += 1) {
    const x = Math.floor(start + free * (slot + 0.5) / slots) - 11
    if (free > 20) [computer, turntable, radio, plants][things[slot]!]!(s, x, desk, cozy)
  }
  mug(s, w > 90 ? start - 1 : Math.max(2, left + 2), desk, shade(s.pick(423, [0xf0f0f0, 0xe07a5a, 0x5aa0a0, 0xf0c860]), cozy ? 0xd8c0c0 : 0xffffff))
  // Shelf on the wall.
  if (free > 60) {
    const x = start + 8 + Math.floor(s.r(424) * free * 0.12), wide = Math.floor(free * 0.45)
    p.rect(x, 16, wide, 1, wood); p.rect(x, 17, wide, 1, mix(wood, 0x0a0a18, 0.35))
    for (let at = x + 1, book = 0; at < x + wide - 3; book += 1) {
      const thick = 1 + Math.floor(s.r(500 + book) * 3), high = 5 + Math.floor(s.r(530 + book) * 4)
      if (s.r(560 + book) > 0.14) { const color = shade([0xc85a54, 0x4a86a8, 0xe0b050, 0x5a9a72, 0x8a6ab0, 0xe8dcc8][Math.floor(s.r(590 + book) * 6)]!, cozy ? 0xb49cb0 : 0xffffff); p.rect(at, 16 - high, thick, high, color); if (thick > 1) p.rect(at + thick - 1, 16 - high, 1, high, mix(color, 0x0a0a18, 0.25)) }
      at += thick
    }
  }
  if (cozy) {
    // String of small lights and the warm light of the room.
    for (let x = 0; x < w; x += 1) { const y = 1 + Math.round(Math.sin(wrap(x, 30) / 30 * Math.PI) * 3); p.set(x, y, 0x1c1424, 0.7); if (x % 6 === 3) { const on = 0.55 + 0.45 * Math.sin(t * 1.6 + x); p.disc(x, y + 1, 1, LAMP, on * 0.28); p.set(x, y + 1, mix(0x9a5a3a, 0xffe6a8, on)) } }
    p.glow(w * 0.86, desk - 6, 34, 0xffb060, 0.2)
  }
}

function mug(s: Stage, x: number, desk: number, color: Color): void {
  s.p.rect(x, desk - 5, 5, 5, color); s.p.rect(x + 4, desk - 5, 1, 5, mix(color, 0x0a0a18, 0.25)); s.p.rect(x + 5, desk - 4, 2, 1, color); s.p.rect(x + 6, desk - 4, 1, 3, color); s.p.rect(x + 5, desk - 2, 1, 1, color)
  for (let puff = 0; puff < 7; puff += 1) s.p.set(x + 2 + Math.sin(s.t * 1.8 + puff * 0.9) * 1.3, desk - 7 - puff, 0xffffff, 0.42 * (1 - puff / 7))
}

function computer(s: Stage, x: number, desk: number, cozy: boolean): void {
  const { p, t } = s
  const glow = s.pick(431, [0x4fd0c0, 0x8a7af0, 0xf07aa0, 0x6ab0f0])
  if (cozy) p.glow(x + 11, desk - 9, 17, glow, 0.24)
  p.rect(x, desk - 17, 23, 14, 0x2a2836); p.rect(x + 1, desk - 16, 21, 12, mix(0x101020, glow, 0.16)); p.rect(x + 10, desk - 3, 3, 2, 0x201e2a); p.rect(x + 7, desk - 1, 9, 1, 0x33303e)
  if (s.r(432) < 0.5) for (let bar = 0; bar < 9; bar += 1) { const high = 2 + Math.abs(Math.sin(t * (1.6 + s.r(433 + bar) * 2) + bar)) * 7; p.rect(x + 3 + bar * 2, desk - 6 - high, 1, high, mix(glow, 0xffffff, bar % 2 * 0.3)) }
  else for (let line = 0; line < 5; line += 1) { const row = line + Math.floor(t * 0.7), indent = Math.floor(s.r(600 + row) * 5); p.rect(x + 3 + indent, desk - 15 + line * 2, 4 + s.r(700 + row) * 10, 1, [glow, 0xf0d080, 0xc0c8e0][Math.floor(s.r(800 + row) * 3)]!) }
}

function turntable(s: Stage, x: number, desk: number, cozy: boolean): void {
  const { p, t } = s
  const box = shade(s.pick(434, [0xa8623e, 0x4a5878, 0xc0564e]), cozy ? 0xcdb0b0 : 0xffffff)
  p.rect(x, desk - 5, 24, 5, box); p.rect(x, desk - 5, 24, 1, mix(box, 0xffffff, 0.3)); p.rect(x + 18, desk - 3, 2, 1, 0xffd070); p.rect(x + 21, desk - 3, 1, 1, 0xffd070)
  // The record is seen from an angle and its shine turns.
  for (let row = -2; row <= 2; row += 1) { const half = Math.floor(9 * Math.sqrt(1 - (row / 2.6) ** 2)); for (let column = -half; column <= half; column += 1) p.set(x + 10 + column, desk - 8 + row, Math.sin(Math.atan2(row * 3.6, column) * 2 - t * 3) > 0.75 ? 0x5a5a72 : 0x17151f) }
  p.rect(x + 8, desk - 8, 5, 1, s.pick(435, [0xf06a5a, 0xf0c050, 0x60c0b0])); p.set(x + 10, desk - 8, 0xffffff)
  p.line(x + 22, desk - 11, x + 16, desk - 8, 0xd8d8e4); p.rect(x + 22, desk - 11, 1, 6, 0x9a9aac)
  for (let note = 0; note < 2; note += 1) { const age = wrap(t * 0.22 + note * 0.5, 1); p.sprite(x + 6 + note * 8 + Math.sin(t * 1.5 + note * 3) * 2, desk - 13 - age * 14, ['.xx', '.x.', 'xx.'], { x: mix(0xffe6a8, 0xff9ac0, note) }) }
}

function radio(s: Stage, x: number, desk: number, cozy: boolean): void {
  const { p, t } = s
  const body = shade(s.pick(436, [0xd8604e, 0x4a9088, 0xe0b04a, 0x6a74b0]), cozy ? 0xcdb0b0 : 0xffffff)
  p.rect(x, desk - 13, 24, 13, body); p.rect(x, desk - 13, 24, 1, mix(body, 0xffffff, 0.35)); p.rect(x + 3, desk - 16, 18, 1, mix(body, 0x0a0a18, 0.3)); p.rect(x + 3, desk - 16, 1, 3, mix(body, 0x0a0a18, 0.3)); p.rect(x + 20, desk - 16, 1, 3, mix(body, 0x0a0a18, 0.3))
  const beat = Math.sin(t * 7.2) > 0.4 ? 0.6 : 0
  for (const speaker of [4, 19]) { p.disc(x + speaker, desk - 6, 3, 0x1d1b28); p.disc(x + speaker, desk - 6, 1 + beat, 0x6c6a80) }
  p.rect(x + 8, desk - 9, 8, 6, 0xe8e0d0); p.rect(x + 9, desk - 8, 6, 3, 0x2a2838)
  for (const reel of [10, 13]) { p.set(x + reel, desk - 7, 0xffffff); p.set(x + reel + (Math.floor(t * 4) % 2 ? 1 : -1), desk - 7, 0x8a88a0) }
  p.rect(x + 8, desk - 11, 8, 1, 0x201e2c); p.rect(x + 8 + (Math.floor(t * 0.4) % 7), desk - 11, 1, 1, 0xff6a5a)
  p.line(x + 21, desk - 14, x + 25, desk - 23, 0xc0c0cc)
}

function plants(s: Stage, x: number, desk: number, cozy: boolean): void {
  const { p, t } = s
  const leaf = shade(s.pick(437, [0x4a9a5c, 0x5aa884, 0x7aa84a]), cozy ? 0xb8b0b0 : 0xffffff), pot = shade(s.pick(438, [0xc86a48, 0xe8e0d4, 0x5a7aa0]), cozy ? 0xcdb0b0 : 0xffffff)
  p.rect(x + 2, desk - 6, 9, 6, pot); p.rect(x + 1, desk - 7, 11, 2, mix(pot, 0xffffff, 0.2)); p.rect(x + 9, desk - 5, 2, 5, mix(pot, 0x0a0a18, 0.2))
  for (let stem = 0; stem < 7; stem += 1) { const lean = (stem - 3) * 2.3 + Math.sin(t * 0.8 + stem) * 0.6, high = 8 + s.r(439 + stem) * 7; for (let step = 0; step < high; step += 1) { const part = step / high; p.rect(x + 6 + lean * part * part, desk - 7 - step, part > 0.35 ? 2 : 1, 1, (step + stem) % 3 ? leaf : mix(leaf, 0x0a0a18, 0.28)) } }
  // Lamp next to the plant.
  const metal = shade(0x5a5870, cozy ? 0xc0b0c0 : 0xffffff)
  p.rect(x + 16, desk - 1, 7, 1, metal); p.line(x + 19, desk - 2, x + 21, desk - 12, metal); p.line(x + 21, desk - 12, x + 17, desk - 17, metal)
  const cup = shade(s.pick(445, [0xe0605a, 0xf0c050, 0x50a0a0]), 0xe8d0d0)
  p.sprite(x + 12, desk - 19, ['..xxx.', '.xxxx.', 'xxxxxx'], { x: cup })
  if (cozy) { p.rect(x + 13, desk - 16, 4, 1, 0xfff2c8); p.glow(x + 14, desk - 11, 15, LAMP, 0.42) }
}

function train(s: Stage): void {
  const { p, w, h, t } = s
  const deck = Math.floor(h * 0.74), view = Math.floor(s.r(610) * 3)
  backdrop(s, h * 0.85)
  const rock = s.lit(0x6f7fa4, 0.55)
  ridge(s, h * 0.72, h * 0.36, 29, rock, { salt: 21_000, scroll: t * 1.6, cap: s.r(611) < 0.6, dark: mix(rock, s.sky[0]!, 0.22), round: s.r(612) < 0.35 })
  const field = s.weather === 'leaves' ? 0xb87038 : s.weather === 'petals' ? 0xc88aa4 : s.snowy ? 0xb8c6e0 : s.pick(613, [0x4a7a62, 0x5a8a5a, 0x3f6f78])
  if (view === 0) skyline(s, h, h * 0.3, h * 0.56, s.lit(0x5a648e, 0.35), { salt: 22_000, scroll: t * 4.5, width: 13, lights: 0.4 })
  else ridge(s, h * 0.86, h * 0.24, 34, s.lit(field, 0.38), { salt: 22_000, scroll: t * 4.5, round: true })
  if (view === 1) water(s, h * 0.8, h, null, 0)
  else { ridge(s, h * 1.02, h * 0.2, 27, s.lit(field, 0.12), { salt: 23_000, scroll: t * 10, round: true }); if (view === 2) pines(s, h * 0.98, 8, 17, 9, s.lit(mix(field, 0x1c4a44, 0.5), 0.06), 24_000, t * 10) }
  // Bridge.
  const stone = s.lit(s.pick(614, [0x6a6478, 0x8a5a50, 0x54647a])), scroll = t * 24
  for (let x = 0; x < w; x += 1) { const at = wrap(x + scroll, 26), arch = at < 4 ? h : 3 + (1 - Math.sqrt(1 - ((at - 15) / 11.5) ** 2)) * 7; p.rect(x, deck, 1, at < 4 ? h - deck : arch, at === 3 ? mix(stone, 0x0a0a18, 0.3) : stone); if (wrap(x + scroll, 13) < 1) p.rect(x, deck - 1, 1, 1, stone) }
  p.rect(0, deck, w, 1, s.snowy ? s.lit(SNOW) : mix(stone, 0xffffff, 0.2)); p.rect(0, deck + 2, w, 1, mix(stone, 0x0a0a18, 0.25))
  for (let post = Math.floor(scroll / 52); post * 52 - scroll < w + 10; post += 1) { const x = post * 52 - scroll; p.rect(x, deck - 20, 1, 20, s.lit(0x3c3a50)); p.rect(x - 3, deck - 19, 7, 1, s.lit(0x3c3a50)) }
  p.rect(0, deck - 18, w, 1, s.lit(0x3c3a50), 0.55)
  // Train.
  const paint = s.lit(s.pick(615, [0xd85a4e, 0x3f8f86, 0xe0a840, 0x5878c0, 0xe8e4dc])), cream = s.lit(0xefe6d2), long = 38, cars = Math.max(1, Math.min(4, Math.floor(w * 0.72 / long))), shake = Math.sin(t * 9) > 0.93 ? 1 : 0
  const first = Math.floor(w * 0.5 - cars * long / 2 + Math.sin(t * 0.15) * w * 0.05)
  for (let car = 0; car < cars; car += 1) {
    const x = first + car * long, front = car === cars - 1, y = deck - 13 - shake
    p.rect(x, y, long - 2, 12, paint); p.rect(x, y, long - 2, 5, cream); p.rect(x + 1, y - 1, long - 4, 1, s.snowy ? s.lit(SNOW) : s.lit(0x8a8898)); p.rect(x, y + 11, long - 2, 1, mix(paint, 0x0a0a18, 0.4)); p.rect(x - 2, y + 5, 2, 5, s.lit(0x2a2838))
    for (let window = 0; window < 5; window += 1) {
      const at = x + 3 + window * 7
      p.rect(at, y + 2, 5, 5, s.time === 'day' ? s.lit(0x9cc4d8) : 0xffdc94); p.rect(at, y + 2, 5, 1, s.time === 'day' ? s.lit(0xc8e2ec) : 0xffefc0)
      if (s.r(620 + car * 7 + window) < 0.45) { p.rect(at + 1, y + 4, 3, 3, 0x5a3a48); p.rect(at + 1, y + 3, 2, 2, 0x4a2c3a) }
    }
    for (const wheel of [6, 11, 25, 30]) p.disc(x + wheel, deck - 1 - shake, 1, 0x1c1a26)
    if (s.time !== 'day') p.glow(x + long / 2, y + 5, 15, LAMP, 0.1)
    if (front) { p.rect(x + long - 2, y + 3, 2, 8, paint); p.rect(x + long - 1, y + 5, 1, 6, paint); p.rect(x + long - 1, y + 9, 1, 1, 0xfff2c0); if (s.time !== 'day') for (let step = 0; step < 24; step += 1) p.rect(x + long + step, y + 9 - step * 0.12, 1, 2 + step * 0.2, 0xfff0b8, 0.24 * (1 - step / 24)) }
  }
  weatherLayer(s)
}

function street(s: Stage): void {
  const { p, w, h, t } = s
  const walk = h - 11, road = h - 6
  backdrop(s, h * 0.75)
  skyline(s, h, h * 0.55, h * 0.95, s.lit(0x5a648e, 0.45), { salt: 31_000, width: 12, lights: 0.25 })
  // Shops side by side.
  const pane = s.time === 'day' ? s.lit(0x8fb4c4) : 0xffcf80
  let x = -Math.floor(s.r(630) * 14)
  const kinds: number[] = []
  for (let index = 0; x < w; index += 1) {
    const wide = 30 + Math.floor(s.r(631 + index) * 16), tall = Math.floor(h * (0.5 + s.r(650 + index) * 0.26)), top = walk - tall
    const wall = s.lit([0x8a5248, 0x5a6484, 0xa88a68, 0x6a5a7a, 0x54786e, 0xb07a68][Math.floor(s.r(670 + index) * 6)]!), dark = mix(wall, 0x0a0a18, 0.3)
    const kind = Math.floor(s.r(690 + index) * 3); kinds.push(kind)
    p.rect(x, top, wide, tall, wall); p.rect(x, top, wide, 2, s.snowy ? s.lit(SNOW) : mix(wall, 0xffffff, 0.15)); p.rect(x + wide - 1, top, 1, tall, dark)
    for (let y = top + 4; y < walk - 21; y += 7) for (let column = x + 4; column < x + wide - 5; column += 8) { const on = s.time !== 'day' && s.r(710 + index * 40 + column - x + y + Math.floor(t / 20 + s.r(column - x) * 4) * 7) < 0.45; p.rect(column - 1, y - 1, 6, 6, dark); p.rect(column, y, 4, 4, on ? 0xffc878 : s.lit(0x4a5a78)); p.rect(column + 2, y, 1, 4, dark) }
    // Ground floor.
    const glass = wide - 14, awning = s.lit([0xd8584e, 0x3f8f7c, 0xe0a848, 0x5a78b8][Math.floor(s.r(730 + index) * 4)]!)
    p.rect(x + 3, walk - 12, glass, 9, pane); p.rect(x + 3, walk - 12, glass, 1, mix(pane, 0xffffff, 0.35))
    if (kind === 0) for (let lamp = 5; lamp < glass; lamp += 6) { p.rect(x + lamp, walk - 12, 1, 3, 0x5a3a30); p.rect(x + lamp - 1, walk - 9, 3, 1, 0xc85a48); p.set(x + lamp, walk - 8, 0xffffff) }
    if (kind === 1) for (let item = 5; item < glass; item += 4) { p.rect(x + item, walk - 7, 2, 2, [0xd86a5a, 0x5a9a80, 0x8a70b8][item % 3]!); p.rect(x + item, walk - 5, 3, 1, 0x7a5040) }
    // Customers behind the glass.
    for (let guest = 0; guest < 2; guest += 1) if (s.r(750 + index * 3 + guest) < 0.6) { const at = x + 6 + s.r(770 + index * 3 + guest) * (glass - 9); p.disc(at, walk - 7 + (Math.sin(t * 0.8 + guest * 3 + index) > 0.8 ? 1 : 0), 1, 0x4a2c34); p.rect(at - 1, walk - 5, 4, 2, 0x5a3640) }
    p.rect(x + 3, walk - 3, glass, 3, dark)
    p.rect(x + wide - 9, walk - 13, 6, 13, mix(wall, 0x0a0a18, 0.5)); p.rect(x + wide - 8, walk - 11, 4, 6, pane, 0.8); p.set(x + wide - 5, walk - 4, 0xe8c070)
    for (let column = 0; column < glass + 2; column += 1) p.rect(x + 2 + column, walk - 16, 1, 4 + (column % 4 < 2 ? 0 : 1), Math.floor(column / 3) % 2 ? s.lit(0xf0e8dc) : awning)
    if (s.snowy) p.rect(x + 2, walk - 17, glass + 2, 1, s.lit(SNOW))
    if (s.r(790 + index) < 0.55) { const sign = [0xff6a8a, 0x5ae0d0, 0xffc050][index % 3]!, at = x + wide - 8; p.rect(at, walk - 23, 7, 7, 0x1c1828); p.sprite(at + 1, walk - 22, kind === 0 ? ['.x.x.', '.....', 'xxxx.', 'xxxxx', 'xxxx.'] : kind === 1 ? ['x...x', 'xx.xx', 'x.x.x', 'x...x', 'xxxxx'] : ['..xxx', '..x.x', '..x..', 'xxx..', 'xxx..'], { x: s.time === 'day' ? s.lit(0xf0e8dc) : sign }); if (s.time !== 'day') p.glow(at + 3, walk - 20, 9, sign, 0.26) }
    if (s.time !== 'day') p.glow(x + 3 + glass / 2, walk - 6, 14, LAMP, 0.2)
    x += wide
  }
  const stone = s.lit(s.snowy ? 0xd4dcec : 0x8a8698), asphalt = s.lit(0x4a4a62)
  p.rect(0, walk, w, road - walk, stone); for (let column = 0; column < w; column += 9) p.rect(column, walk, 1, road - walk, mix(stone, 0x0a0a18, 0.16)); p.rect(0, road, w, h - road, asphalt); p.rect(0, road, w, 1, mix(stone, 0x0a0a18, 0.45))
  // Light on the wet road.
  if (s.time !== 'day') for (let column = 0; column < w; column += 1) { const near = p.data[((walk - 8) * w + column) * 4]!; for (let y = walk; y < h; y += 1) if (near > 190 && Math.sin(column * 1.7 + y * 2.3 + t * (s.weather === 'rain' ? 2 : 0.7)) + dither(column, y) > 0.55) p.set(column, y, LAMP, (s.weather === 'rain' ? 0.6 : 0.26) * (1 - (y - walk) / 16)) }
  if (s.weather === 'rain') for (let drop = 0; drop < w / 9; drop += 1) { const turn = Math.floor(t * 3 + s.r(800 + drop) * 5), at = noise(s.seed, 8000 + turn * 61 + drop) * w; p.rect(at, walk + 2 + noise(s.seed, 8500 + turn * 61 + drop) * 9, 2, 1, 0xd0e0ff, 0.5) }
  for (let post = 0; post < Math.max(1, Math.round(w / 95)); post += 1) lampPost(s, w * (post + 0.18 + s.r(810 + post) * 0.2) / Math.max(1, Math.round(w / 95)), walk + 3, 27, 4)
  // Someone walks by.
  const left = s.r(812) < 0.5, path = wrap(s.r(813) * w + t * 4.2, w + 40) - 20
  walker(s, left ? w - path : path, walk + 4, s.weather === 'rain' || s.snowy, left)
  if (w > 110) cat(s, w * (0.7 + s.r(815) * 0.15), walk + 2, s.seen(s.pick(816, CATS)))
  weatherLayer(s)
}

function space(s: Stage): void {
  const { p, w, h, t } = s
  const base = s.pick(820, [[0x07071a, 0x120f30, 0x1c1644], [0x050b18, 0x0a1c30, 0x0f2d44], [0x100616, 0x260e30, 0x3a1540]]), dust = s.pick(821, [0x8a4ac0, 0x3f8fb8, 0xd05a8a, 0x4fb09a])
  p.fade(0, h, base)
  // Nebula: a wide band of dots.
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const band = Math.exp(-((((y - h * 0.5) - Math.sin(x * 0.028 + s.r(822) * 6 + t * 0.03) * h * 0.24) / (h * 0.24)) ** 2)) * (0.55 + 0.45 * Math.sin(x * 0.06 + y * 0.11 + s.r(823) * 9))
    if (band > 0.12) p.set(x, y, dither(x, y) < band * 0.55 ? mix(dust, 0xffffff, band > 0.8 ? 0.3 : 0) : dust, band * (dither(x, y) < band * 0.55 ? 0.42 : 0.18))
  }
  s = { ...s, weather: 'clear' }
  stars(s, h, 1)
  // Planet with rings.
  const x = Math.floor(w * (0.22 + s.r(824) * 0.14)), y = Math.floor(h * (0.36 + s.r(825) * 0.16)), radius = Math.min(13, w * 0.12) * (0.7 + s.r(826) * 0.35)
  const land = s.pick(827, [0xe08a5a, 0x5a9ad0, 0xc86a9a, 0x60b090, 0xe0b868]), ringed = s.r(828) < 0.65
  const ring = (front: boolean) => { if (ringed) for (let angle = 0; angle < Math.PI * 2; angle += 0.02) { const below = Math.sin(angle) > 0; if (below !== front) continue; for (const [size, tone] of [[1.55, 0xf0dcc0], [1.75, 0xb89aa8], [1.92, 0xf0dcc0]] as const) p.set(x + Math.cos(angle) * radius * size, y + Math.sin(angle) * radius * size * 0.26 + Math.cos(angle) * radius * 0.35, tone, 0.85) } }
  p.glow(x, y, radius * 1.9, land, 0.2); ring(false)
  const reach = Math.ceil(radius)
  for (let row = -reach; row <= reach; row += 1) for (let column = -reach; column <= reach; column += 1) {
    if (row * row + column * column > radius * radius + radius * 0.6) continue
    const stripe = Math.sin(row * 0.85 + Math.sin((column + t * 1.2) * 0.22) * 1.1 + s.r(829) * 6), shadow = (column * 0.8 + row * 0.6) / radius + dither(column + 64, row + 64) * 0.3
    p.set(x + column, y + row, mix(mix(land, stripe > 0.35 ? 0xffffff : 0x3a1a40, stripe > 0.35 ? 0.28 : stripe < -0.4 ? 0.2 : 0), 0x0c0820, shadow > 0.85 ? 0.7 : shadow > 0.45 ? 0.4 : 0))
  }
  ring(true)
  const orbit = t * 0.12 + s.r(830) * 6
  p.disc(x + Math.cos(orbit) * radius * 2.6, y + Math.sin(orbit) * radius * 0.7 - 3, 2, 0xd8d4e4); p.set(x + Math.cos(orbit) * radius * 2.6 + 1, y + Math.sin(orbit) * radius * 0.7 - 2, 0x8a84a0)
  if (s.r(834) < 0.5) {
    // A second, distant planet.
    const farX = w * (0.82 + s.r(835) * 0.12), farY = h * (0.2 + s.r(836) * 0.2), size = 2.5 + s.r(837) * 3, tone = s.pick(838, [0xd0a060, 0x60a8c0, 0xb070c0, 0xd07060])
    p.glow(farX, farY, size * 2, tone, 0.16); p.disc(farX, farY, size, mix(tone, base[1]!, 0.45)); p.disc(farX - 1, farY - 1, size * 0.6, mix(tone, base[1]!, 0.15))
  }
  // Moon ground in front.
  const soil = mix(s.pick(839, [0xb0a8c8, 0xc88a70, 0x7a9ab0]), dust, 0.25), ground = s.r(840) < 0.7
  if (ground) ridge({ ...s, snowy: false }, h + 1, 11, 46, mix(soil, 0x0c0820, 0.35), { salt: 32_000, round: true })
  if (ground) for (let crater = 0; crater < w / 26; crater += 1) { const at = s.r(841 + crater) * w; p.rect(at, h - 2 - s.r(860 + crater) * 2, 5, 1, mix(soil, 0x0c0820, 0.6)); p.rect(at + 1, h - 1 - s.r(860 + crater) * 2, 4, 1, mix(soil, 0xffffff, 0.1)) }
  const who = Math.floor(s.r(831) * 3), at = Math.floor(w * (0.62 + s.r(832) * 0.14)), drift = Math.sin(t * 0.7) * 2.4
  const suit = { w: 0xeef0f8, d: 0xa8aac4, g: 0x2a3a68, s: 0x8ad0f0, o: 0xf08a4a }
  if (who === 0) p.sprite(at + Math.cos(t * 0.35) * 5, h * 0.3 + drift, ['...wwwww...', '..wwwwwww..', '..wggsggd..', '..wgggggd..', '..wwggggd..', '...ddddd...', 'ww.wwwwwddd', '.wwwwowwddd', '...wwwww.dd', '...wwwdw...', '..ww..wd...', '.ww....wd..'], suit)
  else if (who === 1) {
    // Station with solar panels.
    const top = Math.floor(h * 0.32 + drift * 0.6), panel = 0x3f6ab8
    p.rect(at - 4, top + 4, 22, 1, 0xc8ccdc)
    for (const side of [-6, 12]) { p.rect(at + side, top, 8, 9, panel); for (let line = 1; line < 8; line += 3) p.rect(at + side + line, top, 1, 9, mix(panel, 0xffffff, 0.3)); p.rect(at + side, top + 4, 8, 1, mix(panel, 0xffffff, 0.45)) }
    p.rect(at + 4, top + 1, 6, 7, 0xe4e6f0); p.rect(at + 8, top + 1, 2, 7, 0xa8aac4); p.rect(at + 5, top + 3, 2, 2, 0xffd890); p.rect(at + 6, top - 3, 1, 4, 0xc8ccdc)
    if (Math.sin(t * 2.4) > 0) { p.set(at + 6, top - 4, 0xff5a5a); p.glow(at + 6, top - 4, 4, 0xff5a5a, 0.4) }
  } else {
    // Small rocket, going up and down slowly.
    const top = Math.floor(h * 0.26 + drift), body = s.pick(833, [0xe0584e, 0x4f90c8, 0xe0a848])
    p.sprite(at, top, ['....x....', '...xxx...', '..wwwwd..', '..wwwwd..', '..wsswd..', '..wsswd..', '..wwwwd..', '..wwwwd..', '.xwwwwdx.', 'xxwwwwdxx', 'xx.xxx.xx'], { ...suit, x: body })
    for (let flame = 0; flame < 6; flame += 1) { const half = Math.max(0, 2 - Math.floor(flame / 2) + (Math.sin(t * 11 + flame * 2) > 0.3 ? 0 : -1)); p.rect(at + 4 - half, top + 11 + flame, half * 2 + 1, 1, flame < 2 ? 0xfff0b0 : flame < 4 ? 0xffb050 : 0xf06a4a) }
    p.glow(at + 4, top + 14, 8, 0xffa050, 0.3)
  }
}

function tree(s: Stage): void {
  const { p, w, h, t } = s
  backdrop(s, h * 0.85)
  // Large mountain far away.
  if (s.r(870) < 0.7) {
    const peak = Math.floor(w * (0.2 + s.r(871) * 0.16)), top = Math.floor(h * 0.26), rock = s.lit(0x6a7eaa, 0.5)
    for (let row = 0; row < h - top; row += 1) { const half = Math.floor(3 + row * 1.25 + row * row * 0.018); p.rect(peak - half, top + row, half * 2, 1, row < 7 + (row % 2) ? mix(rock, s.lit(SNOW, 0.1), 0.85) : rock); p.rect(peak + half * 0.25, top + row, half * 0.75, 1, mix(rock, s.sky[0]!, 0.25), row < 8 ? 0.35 : 1) }
  }
  const grass = s.weather === 'leaves' ? 0xb08a48 : s.snowy ? 0xdce5f5 : s.pick(872, [0x5f9a5a, 0x4f8f6e, 0x86a452])
  ridge(s, h * 0.86, h * 0.2, 31, s.lit(grass, 0.5), { salt: 33_000, round: true })
  if (s.r(873) < 0.5) pines(s, h * 0.86, 5, 11, 7, s.lit(mix(grass, 0x1c4a44, 0.5), 0.35), 34_000)
  const hill = (x: number) => h * 0.86 - Math.sin(clamp((x / w - 0.22) / 0.9) * Math.PI) * h * 0.14, soil = s.lit(grass)
  for (let x = 0; x < w; x += 1) { const y = Math.round(hill(x)); p.rect(x, y, 1, h - y, soil); p.rect(x, y, 1, 1, mix(soil, 0xffffff, 0.18)); p.rect(x, y + 5 + (dither(x, 1) > 0.5 ? 1 : 0), 1, h, mix(soil, 0x101030, 0.16)) }
  if (!s.snowy) for (let blade = 0; blade < w / 4; blade += 1) { const x = s.r(880 + blade) * w, y = hill(x) + 2 + s.r(980 + blade) * 6; p.line(x, y, x + Math.sin(t * 1.2 + x * 0.1) * 1.2, y - 2, mix(soil, 0xffffff, 0.2 * s.r(1080 + blade))); if (s.weather === 'petals' && blade % 3 === 0) p.set(x, y - 2, s.lit(0xffc0d8)) }
  // Tree.
  const x = Math.floor(w * (0.62 + s.r(874) * 0.12)), base = Math.floor(hill(x)) + 2, bark = s.lit(0x5a3c40), sway = Math.sin(t * 0.6) * 0.6
  for (let row = 0; row < 20; row += 1) p.rect(x - (row < 3 ? 3 - row : 1) + Math.sin(row * 0.25) * 1.5, base - row, 4 + (row < 3 ? (3 - row) * 2 : 0), 1, row % 4 ? bark : mix(bark, 0x0a0a18, 0.25))
  for (const [dx, dy] of [[-12, -26], [12, -25], [-6, -31], [7, -32]] as const) { p.line(x + 1, base - 15, x + dx, base + dy, bark); p.line(x + 2, base - 15, x + dx + 1, base + dy, bark) }
  if (!s.snowy) {
    const leaf = s.lit(s.weather === 'petals' ? s.pick(875, [0xff9ec4, 0xffb8d2]) : s.weather === 'leaves' ? s.pick(875, [0xe07a34, 0xd0502c, 0xe8a83c]) : s.pick(875, [0x4f9a5a, 0x3f8f70, 0x7aa84a]))
    const crown = [[-13, -24, 7], [13, -24, 7], [-6, -30, 8], [6, -31, 8], [0, -25, 9], [-17, -20, 4], [18, -20, 4]] as const
    for (const [layer, tone] of [[0, mix(leaf, 0x141038, 0.38)], [1, leaf], [2, mix(leaf, 0xffffff, 0.26)]] as const) for (const [dx, dy, size] of crown) p.disc(x + dx + sway * (layer + 1) * 0.5 - layer * 1.2, base + dy - layer * 1.8, size - layer * 2.2, tone)
    for (let spot = 0; spot < 46; spot += 1) p.set(x - 20 + s.r(1200 + spot) * 41 + sway, base - 37 + s.r(1300 + spot) * 20, mix(leaf, spot % 2 ? 0xffffff : 0x141038, 0.35), Math.sin(t + spot) > -0.4 ? 0.7 : 0.2)
  } else for (const [dx, dy] of [[-12, -26], [12, -25], [-6, -31], [7, -32]] as const) for (let step = 0; step <= 8; step += 1) p.rect(x + 1 + (dx - 1) * step / 8, base - 16 + (dy + 15) * step / 8 - 1, 2, 1, s.lit(SNOW))
  // Who is under the tree.
  const seat = Math.floor(x - 26 + s.r(876) * 5), floor = Math.floor(hill(seat)) + 2
  if (w > 80) {
    if (s.r(877) < 0.5) { p.rect(seat - 5, floor - 4, 17, 1, s.lit(0x8a5a44)); p.rect(seat - 3, floor - 3, 1, 4, s.lit(0x3a3040)); p.rect(seat + 9, floor - 3, 1, 4, s.lit(0x3a3040)); listener(s, seat - 1, floor - 4) }
    else torii(s, seat - 8, floor)
  } else cat(s, x - 13, base, s.seen(s.pick(878, CATS)))
  if (w > 130) lampPost(s, w * 0.93, hill(w * 0.93) + 2, 20, -3)
  if (s.time === 'night' && s.weather === 'clear') fireflies(s, h * 0.5, h * 0.95)
  weatherLayer(s)
}

function torii(s: Stage, x: number, base: number): void {
  const red = s.lit(0xd84a3c), dark = mix(red, 0x0a0a18, 0.35)
  s.p.rect(x + 3, base - 16, 2, 17, red); s.p.rect(x + 18, base - 16, 2, 17, dark); s.p.rect(x + 1, base - 12, 21, 2, red); s.p.rect(x - 1, base - 18, 25, 2, red); s.p.rect(x - 2, base - 19, 27, 1, s.snowy ? s.lit(SNOW) : dark); s.p.rect(x + 10, base - 16, 3, 4, dark)
  for (const step of [0, 1, 2]) s.p.rect(x + 7 - step, base + step * 2, 9 + step * 2, 1, s.lit(0xb0aabc))
}

function road(s: Stage): void {
  const { p, w, h, t } = s
  const ground = Math.floor(h * 0.72), view = Math.floor(s.r(1400) * 3), pace = t * 30
  backdrop(s, h * 0.75)
  if (view === 0) { skyline(s, h, h * 0.42, h * 0.72, s.lit(0x6a78a0, 0.62), { salt: 41_000, scroll: t * 1.2, width: 9, lights: 0.2 }); skyline(s, h, h * 0.3, h * 0.56, s.lit(0x4c5480, 0.25), { salt: 42_000, scroll: t * 4, width: 14, lights: 0.45, detail: true }) }
  if (view === 1) { ridge(s, h * 0.6, h * 0.12, 24, s.lit(0x6f86a8, 0.62), { salt: 41_000, scroll: t * 0.8, round: true }); water(s, h * 0.54, ground + 1, w * (0.14 + s.r(2) * 0.66), s.time === 'night' ? 0xf4efd6 : 0xffe8b0) }
  const land = s.weather === 'leaves' ? 0xa8683a : s.snowy ? 0xc4d0e6 : 0x4a7a66
  if (view === 2) { const rock = s.lit(0x6b7a9c, 0.5); ridge(s, h * 0.7, h * 0.42, 25, rock, { salt: 41_000, scroll: t * 1.4, cap: true, dark: mix(rock, s.sky[0]!, 0.25) }); ridge(s, h * 0.8, h * 0.2, 30, s.lit(land, 0.35), { salt: 42_000, scroll: t * 5, round: true }); pines(s, ground + 1, 7, 16, 8, s.lit(mix(land, 0x1c4a44, 0.4), 0.15), 43_000, t * 9) }
  const asphalt = s.lit(s.snowy ? 0x8a92a8 : 0x565470)
  p.rect(0, ground, w, h - ground, asphalt); p.rect(0, ground, w, 1, mix(asphalt, 0xffffff, 0.22))
  for (let x = 0; x < w; x += 1) { if (wrap(x + pace, 22) < 11) p.rect(x, h - 4, 1, 1, s.lit(0xf0dca0)); if (wrap(x + pace, 9) < 2) p.rect(x, ground - 4, 1, 4, s.lit(0x8c8ca4)) }
  p.rect(0, ground - 5, w, 2, s.lit(0xb4b6c8)); if (s.snowy) p.rect(0, ground - 6, w, 1, s.lit(SNOW))
  // Trees or lamps pass by.
  for (let post = Math.floor(pace / 74); post * 74 - pace < w + 20; post += 1) { const x = post * 74 - pace; if (view === 1 && !s.snowy && s.r(1410 + post) < 0.6) palm(s, x + 30, ground, 30, s.r(1450 + post) * 8 - 4); lampPost(s, x, ground, 31, 5) }
  // Car.
  const x = Math.floor(w * 0.42 - 15 + Math.sin(t * 0.23) * w * 0.06), y = h - 14 + (Math.sin(t * 8) > 0.85 ? 1 : 0), paint = s.seen(s.pick(1401, [0xd8504a, 0x4f98b0, 0xe8b850, 0xe8e2d8, 0x7a6ac0]))
  p.rect(x + 1, h - 4, 29, 1, 0x08080f, 0.4)
  p.sprite(x, y, ['........bbbbbbbbbb............', '.......bggggbgggggb...........', '......bgggggbggggggb..........', '.bbbbbbbbbbbbbbbbbbbbbbbbbbb..', 'rbbbbbbbbbbbbbbbbbbbbbbbbbbbbl', 'rbbbbbbbbbbbbbdbbbbbbbbbbbbbbl', 'dddkkkddddddddddddddddkkkdddd.', '..kkkkk..............kkkkk....', '..kkmkk..............kkmkk....', '...kkk................kkk.....'], { b: paint, d: mix(paint, 0x0a0a18, 0.35), g: s.time === 'day' ? s.lit(0xb8dce8) : mix(s.haze, 0x1a1a30, 0.4), k: 0x16141e, m: 0x9a98ac, r: 0xff4a4a, l: 0xfff2c0 })
  if (s.r(1402) < 0.5) { p.rect(x + 9, y - 3, 8, 3, s.lit(0x9a5a44)); p.rect(x + 11, y - 5, 5, 2, s.lit(0x4f8878)) }
  if (s.time !== 'day') { p.glow(x, y + 5, 7, 0xff4040, 0.35); for (let step = 0; step < 34; step += 1) p.rect(x + 30 + step, y + 4 - step * 0.05, 1, 2 + step * 0.17, 0xfff0b8, 0.34 * (1 - step / 34)) }
  weatherLayer(s)
}

function camp(s: Stage): void {
  const { p, w, h, t } = s
  const lake = Math.floor(h * 0.6), shore = Math.floor(h * 0.8), light = w * (0.2 + s.r(1500) * 0.24)
  backdrop(s, lake, light)
  const rock = s.lit(0x6b7a9c, 0.45), wood = s.weather === 'leaves' ? 0xb5652c : s.pick(1501, [0x2f6b52, 0x2c5f66, 0x44704a])
  p.within(0, 0, w, lake, () => { ridge(s, lake, h * 0.4, 27, rock, { salt: 51_000, cap: true, dark: mix(rock, s.sky[0]!, 0.3) }); pines(s, lake, 4, 10, 5, s.lit(wood, 0.4), 52_000) })
  // The lake repeats what is above it, broken by the waves.
  for (let y = lake; y < shore + 3; y += 1) for (let x = 0; x < w; x += 1) {
    const from = clamp(lake - 1 - Math.floor((y - lake) * 1.6), 0, h - 1), side = clamp(Math.round(x + Math.sin(t * 1.4 + y * 1.3) * (1 + (y - lake) * 0.12)), 0, w - 1), at = (from * w + side) * 4
    p.set(x, y, mix((p.data[at]! << 16) | (p.data[at + 1]! << 8) | p.data[at + 2]!, s.sky[0]!, 0.3))
    if (s.weather !== 'rain' && Math.abs(x - light) < 2 + (y - lake) * 0.4 && Math.sin(t * 2.1 + y * 1.9 + x * 0.55) + dither(x, y) > 0.7) p.set(x, y, 0xfff3d0, 0.8)
  }
  p.rect(0, lake, w, 1, mix(s.haze, 0xffffff, 0.25), s.time === 'night' ? 0.25 : 0.6)
  for (let wave = 0; wave < w / 9; wave += 1) if (Math.sin(t * 0.8 + wave * 2.1) > 0) p.rect(s.r(1510 + wave) * w, lake + 1 + s.r(1560 + wave) * (shore - lake), 3 + s.r(1600 + wave) * 6, 1, s.haze, 0.45)
  const soil = s.lit(s.snowy ? 0xdfe7f6 : s.weather === 'leaves' ? 0x8a5c38 : 0x466a4a)
  ridge(s, shore + 3, 4, 36, soil, { salt: 53_000, round: true }); p.rect(0, h - 4, w, 4, mix(soil, 0x0a0a18, 0.18))
  // Tent.
  const x = Math.floor(w * (0.6 + s.r(1502) * 0.1)), base = h - 5, cloth = s.lit(s.pick(1503, [0xe08a3c, 0x3f9088, 0xd85a54, 0x6a7ac0]))
  const lamp = s.time === 'day' ? 0 : 0.5 + 0.06 * Math.sin(t * 2.7)
  for (let row = 0; row < 15; row += 1) { const half = Math.round(row * 0.95); p.rect(x - half, base - 15 + row, half * 2 + 9, 1, mix(cloth, 0x0a0a18, 0.28)); p.rect(x - half, base - 15 + row, half * 2, 1, mix(cloth, 0xffd890, lamp)); const door = Math.round(row * 0.4); if (row > 3) p.rect(x - door, base - 15 + row, door * 2, 1, s.time === 'day' ? mix(cloth, 0x0a0a18, 0.6) : 0xffe6a8) ; if (s.snowy && row < 5) p.rect(x - half, base - 15 + row, half * 2 + 7, 1, s.lit(SNOW)) }
  if (lamp) p.glow(x, base - 6, 20, LAMP, 0.26)
  // Fire and who sits by it.
  const fire = Math.floor(x - 27 + s.r(1504) * 4)
  if (w > 72 && s.weather !== 'rain') {
    const flick = Math.sin(t * 9) * 0.5 + Math.sin(t * 14.3) * 0.5
    p.glow(fire, base - 3, 19 + flick, 0xff9040, s.time === 'day' ? 0.16 : 0.42)
    for (let row = 0; row < 8; row += 1) { const half = Math.max(0, Math.round((row < 6 ? row * 0.62 : 3) + Math.sin(t * 8 + row * 1.4) * 0.6)); p.rect(fire - half + Math.round(Math.sin(t * 6 + row) * (1 - row / 8)), base - 9 + row, half * 2 + 1, 1, row < 3 ? 0xf0603a : 0xffa040); if (row > 3) p.rect(fire - Math.floor(half / 2), base - 9 + row, Math.floor(half / 2) * 2 + 1, 1, 0xfff0a8) }
    p.line(fire - 4, base, fire + 4, base - 2, 0x4a2c28); p.line(fire - 4, base - 2, fire + 4, base, 0x5a3630)
    for (let spark = 0; spark < 5; spark += 1) { const age = wrap(t * 0.45 + spark / 5, 1); p.set(fire + Math.sin(spark * 4 + t * 1.6) * 5 * age, base - 9 - age * 19, 0xffc060, 1 - age) }
    if (w > 105) { p.rect(fire - 22, base - 2, 14, 3, s.lit(0x6a4438)); p.rect(fire - 22, base - 2, 14, 1, s.lit(0x8a5c48)); listener(s, fire - 20, base - 2) }
  }
  for (let index = 0; index < Math.max(2, w / 45); index += 1) { const place = s.r(1520 + index) < 0.5 ? s.r(1530 + index) * w * 0.12 : w * (0.86 + s.r(1530 + index) * 0.15); pine(s, place, h + 1, h * (0.55 + s.r(1540 + index) * 0.35), s.lit(mix(wood, 0x101828, 0.35))) }
  if (s.time === 'night' && s.weather === 'clear') fireflies(s, h * 0.5, h * 0.92)
  weatherLayer(s)
}
