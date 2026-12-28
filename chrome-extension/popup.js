const content = document.querySelector('#content')
const config = globalThis.MUSB_CONFIG || { port: 0, token: '' }
let currentTab = null
let currentVideo = null

function error(message) {
  content.innerHTML = ''
  const box = document.createElement('div')
  box.className = 'error'
  box.textContent = message
  content.append(box)
}

async function api(path, options = {}) {
  const response = await fetch(`http://127.0.0.1:${config.port}${path}`, {
    ...options,
    headers: { Authorization: `Bearer ${config.token}`, 'Content-Type': 'application/json', ...(options.headers || {}) }
  })
  const result = await response.json()
  if (!response.ok || !result.ok) throw new Error(result.error || 'Falha na integração com a MUSB.')
  return result
}

async function inspectVideo(tabId) {
  const [{ result }] = await chrome.scripting.executeScript({
    target: { tabId },
    func: () => {
      const url = new URL(location.href)
      const pathMatch = url.pathname.match(/^\/(?:shorts|live)\/([A-Za-z0-9_-]{11})/)
      const videoId = url.hostname === 'youtu.be' ? url.pathname.slice(1) : url.searchParams.get('v') || pathMatch?.[1]
      const video = document.querySelector('video')
      return {
        name: (document.title.replace(/\s*-\s*YouTube\s*$/i, '').trim() || 'Vídeo do YouTube').slice(0, 80),
        url: location.href,
        videoId,
        thumbnailUrl: videoId ? `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg` : null,
        startAtSeconds: Math.max(0, Number(video?.currentTime) || 0),
        durationSeconds: Math.max(0, Number(video?.duration) || 0)
      }
    }
  })
  if (!result?.videoId || !/^[A-Za-z0-9_-]{11}$/.test(result.videoId)) throw new Error('Abra um vídeo do YouTube antes de usar a extensão.')
  return result
}

async function save(playlistId, button) {
  button.disabled = true
  button.querySelector('small').textContent = 'Salvando…'
  try {
    await api('/api/videos', { method: 'POST', body: JSON.stringify({ ...currentVideo, playlistId }) })
    button.querySelector('small').textContent = 'Salvo. Fechando a aba…'
    await chrome.tabs.remove(currentTab.id)
    window.close()
  } catch (cause) {
    error(cause instanceof Error ? cause.message : String(cause))
  }
}

async function init() {
  try {
    if (!config.port || !config.token) throw new Error('Abra a MUSB e recarregue esta extensão em chrome://extensions.')
    ;[currentTab] = await chrome.tabs.query({ active: true, currentWindow: true })
    if (!currentTab?.id) throw new Error('Não foi possível identificar a aba atual.')
    currentVideo = await inspectVideo(currentTab.id)
    const { playlists } = await api('/api/playlists')
    content.innerHTML = ''
    if (!playlists.length) throw new Error('Crie sua primeira playlist dentro da MUSB e abra a extensão novamente.')
    for (const playlist of playlists) {
      const button = document.createElement('button')
      button.className = 'playlist'
      const count = Number(playlist.count || 0)
      button.innerHTML = `<strong></strong><small>${count} ${count === 1 ? 'item' : 'itens'}</small>`
      button.querySelector('strong').textContent = playlist.name
      button.addEventListener('click', () => void save(playlist.id, button))
      content.append(button)
    }
  } catch (cause) {
    error(cause instanceof Error ? cause.message : String(cause))
  }
}

void init()
