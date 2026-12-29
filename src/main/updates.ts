/**
 * Always leads to the latest version. Opened in the browser when the person wants it, because nothing is downloaded by the app.
 * The address it leads to also tells the number. The GitHub API would tell it too, but only answers 60 times an hour for each
 * internet address, and many people can share one.
 */
export const DOWNLOAD_PAGE = 'https://github.com/faelrecords/Sidehum/releases/latest'

const FIRST_CHECK_MS = 30_000
const NEXT_CHECK_MS = 24 * 60 * 60_000
// Right after Windows starts there may be no internet yet.
const RETRY_MS = 60 * 60_000
const TIMEOUT_MS = 10_000

const LATEST_VERSION = /^https:\/\/github\.com\/faelrecords\/Sidehum\/releases\/tag\/v?(\d{1,6}\.\d{1,6}\.\d{1,6})$/

export function isNewer(version: string, current: string): boolean {
  const [a, b] = [version, current].map(text => text.split('.').map(Number)) as [number[], number[]]
  const different = a.findIndex((part, index) => part !== b[index])
  return different >= 0 && a[different]! > b[different]!
}

/** Asks GitHub for the latest version once a day. Without internet it stays quiet and tries again later. */
export class UpdateWatcher {
  /** The version to download, or null while this one is the latest. */
  newVersion: string | null = null
  private timer: NodeJS.Timeout | null = null

  constructor(private readonly current: string, private readonly onChange: () => void, private readonly request: typeof fetch = (input, init) => fetch(input, init)) {}

  start(): void {
    if (!this.timer) this.schedule(FIRST_CHECK_MS)
  }

  /** Also takes the notice away. */
  stop(): void {
    if (this.timer) clearTimeout(this.timer)
    this.timer = null
    this.show(null)
  }

  private schedule(delay: number): void {
    this.timer = setTimeout(() => void this.check(), delay)
  }

  private async check(): Promise<void> {
    const timer = this.timer
    const latest = await this.latest().catch(() => null)
    // Turned off, or off and on again, while GitHub was answering.
    if (this.timer !== timer) return
    if (latest) this.show(isNewer(latest, this.current) ? latest : null)
    this.schedule(latest ? NEXT_CHECK_MS : RETRY_MS)
  }

  private async latest(): Promise<string> {
    const response = await this.request(DOWNLOAD_PAGE, { method: 'HEAD', redirect: 'manual', headers: { 'User-Agent': 'Sidehum' }, signal: AbortSignal.timeout(TIMEOUT_MS) })
    const version = LATEST_VERSION.exec(response.headers.get('location') ?? '')?.[1]
    if (!version) throw new Error(`o GitHub respondeu ${response.status}`)
    return version
  }

  private show(version: string | null): void {
    if (version === this.newVersion) return
    this.newVersion = version
    this.onChange()
  }
}
