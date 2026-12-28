# MUSB 0.16.0 — Most Useful Sidebar

Barra portátil para Windows 10/11, em dois formatos: painel com a letra da música, em cima ou embaixo (170 DIP), ou lateral à esquerda ou à direita (320 DIP). Reúne controle do Spotify, letras, mixer de volume, calendário e bateria dos periféricos.

## Uso

- Clique com o botão direito no ícone da bandeja para trocar de posição e de monitor, abrir as configurações, ocultar ou sair.
- O painel é o mesmo em cima e embaixo: disco, controles, letra, baterias e, no fim, os ícones de posição e de monitor. Embaixo, ele fica acima da barra de tarefas do Windows. Os ícones de monitor só aparecem com duas telas ou mais.
- A lateral mostra a música, o mixer de volume e o calendário do mês. A ordem e os cards recolhidos são ajustados na aba Organização das configurações. O botão vermelho oculta para a bandeja.
- As configurações abrem pela engrenagem da lateral ou pela bandeja. Escape fecha.
- Só o Spotify é controlado, pelo controle de mídia do Windows. Navegadores e outros players são ignorados.
- As letras vêm do [LRCLIB](https://lrclib.net). Somente com o painel visível, em cima ou embaixo, a MUSB envia a esse site o título, o artista, o álbum e a duração da música. As letras ficam só na memória e nem toda música tem uma.
- O fundo da letra usa a cor principal da capa do álbum, escurecida quando preciso para o texto branco continuar legível. Sem capa, fica roxo. A cor é calculada no próprio computador.
- Periféricos Bluetooth que informam bateria ao Windows aparecem com ícone, percentual e cor por nível: verde acima de 50%, amarelo de 16% a 50% e vermelho até 15%.
- Temas: predefinições integradas, biblioteca da pasta `Temas` e importação de `.musb-theme.json`. O arquivo `theme-editor.html` oferece prévia ao vivo; consulte `design.md` para o formato.

## Dados e atualização

Após gerar o portátil com `npm run build:portable`, feche a versão anterior pela bandeja antes de executar `release/MUSB-Portable-0.16.0-x64.exe`. A atualização é manual.

As configurações ficam em `%APPDATA%\MUSB\state.json`, com backup rotativo. Se nenhum arquivo local for válido, o aplicativo preserva os originais e informa o erro.

A versão 0.16.0 removeu atalhos, playlists, vídeos, Mercadinho e a extensão do Chrome. Na primeira abertura, o conteúdo antigo completo é copiado para `%APPDATA%\MUSB\state.antigo-<data>.json`. O banco `mercadinho.sqlite3` e a pasta `chrome-extension`, se existirem ali, não são mais usados nem apagados.

## Desenvolvimento e validação

Windows 10 1809+ x64, Node.js 22.4+ e PowerShell 5.1+.

```powershell
npm install
npm run dev
npm test
npm run typecheck
npm run build:portable
```

Os testes automatizados cobrem migração e backup, preferências, letras, cor da capa, mixer, troca de posição e foco das configurações. O encaixe na borda da tela com diferentes escalas e monitores exige conferência no Windows.

## Licença

Você pode baixar, usar, modificar e compartilhar a MUSB, desde que mantenha o crédito a [faelrecords](https://github.com/faelrecords). Não é permitido vendê-la. As condições completas estão em [LICENSE](LICENSE) (MIT com Commons Clause).
