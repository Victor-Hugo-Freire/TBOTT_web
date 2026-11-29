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

describe('copiar a chave', () => {
  test('copia quando o navegador libera a área de transferência', async () => {
    const copied = []
    const nav = { clipboard: { writeText: async (text) => copied.push(text) } }

    assert.equal(await copyToClipboard('K7QM4P', nav), 'copied')
    assert.deepEqual(copied, ['K7QM4P'])
  })

  test('sem a área de transferência (http://<IP da rede>) pede para copiar à mão', async () => {
    assert.equal(await copyToClipboard('K7QM4P', {}), 'manual')
    assert.equal(await copyToClipboard('K7QM4P', undefined), 'manual')
  })

  test('permissão negada pelo navegador também vira cópia manual', async () => {
    const nav = { clipboard: { writeText: async () => { throw new Error('NotAllowedError') } } }

    assert.equal(await copyToClipboard('K7QM4P', nav), 'manual')
  })
})
