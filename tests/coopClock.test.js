import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { CLOCK_FALLBACK_AFTER_MS, SIMULATION_CLOCK_INTERVAL_MS } from '../src/data/coop.js'
import { attachClockWorker, shouldTickSimulate, startSimulationClock } from '../src/utils/coopClock.js'

// O relógio da simulação no Web Worker (etapa 5): com a aba escondida, o rAF para e o host continua pelo relógio.

function fakeTimers() {
  const timers = { next: 1, active: new Map() }
  return {
    timers,
    setInterval(callback, ms) {
      const id = timers.next++
      timers.active.set(id, { callback, ms })
      return id
    },
    clearInterval(id) {
      timers.active.delete(id)
    },
    fire() {
      for (const { callback } of [...timers.active.values()]) callback()
    },
  }
}

describe('o Worker do relógio', () => {
  test('start liga um tick no intervalo pedido; stop desliga', () => {
    const timers = fakeTimers()
    const sent = []
    const scope = { postMessage: (message) => sent.push(message) }
    attachClockWorker(scope, timers)

    scope.onmessage({ data: { type: 'start', intervalMs: 16 } })
    assert.equal(timers.timers.active.size, 1)
    assert.equal([...timers.timers.active.values()][0].ms, 16)
    timers.fire()
    timers.fire()
    assert.deepEqual(sent, [{ type: 'tick' }, { type: 'tick' }])

    scope.onmessage({ data: { type: 'stop' } })
    assert.equal(timers.timers.active.size, 0)
  })

  test('um segundo start troca o intervalo (não deixa dois relógios ligados)', () => {
    const timers = fakeTimers()
    const scope = { postMessage: () => {} }
    attachClockWorker(scope, timers)

    scope.onmessage({ data: { type: 'start', intervalMs: 16 } })
    scope.onmessage({ data: { type: 'start', intervalMs: 33 } })

    assert.equal(timers.timers.active.size, 1)
    assert.equal([...timers.timers.active.values()][0].ms, 33)
  })

  test('mensagem desconhecida ou vazia não faz nada', () => {
    const timers = fakeTimers()
    const scope = { postMessage: () => {} }
    attachClockWorker(scope, timers)

    scope.onmessage({ data: null })
    scope.onmessage({ data: { type: 'outra' } })
    scope.onmessage({ data: { type: 'stop' } })
    assert.equal(timers.timers.active.size, 0)
  })
})

describe('o relógio do lado da página', () => {
  test('com Worker: manda start com o intervalo e chama onTick a cada tick; stop encerra o Worker', () => {
    const posted = []
    let terminated = false
    const worker = { postMessage: (message) => posted.push(message), terminate: () => { terminated = true } }
    let ticks = 0

    const clock = startSimulationClock({ intervalMs: SIMULATION_CLOCK_INTERVAL_MS, onTick: () => { ticks += 1 }, createWorker: () => worker })
    assert.equal(clock.kind, 'worker')
    assert.deepEqual(posted, [{ type: 'start', intervalMs: SIMULATION_CLOCK_INTERVAL_MS }])

    worker.onmessage({ data: { type: 'tick' } })
    worker.onmessage({ data: { type: 'outra' } })
    assert.equal(ticks, 1)

    clock.stop()
    assert.deepEqual(posted.at(-1), { type: 'stop' })
    assert.equal(terminated, true)
  })

  test('sem Worker (o navegador não tem, ou falhou ao criar): cai para um setInterval comum', () => {
    const timers = fakeTimers()
    let ticks = 0

    const clock = startSimulationClock({ intervalMs: 16, onTick: () => { ticks += 1 }, createWorker: () => { throw new Error('sem Worker') }, timers })
    assert.equal(clock.kind, 'interval')
    timers.fire()
    assert.equal(ticks, 1)
    clock.stop()
    assert.equal(timers.timers.active.size, 0)

    assert.equal(startSimulationClock({ intervalMs: 16, onTick: () => {}, timers }).kind, 'interval')
  })

  test('o tick só simula quando o rAF parou de simular', () => {
    assert.equal(shouldTickSimulate(1000, null), true, 'ainda não simulou nada')
    assert.equal(shouldTickSimulate(1016, 1000), false, 'o rAF simulou há 16 ms: a aba está visível')
    assert.equal(shouldTickSimulate(1000 + CLOCK_FALLBACK_AFTER_MS, 1000), true, 'o rAF parou: o relógio assume')
  })

  test('com a aba escondida o relógio mantém ~30 passos por segundo (ticks de 16 ms, passo a cada 25 ms ou mais)', () => {
    let lastStepAt = null
    let steps = 0
    for (let now = 0; now <= 10000; now += SIMULATION_CLOCK_INTERVAL_MS) {
      if (shouldTickSimulate(now, lastStepAt)) {
        lastStepAt = now
        steps += 1
      }
    }
    const perSecond = steps / 10

    assert.ok(perSecond >= 29 && perSecond <= 32, `${perSecond} passos por segundo`)
  })
})
