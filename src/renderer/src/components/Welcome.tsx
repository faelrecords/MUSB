import { X } from 'lucide-react'
import { BrandMark, Toggle } from './Common'
import { EdgeGroup, Group, MonitorGroup, Row, settingsUpdater, useCloseOnEscape, type PageProps } from './SettingsParts'

/** First screen of a new installation. Closing the window, in any way, is what marks it as seen. */
export function Welcome({ state, onState, onToast }: PageProps) {
  const update = settingsUpdater({ onState, onToast })
  useCloseOnEscape()
  return <div className="welcome">
    <header>
      <BrandMark size={44} />
      <div><h1>Boas-vindas à Sidehum</h1><p>Sua música do Spotify, o volume de cada app e o calendário, sempre à vista.</p></div>
      <button className="ibtn" onClick={() => window.close()} aria-label="Fechar boas-vindas" title="Fechar"><X size={18} /></button>
    </header>
    <main>
      <EdgeGroup settings={state.settings} update={update} />
      {state.displays.length > 1 && <MonitorGroup state={state} update={update} />}
      <Group>
        <Toggle label="Abrir com o Windows" checked={state.settings.startWithWindows} onChange={startWithWindows => void update({ startWithWindows })} />
      </Group>
      <Group title="Bom saber">
        <Row title="Para ocultar e trazer de volta" note="Oculte no botão – da barra. Para voltar, clique no ícone da Sidehum perto do relógio. Se ele não aparecer, abra a setinha ao lado do relógio." />
        <Row title="Letras das músicas" note="Com a barra em cima ou embaixo, a Sidehum envia ao site LRCLIB o título, o artista, o álbum e a duração da música. Dos lados, não envia nada." />
      </Group>
    </main>
    <footer><small>Dá para mudar tudo depois, na engrenagem da barra.</small><button className="btn primary" onClick={() => window.close()}>Começar</button></footer>
  </div>
}
