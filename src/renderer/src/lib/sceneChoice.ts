import { hashText, noise } from './pixelArt'
import { dayTimes, places, weathers, type DayTime, type Place, type Scene, type Weather } from './pixelScenes'

export const SCENE_SECONDS = 40
const MAX_SCENES = 12
const RECENT_PLACES = 24
const RECENT_KINDS = 60
const REMEMBERED_SONGS = 400
const STORAGE_KEY = 'sidehum:scenes'

export interface SceneSong { title: string; artist: string; albumTitle: string; durationSeconds: number }
type Kind = Omit<Scene, 'seed'>

// Whole words only: "mar" must not match "Maria". Portuguese and English, plus the usual characters of Japanese titles.
const weatherWords: Record<Weather, string> = {
  snow: 'snow snowfall snowfalls snowy snowing snowflake snowflakes snowman snowstorm blizzard winter wintertime ice icy frozen frost frosty cold december christmas xmas neve nevando nevasca floco flocos inverno gelo gelado frio natal|雪|冬',
  rain: 'rain rains rainy raining raindrop raindrops rainfall storm storms stormy thunder thunderstorm lightning drizzle umbrella monsoon chuva chuvas chuvoso chuvosa chovendo temporal tempestade trovao trovoada garoa sad sadness tears cry crying lonely alone triste tristeza lagrimas chorar saudade saudades solidao sozinho sozinha|雨|涙',
  petals: 'petal petals blossom blossoms sakura cherry spring bloom blooming flower flowers floral rose roses lavender petala petalas primavera flor flores florescer rosa rosas cerejeira|桜|花|春',
  leaves: 'autumn fall leaf leaves october november harvest outono folha folhas|秋|葉',
  clear: 'sun suns sunny sunshine sunlight sunset sunrise summer summertime sol verao ensolarado star stars starry starlight moon moonlight estrela estrelas lua luar|夏|星|月'
}
const timeWords: Record<DayTime, string> = {
  night: 'night nights midnight nightfall nighttime nightlife nocturne nocturnal tonight dark darkness moon moonlight lunar star stars starry starlight dream dreams dreaming dreamy sleep sleeping sleepy asleep insomnia lullaby 2am 3am 4am noite noites noturno noturna madrugada escuro escuridao lua luar estrela estrelas estrelado sonho sonhos sonhar dormir sono insonia|夜|月|星|夢',
  sunset: 'sunset sunsets sundown sunrise dusk dawn twilight evening afterglow aurora golden por do sol nascer do sol entardecer anoitecer amanhecer alvorada crepusculo tarde|夕|暁',
  day: 'day days daylight daytime morning mornings sunday sunny sun sunshine sunlight summer summertime noon afternoon bright dia dias manha domingo sol verao ensolarado|朝|昼|夏'
}
const placeWords: Record<Place, string> = {
  city: 'city cities town downtown urban skyline skyscraper metropolis tokyo osaka seoul new york nyc london chicago neon rooftop rooftops lights cidade cidades metropole centro luzes predio predios terraco sao paulo|都|東京|街',
  cabin: 'cabin forest forests woods woodland tree trees pine pines mountain mountains hill hills valley wild wilderness wolf fireplace cabana chale floresta florestas mata bosque pinheiro montanha montanhas serra vale natureza|森|山',
  sea: 'sea seas seaside ocean oceans beach beaches shore coast coastal wave waves tide tides island islands sail sailing sailor boat ship harbor harbour lighthouse surf surfing underwater mermaid mar mares oceano praia praias onda ondas mare ilha ilhas barco navio farol veleiro areia|海|波',
  room: 'room bedroom home house window windows bed pillow blanket study studying homework desk library book books cozy cosy cat cats kitten vinyl cassette tape radio computer quarto casa lar janela cama cobertor estudar estudo livro livros biblioteca aconchego gato gatos gata radio disco|部屋|家|窓|猫',
  train: 'train trains railway railroad rail station subway metro journey travel traveling travelling traveler trip departure away leaving trem trens trilho trilhos ferrovia estacao viagem viajar viajante partida|電車|駅|旅',
  street: 'street streets avenue alley sidewalk walk walking stroll coffee cafe caffeine espresso latte cappuccino mocha tea bakery bar jazz paris shop market rua ruas avenida calcada passeio caminhar padaria cha feira|道|珈琲|茶',
  space: 'space galaxy galaxies cosmos cosmic universe planet planets orbit orbital astronaut satellite saturn mars jupiter venus neptune pluto interstellar stellar nebula gravity spaceship rocket alien comet meteor eclipse espaco galaxia galaxias cosmo cosmico universo planeta planetas orbita astronauta satelite saturno marte netuno nebulosa gravidade foguete cometa meteoro|宇宙|銀河',
  tree: 'garden gardens meadow meadows field fields park grass sunflower sunflowers butterfly butterflies temple shrine kyoto countryside orchard jardim jardins campo campos parque grama girassol girassois borboleta borboletas templo sakura cerejeira arvore arvores|庭|桜|神社',
  road: 'road roads highway drive drives driving driver ride car cars route freeway cruise cruising gasoline estrada estradas rodovia dirigir dirigindo carro carona rota caminho|車',
  camp: 'camp camping campfire bonfire fire flame flames ember embers firefly fireflies lake lakes river rivers tent creek acampamento acampar fogueira fogo chama chamas brasa vagalume vagalumes lago lagoa rio rios barraca riacho|湖|川|火'
}

// "por do sol" and "new york" are phrases, so they cannot be split like the rest.
const PHRASES = ['por do sol', 'nascer do sol', 'new york', 'sao paulo']
function matcher(list: string): (text: string) => boolean {
  const [words = '', ...characters] = list.split('|')
  const phrases = PHRASES.filter(phrase => words.includes(phrase))
  const single = new Set(phrases.reduce((rest, phrase) => rest.replace(phrase, ''), words).split(' ').filter(Boolean))
  return text => text.split(' ').some(word => single.has(word)) || phrases.some(phrase => ` ${text} `.includes(` ${phrase} `)) || characters.some(character => text.includes(character))
}
const matchers = <Key extends string>(words: Record<Key, string>) => (Object.keys(words) as Key[]).map(key => ({ key, matches: matcher(words[key]) }))
const weatherMatchers = matchers(weatherWords), timeMatchers = matchers(timeWords), placeMatchers = matchers(placeWords)

const plain = (text: string) => (text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().match(/[\p{L}\p{N}]+/gu) || []).join(' ')

// "Radio Edit" and "2011 Remaster" say nothing about the song.
const withoutNotes = (title: string) => title.replace(/\s+-\s+.*$/, '').replace(/\s*[([][^)\]]*\b(?:feat|ft|with|edit|mix|remix|remaster|remastered|version|live|deluxe|edition)\b[^)\]]*[)\]]/gi, '')

/** What the title says. The album only counts for what the title leaves open. */
function readTheme<Key extends string>(list: { key: Key; matches(text: string): boolean }[], song: SceneSong): Key[] {
  for (const text of [plain(withoutNotes(song.title)), plain(withoutNotes(song.albumTitle))]) {
    const found = list.filter(item => item.matches(text)).map(item => item.key)
    if (found.length) return found
  }
  return []
}

type Mood = 'warm' | 'pink' | 'green' | 'cold' | 'gray'
/** Feeling given by the main colour of the cover, as #rrggbb. */
export function coverMood(color: string): Mood {
  const [r = 0, g = 0, b = 0] = color.slice(1).match(/../g)!.map(value => parseInt(value, 16))
  const max = Math.max(r, g, b), chroma = max - Math.min(r, g, b)
  if (chroma < max * 0.22) return 'gray'
  const hue = (max === r ? ((g - b) / chroma + 6) % 6 : max === g ? (b - r) / chroma + 2 : (r - g) / chroma + 4) * 60
  return hue < 68 || hue >= 345 ? 'warm' : hue < 165 ? 'green' : hue < 285 ? 'cold' : 'pink'
}

const moodTime: Record<Mood, DayTime> = { warm: 'sunset', pink: 'sunset', green: 'day', cold: 'night', gray: 'night' }
/** How odd each weather is when the song says nothing about it. */
const moodWeather: Record<Mood | 'none', Record<Weather, number>> = {
  none: { clear: 0, rain: 0.8, snow: 1.6, petals: 1, leaves: 1 },
  warm: { clear: 0, rain: 2.4, snow: 3.4, petals: 1.8, leaves: 0.6 },
  pink: { clear: 0.4, rain: 2.2, snow: 2.8, petals: 0, leaves: 2.6 },
  green: { clear: 0, rain: 1.6, snow: 3.4, petals: 1.4, leaves: 2.4 },
  cold: { clear: 0, rain: 0.9, snow: 1.3, petals: 2.6, leaves: 3 },
  gray: { clear: 0.7, rain: 0, snow: 1.1, petals: 2.8, leaves: 2.2 }
}
/** Pairs that look out of place, used only when there is nothing better. */
const oddPairs: Partial<Record<Place, Partial<Record<Weather, number>>>> = {
  sea: { snow: 2, petals: 2.4, leaves: 2.4 }, camp: { rain: 3 }, cabin: { petals: 2 }, city: { petals: 0.8, leaves: 0.8 }, space: { rain: 9, snow: 9, petals: 9, leaves: 9 }
}

/** Places that go well after the one in the title, so that a song about the sea does not show only the sea. */
const neighbours: Record<Place, Place[]> = {
  city: ['street', 'road', 'room'], cabin: ['camp', 'tree', 'train'], sea: ['road', 'camp', 'train'], room: ['street', 'city', 'cabin'], train: ['road', 'city', 'tree'],
  street: ['city', 'room', 'train'], space: ['camp', 'city', 'room'], tree: ['cabin', 'train', 'camp'], road: ['city', 'train', 'sea'], camp: ['cabin', 'sea', 'tree']
}

const sameKind = (a: Kind, b: Kind) => a.place === b.place && a.time === b.time && a.weather === b.weather

/**
 * Scenes of a song, one after the other. `recent` has the scenes of other songs, the latest first, and what was
 * shown lately goes to the end of the queue. The seeds come from the song, so no other song has the same drawing.
 */
export function pickScenes(song: SceneSong, coverColor?: string, recent: Kind[] = []): Scene[] {
  const id = songId(song)
  const mood = coverColor ? coverMood(coverColor) : null
  const saidWeather = readTheme(weatherMatchers, song), saidTimes = readTheme(timeMatchers, song), saidPlaces = readTheme(placeMatchers, song)
  // Falling things say more than "clear", as in "Snow under the stars". "Por do sol" also has "sol", but it is the sunset.
  const falling = saidWeather.filter(weather => weather !== 'clear')
  const weatherChoices = falling.length ? falling : saidWeather.length ? saidWeather : weathers
  const timeChoices = saidTimes.length > 1 && saidTimes.includes('sunset') ? ['sunset'] as const : saidTimes.length ? saidTimes : saidPlaces.includes('space') ? ['night'] as const : dayTimes
  const near = saidPlaces.flatMap(place => neighbours[place]).filter((place, index, all) => !saidPlaces.includes(place) && all.indexOf(place) === index)
  const options: (Kind & { oddness: number; near?: boolean })[] = []
  for (const place of saidPlaces.length ? [...saidPlaces, ...near] : places) for (const time of timeChoices) for (const weather of weatherChoices) {
    if (place === 'space') continue
    const guess = (saidTimes.length || !mood || moodTime[mood] === time ? 0 : 1.5) + (saidWeather.length ? 0 : moodWeather[mood ?? 'none'][weather])
    options.push({ place, time, weather, near: near.includes(place), oddness: guess + (oddPairs[place]?.[weather] ?? 0) + (near.includes(place) ? 1.5 : 0) })
  }
  // In space it is always a clear night.
  if (saidPlaces.includes('space')) options.push({ place: 'space', time: 'night', weather: 'clear', oddness: 0 })
  else if (!saidPlaces.length && timeChoices.some(time => time === 'night') && weatherChoices.some(weather => weather === 'clear')) options.push({ place: 'space', time: 'night', weather: 'clear', oddness: mood && moodTime[mood] !== 'night' ? 2.5 : 1 })

  const amount = Math.min(MAX_SCENES, Math.max(2, Math.ceil((song.durationSeconds || 180) / SCENE_SECONDS)))
  const chosen: Scene[] = []
  for (let index = 0; index < amount; index += 1) {
    const seen: Kind[] = [...[...chosen].reverse(), ...recent.slice(0, 600)]
    const latest = seen.slice(0, 4)
    const cost = options.map((option, at) => {
      // The first scene is always the place in the title.
      if (option.near && index === 0) return Infinity
      const place = seen.findIndex(item => item.place === option.place), kind = seen.findIndex(item => sameKind(item, option))
      return option.oddness + noise(hashText(id), index * 1000 + at) * 1.2
        + latest.filter(item => item.weather === option.weather).length * 0.35 + latest.filter(item => item.time === option.time).length * 0.35
        + (place >= 0 && place < RECENT_PLACES ? 4 * (1 - place / RECENT_PLACES) : 0)
        + (kind >= 0 ? 1.5 + 6 * Math.max(0, 1 - kind / RECENT_KINDS) : 0)
    })
    const { place, time, weather } = options[cost.indexOf(Math.min(...cost))]!
    chosen.push({ place, time, weather, seed: hashText(`${id}#${index}`) })
  }
  return chosen
}

export const songId = (song: Pick<SceneSong, 'title' | 'artist'>) => `${plain(song.title) || song.title}|${plain(song.artist)}`

/** Songs already shown, the latest last. Only a number that stands for the song is kept, not its name. */
type Memory = [song: number, scenes: string][]
const write = (scenes: Kind[]) => scenes.map(scene => `${places.indexOf(scene.place)}${dayTimes.indexOf(scene.time)}${weathers.indexOf(scene.weather)}`).join(' ')
const read = (text: string): Kind[] => text.split(' ').map(code => ({ place: places[Number(code[0])]!, time: dayTimes[Number(code[1])]!, weather: weathers[Number(code[2])]! }))

function loadMemory(): Memory {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) || '[]')
    return Array.isArray(saved) ? saved.filter((item): item is Memory[number] => Array.isArray(item) && typeof item[0] === 'number' && typeof item[1] === 'string' && /^[0-9][0-2][0-4]( [0-9][0-2][0-4])*$/.test(item[1])) : []
  } catch { return [] }
}

/** Same as `pickScenes`, but a song that comes back brings its own scenes again. */
export function scenesForSong(song: SceneSong, coverColor?: string): Scene[] {
  const id = songId(song), key = hashText(id)
  const memory = loadMemory(), known = memory.find(item => item[0] === key), others = memory.filter(item => item[0] !== key)
  const scenes = known
    ? read(known[1]).map((kind, index) => ({ ...kind, seed: hashText(`${id}#${index}`) }))
    : pickScenes(song, coverColor, others.map(item => read(item[1]).reverse()).reverse().flat())
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify([...others, [key, write(scenes)]].slice(-REMEMBERED_SONGS))) } catch { /* Without storage the scenes still work, they just may repeat. */ }
  return scenes
}
