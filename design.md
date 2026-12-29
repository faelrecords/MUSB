# Temas da Sidehum

A Sidehum vem com dois visuais, **Claro** e **Escuro**, em cinco cores: verde, azul, laranja, roxo e rosa. Para usar outras, ela aceita temas em arquivo.

O jeito mais simples de criar um é o editor, que abre no navegador por **Configurações → Aparência → Abrir editor**. Ele é o arquivo `theme-editor.html`, funciona sem internet e tem português e inglês. Comece do Claro ou do Escuro, ajuste as cores e clique em **Baixar tema**.

Para usar o arquivo na Sidehum, clique em **Importar**, na mesma tela. O tema já é aplicado e entra na lista.

## Formato

Os temas usam JSON, com a extensão `.sidehum-theme.json`. Este é o visual Escuro da Sidehum, em verde:

```json
{
  "schema": "sidehum-theme/v1",
  "name": "Meu tema",
  "colors": {
    "background": "#0e1113",
    "backgroundSoft": "#171b1e",
    "card": "#171b1e",
    "control": "#22282c",
    "text": "#eef2f4",
    "muted": "#9ba7ae",
    "accent": "#1ed760",
    "accentBright": "#4be17a",
    "danger": "#ff8a80",
    "border": "#2a3136",
    "scrollbar": "#3a4349",
    "notification": "#22282c",
    "notificationText": "#eef2f4",
    "popup": "#171b1e",
    "hover": "#2c3439",
    "accentText": "#07150c"
  }
}
```

As cores são sempre no formato `#rrggbb`.

| Campo | Onde aparece |
|---|---|
| `background` | Fundo da lateral e das janelas |
| `backgroundSoft` | Painel em cima e embaixo, e rodapé da lateral |
| `card` | Cards da lateral e grupos das configurações |
| `control` | Botões, e fundo da letra quando a música não tem capa |
| `text`, `muted` | Texto principal e texto secundário |
| `accent` | Tocar, ligado e selecionado. Também é cor de texto, então precisa ser fácil de ler sobre `card` e `backgroundSoft` |
| `accentBright` | O destaque com o mouse em cima |
| `danger` | Mudo, sair e excluir |
| `border` | Linhas e trilho das barras de progresso e volume |
| `scrollbar` | Barra de rolagem |
| `notification`, `notificationText` | Avisos rápidos |
| `popup` | A opção escolhida entre duas ou três, como Letra e Cenas |
| `hover` | Botões com o mouse em cima |
| `accentText` | Texto e ícones sobre o destaque |

Os campos de `border` em diante são opcionais. O que faltar usa uma cor padrão, pensada para temas escuros, então em um tema claro preencha todos. O editor já faz isso. Os campos `input`, `placeholder`, `overlay` e `mediaBackground` também são aceitos, mas nenhuma parte da tela os usa.

A sombra e as cores das baterias se ajustam sozinhas, conforme o fundo seja claro ou escuro.

## Onde ficam

O editor guarda os seus temas só no navegador. A Sidehum mantém uma lista própria, com os temas importados. Nada disso é enviado pela internet.
