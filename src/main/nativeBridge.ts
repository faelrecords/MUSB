import { app } from 'electron'
import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process'
import { access } from 'node:fs/promises'
import { join } from 'node:path'
import { createInterface } from 'node:readline'
import { EventEmitter } from 'node:events'
import type { AudioSnapshot, MediaSnapshot } from '../shared/types'

interface BridgeResponse {
  id?: number
  ok?: boolean
  result?: unknown
  error?: string
  event?: string
  payload?: unknown
}

export interface FullscreenPayload {
  fullscreen: boolean
}

export interface NativeBridgeOptions {
  command?: string
  args?: string[]
  restartDelaysMs?: number[]
}

const RESTART_DELAYS_MS = [1_000, 3_000, 10_000, 30_000, 60_000]
const STABLE_AFTER_MS = 60_000

/** Emits "lost" (with the attempt number) when the helper dies and "restored" when it is back. */
export class NativeBridge extends EventEmitter {
  private child: ChildProcessWithoutNullStreams | null = null
  private restartTimer: NodeJS.Timeout | null = null
  private restartAttempts = 0
  private startedAt = 0
  private stopping = false
  private requestId = 0
  private readonly pending = new Map<number, { resolve(value: unknown): void; reject(error: Error): void; timer: NodeJS.Timeout }>()
  available = false

  constructor(private readonly options: NativeBridgeOptions = {}) {
    super()
  }

  private executablePath(): string {
    if (this.options.command) return this.options.command
    return app.isPackaged
      ? join(process.resourcesPath, 'native', 'Sidehum.WindowsBridge.exe')
      : join(app.getAppPath(), 'native', 'bin', 'Sidehum.WindowsBridge.exe')
  }

  async start(): Promise<boolean> {
    this.stopping = false
    const executable = this.executablePath()
    try {
      await access(executable)
    } catch {
      this.emit('error-message', 'Ponte nativa não encontrada. Execute npm run native:build.')
      return false
    }

    this.startedAt = Date.now()
    let child: ChildProcessWithoutNullStreams
    try {
      child = spawn(executable, this.options.args || [], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    } catch (error) {
      // Windows can refuse to run the file, for example when an antivirus blocks it.
      this.emit('error-message', error instanceof Error ? error.message : String(error))
      this.scheduleRestart()
      return false
    }
    this.child = child
    this.available = true
    const lines = createInterface({ input: child.stdout })
    lines.on('line', (line) => { if (this.child === child) this.receive(line) })
    child.stderr.on('data', (chunk) => this.emit('error-message', String(chunk).trim()))
    // Writing to a helper that just died is reported by its exit, not as a crash of the app.
    child.stdin.on('error', () => undefined)
    child.once('error', (error) => {
      this.emit('error-message', error.message)
      this.handleEnd(child)
    })
    child.once('exit', () => this.handleEnd(child))

    try {
      await this.request('ping', {})
      await this.request('media.start', {})
      await this.request('audio.start', {})
      return true
    } catch (error) {
      this.emit('error-message', error instanceof Error ? error.message : String(error))
      return false
    }
  }

  private handleEnd(child: ChildProcessWithoutNullStreams): void {
    if (this.child !== child) return
    this.child = null
    this.available = false
    for (const item of this.pending.values()) {
      clearTimeout(item.timer)
      item.reject(new Error('A ponte nativa foi encerrada.'))
    }
    this.pending.clear()
    this.scheduleRestart()
  }

  private scheduleRestart(): void {
    if (this.stopping || this.restartTimer) return
    if (Date.now() - this.startedAt > STABLE_AFTER_MS) this.restartAttempts = 0
    const delays = this.options.restartDelaysMs || RESTART_DELAYS_MS
    const delay = delays[Math.min(this.restartAttempts, delays.length - 1)]
    this.restartAttempts += 1
    this.restartTimer = setTimeout(() => {
      this.restartTimer = null
      void this.start().then(() => { if (this.available) this.emit('restored') })
    }, delay)
    this.emit('lost', this.restartAttempts)
  }

  async request<T = unknown>(method: string, params: Record<string, unknown>, timeoutMs = 8_000): Promise<T> {
    if (!this.child || !this.available) throw new Error('Ponte nativa indisponível.')
    const id = ++this.requestId
    return new Promise<T>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id)
        reject(new Error(`Tempo esgotado em ${method}.`))
      }, timeoutMs)
      this.pending.set(id, { resolve: resolve as (value: unknown) => void, reject, timer })
      this.child?.stdin.write(`${JSON.stringify({ id, method, params })}\n`)
    })
  }

  async stop(): Promise<void> {
    this.stopping = true
    if (this.restartTimer) clearTimeout(this.restartTimer)
    this.restartTimer = null
    const child = this.child
    if (!child) return
    try {
      await this.request('shutdown', {}, 2_000)
    } catch {
      child.kill()
    }
    this.child = null
    this.available = false
  }

  private receive(line: string): void {
    let message: BridgeResponse
    try {
      message = JSON.parse(line) as BridgeResponse
    } catch {
      this.emit('error-message', `Resposta nativa inválida: ${line.slice(0, 160)}`)
      return
    }
    if (message.event) {
      if (message.event === 'media.snapshot') this.emit('media', message.payload as MediaSnapshot)
      if (message.event === 'audio.snapshot') this.emit('audio', message.payload as AudioSnapshot)
      if (message.event === 'fullscreen.changed') this.emit('fullscreen', message.payload as FullscreenPayload)
      return
    }
    if (message.id === undefined) return
    const pending = this.pending.get(message.id)
    if (!pending) return
    clearTimeout(pending.timer)
    this.pending.delete(message.id)
    if (message.ok) pending.resolve(message.result)
    else pending.reject(new Error(message.error || 'Falha desconhecida na ponte nativa.'))
  }
}
