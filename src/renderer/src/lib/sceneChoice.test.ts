import { coverMood, pickScenes, scenesForSong, type SceneSong } from './sceneChoice'

const song = (title: string, more: Partial<SceneSong> = {}): SceneSong => ({ title, artist: 'Artista', albumTitle: '', durationSeconds: 180, ...more })
const all = (title: string, key: 'place' | 'time' | 'weather', more?: Partial<SceneSong>, color?: string) => [...new Set(pickScenes(song(title, more), color).map(scene => scene[key]))]

describe('escolha das cenas', () => {
  beforeEach(() => localStorage.clear())

  it.each([
    ['snowfall', 'weather', 'snow'], ['Chuva de Verão', 'weather', 'rain'], ['Autumn Leaves', 'weather', 'leaves'], ['桜', 'weather', 'petals'], ['Sozinho', 'weather', 'rain'],
    ['Midnight', 'time', 'night'], ['Pôr do Sol', 'time', 'sunset'], ['Bom dia', 'time', 'day']
  ] as const)('%s: todas as cenas têm %s = %s', (title, key, expected) => {
    expect(all(title, key)).toEqual([expected])
  })

  it.each([
    ['Ondas do Mar', 'sea'], ['Coffee Shop', 'street'], ['Last Train Home', 'train'], ['Galaxies', 'space'], ['New York', 'city'], ['Fogueira', 'camp'], ['Night Drive', 'road'], ['Gato na Janela', 'room']
  ])('%s: a primeira cena é no lugar certo e as outras variam', (title, place) => {
    const scenes = pickScenes(song(title))
    if (title === 'Last Train Home') expect(['train', 'room']).toContain(scenes[0]!.place)
    else expect(scenes[0]!.place).toBe(place)
    expect(new Set(scenes.map(scene => scene.place)).size).toBeGreaterThan(1)
  })

  it('não confunde pedaços de palavras nem avisos de gravação', () => {
    // "mar", "train", "rain", "sol" and "day" are inside these titles, but they are not about that.
    for (const title of ['Maria', 'Training Brain', 'Solidez', 'Someday']) for (const [key, amount] of [['place', 7], ['weather', 2], ['time', 2]] as const) {
      expect(all(title, key, { durationSeconds: 480 }).length, `${title}: ${key}`).toBeGreaterThanOrEqual(amount)
    }
    expect(new Set(Array.from({ length: 12 }, (_, index) => pickScenes(song(`Faixa ${index} - Radio Edit`))[0]!.place)).size).toBeGreaterThan(3)
  })

  it('usa o álbum quando o título não diz nada, e o título quando os dois dizem', () => {
    expect(all('Faixa 3', 'weather', { albumTitle: 'Winter Tales' })).toEqual(['snow'])
    expect(all('Raindrops', 'weather', { albumTitle: 'Winter Tales' })).toEqual(['rain'])
  })

  it('usa a cor da capa quando não há palavra conhecida', () => {
    expect([coverMood('#7a2b12'), coverMood('#123f7a'), coverMood('#1c5a2c'), coverMood('#2b2b2c'), coverMood('#5a1c4c')]).toEqual(['warm', 'cold', 'green', 'gray', 'pink'])
    const first = (color: string, key: 'time' | 'weather') => Array.from({ length: 20 }, (_, index) => pickScenes(song(`Faixa ${index}`), color)[0]![key])
    expect(first('#7a2b12', 'time').filter(time => time === 'sunset').length).toBeGreaterThan(14)
    expect(first('#2b2b2c', 'weather').filter(weather => weather === 'rain').length).toBeGreaterThan(10)
  })

  it('não repete desenho entre músicas, nem o mesmo tipo de cena em seguida', () => {
    const seeds = new Set<number>()
    let last: { place: string; time: string; weather: string } | null = null
    const kinds: string[] = []
    for (let index = 0; index < 60; index += 1) for (const scene of scenesForSong(song(`Faixa ${index}`))) {
      expect(seeds.has(scene.seed)).toBe(false)
      seeds.add(scene.seed)
      if (last) expect(scene.place).not.toBe(last.place)
      kinds.push(`${scene.place} ${scene.time} ${scene.weather}`)
      last = scene
    }
    for (let index = 0; index < kinds.length; index += 1) expect(kinds.slice(index + 1, index + 21)).not.toContain(kinds[index])
    expect(new Set(kinds).size).toBeGreaterThan(80)
  })

  it('a mesma música traz as mesmas cenas, mesmo depois de outras', () => {
    const before = scenesForSong(song('Faixa preferida'), '#123f7a')
    for (let index = 0; index < 30; index += 1) scenesForSong(song(`Outra ${index}`))
    expect(scenesForSong(song('Faixa preferida'), '#7a2b12')).toEqual(before)
    // Only numbers are kept, never the name of the song.
    expect(localStorage.getItem('sidehum:scenes')).not.toMatch(/preferida/i)
  })

  it('cobre a música inteira sem voltar à primeira cena', () => {
    expect(pickScenes(song('Curta', { durationSeconds: 124 }))).toHaveLength(4)
    expect(pickScenes(song('Longa', { durationSeconds: 3600 }))).toHaveLength(12)
    expect(pickScenes(song('Sem duração', { durationSeconds: 0 })).length).toBeGreaterThan(1)
  })

  it('continua funcionando com a memória estragada', () => {
    for (const broken of ['{', '{}', '[1,["a"],[2,"999"]]', '[[3,"001 zz"]]']) {
      localStorage.setItem('sidehum:scenes', broken)
      expect(scenesForSong(song('Faixa')).length, broken).toBeGreaterThan(1)
    }
  })
})
