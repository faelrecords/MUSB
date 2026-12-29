// @vitest-environment node
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { vi } from 'vitest'
import { NativeBridge } from './nativeBridge'
vi.mock('electron', () => ({ app: { isPackaged: false, getAppPath: () => { throw new Error('Use um auxiliar de teste') } } }))

// Stands in for Sidehum.WindowsBridge.exe, in a real process that can really die.
const fakeHelper = `
require('node:readline').createInterface({ input: process.stdin }).on('line', line => {
  const { id, method } = JSON.parse(line)
  if (method === 'crash') process.exit(1)
  if (method === 'silence') return
  process.stdout.write(JSON.stringify({ id, ok: true, result: process.pid }) + '\\n')
  if (method === 'shutdown') process.exit(0)
})`
const wait = (ms: number) => new Promise(resolve => setTimeout(resolve, ms))

describe('auxiliar nativo', () => {
  let directory: string
  let bridge: NativeBridge
  const lost = vi.fn(), restored = vi.fn()
  const create = (command: string, args: string[] = []) => {
    bridge = new NativeBridge({ command, args, restartDelaysMs: [20] })
    bridge.on('lost', lost)
    bridge.on('restored', restored)
    return bridge
  }
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'sidehum-bridge-'))
    await writeFile(join(directory, 'helper.cjs'), fakeHelper)
    lost.mockClear(); restored.mockClear()
  })
  afterEach(async () => { await bridge.stop(); await rm(directory, { recursive: true, force: true, maxRetries: 5 }) })

  it('reinicia depois de uma queda e volta a responder', async () => {
    create(process.execPath, [join(directory, 'helper.cjs')])
    expect(await bridge.start()).toBe(true)
    const firstPid = await bridge.request<number>('ping', {})
    const pending = bridge.request('silence', {})
    const crash = bridge.request('crash', {})
    await expect(pending).rejects.toThrow('A ponte nativa foi encerrada.')
    await expect(crash).rejects.toThrow('A ponte nativa foi encerrada.')
    expect(bridge.available).toBe(false)
    expect(lost).toHaveBeenCalledWith(1)
    await vi.waitFor(() => expect(restored).toHaveBeenCalledTimes(1), 5_000)
    expect(await bridge.request<number>('ping', {})).not.toBe(firstPid)
  })

  it('não reinicia quando a Sidehum está encerrando', async () => {
    create(process.execPath, [join(directory, 'helper.cjs')])
    await bridge.start()
    await bridge.stop()
    await wait(150)
    expect(bridge.available).toBe(false)
    expect(lost).not.toHaveBeenCalled()
    expect(restored).not.toHaveBeenCalled()
  })

  it('continua tentando, sem derrubar o app, quando o Windows recusa o executável', async () => {
    const blocked = join(directory, 'bloqueado.exe')
    await writeFile(blocked, 'não é um executável')
    create(blocked)
    expect(await bridge.start()).toBe(false)
    await vi.waitFor(() => expect(lost).toHaveBeenCalledWith(3), 5_000)
    expect(restored).not.toHaveBeenCalled()
  })

  it('não entra em ciclo quando o arquivo do auxiliar não existe', async () => {
    create(join(directory, 'ausente.exe'))
    expect(await bridge.start()).toBe(false)
    await wait(100)
    expect(lost).not.toHaveBeenCalled()
  })
})
