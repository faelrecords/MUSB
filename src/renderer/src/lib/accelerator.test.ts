import { readShortcut, shortcutKeys } from './accelerator'

const press = (code: string, key: string, held: string[] = []) => readShortcut({
  code, key, ctrlKey: held.includes('Ctrl'), altKey: held.includes('Alt'), shiftKey: held.includes('Shift'), getModifierState: name => held.includes(name)
})

describe('gravação do atalho', () => {
  it('lê letras, números, teclas de função e setas', () => {
    expect(press('KeyM', 'm', ['Ctrl', 'Alt']).shortcut).toBe('Ctrl+Alt+M')
    expect(press('Digit1', '!', ['Ctrl', 'Shift']).shortcut).toBe('Ctrl+Shift+1')
    expect(press('F8', 'F8', ['Alt', 'Shift']).shortcut).toBe('Alt+Shift+F8')
    expect(press('ArrowUp', 'ArrowUp', ['Ctrl', 'Alt', 'Shift']).shortcut).toBe('Ctrl+Alt+Shift+Up')
  })

  it('segue a letra impressa na tecla, não a posição dela', () => {
    expect(press('KeyQ', 'a', ['Ctrl', 'Shift']).shortcut).toBe('Ctrl+Shift+A')
  })

  it('entende Ctrl+Alt quando o Windows o entrega como AltGr', () => {
    expect(press('KeyQ', '/', ['AltGraph']).shortcut).toBe('Ctrl+Alt+Q')
  })

  it('espera a combinação ficar completa', () => {
    expect(press('ControlLeft', 'Control', ['Ctrl'])).toEqual({ modifiers: ['Ctrl'], key: null, shortcut: null })
    expect(press('KeyM', 'm').shortcut).toBeNull()
    expect(press('BracketLeft', '[', ['Ctrl', 'Alt'])).toEqual({ modifiers: ['Ctrl', 'Alt'], key: null, shortcut: null })
  })

  it('não aceita combinações que os outros programas usam o tempo todo', () => {
    for (const [code, key, held] of [['KeyC', 'c', 'Ctrl'], ['F4', 'F4', 'Alt'], ['KeyA', 'A', 'Shift']] as const) expect(press(code, key, [held])).toMatchObject({ key: expect.any(String), shortcut: null })
  })

  it('mostra atalhos antigos, digitados à mão, com os nomes do teclado', () => {
    expect(shortcutKeys('CommandOrControl + Shift+Space', 'Espaço')).toEqual(['Ctrl', 'Shift', 'Espaço'])
    expect(shortcutKeys('Ctrl+Alt+M', 'Espaço')).toEqual(['Ctrl', 'Alt', 'M'])
  })
})
