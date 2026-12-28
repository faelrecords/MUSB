# MUSB 0.15.0 — Most Useful Sidebar

Barra portátil para Windows 10/11: lateral de 320 DIP, painel com letra no topo (170 DIP) ou barra embaixo (56 DIP). Reúne Spotify, vídeos do YouTube salvos, playlists, atalhos, Mercadinho e calendário mensal. Somente o Spotify é capturado pelo controle de mídia do Windows; os vídeos e playlists pertencem à MUSB.

## Uso

- A engrenagem no rodapé abre as configurações de barra, organização, temas e inicialização. Escape fecha e devolve o foco. O botão vermelho oculta para a bandeja; use “Sair” na bandeja ou nas configurações para encerrar.
- Clique com o botão direito no ícone da bandeja para trocar de modo (painel no topo, barra embaixo, lateral esquerda ou direita) e de monitor. As configurações oferecem as mesmas opções.
- No topo, o painel mostra disco, controles, letra da música e baterias. Atalhos, playlists, Mercadinho e calendário ficam nos outros modos.
- As letras vêm do [LRCLIB](https://lrclib.net). Somente com o painel do topo visível, a MUSB envia a esse site o título, o artista, o álbum e a duração da música. As letras ficam só na memória e nem toda música tem uma.
- Embaixo, a barra funciona como segunda barra de tarefas com Spotify, atalhos, playlists, Mercadinho e data clicável para abrir o calendário. Os painéis abrem em janelas pop-up; vídeos salvos abrem em um player móvel sempre no topo.
- A mídia tem somente duas abas: Spotify e Vídeos MUSB. Chrome, navegadores e demais sessões externas são ignorados.
- Vídeos: volume próprio e silêncio não alteram Spotify/Windows. O seletor mostra as velocidades disponíveis e a velocidade confirmada. Preferências são lembradas; conteúdo sem a velocidade escolhida usa 1×.
- Playlists: abas, busca por título, thumbnail e progresso. O menu ⋯ permite editar, mover entre playlists, reordenar, abrir externamente, recomeçar ou remover. A última remoção de vídeo pode ser desfeita enquanto a MUSB estiver aberta.
- A retomada é salva ao pausar, buscar e periodicamente durante a reprodução. Os botões ±10 segundos continuam disponíveis. Abrir configurações ou filtrar a biblioteca não recria o player.
- Atalhos: grade de quatro colunas, busca e grupos personalizados. O tipo Workspace reúne vários atalhos existentes em uma ação e aparece em destaque antes da grade. O lápis preserva as opções de perfil Chrome, monitor, reutilização de janela e conjuntos de pastas.
- Mercadinho: limite padrão de R$ 100, renovação manual, saldo negativo e lançamentos editáveis de produto, valor, quantidade, data e horário. As renovações mantêm o histórico.
- O calendário destaca os dias com compras; clicar no dia mostra produtos, horário, quantidade e valor e permite abrir o lançamento para edição.
- Periféricos Bluetooth que informam bateria ao Windows aparecem de forma discreta com ícone, percentual e cor por nível: verde acima de 50%, amarelo de 16% a 50% e vermelho até 15%.
- Temas: quatro predefinições integradas, biblioteca da pasta `Temas` e importação de `.musb-theme.json`. O arquivo `theme-editor.html` oferece prévia ao vivo inclusive de bordas, barra de rolagem e notificações; consulte `design.md` para o formato.

## Dados e atualização

Após gerar o portátil com `npm run build:portable`, feche a versão anterior pela bandeja antes de executar `release/MUSB-Portable-0.15.0-x64.exe`. A atualização é manual.

Configurações, atalhos e playlists permanecem em `%APPDATA%\MUSB\state.json`. O Mercadinho usa o banco SQLite `%APPDATA%\MUSB\mercadinho.sqlite3`. Na primeira abertura, a migração cria um arquivo separado `state.pre-v3-<data>.json` com o conteúdo original completo, incluindo notas e registros removidos da interface. Depois migra para o formato 3 e mantém o backup rotativo. Não apague o arquivo de migração se quiser recuperar esses registros. Se nenhum arquivo local for válido, o aplicativo preserva os originais e informa o erro.

A extensão Chrome existente continua compatível: mesmas rotas autenticadas, playlists e ponto de retomada. Recarregue-a uma vez em `chrome://extensions` para receber o novo ícone.

## Desenvolvimento e validação

Windows 10 1809+ x64, Node.js 22.4+ e PowerShell 5.1+.

```powershell
npm install
npm run dev
npm test
npm run typecheck
npm run build:portable
```

Testes automatizados cobrem migração/backup, preferências, validação dos comandos do player, retomada, filtros, edição/movimentação/desfazer, foco do modal e preservação do iframe. A validação de reprodução real no YouTube e AppBar com diferentes DPIs/monitores exige Windows e conteúdo disponível para incorporação. Restrições impostas pelo YouTube não são contornadas.

O player usa a [API oficial do YouTube](https://developers.google.com/youtube/iframe_api_reference) em frame isolado. Volume, silêncio e velocidades usam os controles oficiais; mudanças de velocidade são confirmadas pelo player.
