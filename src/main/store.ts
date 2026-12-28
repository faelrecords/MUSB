import { app } from 'electron'
import { copyFile, mkdir, readFile, rename, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { migrateState } from '../shared/migrate'
import { createDefaultState } from '../shared/defaults'
import { persistedStateSchema } from '../shared/schemas'
import type { PersistedState } from '../shared/types'

export class StateStore {
  private state: PersistedState = createDefaultState()
  private saveTimer: NodeJS.Timeout | null = null
  private saveChain = Promise.resolve()
  readonly filePath: string
  readonly backupPath: string

  constructor(directory = app.getPath('userData')) {
    this.filePath = join(directory, 'state.json')
    this.backupPath = join(directory, 'state.backup.json')
  }

  async load(): Promise<PersistedState> {
    await mkdir(dirname(this.filePath), { recursive: true })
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
      // Never overwrite legacy data unless the dedicated archive was safely written.
      if (raw.version !== 3) {
        const archive = join(dirname(this.filePath), `state.pre-v3-${Date.now()}.json`)
        await writeFile(archive, source, { flag: 'wx' })
      }
      this.state = parsed.data
      if (raw.version !== 3 || candidate !== this.filePath) await this.flush(candidate !== this.filePath)
      return this.get()
    }
    if (existingData) throw new Error('Os dados locais não puderam ser validados. Os arquivos originais foram preservados; recupere um backup antes de continuar.')
    this.state = createDefaultState()
    await this.flush()
    return this.get()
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
      void this.flush()
    }, delay)
  }

  async flush(recovering = false): Promise<void> {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer)
      this.saveTimer = null
    }
    const snapshot = JSON.stringify(this.state, null, 2)
    this.saveChain = this.saveChain.then(async () => {
      const temporary = `${this.filePath}.tmp`
      try {
        if (!recovering) await copyFile(this.filePath, this.backupPath)
      } catch {
        // There may be no previous state on first launch.
      }
      await writeFile(temporary, snapshot, 'utf8')
      await rename(temporary, this.filePath)
    })
    await this.saveChain
  }
}
