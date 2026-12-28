// @vitest-environment node
import { runInNewContext } from 'node:vm'
import { vi } from 'vitest'
import { MusbLocalServer } from './localServer'

describe('protocolo do player YouTube', () => {
  it('valida comandos, aplica preferências ao trocar vídeo e publica somente valores confirmados', async () => {
    const server = new MusbLocalServer('test', () => [], vi.fn(), 0)
    const port = await server.start()
    let html: string
    try { html = await (await fetch(`http://127.0.0.1:${port}/player.html`)).text() } finally { await server.stop() }
    const source = html.match(/<script nonce="musb-player">([\s\S]*?)<\/script>/)![1]!
    let volume = 100, muted = false, rate = 1, video = '', position = 0
    let rates = [1, 1.5, 2]
    let requestedRate = 1
    let events: Record<string, (event?: { data: number }) => void> = {}
    let receive: (event: { source: unknown; data: object }) => void = () => undefined
    const parent = { postMessage: vi.fn() }
    const player = {
      getVolume: () => volume, setVolume: vi.fn((v: number) => { volume = v }),
      isMuted: () => muted, mute: () => { muted = true }, unMute: () => { muted = false },
      getPlaybackRate: () => rate, getAvailablePlaybackRates: () => rates,
      setPlaybackRate: vi.fn((value: number) => { requestedRate = value }),
      getVideoData: () => ({ video_id: video }), getCurrentTime: () => position, getDuration: () => 5400,
      loadVideoById: vi.fn((item: { videoId: string; startSeconds: number }) => { video = item.videoId; position = item.startSeconds; rate = 1; events.onStateChange!({ data: 1 }) }),
      seekTo: vi.fn((value: number) => { position = value }), playVideo: vi.fn(), pauseVideo: vi.fn(), setOption: vi.fn(), unloadModule: vi.fn()
    }
    const window: { onYouTubeIframeAPIReady?: () => void } = {}
    runInNewContext(source, { window, parent, location: { origin: 'http://127.0.0.1' }, YT: { Player: function (_: string, options: { events: typeof events }) { events = options.events; return player } }, addEventListener: (_: string, handler: typeof receive) => { receive = handler }, setTimeout: vi.fn(), setInterval: vi.fn() })
    window.onYouTubeIframeAPIReady!(); events.onReady!()
    const command = (data: object, source: unknown = parent) => receive({ source, data: { type: 'musb-youtube-command', ...data } })
    command({ command: 'preferences', volume: 41, muted: true, rate: 1.5 })
    expect(volume).toBe(41); expect(muted).toBe(true); expect(requestedRate).toBe(1.5)
    expect(parent.postMessage.mock.lastCall?.[0].playbackRate).toBe(1)
    rate = requestedRate; events.onPlaybackRateChange!()
    expect(parent.postMessage.mock.lastCall?.[0].playbackRate).toBe(1.5)
    command({ command: 'load', videoId: 'dQw4w9WgXcQ', startAtSeconds: 1521 })
    expect(requestedRate).toBe(1.5)
    expect(position).toBe(1521)
    rates = [1]; requestedRate = 1
    command({ command: 'load', videoId: 'abcdefghijk', startAtSeconds: 0 })
    expect(parent.postMessage.mock.lastCall?.[0]).toMatchObject({ playbackRate: 1, availableRates: [1], volume: 41, muted: true })
    rates = [1, 1.5, 2]
    command({ command: 'load', videoId: 'dQw4w9WgXcQ', startAtSeconds: 1521 })
    expect(requestedRate).toBe(1.5)
    command({ command: 'preferences', volume: 101, muted: false, rate: 1 })
    command({ command: 'preferences', volume: 0, muted: false, rate: 1 }, {})
    expect(volume).toBe(41)
    command({ command: 'seek', positionSeconds: -10 })
    expect(player.seekTo).not.toHaveBeenCalled()
    command({ command: 'seek', positionSeconds: 1531 })
    expect(player.seekTo).toHaveBeenCalledWith(1531, true)
    command({ command: 'load', videoId: 'bad', startAtSeconds: 0 })
    expect(player.loadVideoById).toHaveBeenCalledTimes(3)
  })
})
