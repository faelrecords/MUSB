# Temas da Sidehum

A Sidehum vem com dois visuais, **Claro** e **Escuro**, e aceita temas em arquivo.

O jeito mais simples de criar um é o editor, que abre no navegador por **Configurações → Aparência → Abrir editor**. Ele é o arquivo `theme-editor.html` e funciona sem internet. Comece do Claro ou do Escuro, ajuste as cores e clique em **Baixar tema**.

Para usar o arquivo na Sidehum, em **Configurações → Aparência**:

- **Importar** abre um arquivo e já aplica o tema; ou
- **Abrir pasta** mostra a pasta `Temas`. Coloque os arquivos nela e clique em **Recarregar**, e eles entram na lista.

## Formato

Os temas usam JSON, com a extensão `.sidehum-theme.json`. Este é o visual Escuro da Sidehum:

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
    "overlay": "#000000",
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
| `accent` | Tocar, ligado e selecionado |
| `accentBright` | O destaque com o mouse em cima |
| `danger` | Mudo, sair e excluir |
| `border` | Linhas e trilho das barras de progresso e volume |
| `scrollbar` | Barra de rolagem |
| `notification`, `notificationText` | Avisos rápidos |
| `popup` | Janelas sobre a barra |
| `hover` | Botões com o mouse em cima |
| `overlay` | Escurecimento atrás das janelas sobre a barra |
| `accentText` | Texto e ícones sobre o destaque |

Os campos de `border` em diante são opcionais. O que faltar usa uma cor padrão, pensada para temas escuros, então em um tema claro preencha todos. O editor já faz isso. Os campos `input`, `placeholder` e `mediaBackground` também são aceitos, mas nenhuma parte da tela os usa.

A sombra e as cores das baterias se ajustam sozinhas, conforme o fundo seja claro ou escuro.

## Onde ficam

O editor guarda os seus temas só no navegador. A Sidehum mantém uma lista própria, com os temas importados e os da pasta `Temas`. Nada disso é enviado pela internet.
