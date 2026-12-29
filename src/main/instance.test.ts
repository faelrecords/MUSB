// @vitest-environment node
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { vi } from 'vitest'
import { announce, givesPlaceTo, takePlace, withdraw } from './instance'

describe('abrir com outra Sidehum aberta', () => {
  let directory: string
  const lock = vi.fn<() => boolean>(), ask = vi.fn<() => Promise<boolean>>()
  let waited: number
  const open = (version: string) => takePlace({ version, directory, lock, ask, wait: async ms => { waited += ms } })
  /** The other one closes when it hears for the nth time. */
  const closesAt = (times: number) => lock.mockImplementation(() => lock.mock.calls.length >= times)
  beforeEach(async () => {
    directory = await mkdtemp(join(tmpdir(), 'sidehum-instance-'))
    waited = 0
    lock.mockReset().mockReturnValue(false)
    ask.mockReset().mockResolvedValue(false)
  })
  afterEach(() => rm(directory, { recursive: true, force: true }))

  it('a versão mais nova espera a outra fechar, sem perguntar nada', async () => {
    announce(directory, '1.2.0')
    closesAt(8)
    expect(await open('1.3.0')).toBe(true)
    expect(ask).not.toHaveBeenCalled()
    expect(waited).toBe(2_000)
  })

  it.each(['1.2.0', '1.1.9'])('a %s não toma o lugar da 1.2.0, nem espera', async version => {
    announce(directory, '1.2.0')
    expect(await open(version)).toBe(false)
    expect(ask).not.toHaveBeenCalled()
    expect(waited).toBe(0)
  })

  it('com a 1.1.0 aberta, que não deixa aviso, pede à pessoa para fechar e tenta de novo', async () => {
    ask.mockImplementationOnce(async () => true).mockImplementationOnce(async () => { lock.mockReturnValue(true); return true })
    expect(await open('1.2.0')).toBe(true)
    expect(ask).toHaveBeenCalledTimes(2)
  })

  it('desistir fecha só a que acabou de abrir', async () => {
    expect(await open('1.2.0')).toBe(false)
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it('se a outra não fechar em 10 segundos, pergunta', async () => {
    announce(directory, '1.2.0')
    expect(await open('1.3.0')).toBe(false)
    expect(waited).toBe(10_000)
    expect(ask).toHaveBeenCalledTimes(1)
  })

  it('não confia no aviso que sobrou de uma queda, nem em um arquivo estragado', async () => {
    announce(directory, '1.2.0', 2 ** 30)
    expect(await open('1.2.0')).toBe(false)
    expect(ask).toHaveBeenCalledTimes(1)
    await writeFile(join(directory, 'running.json'), '{"version":')
    expect(await open('1.2.0')).toBe(false)
    expect(ask).toHaveBeenCalledTimes(2)
  })

  it('dois cliques seguidos no arquivo: a segunda espera o aviso da primeira e sai', async () => {
    const wait = vi.fn(async () => { if (wait.mock.calls.length === 2) announce(directory, '1.2.0') })
    expect(await takePlace({ version: '1.2.0', directory, lock, ask, wait })).toBe(false)
    expect(ask).not.toHaveBeenCalled()
  })

  it('o aviso tem a versão e o processo, e some ao sair', async () => {
    announce(directory, '1.2.0')
    const file = join(directory, 'running.json')
    expect(JSON.parse(await readFile(file, 'utf8'))).toEqual({ version: '1.2.0', pid: process.pid })
    withdraw(directory)
    withdraw(directory)
    await expect(readFile(file)).rejects.toThrow()
  })

  it('a que está aberta só cede o lugar para uma versão mais nova', () => {
    expect(givesPlaceTo({ version: '1.10.0' }, '1.2.0')).toBe(true)
    for (const data of [{ version: '1.2.0' }, { version: '1.1.0' }, { version: 'nova' }, {}, null, undefined, '1.3.0']) expect(givesPlaceTo(data, '1.2.0')).toBe(false)
  })
})
