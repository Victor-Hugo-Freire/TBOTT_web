import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { dbToGain } from '../src/audio/decibels.js'
import {
  createMusicDucker,
  MUSIC_DUCK_ATTACK_MS,
  MUSIC_DUCK_LEVELS,
  MUSIC_DUCK_MEDIUM_DB,
  MUSIC_DUCK_MEDIUM_HOLD_MS,
  MUSIC_DUCK_RELEASE_MS,
  MUSIC_DUCK_STRONG_DB,
  MUSIC_DUCK_STRONG_HOLD_MS,
} from '../src/audio/musicDucking.js'

// Relógio e temporizador falsos: o teste avança o tempo na mão e dispara só o que venceu
function createFakeClock() {
  let currentMs = 0
  let nextTimerId = 1
  let pendingTimers = []
  return {
    now: () => currentMs,
    setTimer(callback, delayMs) {
      const id = nextTimerId++
      pendingTimers.push({ id, dueMs: currentMs + delayMs, callback })
      return id
    },
    clearTimer(id) {
      pendingTimers = pendingTimers.filter((timer) => timer.id !== id)
    },
    advance(ms) {
      const targetMs = currentMs + ms
      for (;;) {
        const next = pendingTimers.filter((timer) => timer.dueMs <= targetMs).sort((a, b) => a.dueMs - b.dueMs)[0]
        if (!next) break
        currentMs = next.dueMs
        pendingTimers = pendingTimers.filter((timer) => timer !== next)
        next.callback()
      }
      currentMs = targetMs
    },
    get pendingTimerCount() { return pendingTimers.length },
  }
}

function createGainParam() {
  return {
    value: 1,
    events: [],
    cancelScheduledValues(time) { this.events.push({ type: 'cancel', time }) },
    setValueAtTime(value, time) { this.events.push({ type: 'set', value, time }) },
    linearRampToValueAtTime(value, time) {
      this.events.push({ type: 'ramp', value, time })
      this.value = value // simplificação do teste: o ponto de chegada vale logo
    },
    get ramps() { return this.events.filter((event) => event.type === 'ramp') },
  }
}

function createDucker({ gainParam = createGainParam(), currentTimeSeconds = 0 } = {}) {
  const clock = createFakeClock()
  const ducker = createMusicDucker({
    getGainParam: () => gainParam,
    getCurrentTimeSeconds: () => currentTimeSeconds,
    now: clock.now,
    setTimer: clock.setTimer,
    clearTimer: clock.clearTimer,
  })
  return { ducker, gainParam, clock }
}

describe('ducking da música', () => {
  test('os três níveis: leve 3 dB, médio 6 dB e forte 8 dB, com tempos de permanência diferentes', () => {
    assert.deepEqual(
      Object.fromEntries(Object.entries(MUSIC_DUCK_LEVELS).map(([name, level]) => [name, level.depthDb])),
      { light: 3, medium: 6, strong: 8 },
    )
    assert.equal(MUSIC_DUCK_LEVELS.medium.holdMs, MUSIC_DUCK_MEDIUM_HOLD_MS)
    assert.ok(MUSIC_DUCK_LEVELS.light.holdMs < MUSIC_DUCK_LEVELS.strong.holdMs)
    assert.ok(MUSIC_DUCK_LEVELS.strong.holdMs < MUSIC_DUCK_LEVELS.medium.holdMs)
  })

  test('desce em 20 ms até a profundidade do nível, a partir do relógio do contexto de áudio', () => {
    const { ducker, gainParam } = createDucker({ currentTimeSeconds: 2.5 })
    assert.equal(ducker.duck('medium'), true)

    const [ramp] = gainParam.ramps
    assert.ok(Math.abs(ramp.value - dbToGain(-MUSIC_DUCK_MEDIUM_DB)) < 1e-12)
    assert.ok(Math.abs(ramp.time - (2.5 + MUSIC_DUCK_ATTACK_MS / 1000)) < 1e-12)
    assert.equal(ducker.getDepthDb(), MUSIC_DUCK_MEDIUM_DB)
  })

  test('depois do tempo de permanência a música volta ao nível normal, subindo mais devagar do que desceu', () => {
    const { ducker, gainParam, clock } = createDucker()
    ducker.duck('medium')

    clock.advance(MUSIC_DUCK_MEDIUM_HOLD_MS - 1)
    assert.equal(gainParam.ramps.length, 1, 'ainda não deveria ter começado a subir')

    clock.advance(1)
    assert.equal(gainParam.ramps.length, 2)
    const release = gainParam.ramps[1]
    assert.equal(release.value, 1)
    assert.ok(Math.abs(release.time - MUSIC_DUCK_RELEASE_MS / 1000) < 1e-12)
    assert.ok(MUSIC_DUCK_RELEASE_MS > MUSIC_DUCK_ATTACK_MS)
    assert.equal(ducker.getDepthDb(), 0)
    assert.equal(clock.pendingTimerCount, 0, 'não deve sobrar temporizador pendente')
  })

  test('se dois coincidem, vale o mais fundo: um duck mais raso por cima não levanta a música', () => {
    const { ducker, gainParam } = createDucker()
    ducker.duck('strong')
    ducker.duck('light')

    assert.equal(gainParam.ramps.length, 1)
    assert.equal(ducker.getDepthDb(), MUSIC_DUCK_STRONG_DB)
  })

  test('quando o mais fundo acaba, vale o próximo que ainda não acabou, e só depois a música volta', () => {
    const { ducker, gainParam, clock } = createDucker()
    ducker.duck('strong') // 8 dB até 400 ms
    clock.advance(100)
    ducker.duck('medium') // 6 dB até 1300 ms

    clock.advance(MUSIC_DUCK_STRONG_HOLD_MS - 100) // t = 400 ms: o forte acabou
    assert.equal(ducker.getDepthDb(), MUSIC_DUCK_MEDIUM_DB)
    assert.ok(Math.abs(gainParam.value - dbToGain(-MUSIC_DUCK_MEDIUM_DB)) < 1e-12)

    clock.advance(MUSIC_DUCK_MEDIUM_HOLD_MS - MUSIC_DUCK_STRONG_HOLD_MS + 100) // t = 1300 ms: o médio acabou
    assert.equal(ducker.getDepthDb(), 0)
    assert.equal(gainParam.value, 1)
  })

  test('um duck mais fundo chega a descer de novo por cima de um mais raso', () => {
    const { ducker, gainParam, clock } = createDucker()
    ducker.duck('light')
    clock.advance(50)
    ducker.duck('strong')

    assert.equal(ducker.getDepthDb(), MUSIC_DUCK_STRONG_DB)
    assert.ok(Math.abs(gainParam.value - dbToGain(-MUSIC_DUCK_STRONG_DB)) < 1e-12)
  })

  test('nome de nível desconhecido não mexe em nada', () => {
    const { ducker, gainParam } = createDucker()
    assert.equal(ducker.duck('enorme'), false)
    assert.equal(gainParam.events.length, 0)
  })

  test('cancel para o temporizador e esquece os ducks sem mexer no ganho', () => {
    const { ducker, gainParam, clock } = createDucker()
    ducker.duck('medium')
    const eventsBefore = gainParam.events.length
    ducker.cancel()

    assert.equal(clock.pendingTimerCount, 0)
    clock.advance(MUSIC_DUCK_MEDIUM_HOLD_MS * 2)
    assert.equal(gainParam.events.length, eventsBefore)
  })

  test('sem o ganho (áudio destruído), não faz nada e não lança erro', () => {
    const clock = createFakeClock()
    const ducker = createMusicDucker({
      getGainParam: () => null,
      getCurrentTimeSeconds: () => 0,
      now: clock.now,
      setTimer: clock.setTimer,
      clearTimer: clock.clearTimer,
    })
    assert.doesNotThrow(() => ducker.duck('light'))
  })

  test('parâmetro sem rampa (navegador antigo) recebe o valor direto', () => {
    const gainParam = { value: 1 }
    const { ducker } = createDucker({ gainParam })
    ducker.duck('light')
    assert.ok(Math.abs(gainParam.value - dbToGain(-3)) < 1e-12)
  })
})
