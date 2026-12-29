import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { vi } from 'vitest'
import { texts } from './i18n'
import { themeDefinitionSchema } from './schemas'
import { builtInPalettes } from './themes'

const page = readFileSync(join(process.cwd(), 'theme-editor.html'), 'utf8')
const button = (label: string) => [...document.querySelectorAll('button')].find(item => item.textContent === label)!

describe('editor de temas', () => {
  let file: Blob | null
  /** Theme that Sidehum reads from the downloaded file. */
  const download = async () => {
    button('Baixar tema').click()
    const reader = new FileReader()
    const read = new Promise(resolve => { reader.onload = resolve })
    reader.readAsText(file!)
    await read
    return themeDefinitionSchema.parse(JSON.parse(reader.result as string))
  }
  const open = async (data: unknown) => {
    const input = document.querySelector<HTMLInputElement>('#import')!
    Object.defineProperty(input, 'files', { configurable: true, value: [{ text: async () => JSON.stringify(data) }] })
    input.dispatchEvent(new Event('change'))
    await vi.waitFor(() => expect(document.querySelector('#status')!.textContent).not.toBe(''))
  }

  beforeEach(() => {
    file = null
    localStorage.clear()
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined)
    URL.createObjectURL = blob => { file = blob as Blob; return 'blob:tema' }
    URL.revokeObjectURL = () => undefined
    localStorage.setItem('sidehum-theme-language', 'pt')
    start()
  })
  const start = () => {
    document.body.innerHTML = page.slice(page.indexOf('<main'), page.indexOf('<script>'))
    new Function(page.slice(page.indexOf('<script>') + 8, page.lastIndexOf('</script>')))()
  }
  afterEach(() => { vi.restoreAllMocks() })

  it.each([['Claro', 'light'], ['Escuro', 'dark']] as const)('começa do %s com as mesmas cores da Sidehum', async (label, palette) => {
    button(label).click()
    const { mediaBackground: _, ...colors } = builtInPalettes[palette]
    expect((await download()).colors).toMatchObject(colors)
    expect(button(label).getAttribute('aria-pressed')).toBe('true')
  })

  it('leva a cor escolhida para a prévia e para o arquivo', async () => {
    const input = document.querySelector<HTMLInputElement>('[data-key=accent]')!
    input.value = '#ff00aa'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    expect(document.querySelector<HTMLElement>('.stage')!.style.getPropertyValue('--accent')).toBe('#ff00aa')
    expect((await download()).colors.accent).toBe('#ff00aa')
  })

  it('completa um arquivo antigo com as mesmas cores que a Sidehum usaria', async () => {
    const { background, backgroundSoft, card, control, text, muted, accent, accentBright, danger } = builtInPalettes.dark
    const old = { schema: 'sidehum-theme/v1', name: 'Antigo', colors: { background, backgroundSoft, card, control, text, muted, accent, accentBright, danger } }
    await open(old)
    expect(await download()).toEqual(themeDefinitionSchema.parse(old))
  })

  it('recusa o que não é tema, sem mexer nas cores', async () => {
    button('Claro').click()
    for (const data of [{ nome: 'x' }, { schema: 'sidehum-theme/v1', name: 'x', colors: { background: 'red' } }]) {
      document.querySelector('#status')!.textContent = ''
      await open(data)
      expect(document.querySelector('#status')).toHaveTextContent('Este arquivo não é um tema da Sidehum.')
    }
    expect((await download()).colors.background).toBe(builtInPalettes.light.background)
  })

  it('guarda, abre e exclui um tema neste navegador, e pergunta antes de perder mudanças', () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false)
    button('Escuro').click()
    button('Guardar este').click()
    expect(JSON.parse(localStorage.getItem('sidehum-theme-library')!)).toHaveLength(1)
    const input = document.querySelector<HTMLInputElement>('[data-key=card]')!
    input.value = '#123456'
    input.dispatchEvent(new Event('input', { bubbles: true }))
    button('Claro').click()
    expect(ask).toHaveBeenCalledTimes(1)
    expect(input.value).toBe('#123456')
    ask.mockReturnValue(true)
    button('Meu tema').click()
    expect(input.value).toBe(builtInPalettes.dark.card)
    button('Excluir').click()
    expect(JSON.parse(localStorage.getItem('sidehum-theme-library')!)).toEqual([])
  })

  it('mostra e abre os temas guardados com o nome anterior do app', () => {
    const { mediaBackground: _, ...colors } = { ...builtInPalettes.dark, accent: '#7aa2ff' }
    localStorage.setItem('musb-theme-library', JSON.stringify([{ schema: 'musb-theme/v1', name: 'Noite azul', colors }]))
    button('Claro').click()
    button('Noite azul').click()
    expect(document.querySelector<HTMLInputElement>('[data-key=accent]')!.value).toBe('#7aa2ff')
    button('Excluir').click()
    expect(button('Noite azul')).toBeUndefined()
  })

  it('segue o idioma do navegador, até a pessoa escolher um, e lembra a escolha', () => {
    localStorage.clear()
    start()
    expect(document.documentElement.lang).toBe('en')
    expect(document.title).toBe('Sidehum theme editor')
    button('Português').click()
    expect(document.title).toBe('Editor de temas da Sidehum')
    start()
    expect(document.documentElement.lang).toBe('pt-BR')
  })

  it('trocar o idioma só muda as palavras: cores, nome dado pela pessoa e tema aberto ficam', () => {
    const accent = document.querySelector<HTMLInputElement>('[data-key=accent]')!, name = document.querySelector<HTMLInputElement>('#name')!
    accent.value = '#ff00aa'
    accent.dispatchEvent(new Event('input', { bubbles: true }))
    button('English').click()
    expect(accent).toBeInTheDocument()
    expect(accent.value).toBe('#ff00aa')
    expect(name.value).toBe('My theme')
    name.value = 'Noite azul'
    button('Save this one').click()
    expect(document.querySelector('#status')).toHaveTextContent('“Noite azul” saved.')
    button('Português').click()
    expect(name.value).toBe('Noite azul')
    expect(button('Noite azul').getAttribute('aria-pressed')).toBe('true')
    expect(document.querySelector<HTMLElement>('#remove')!.hidden).toBe(false)
  })

  it.each([['Português', 'pt'], ['English', 'en']] as const)('em %s, tudo tem texto, e os nomes são os mesmos da Sidehum', (label, language) => {
    button(label).click()
    for (const item of document.querySelectorAll('[data-t]')) expect(item.textContent, item.outerHTML).toMatch(/^(?!undefined).{2,}/)
    for (const item of document.querySelectorAll('[data-t-label]')) expect(item.getAttribute('aria-label')).toMatch(/^(?!undefined).{2,}/)
    expect(document.querySelector('#library')).toHaveAttribute('data-empty', language === 'en' ? 'No saved themes.' : 'Nenhum tema guardado.')
    if (language === 'en') expect(document.querySelector('main')!.textContent!.replace(/Português|Maré de Vidro/g, '')).not.toMatch(/[À-ÿ]/)
    const { bar, common, look, mixer, settings } = texts[language]
    expect([...document.querySelectorAll('[data-t=how] strong')].map(item => item.textContent)).toEqual([`${common.settings} → ${settings.sections.look}`, look.import])
    for (const text of [bar.cards.media, bar.cards.audio, mixer.muted, look.light, look.dark]) expect(document.querySelector('main')).toHaveTextContent(text)
  })
})
