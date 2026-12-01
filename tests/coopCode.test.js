import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { copyToClipboard } from '../src/utils/clipboard.js'
import { COOP_CODE_ALPHABET, formatCoopCode, formatCoopCodeInput, isCompleteCoopCode, normalizeCoopCode } from '../src/utils/coopCode.js'

describe('chave da sala', () => {
  test('o alfabeto não tem I, O, 0 nem 1 e tem 32 símbolos', () => {
    assert.equal(COOP_CODE_ALPHABET.length, 32)
    assert.ok(!/[IO01]/.test(COOP_CODE_ALPHABET))
  })

  test('normalizar: maiúsculas, sem espaço nem hífen', () => {
    assert.equal(normalizeCoopCode(' k7q-m4p '), 'K7QM4P')
    assert.equal(normalizeCoopCode('K7Q M4P\n'), 'K7QM4P')
    assert.equal(normalizeCoopCode(null), '')
    assert.equal(normalizeCoopCode(undefined), '')
  })

  test('mostrar em dois grupos de 3', () => {
    assert.equal(formatCoopCode('K7QM4P'), 'K7Q M4P')
    assert.equal(formatCoopCode('k7q m4p'), 'K7Q M4P')
    assert.equal(formatCoopCode('K7'), 'K7')
    assert.equal(formatCoopCode('K7QM'), 'K7Q M')
  })

  test('campo de texto: cola com espaço, hífen ou minúsculas e corta em 6', () => {
    assert.equal(formatCoopCodeInput('k7q-m4p'), 'K7Q M4P')
    assert.equal(formatCoopCodeInput('K7QM4PXYZ'), 'K7Q M4P')
    assert.equal(formatCoopCodeInput(''), '')
    assert.equal(formatCoopCodeInput('k7'), 'K7')
  })

  test('chave completa: 6 caracteres do alfabeto', () => {
    assert.ok(isCompleteCoopCode('K7QM4P'))
    assert.ok(isCompleteCoopCode('k7q m4p'))
    assert.ok(!isCompleteCoopCode('K7QM4'), 'curta')
    assert.ok(!isCompleteCoopCode('K7QM4PP'), 'longa')
    assert.ok(!isCompleteCoopCode('K7QM4I'), 'I não existe')
    assert.ok(!isCompleteCoopCode('K7QM40'), '0 não existe')
    assert.ok(!isCompleteCoopCode(''))
  })
})

// Um document de mentira: guarda o campo escondido e o que o execCommand copiou
function fakeDocument({ commandWorks = true } = {}) {
  const doc = {
    copied: null,
    appended: [],
    focused: null,
    activeElement: { focus() { doc.focused = 'botão' } },
    body: { appendChild(node) { doc.appended.push(node) } },
    createElement() {
      const node = {
        value: '',
        style: {},
        removed: false,
        attributes: {},
        setAttribute(name, value) { node.attributes[name] = value },
        focus() { doc.focused = 'campo' },
        select() { doc.selected = node.value },
        setSelectionRange() {},
        remove() { node.removed = true },
      }
      return node
    },
    execCommand(command) {
      if (command !== 'copy' || !commandWorks) return false
      doc.copied = doc.selected
      return true
    },
  }
  return doc
}

describe('copiar a chave', () => {
  test('em página segura (HTTPS ou localhost) usa a API moderna', async () => {
    const copied = []
    const nav = { clipboard: { writeText: async (text) => copied.push(text) } }

    assert.equal(await copyToClipboard('K7QM4P', { nav, doc: fakeDocument(), win: { isSecureContext: true } }), 'copied')
    assert.deepEqual(copied, ['K7QM4P'])
  })

  test('em http://<IP da rede> (sem navigator.clipboard) copia pelo comando antigo, e o foco volta ao botão', async () => {
    const doc = fakeDocument()

    assert.equal(await copyToClipboard('K7QM4P', { nav: {}, doc, win: { isSecureContext: false } }), 'copied')
    assert.equal(doc.copied, 'K7QM4P')
    assert.equal(doc.appended.length, 1)
    assert.equal(doc.appended[0].removed, true, 'o campo escondido sai da página')
    assert.equal(doc.appended[0].attributes['aria-hidden'], 'true')
    assert.equal(doc.focused, 'botão')
  })

  test('fora de página segura, nem tenta a API moderna (mesmo que exista)', async () => {
    const doc = fakeDocument()
    let modernCalled = false
    const nav = { clipboard: { writeText: async () => { modernCalled = true } } }

    assert.equal(await copyToClipboard('K7QM4P', { nav, doc, win: { isSecureContext: false } }), 'copied')
    assert.equal(modernCalled, false)
  })

  test('permissão negada na API moderna: tenta o comando antigo', async () => {
    const doc = fakeDocument()
    const nav = { clipboard: { writeText: async () => { throw new Error('NotAllowedError') } } }

    assert.equal(await copyToClipboard('K7QM4P', { nav, doc, win: { isSecureContext: true } }), 'copied')
    assert.equal(doc.copied, 'K7QM4P')
  })

  test('sem API moderna e sem o comando antigo: cópia manual', async () => {
    assert.equal(await copyToClipboard('K7QM4P', { nav: {}, doc: fakeDocument({ commandWorks: false }), win: { isSecureContext: false } }), 'manual')
    assert.equal(await copyToClipboard('K7QM4P', { nav: undefined, doc: undefined, win: undefined }), 'manual')
  })
})
