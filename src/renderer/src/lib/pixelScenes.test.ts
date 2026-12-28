import { Pixels } from './pixelArt'
import { dayTimes, drawScene, places, weathers, type Scene } from './pixelScenes'

const draw = (scene: Scene, time: number, width = 182, height = 54) => {
  const picture = new Pixels(width, height)
  drawScene(picture, scene, time)
  return picture.data
}
const differences = (a: Uint8ClampedArray, b: Uint8ClampedArray) => {
  let count = 0
  for (let index = 0; index < a.length; index += 4) if (a[index] !== b[index] || a[index + 1] !== b[index + 1] || a[index + 2] !== b[index + 2]) count += 1
  return count / (a.length / 4)
}

describe('cenas em pixel art', () => {
  it.each(places)('%s: preenche a tela inteira em qualquer hora, clima e tamanho', place => {
    for (const time of dayTimes) for (const weather of weathers) for (const [width, height] of [[60, 54], [182, 45], [267, 62]] as const) {
      const data = draw({ place, time, weather, seed: width * 31 + height }, 7.3, width, height)
      const colors = new Set<number>()
      let empty = 0
      for (let index = 0; index < data.length; index += 4) {
        const color = (data[index]! << 16) | (data[index + 1]! << 8) | data[index + 2]!
        colors.add(color)
        // Untouched pixels are pure white, which no scene uses for more than small details.
        if (color === 0xffffff) empty += 1
      }
      expect(colors.size, `${place} ${time} ${weather}`).toBeGreaterThan(25)
      expect(empty / (width * height), `${place} ${time} ${weather} ${width}x${height}`).toBeLessThan(0.02)
    }
  })

  it.each(places)('%s: se move, muda com a música e pode ser redesenhada igual', place => {
    const scene: Scene = { place, time: 'night', weather: 'clear', seed: 1234 }
    expect(differences(draw(scene, 3), draw(scene, 3))).toBe(0)
    expect(differences(draw(scene, 3), draw(scene, 5))).toBeGreaterThan(0.002)
    expect(differences(draw(scene, 3), draw({ ...scene, seed: 98_765 }, 3))).toBeGreaterThan(0.35)
  })
})
