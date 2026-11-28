import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import {
  chooseVoiceToCut,
  DEFAULT_EFFECT_PRIORITY,
  MAX_GAME_VOICES,
  PROTECTED_VOICE_PRIORITY,
} from '../src/audio/voicePriority.js'

const voice = (priority, order) => ({ priority, order })

describe('prioridade das vozes do barramento do jogo', () => {
  test('o barramento comporta 24 vozes e a prioridade protegida é a de 90 para cima', () => {
    assert.equal(MAX_GAME_VOICES, 24)
    assert.equal(PROTECTED_VOICE_PRIORITY, 90)
    assert.ok(DEFAULT_EFFECT_PRIORITY < PROTECTED_VOICE_PRIORITY)
  })

  test('corta a voz de menor prioridade', () => {
    const voices = [voice(50, 1), voice(20, 2), voice(70, 3)]
    assert.equal(chooseVoiceToCut(voices, 60), voices[1])
  })

  test('entre vozes de mesma prioridade, corta a mais antiga', () => {
    const voices = [voice(30, 7), voice(30, 2), voice(30, 5)]
    assert.equal(chooseVoiceToCut(voices, 30), voices[1])
  })

  test('uma voz nova de prioridade igual à menor existente entra no lugar da mais antiga', () => {
    const voices = [voice(40, 1), voice(40, 2)]
    assert.equal(chooseVoiceToCut(voices, 40), voices[0])
  })

  test('recusa a voz nova quando todas as existentes valem mais que ela', () => {
    const voices = [voice(50, 1), voice(60, 2)]
    assert.equal(chooseVoiceToCut(voices, 20), null)
  })

  test('nunca corta voz protegida, nem para uma voz nova protegida', () => {
    const allProtected = [voice(90, 1), voice(100, 2), voice(95, 3)]
    assert.equal(chooseVoiceToCut(allProtected, 100), null)

    const oneUnprotected = [voice(95, 1), voice(40, 2), voice(100, 3)]
    assert.equal(chooseVoiceToCut(oneUnprotected, 100), oneUnprotected[1])
  })

  test('sem vozes, não há o que cortar', () => {
    assert.equal(chooseVoiceToCut([], 50), null)
  })
})
