import { activeLanguage, dateLocale, languageOfWindows, texts } from './i18n'

/** Every text with its path. The ones made by functions get sample values. */
function flat(value: unknown, path = ''): [string, string][] {
  if (typeof value === 'string') return [[path, value]]
  if (typeof value === 'function') return [[path, value('Xyz', 42)]]
  return Object.entries(value as object).flatMap(([key, item]) => flat(item, path ? `${path}.${key}` : key))
}

describe('textos', () => {
  it('nenhum texto em inglês ficou igual ao português', () => {
    const portuguese = new Map(flat(texts.pt))
    expect(flat(texts.en).filter(([path, text]) => text === portuguese.get(path)).map(([path]) => path)).toEqual(['position.monitor'])
  })

  it('os textos em inglês não têm letras do português, e os valores entram nos dois idiomas', () => {
    const portuguese = new Map(flat(texts.pt))
    for (const [path, text] of flat(texts.en)) {
      expect(text, path).not.toMatch(/[À-ÿ]/)
      for (const sample of ['Xyz', '42']) expect(text.includes(sample), path).toBe(portuguese.get(path)!.includes(sample))
    }
  })

  it('nenhum texto termina na palavra import, que o electron-vite confunde com código e quebra o build', () => {
    for (const [path, text] of [...flat(texts.pt), ...flat(texts.en)]) expect(text, path).not.toMatch(/(^|\s)import$/)
  })
})

describe('idioma', () => {
  it.each([['pt-BR', 'pt'], ['pt-PT', 'pt'], ['pt', 'pt'], ['en-US', 'en'], ['es-419', 'en'], ['de', 'en'], [undefined, 'en']] as const)('com o Windows em %s, Sistema é %s', (windows, language) => {
    expect(activeLanguage('system', languageOfWindows(windows))).toBe(language)
  })

  it('a escolha da pessoa vale mais que o Windows', () => {
    expect(activeLanguage('en', 'pt')).toBe('en')
    expect(activeLanguage('pt', 'en')).toBe('pt')
  })

  it('escreve a hora e a data como no país da pessoa', () => {
    const day = new Date(2026, 11, 29, 14, 46)
    const written = (...args: Parameters<typeof dateLocale>) => `${day.toLocaleTimeString(dateLocale(...args), { timeStyle: 'short' })} | ${day.toLocaleDateString(dateLocale(...args), { weekday: 'short', day: 'numeric', month: 'short' })}`.replace(/\s/g, ' ')
    expect(written('en', 'en-US')).toBe('2:46 PM | Tue, Dec 29')
    expect(written('en', 'pt-BR')).toMatch(/^14:46 \| Tue,? 29 Dec$/)
    expect(written('en', '')).toMatch(/^14:46/)
    expect(written('pt', 'en-US')).toBe('14:46 | ter., 29 de dez.')
  })
})
