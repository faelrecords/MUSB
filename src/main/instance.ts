import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { z } from 'zod'
import { isNewer } from './updates'

const FILE = 'running.json'
const STEP_MS = 250
const JUST_OPENED_MS = 1_000
const CLOSING_MS = 10_000

const versionSchema = z.string().regex(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/)
const runningSchema = z.object({ version: versionSchema, pid: z.number().int().positive() })

/** Tells the next Sidehum which version is open. Up to 1.1 nothing was left. */
export function announce(directory: string, version: string, pid = process.pid): void {
  try {
    mkdirSync(directory, { recursive: true })
    writeFileSync(join(directory, FILE), JSON.stringify({ version, pid }))
  } catch (error) { console.error('Falha ao anunciar a versão aberta:', error) }
}

export function withdraw(directory: string): void {
  rmSync(join(directory, FILE), { force: true })
}

/** The open one, or null when it left nothing. A file whose process is gone was left by a crash. */
function whoIsRunning(directory: string): { version: string } | null {
  try {
    const running = runningSchema.parse(JSON.parse(readFileSync(join(directory, FILE), 'utf8')))
    process.kill(running.pid, 0)
    return running
  } catch { return null }
}

/** What the open Sidehum hears when another copy is opened. It gives its place only to a newer version. */
export function givesPlaceTo(data: unknown, version: string): boolean {
  const other = z.object({ version: versionSchema }).safeParse(data)
  return other.success && isNewer(other.data.version, version)
}

export interface Newcomer {
  version: string
  directory: string
  /** Asks for the place. The open Sidehum hears each request, and shows its bar or, if it is older, closes. */
  lock(): boolean
  /** Asks the person to close the old one. False when they give up. */
  ask(): Promise<boolean>
  wait?(ms: number): Promise<void>
}

/** For a Sidehum that found another one open. True once the other has closed and this one has its place. */
export async function takePlace({ version, directory, lock, ask, wait = ms => new Promise(resolve => setTimeout(resolve, ms)) }: Newcomer): Promise<boolean> {
  const insist = async (limit: number, enough = () => false) => {
    for (let waited = 0; waited < limit && !enough(); waited += STEP_MS) {
      await wait(STEP_MS)
      if (lock()) return true
    }
    return false
  }
  for (;;) {
    // The other one may have opened just now, and its file takes a moment.
    if (await insist(JUST_OPENED_MS, () => !!whoIsRunning(directory))) return true
    const running = whoIsRunning(directory)
    if (running && !isNewer(version, running.version)) return false
    // Since 1.2 it closes by itself when it hears of a newer version. The older ones need the person.
    if (running && await insist(CLOSING_MS)) return true
    if (!await ask()) return false
    if (lock()) return true
  }
}
