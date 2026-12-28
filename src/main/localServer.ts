import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { z } from 'zod'
import type { FocusLinkDraft, MediaPlaylist } from '../shared/types'

const savedVideoSchema = z.object({
  playlistId: z.string().uuid(),
  name: z.string().trim().min(1).max(80),
  url: z.string().url().max(4096),
  videoId: z.string().regex(/^[A-Za-z0-9_-]{11}$/),
  thumbnailUrl: z.string().url().max(4096).nullable().default(null),
  startAtSeconds: z.number().finite().min(0).max(24 * 60 * 60).default(0),
  durationSeconds: z.number().finite().min(0).max(24 * 60 * 60).default(0)
})

const playerHtml = String.raw`<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'nonce-musb-player' https://www.youtube.com; frame-src https://www.youtube.com https://www.youtube-nocookie.com; img-src https://i.ytimg.com data:; style-src 'unsafe-inline'; connect-src https://www.youtube.com https://*.googlevideo.com; media-src https://*.googlevideo.com;">
  <style>html,body,#player{width:100%;height:100%;margin:0;overflow:hidden;background:#090909}iframe{display:block;width:100%;height:100%;border:0;pointer-events:none}</style>
</head>
<body>
  <div id="player"></div>
  <script nonce="musb-player">
    let player = null;
    let ready = false;
    let pendingStart = 0;
    let status = 'idle';
    let preferences = { volume: 100, muted: false, rate: 1 };
    const playbackSettings = () => {
      if (!ready || !player) return {};
      return { volume: player.getVolume(), muted: player.isMuted(), playbackRate: player.getPlaybackRate(), availableRates: player.getAvailablePlaybackRates() };
    };
    const applyPreferences = () => {
      if (!ready || !player) return;
      player.setVolume(preferences.volume);
      preferences.muted ? player.mute() : player.unMute();
      const rates = player.getAvailablePlaybackRates();
      const rate = rates.includes(preferences.rate) ? preferences.rate : 1;
      if (player.getPlaybackRate() !== rate) player.setPlaybackRate(rate);
    };
    let captionSuppressionActive = false;
    const send = (extra = {}) => {
      let videoId = null;
      try { videoId = ready && player ? player.getVideoData().video_id || null : null; } catch {}
      parent.postMessage({ type: 'musb-youtube-state', ready, videoId, ...playbackSettings(), ...extra }, '*');
    };
    const removeCaptions = () => {
      if (!player) return;
      try { player.setOption('captions', 'track', {}); } catch {}
      try { if (typeof player.unloadModule === 'function') player.unloadModule('captions'); } catch {}
    };
    const suppressCaptions = () => {
      if (captionSuppressionActive) return;
      captionSuppressionActive = true;
      removeCaptions();
      setTimeout(removeCaptions, 120);
      setTimeout(removeCaptions, 500);
      setTimeout(() => { captionSuppressionActive = false; }, 900);
    };
    window.onYouTubeIframeAPIReady = () => {
      player = new YT.Player('player', {
        width: '100%', height: '100%',
        playerVars: {
          autoplay: 0,
          controls: 0,
          cc_load_policy: 0,
          disablekb: 1,
          fs: 0,
          iv_load_policy: 3,
          modestbranding: 1,
          playsinline: 1,
          rel: 0,
          origin: location.origin
        },
        events: {
          onReady: () => {
            ready = true;
            suppressCaptions();
            send({ status: 'cued', positionSeconds: 0, durationSeconds: 0 });
          },
          onStateChange: (event) => { status = ({'-1':'idle','0':'ended','1':'playing','2':'paused','3':'buffering','5':'cued'})[String(event.data)] || 'unknown'; if (event.data === 5 || event.data === 1) applyPreferences(); suppressCaptions(); send({ status, positionSeconds: player.getCurrentTime() || 0, durationSeconds: player.getDuration() || 0 }); },
          onPlaybackRateChange: () => send(),
          onApiChange: suppressCaptions,
          onError: (event) => { status = 'error'; send({ status, errorCode: event.data }); }
        }
      });
    };
    addEventListener('message', (event) => {
      const command = event.data;
      if (event.source !== parent || !ready || !command || command.type !== 'musb-youtube-command') return;
      if (command.command === 'preferences') {
        if (!Number.isInteger(command.volume) || command.volume < 0 || command.volume > 100 || typeof command.muted !== 'boolean' || !Number.isFinite(command.rate) || command.rate < 0.25 || command.rate > 4) return;
        preferences = { volume: command.volume, muted: command.muted, rate: command.rate };
        applyPreferences(); send();
      }
      if (command.command === 'load') {
        if (typeof command.videoId !== 'string' || !/^[A-Za-z0-9_-]{11}$/.test(command.videoId) || !Number.isFinite(command.startAtSeconds) || command.startAtSeconds < 0 || command.startAtSeconds > 86400) return;
        pendingStart = 0;
        applyPreferences();
        player.loadVideoById({ videoId: command.videoId, startSeconds: command.startAtSeconds });
        suppressCaptions();
      }
      if (command.command === 'play') { if (pendingStart > 0) player.seekTo(pendingStart, true); pendingStart = 0; player.playVideo(); }
      if (command.command === 'pause') player.pauseVideo();
      if (command.command === 'seek' && Number.isFinite(command.positionSeconds) && command.positionSeconds >= 0 && command.positionSeconds <= 86400) { pendingStart = 0; player.seekTo(command.positionSeconds, true); suppressCaptions(); }
    });
    setInterval(() => {
      if (!ready || !player || typeof player.getCurrentTime !== 'function') return;
      send({ status, positionSeconds: player.getCurrentTime() || 0, durationSeconds: player.getDuration() || 0 });
    }, 250);
  </script>
  <script src="https://www.youtube.com/iframe_api"></script>
</body>
</html>`

export class MusbLocalServer {
  private server: Server | null = null
  port: number | null = null

  constructor(
    private readonly token: string,
    private readonly getPlaylists: () => Array<MediaPlaylist & { count?: number }>,
    private readonly saveVideo: (draft: FocusLinkDraft) => Promise<void> | void,
    private readonly desiredPort = 48763
  ) {}

  async start(): Promise<number> {
    if (this.server && this.port) return this.port
    try {
      this.server = await this.listen(this.desiredPort)
    } catch (error) {
      // Another program may hold the port (EADDRINUSE) or Windows may have reserved it (EACCES).
      const code = (error as NodeJS.ErrnoException).code
      if (code !== 'EADDRINUSE' && code !== 'EACCES') throw error
      console.warn(`Porta ${this.desiredPort} indisponível (${code}); usando outra porta livre.`)
      this.server = await this.listen(0)
    }
    this.port = (this.server.address() as AddressInfo).port
    return this.port
  }

  private listen(port: number): Promise<Server> {
    const server = createServer((request, response) => void this.handle(request, response))
    return new Promise((resolve, reject) => {
      server.once('error', reject)
      server.listen(port, '127.0.0.1', () => {
        server.off('error', reject)
        server.on('error', (error) => console.error('Falha no servidor local:', error))
        resolve(server)
      })
    })
  }

  async stop(): Promise<void> {
    if (!this.server) return
    const server = this.server
    this.server = null
    this.port = null
    await new Promise<void>((resolve) => server.close(() => resolve()))
  }

  private authorized(request: IncomingMessage): boolean {
    return request.headers.authorization === `Bearer ${this.token}`
  }

  private json(response: ServerResponse, status: number, value: unknown): void {
    response.writeHead(status, {
      'Content-Type': 'application/json; charset=utf-8',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Cache-Control': 'no-store'
    })
    response.end(JSON.stringify(value))
  }

  private async body(request: IncomingMessage): Promise<unknown> {
    const chunks: Buffer[] = []
    let size = 0
    for await (const chunk of request) {
      const buffer = Buffer.from(chunk)
      size += buffer.length
      if (size > 64 * 1024) throw new Error('Requisição muito grande.')
      chunks.push(buffer)
    }
    return JSON.parse(Buffer.concat(chunks).toString('utf8'))
  }

  private async handle(request: IncomingMessage, response: ServerResponse): Promise<void> {
    const url = new URL(request.url || '/', 'http://127.0.0.1')
    if (request.method === 'OPTIONS') return this.json(response, 204, {})
    if (request.method === 'GET' && url.pathname === '/player.html') {
      response.writeHead(200, {
        'Content-Type': 'text/html; charset=utf-8',
        'Cache-Control': 'no-store',
        'Content-Security-Policy': "default-src 'none'; script-src 'nonce-musb-player' https://www.youtube.com; frame-src https://www.youtube.com https://www.youtube-nocookie.com; img-src https://i.ytimg.com data:; style-src 'unsafe-inline'; connect-src https://www.youtube.com https://*.googlevideo.com; media-src https://*.googlevideo.com"
      })
      response.end(playerHtml)
      return
    }
    if (!this.authorized(request)) return this.json(response, 401, { ok: false, error: 'Integração não autorizada.' })
    if (request.method === 'GET' && url.pathname === '/api/playlists') {
      return this.json(response, 200, { ok: true, playlists: this.getPlaylists() })
    }
    if (request.method === 'POST' && url.pathname === '/api/videos') {
      try {
        const item = savedVideoSchema.parse(await this.body(request))
        await this.saveVideo({ ...item, chromeProfile: null, displayId: null, mediaKey: null, appUrl: null })
        return this.json(response, 200, { ok: true })
      } catch (error) {
        const message = error instanceof z.ZodError
          ? error.issues[0]?.path[0] === 'name'
            ? 'O título do vídeo é muito longo. Recarregue a extensão e tente novamente.'
            : 'Os dados deste vídeo não puderam ser validados.'
          : error instanceof Error ? error.message : String(error)
        return this.json(response, 400, { ok: false, error: message })
      }
    }
    this.json(response, 404, { ok: false, error: 'Rota não encontrada.' })
  }
}
