import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { updateCoopRun, viewAs } from '../src/utils/coopRun.js'
import { capturePartnerSounds, getPartnerSounds } from '../src/utils/coopSounds.js'
import { createCoopScenarioRun, DRIVER_STEP } from './helpers/runDriver.js'

// Sons de passos e golpe do parceiro na tela do host (e do host na tela do convidado).

const WALK = { movement: { x: 1, y: 0 }, attackDirection: null }
const soundsOver = (run, inputs, ticks, slot) => {
  const sounds = []
  for (let tick = 0; tick < ticks; tick += 1) {
    const before = capturePartnerSounds(run, slot)
    run = updateCoopRun(run, inputs, DRIVER_STEP)
    sounds.push(...getPartnerSounds(before, run, slot))
  }
  return sounds
}
const sahurPartner = () => createCoopScenarioRun({ seed: 1, floorNumber: 1, players: [{ slot: 0, characterId: 'tung-tung-sabor' }, { slot: 1, characterId: 'tung-tung-sahur' }] })

describe('sons do parceiro', () => {
  test('o parceiro andando faz passos; parado, silêncio', () => {
    const walking = soundsOver(sahurPartner(), { 1: WALK }, 40, 1)
    const still = soundsOver(sahurPartner(), {}, 40, 1)

    assert.ok(walking.length > 0, 'passos')
    assert.ok(walking.every((name) => typeof name === 'string'))
    assert.deepEqual(still, [])
  })

  test('o parceiro batendo toca o golpe', () => {
    const swing = soundsOver(sahurPartner(), { 1: { movement: { x: 0, y: 0 }, attackDirection: 'right' } }, 40, 1)

    assert.ok(swing.length > 0)
  })

  test('o jogador da visão andando NÃO faz o som do parceiro (cada tela toca os próprios sons pelo caminho normal)', () => {
    assert.deepEqual(soundsOver(sahurPartner(), { 0: WALK }, 40, 1), [])
  })

  test('os efeitos de item do mundo não entram: a visão do parceiro vai sem flashes e eventos de item', () => {
    const run = sahurPartner()
    const polluted = { ...run, flashes: [{ itemId: 'parmesao-curado', variant: 'x', elapsedMs: 0 }], itemAudioEvents: [{ itemId: 'caldo-da-mamae', cue: 'escudo', sequence: 1 }] }
    const captured = capturePartnerSounds(polluted, 1)

    assert.deepEqual(captured.itemFlashes, [])
    assert.deepEqual(captured.itemAudioEvents, [])
  })

  test('na tela do convidado, o outro é o host (o quadro vem na visão do host)', () => {
    const received = sahurPartner()
    assert.ok(capturePartnerSounds(received, 0), 'o jogador principal da run também é capturável')
    assert.equal(capturePartnerSounds(received, 9), null)
    assert.equal(capturePartnerSounds(received, undefined), null)
    assert.ok(viewAs(received, 1))
  })

  test('sem estado anterior (primeiro quadro) ou com o jogador fora da run: nada toca', () => {
    const run = sahurPartner()
    assert.deepEqual(getPartnerSounds(null, run, 1), [])
    assert.deepEqual(getPartnerSounds(capturePartnerSounds(run, 1), run, 7), [])
  })
})
