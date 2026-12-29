// @vitest-environment node
import { vi } from 'vitest'
import { isNewer, UpdateWatcher } from './updates'

const MINUTE = 60_000, HOUR = 60 * MINUTE, DAY = 24 * HOUR

it.each([
  ['1.1.0', '1.0.0', true], ['1.0.1', '1.0.0', true], ['2.0.0', '1.9.9', true], ['1.10.0', '1.9.0', true],
  ['1.0.0', '1.0.0', false], ['1.9.0', '1.10.0', false], ['0.9.9', '1.0.0', false], ['1.0.9', '1.1.0', false]
])('%s é mais nova que %s? %s', (version, current, expected) => {
  expect(isNewer(version, current)).toBe(expected)
})

describe('aviso de versão nova', () => {
  const page = 'https://github.com/faelrecords/Sidehum/releases'
  const answer = (tag: string | null, status = 302) => new Response(null, { status, headers: tag ? { location: `${page}/tag/${tag}` } : {} })
  const leadsTo = (location: string) => new Response(null, { status: 302, headers: { location } })
  const request = vi.fn<typeof fetch>()
  const changed = vi.fn()
  let updates: UpdateWatcher
  const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms)
  beforeEach(() => {
    vi.useFakeTimers()
    request.mockReset().mockResolvedValue(answer('v1.1.0'))
    changed.mockReset()
    updates = new UpdateWatcher('1.0.0', changed, request)
  })
  afterEach(() => { updates.stop(); vi.useRealTimers() })

  it('consulta 30 segundos depois de abrir e uma vez por dia, e avisa uma vez só', async () => {
    updates.start()
    updates.start()
    await wait(29_000)
    expect(request).not.toHaveBeenCalled()
    await wait(1_000)
    expect(request).toHaveBeenCalledTimes(1)
    expect(updates.newVersion).toBe('1.1.0')
    await wait(DAY - MINUTE)
    expect(request).toHaveBeenCalledTimes(1)
    await wait(MINUTE)
    expect(request).toHaveBeenCalledTimes(2)
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it('não leva nada além do pedido da última versão', async () => {
    updates.start()
    await wait(30_000)
    const [url, init] = request.mock.calls[0]!
    expect(url).toBe(`${page}/latest`)
    expect(init).toEqual({ method: 'HEAD', redirect: 'manual', headers: { 'User-Agent': 'Sidehum' }, signal: expect.any(AbortSignal) })
  })

  it.each(['v1.0.0', 'v0.9.0', 'beta', '1.2', 'v2.0.0-rc.1', null])('não avisa quando a última é %s', async tag => {
    request.mockResolvedValue(answer(tag))
    updates.start()
    await wait(30_000)
    expect(updates.newVersion).toBeNull()
    expect(changed).not.toHaveBeenCalled()
  })

  it.each([page, 'https://github.com/login', 'https://exemplo.com/faelrecords/Sidehum/releases/tag/v9.0.0'])('não confia em um endereço que não é o de uma versão: %s', async location => {
    request.mockResolvedValue(leadsTo(location))
    updates.start()
    await wait(30_000)
    expect(updates.newVersion).toBeNull()
  })

  it('sem internet fica quieto, tenta de novo em uma hora e não perde o que já sabia', async () => {
    request.mockRejectedValueOnce(new Error('sem internet')).mockResolvedValueOnce(answer(null, 429))
    updates.start()
    await wait(30_000)
    expect(updates.newVersion).toBeNull()
    await wait(HOUR)
    expect(request).toHaveBeenCalledTimes(2)
    await wait(HOUR)
    expect(updates.newVersion).toBe('1.1.0')
    request.mockRejectedValueOnce(new Error('sem internet'))
    await wait(DAY)
    expect(request).toHaveBeenCalledTimes(4)
    expect(updates.newVersion).toBe('1.1.0')
    expect(changed).toHaveBeenCalledTimes(1)
  })

  it('desligar tira o aviso, para as consultas e ignora a resposta que ainda vinha', async () => {
    updates.start()
    await wait(30_000)
    updates.stop()
    expect(updates.newVersion).toBeNull()
    expect(changed).toHaveBeenCalledTimes(2)
    await wait(3 * DAY)
    expect(request).toHaveBeenCalledTimes(1)

    let reply = (_: Response) => {}
    request.mockReturnValueOnce(new Promise(resolve => { reply = resolve }))
    updates.start()
    await wait(30_000)
    updates.stop()
    reply(answer('v1.1.0'))
    await wait(3 * DAY)
    expect(updates.newVersion).toBeNull()
    expect(request).toHaveBeenCalledTimes(2)
  })
})
