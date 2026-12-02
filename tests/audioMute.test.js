import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  MUTED_PREFERENCE_STORAGE_KEY,
  readMutedPreference,
  writeMutedPreference,
} from '../src/audio/mutedPreference.js'
import { installMuteShortcut, MUTE_SHORTCUT_KEY } from '../src/context/muteShortcut.js'

function createStorage(initialValues = {}) {
  const values = new Map(Object.entries(initialValues))
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => { values.set(key, String(value)) },
    values,
  }
}

const blockedStorage = {
  getItem() { throw new Error('armazenamento bloqueado') },
  setItem() { throw new Error('armazenamento bloqueado') },
}

describe('preferência de mudo salva no navegador', () => {
  test('sem nada salvo, o som começa ligado', () => {
    assert.equal(readMutedPreference(createStorage()), false)
  })

  test('grava e lê o mudo numa chave própria, separada das Opções', () => {
    const storage = createStorage()
    assert.equal(writeMutedPreference(true, storage), true)
    assert.equal(storage.values.get(MUTED_PREFERENCE_STORAGE_KEY), 'true')
    assert.notEqual(MUTED_PREFERENCE_STORAGE_KEY, 'tbott.options')
    assert.equal(readMutedPreference(storage), true)

    writeMutedPreference(false, storage)
    assert.equal(readMutedPreference(storage), false)
  })

  test('texto salvo diferente de "true" não liga o mudo', () => {
    assert.equal(readMutedPreference(createStorage({ [MUTED_PREFERENCE_STORAGE_KEY]: '1' })), false)
    assert.equal(readMutedPreference(createStorage({ [MUTED_PREFERENCE_STORAGE_KEY]: 'sim' })), false)
  })

  test('com o armazenamento bloqueado, lê "não mudo" e a gravação devolve false, sem lançar erro', () => {
    assert.equal(readMutedPreference(blockedStorage), false)
    assert.equal(writeMutedPreference(true, blockedStorage), false)
    assert.equal(readMutedPreference(null), false)
    assert.equal(writeMutedPreference(true, null), false)
  })
})

describe('atalho M do mudo', () => {
  function createKeyTarget() {
    const listeners = new Set()
    return {
      addEventListener(type, listener) { if (type === 'keydown') listeners.add(listener) },
      removeEventListener(type, listener) { if (type === 'keydown') listeners.delete(listener) },
      press(event = {}) {
        const keyEvent = {
          key: 'm', repeat: false, altKey: false, ctrlKey: false, metaKey: false, isComposing: false, target: {}, ...event,
        }
        for (const listener of [...listeners]) listener(keyEvent)
      },
      get listenerCount() { return listeners.size },
    }
  }

  function installWithCounter() {
    const target = createKeyTarget()
    let toggleCount = 0
    const cleanup = installMuteShortcut(target, () => { toggleCount += 1 })
    return { target, cleanup, getToggleCount: () => toggleCount }
  }

  test('a tecla é a letra M, minúscula ou maiúscula', () => {
    assert.equal(MUTE_SHORTCUT_KEY, 'm')
    const { target, getToggleCount } = installWithCounter()

    target.press({ key: 'm' })
    target.press({ key: 'M' })

    assert.equal(getToggleCount(), 2)
  })

  test('outras teclas não fazem nada', () => {
    const { target, getToggleCount } = installWithCounter()
    for (const key of ['n', 'Enter', 'Escape', ' ', 'ArrowUp', undefined]) target.press({ key })
    assert.equal(getToggleCount(), 0)
  })

  test('segurar a tecla não fica ligando e desligando', () => {
    const { target, getToggleCount } = installWithCounter()
    target.press({ repeat: true })
    assert.equal(getToggleCount(), 0)
  })

  test('com Ctrl, Alt ou Meta, ou compondo um texto, não vale (são atalhos do navegador e do teclado)', () => {
    const { target, getToggleCount } = installWithCounter()
    target.press({ ctrlKey: true })
    target.press({ altKey: true })
    target.press({ metaKey: true })
    target.press({ isComposing: true })
    assert.equal(getToggleCount(), 0)
  })

  test('digitando num campo de texto (e-mail, senha, lista), o M é só uma letra', () => {
    const { target, getToggleCount } = installWithCounter()
    for (const typingTarget of [{ tagName: 'INPUT' }, { tagName: 'TEXTAREA' }, { tagName: 'SELECT' }, { isContentEditable: true }]) {
      target.press({ target: typingTarget })
    }
    assert.equal(getToggleCount(), 0)

    target.press({ target: { tagName: 'BUTTON' } })
    assert.equal(getToggleCount(), 1, 'num botão o atalho vale')
  })

  test('a limpeza remove o ouvinte', () => {
    const { target, cleanup, getToggleCount } = installWithCounter()
    assert.equal(target.listenerCount, 1)
    cleanup()
    assert.equal(target.listenerCount, 0)
    target.press()
    assert.equal(getToggleCount(), 0)
  })
})
