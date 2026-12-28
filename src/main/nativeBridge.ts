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

export class NativeBridge extends EventEmitter {
  private child: ChildProcessWithoutNullStreams | null = null
  private requestId = 0
  private readonly pending = new Map<number, { resolve(value: unknown): void; reject(error: Error): void; timer: NodeJS.Timeout }>()
  available = false

  private executablePath(): string {
    return app.isPackaged
      ? join(process.resourcesPath, 'native', 'Musb.WindowsBridge.exe')
      : join(app.getAppPath(), 'native', 'bin', 'Musb.WindowsBridge.exe')
  }

  async start(): Promise<boolean> {
    const executable = this.executablePath()
    try {
      await access(executable)
    } catch {
      this.emit('error-message', 'Ponte nativa não encontrada. Execute npm run native:build.')
      return false
    }

    this.child = spawn(executable, [], { windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] })
    this.available = true
    const lines = createInterface({ input: this.child.stdout })
    lines.on('line', (line) => this.receive(line))
    this.child.stderr.on('data', (chunk) => this.emit('error-message', String(chunk).trim()))
    this.child.on('exit', () => {
      this.available = false
      for (const item of this.pending.values()) {
        clearTimeout(item.timer)
        item.reject(new Error('A ponte nativa foi encerrada.'))
      }
      this.pending.clear()
      this.emit('exit')
    })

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
    if (!this.child) return
    try {
      await this.request('shutdown', {}, 2_000)
    } catch {
      this.child.kill()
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
