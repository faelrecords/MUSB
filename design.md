# Temas da MUSB

O arquivo `theme-editor.html` é um editor local e independente. Abra-o em qualquer navegador, ajuste as cores, salve o tema na biblioteca do editor e clique em **Baixar para MUSB**. Coloque o arquivo na pasta `Temas`, ao lado do executável (**Abrir pasta** mostra onde ela fica), e use **Configurações → Tema → Carregar pasta**, ou escolha **Importar tema** para selecionar um arquivo individual.

## Formato

Os temas usam JSON e devem possuir a extensão `.musb-theme.json`:

```json
{
  "schema": "musb-theme/v1",
  "name": "Meu tema",
  "colors": {
    "background": "#090909",
    "backgroundSoft": "#121212",
    "card": "#181818",
    "control": "#242424",
    "text": "#ffffff",
    "muted": "#b3b3b3",
    "accent": "#1ed760",
    "accentBright": "#4be17a",
    "danger": "#f15e6c",
    "border": "#333333",
    "scrollbar": "#1ed760",
    "notification": "#173d25",
    "notificationText": "#ecfff3",
    "popup": "#202020",
    "input": "#121212",
    "hover": "#303030",
    "overlay": "#050505",
    "accentText": "#07150c",
    "placeholder": "#777777"
  }
}
```

Os campos a partir de `border` controlam partes específicas: bordas, rolagem, notificações, fundo dos popups, campos, hover, sobreposição atrás dos popups, texto sobre botões destacados e placeholders. Esses campos são opcionais, e o que faltar usa a cor do tema padrão, **Meia-noite**; ao salvar novamente pelo editor, eles são incluídos automaticamente.

O editor guarda sua biblioteca no `localStorage` do navegador. Nenhum tema ou dado é enviado para a internet. A MUSB também mantém uma biblioteca própria dos temas importados ou encontrados na pasta `Temas`.
