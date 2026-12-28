import { createServer, type AddressInfo } from 'node:net'
import { vi } from 'vitest'
import { MusbLocalServer } from './localServer'

describe('integração local da extensão', () => {
  it('serve o player sem controles, legendas ou interação direta', async () => {
    const server = new MusbLocalServer('segredo', () => [], vi.fn(), 0)
    const port = await server.start()
    try {
      const response = await fetch(`http://127.0.0.1:${port}/player.html`)
      const html = await response.text()

      expect(response.status).toBe(200)
      expect(html).toContain('controls: 0')
      expect(html).toContain('cc_load_policy: 0')
      expect(html).toContain('iv_load_policy: 3')
      expect(html).toContain('pointer-events:none')
      expect(html).toContain("player.unloadModule('captions')")
      expect(html).toContain('player.loadVideoById')
      expect(html).not.toContain('player.cueVideoById')
      expect(html).toContain('onApiChange: suppressCaptions')
    } finally {
      await server.stop()
    }
  })

  it('usa outra porta quando a preferida já está ocupada', async () => {
    const other = createServer()
    await new Promise<void>(resolve => other.listen(0, '127.0.0.1', resolve))
    const busyPort = (other.address() as AddressInfo).port
    const server = new MusbLocalServer('segredo', () => [], vi.fn(), busyPort)
    try {
      const port = await server.start()
      expect(port).not.toBe(busyPort)
      expect(server.port).toBe(port)
      expect((await fetch(`http://127.0.0.1:${port}/player.html`)).status).toBe(200)
    } finally {
      await server.stop()
      await new Promise(resolve => other.close(resolve))
    }
  })

  it('lista playlists autenticadas e salva o ponto atual do vídeo', async () => {
    const playlist = { id: '00000000-0000-4000-8000-000000000001', name: 'Trabalho profundo', createdAt: 1, count: 2 }
    const save = vi.fn()
    const server = new MusbLocalServer('segredo', () => [playlist], save, 0)
    const port = await server.start()
    try {
      const unauthorized = await fetch(`http://127.0.0.1:${port}/api/playlists`)
      expect(unauthorized.status).toBe(401)

      const headers = { Authorization: 'Bearer segredo', 'Content-Type': 'application/json' }
      const listed = await fetch(`http://127.0.0.1:${port}/api/playlists`, { headers })
      expect(await listed.json()).toMatchObject({ ok: true, playlists: [{ name: 'Trabalho profundo', count: 2 }] })

      const saved = await fetch(`http://127.0.0.1:${port}/api/videos`, {
        method: 'POST',
        headers,
        body: JSON.stringify({
          playlistId: playlist.id,
          name: 'Sessão de estudo',
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          videoId: 'dQw4w9WgXcQ',
          thumbnailUrl: 'https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg',
          startAtSeconds: 137.5,
          durationSeconds: 212
        })
      })
      expect(saved.status).toBe(200)
      expect(save).toHaveBeenCalledWith(expect.objectContaining({ playlistId: playlist.id, startAtSeconds: 137.5 }))
    } finally {
      await server.stop()
    }
  })

  it('retorna uma mensagem legível quando o título ultrapassa o limite', async () => {
    const server = new MusbLocalServer('segredo', () => [], vi.fn(), 0)
    const port = await server.start()
    try {
      const response = await fetch(`http://127.0.0.1:${port}/api/videos`, {
        method: 'POST',
        headers: { Authorization: 'Bearer segredo', 'Content-Type': 'application/json' },
        body: JSON.stringify({
          playlistId: '00000000-0000-4000-8000-000000000001',
          name: 'x'.repeat(81),
          url: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
          videoId: 'dQw4w9WgXcQ',
          startAtSeconds: 0
        })
      })

      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({
        ok: false,
        error: 'O título do vídeo é muito longo. Recarregue a extensão e tente novamente.'
      })
    } finally {
      await server.stop()
    }
  })
})
