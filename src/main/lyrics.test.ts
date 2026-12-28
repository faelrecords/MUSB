// @vitest-environment node
import { vi } from 'vitest'
import { LyricsService } from './lyrics'

const track = { title: 'Faixa', artist: 'Artista, Convidado', album: 'Disco', durationSeconds: 200.4 }
const synced = '[00:01.00] linha inventada'
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status })
/** Answers each address with the given bodies, in order. */
function service(answers: { get?: () => Response | Promise<Response>; search?: () => Response | Promise<Response> }) {
  const urls: URL[] = []
  const request = vi.fn(async (input: string | URL | Request) => {
    const url = new URL(String(input))
    urls.push(url)
    return (url.pathname.endsWith('/get') ? answers.get : answers.search)?.() ?? reply({}, 404)
  })
  return { lyrics: new LyricsService(request as typeof fetch), request, urls }
}

describe('busca de letras', () => {
  beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined) })
  afterEach(() => { vi.restoreAllMocks() })

  it('envia somente os dados da música e guarda a resposta', async () => {
    const { lyrics, request, urls } = service({ get: () => reply({ duration: 200, syncedLyrics: synced }) })
    expect(await lyrics.get(track)).toEqual({ status: 'synced', lines: [{ at: 1, text: 'linha inventada' }] })
    await lyrics.get(track)
    expect(request).toHaveBeenCalledTimes(1)
    expect(Object.fromEntries(urls[0]!.searchParams)).toEqual({ track_name: 'Faixa', artist_name: 'Artista, Convidado', album_name: 'Disco', duration: '200' })
  })

  it('procura a mesma gravação em outro álbum e recusa durações diferentes', async () => {
    const { lyrics, urls } = service({ search: () => reply([{ duration: 260, syncedLyrics: '[00:01.00] versão ao vivo' }, { duration: 201, plainLyrics: 'sem tempo' }, { duration: 199, syncedLyrics: synced }]) })
    expect(await lyrics.get({ ...track, title: 'Faixa (feat. Outra) - Remastered 2011' })).toEqual({ status: 'synced', lines: [{ at: 1, text: 'linha inventada' }] })
    expect(Object.fromEntries(urls[1]!.searchParams)).toEqual({ track_name: 'Faixa', artist_name: 'Artista' })
    const other = service({ search: () => reply([{ duration: 260, syncedLyrics: synced }]) })
    expect(await other.lyrics.get(track)).toEqual({ status: 'missing', lines: [] })
  })

  it('aceita letra sem tempo e música instrumental', async () => {
    const plain = service({ get: () => reply({ duration: 200, plainLyrics: 'um\ndois' }), search: () => reply([]) })
    expect(await plain.lyrics.get(track)).toEqual({ status: 'plain', lines: [{ at: 0, text: 'um' }, { at: 0, text: 'dois' }] })
    const instrumental = service({ get: () => reply({ duration: 200, instrumental: true }) })
    expect(await instrumental.lyrics.get(track)).toEqual({ status: 'instrumental', lines: [] })
  })

  it('lembra que a letra não existe, mas tenta de novo após uma falha', async () => {
    const missing = service({ search: () => reply([]) })
    await missing.lyrics.get(track)
    expect(await missing.lyrics.get(track)).toEqual({ status: 'missing', lines: [] })
    expect(missing.request).toHaveBeenCalledTimes(2)
    for (const failure of [() => reply({}, 429), () => reply({}, 503), () => { throw new Error('sem rede') }, () => new Response('não é JSON')]) {
      let failed = false
      const { lyrics } = service({ get: () => { if (failed) return reply({ duration: 200, syncedLyrics: synced }); failed = true; return failure() } })
      expect((await lyrics.get(track)).status).toBe('error')
      expect((await lyrics.get(track)).status).toBe('synced')
    }
  })
})
