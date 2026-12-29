import { app } from 'electron'
import { constants, existsSync } from 'node:fs'
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { basename, dirname, join } from 'node:path'
import { hasDiscontinuedData, migrateState } from '../shared/migrate'
import { createDefaultState } from '../shared/defaults'
import { persistedStateSchema } from '../shared/schemas'
import type { PersistedState } from '../shared/types'

const SAVE_RETRY_DELAYS_MS = [1_000, 3_000, 10_000, 30_000]

/** The settings exist, but neither the file nor its backup can be read. The files stay as they are. */
export class UnreadableDataError extends Error {}

export class StateStore {
  private state: PersistedState = createDefaultState()
  private saveTimer: NodeJS.Timeout | null = null
  private saveChain: Promise<void> = Promise.resolve()
  private saveFailures = 0
  // Stays false when the local files are unreadable, so quitting never replaces them with defaults.
  private loaded = false
  // The main file must not be copied over the backup it was just recovered from.
  private mainFileUntrusted = false
  readonly filePath: string
  readonly backupPath: string
  /** Called with the error when saving starts to fail and with null once it works again. */
  onSaveStatus: ((error: Error | null) => void) | null = null

  constructor(directory = app.getPath('userData'), private readonly retryDelaysMs = SAVE_RETRY_DELAYS_MS) {
    this.filePath = join(directory, 'state.json')
    this.backupPath = join(directory, 'state.backup.json')
  }

  async load(): Promise<PersistedState> {
    await mkdir(dirname(this.filePath), { recursive: true })
    await this.bringPreviousSettings()
    let existingData = false
    for (const candidate of [this.filePath, this.backupPath]) {
      let source: string
      let parsed: ReturnType<typeof persistedStateSchema.safeParse>
      let raw: Record<string, unknown>
      try {
        source = await readFile(candidate, 'utf8')
        existingData = true
        raw = JSON.parse(source)
        parsed = persistedStateSchema.safeParse(migrateState(raw))
      } catch (error) {
        if (!existingData && (error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
        continue
      }
      if (!parsed.success) continue
      // Shortcuts and playlists from older versions leave the file only after a full copy was safely written.
      const archive = hasDiscontinuedData(raw)
      if (archive) await writeFile(join(dirname(this.filePath), `state.antigo-${Date.now()}.json`), source, { flag: 'wx' })
      this.state = parsed.data
      this.loaded = true
      this.mainFileUntrusted = candidate !== this.filePath
      if (archive || this.mainFileUntrusted) await this.insist()
      return this.get()
    }
    if (existingData) throw new UnreadableDataError()
    this.state = createDefaultState()
    this.loaded = true
    await this.insist()
    return this.get()
  }

  /** The app used to be called MUSB. The first time, copies the settings from that folder, which stays as it was. */
  private async bringPreviousSettings(): Promise<void> {
    if (existsSync(this.filePath) || existsSync(this.backupPath)) return
    const previous = join(dirname(dirname(this.filePath)), 'musb')
    for (const path of [this.filePath, this.backupPath]) {
      try { await copyFile(join(previous, basename(path)), path, constants.COPYFILE_EXCL) }
      // Any other failure stops the app here, because starting with new settings would hide the old ones for good.
      catch (error) { if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error }
    }
  }

  get(): PersistedState {
    return structuredClone(this.state)
  }

  update(mutator: (draft: PersistedState) => void): PersistedState {
    const draft = structuredClone(this.state)
    mutator(draft)
    this.state = persistedStateSchema.parse(draft)
    this.queueSave()
    return this.get()
  }

  queueSave(delay = 120): void {
    if (this.saveTimer) clearTimeout(this.saveTimer)
    this.saveTimer = setTimeout(() => {
      this.saveTimer = null
      this.flush().then(() => {
        if (this.saveFailures) this.onSaveStatus?.(null)
        this.saveFailures = 0
      }, (error: Error) => {
        this.saveFailures += 1
        if (this.saveFailures === 1) this.onSaveStatus?.(error)
        this.queueSave(this.retryDelaysMs[Math.min(this.saveFailures, this.retryDelaysMs.length) - 1])
      })
    }, delay)
  }

  async flush(): Promise<void> {
    if (!this.loaded) return
    if (this.saveTimer) {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    const write = this.saveChain.then(() => this.write())
    // The caller still sees the failure, but it must not block every later save.
    this.saveChain = write.catch(() => undefined)
    await write
  }

  /** First and last save, when nothing would try again later: insists for about a second if the file is briefly locked. */
  async insist(): Promise<void> {
    for (let attempt = 1; ; attempt += 1) {
      try { return await this.flush() }
      catch (error) {
        if (attempt === 5) throw error
        await new Promise(resolve => setTimeout(resolve, 250))
      }
    }
  }

  private async write(): Promise<void> {
    const temporary = `${this.filePath}.tmp`
    try {
      if (!this.mainFileUntrusted) await copyFile(this.filePath, this.backupPath)
    } catch {
      // There may be no previous state on first launch.
    }
    // Read the state only now, so a delayed save never writes an older version.
    await writeFile(temporary, JSON.stringify(this.state, null, 2), 'utf8')
    await rename(temporary, this.filePath)
    this.mainFileUntrusted = false
  }
}
