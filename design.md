# Temas da MUSB

O arquivo `theme-editor.html` é um editor local e independente. Abra-o em qualquer navegador, ajuste as cores, salve o tema na biblioteca do editor e clique em **Baixar para MUSB**. Coloque o arquivo na pasta `Temas` e use **Configurações → Tema → Carregar pasta**, ou escolha **Importar tema** para selecionar um arquivo individual.

## Formato

Os temas usam JSON e devem possuir a extensão `.musb-theme.json`:

```json
{
  "schema": "musb-theme/v1",
  "name": "Meu tema",
  "colors": {
    "background": "#1a0b0d",
    "backgroundSoft": "#241013",
    "card": "#2a1214",
    "control": "#351719",
    "text": "#fff5ef",
    "muted": "#c9ada5",
    "accent": "#ff8b3d",
    "accentBright": "#ffad69",
    "danger": "#ff776e",
    "border": "#4a2929",
    "scrollbar": "#ff8b3d",
    "notification": "#5b251b",
    "notificationText": "#ffe5d3",
    "popup": "#2a1214",
    "input": "#180b0d",
    "hover": "#422326",
    "overlay": "#0d0405",
    "accentText": "#2a100c",
    "mediaBackground": "#090909",
    "placeholder": "#856e69"
  }
}
```

Os campos finais controlam partes específicas que antes ficavam presas ao tema bordô: bordas, rolagem, notificações, fundo dos popups, campos, hover, sobreposição atrás dos popups, texto sobre botões destacados, fundo do player e placeholders. Todos são opcionais para manter temas antigos compatíveis; ao salvar novamente pelo editor, eles são incluídos automaticamente.

O editor guarda sua biblioteca no `localStorage` do navegador. Nenhum tema ou dado é enviado para a internet. A MUSB também mantém uma biblioteca própria dos temas importados ou encontrados na pasta `Temas`.
