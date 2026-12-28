<div align="center">

<img src="docs/logo.png" width="88" alt="Logo da MUSB">

# MUSB

**Most Useful Sidebar** · a música, a letra, o volume e as baterias sempre à vista no Windows.

[![Versão](https://img.shields.io/github/v/release/faelrecords/MUSB?label=vers%C3%A3o&color=1ed760&labelColor=0e1113)](https://github.com/faelrecords/MUSB/releases/latest)
![Windows 10 e 11](https://img.shields.io/badge/Windows-10%20%7C%2011-1ed760?labelColor=0e1113)
[![Licença](https://img.shields.io/badge/licen%C3%A7a-MIT%20%2B%20Commons%20Clause-1ed760?labelColor=0e1113)](LICENSE)

### [⬇️ Baixar para Windows](https://github.com/faelrecords/MUSB/releases/latest)

Portátil: é só baixar e abrir, sem instalar nada.

<br>

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/painel-claro.gif">
  <img src="docs/painel.gif" width="100%" alt="Painel da MUSB com a capa, os controles, a letra acompanhando a música, as baterias e as posições. O fundo da letra muda de cor junto com a capa.">
</picture>

A letra acompanha a música, e o fundo pega a cor da capa.

<sub>Músicas e capas fictícias nas imagens.</sub>

</div>

## O que ela faz

<table>
  <tr><td nowrap>🎵 <b>Controle do Spotify</b></td><td>Pausar, trocar de faixa e avançar, sem abrir a janela do Spotify.</td></tr>
  <tr><td nowrap>🎤 <b>Letra sincronizada</b></td><td>A linha certa na hora certa, no painel em cima ou embaixo da tela.</td></tr>
  <tr><td nowrap>🌙 <b>Cenas lo-fi</b></td><td>Pixel art animada que combina com a música, quando não há letra ou com um clique nela.</td></tr>
  <tr><td nowrap>🎨 <b>Cor da capa</b></td><td>O fundo da letra muda conforme o álbum e mantém o texto legível.</td></tr>
  <tr><td nowrap>🔊 <b>Mixer de volume</b></td><td>O volume de cada aplicativo separado, na lateral.</td></tr>
  <tr><td nowrap>📅 <b>Calendário</b></td><td>O mês sempre aberto, na lateral.</td></tr>
  <tr><td nowrap>🔋 <b>Baterias</b></td><td>Mouse, teclado e fone Bluetooth, com cor por nível.</td></tr>
  <tr><td nowrap>🖥️ <b>Vários monitores</b></td><td>Um clique troca a posição ou a tela.</td></tr>
  <tr><td nowrap>🌗 <b>Claro e escuro</b></td><td>Acompanha o Windows, ou fica sempre do jeito que você escolher.</td></tr>
</table>

## Cenas lo-fi

<img src="docs/cenas.png" width="100%" alt="Oito cenas em pixel art: quarto com chuva na janela, cerejeira, mar ao pôr do sol, trem na neve, rua à noite, acampamento, espaço e cabana no inverno.">

Sem letra, o painel mostra pixel art animada. O título, o álbum e a cor da capa escolhem o lugar, a hora e o clima: uma música sobre neve ganha neve, e uma sobre o mar começa no mar.

- Cada música tem as próprias cenas, que mudam a cada 40 segundos. Se ela tocar de novo, as cenas dela voltam.
- Clique na letra para trocar pelas cenas, e clique nas cenas para voltar à letra. A escolha vale para as próximas músicas.

## Escolha a posição

<table>
  <tr>
    <td width="50%"><img src="docs/posicao-cima.png" alt="Painel com letra no topo da tela"><br><div align="center"><b>Em cima</b></div></td>
    <td width="50%"><img src="docs/posicao-baixo.png" alt="Painel com letra embaixo, acima da barra de tarefas"><br><div align="center"><b>Embaixo</b>, acima da barra de tarefas</div></td>
  </tr>
  <tr>
    <td width="50%"><img src="docs/posicao-lateral.png" alt="Lateral direita com música, mixer de volume e calendário"><br><div align="center"><b>Na lateral</b>, à esquerda ou à direita</div></td>
    <td width="50%">
      <b>Como trocar</b><br><br>
      • Em cima ou embaixo, use os ícones depois das baterias.<br><br>
      • Em qualquer posição, abra <b>Configurações → Posição</b> ou clique com o botão direito no ícone da MUSB, perto do relógio.<br><br>
      • Para trocar com um clique também na lateral, ligue a <b>Troca rápida</b> nessa mesma tela.
    </td>
  </tr>
</table>

## Como instalar

1. Baixe o `.exe` na [página da última versão](https://github.com/faelrecords/MUSB/releases/latest) e abra.
2. Se o Windows mostrar "O Windows protegeu o computador", clique em **Mais informações** e em **Executar assim mesmo**. O aviso aparece porque o programa não tem assinatura digital.
3. Na primeira vez, escolha onde a barra fica e se ela abre com o Windows, e clique em **Começar**.

Para mudar depois, clique na engrenagem da barra. Com o botão direito no ícone da MUSB, perto do relógio, você também troca a posição, oculta a barra ou sai.

Funciona no Windows 10 (1809 ou mais recente) e no Windows 11, 64 bits.

Para atualizar, feche a MUSB pelo ícone perto do relógio e abra o arquivo novo. Suas configurações continuam.

## Crie o seu tema

A MUSB vem clara e escura, com verde, e acompanha o Windows. Para usar outras cores:

1. Em **Configurações → Aparência**, clique em **Abrir editor**. Ele abre no navegador.
2. Comece do claro ou do escuro, ajuste as cores olhando a prévia e clique em **Baixar tema**.
3. De volta à MUSB, clique em **Importar** e escolha o arquivo.

<div align="center">
<img src="docs/editor.png" width="560" alt="Editor de temas da MUSB, com as cores à esquerda e a prévia da barra à direita">
</div>

O formato do arquivo está explicado em [design.md](design.md).

## Privacidade

- As configurações ficam só no seu computador, em `%APPDATA%\MUSB\state.json`, com uma cópia de segurança automática.
- As letras vêm do [LRCLIB](https://lrclib.net). Somente com o painel visível, em cima ou embaixo, a MUSB envia a esse site o título, o artista, o álbum e a duração da música. As letras ficam só na memória.
- A cor da capa e as cenas são feitas no próprio computador. Para não repetir cenas, a MUSB guarda códigos numéricos das últimas 400 músicas, sem o nome delas.

## Perguntas comuns

<details>
<summary><b>Funciona com YouTube, Deezer ou outros players?</b></summary>
<br>

Não. A MUSB controla só o Spotify, pelo controle de mídia do próprio Windows, e ignora navegadores e outros players. O mixer mostra o volume de qualquer aplicativo com som.
</details>

<details>
<summary><b>Por que uma música aparece sem letra?</b></summary>
<br>

Nem toda música tem letra no LRCLIB. Algumas têm só o texto, sem o tempo de cada linha. Quando não há letra, o painel mostra uma cena lo-fi.
</details>

<details>
<summary><b>Meu fone ou mouse não mostra a bateria. Por quê?</b></summary>
<br>

Só aparecem os aparelhos Bluetooth que informam a bateria ao Windows. A cor é verde acima de 50%, amarela de 16% a 50% e vermelha até 15%.
</details>

<details>
<summary><b>Como organizo a lateral?</b></summary>
<br>

Em **Configurações → Conteúdo**, você muda a ordem dos cards e escolhe quais aparecem. Na própria lateral, a seta de cada card recolhe ou abre.
</details>

<details>
<summary><b>Como escondo a barra e trago de volta?</b></summary>
<br>

Use o botão **Ocultar**, ao lado da engrenagem. Para trazer de volta, clique no ícone da MUSB perto do relógio ou use o atalho, que você grava em **Configurações → Geral**.
</details>

## Para desenvolver

Feita com Electron, React e TypeScript, com um auxiliar em C# para falar com o Windows. É preciso ter Windows 10 1809+ x64, Node.js 22.4+ e PowerShell 5.1+.

```powershell
npm install
npm run dev              # abre em modo de desenvolvimento
npm test                 # testes automatizados
npm run typecheck        # confere os tipos
npm run build:portable   # gera o portátil na pasta release
```

Os testes cobrem cópia de segurança, preferências, primeira abertura, configurações, atalho, temas e o editor, letras, cenas, cor da capa, mixer, baterias e troca de posição e de monitor. O encaixe na borda da tela, com diferentes escalas e monitores, precisa ser conferido no Windows.

## Licença

Você pode baixar, usar, modificar e compartilhar a MUSB, desde que mantenha o crédito a [faelrecords](https://github.com/faelrecords). Não é permitido vendê-la. As condições completas estão em [LICENSE](LICENSE) (MIT com Commons Clause).

<div align="center">
<br>
Projeto independente, sem ligação com o Spotify. Feito por <a href="https://github.com/faelrecords">faelrecords</a>.
</div>
