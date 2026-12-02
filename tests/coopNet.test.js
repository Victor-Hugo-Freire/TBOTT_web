import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { MAX_SNAPSHOTS, RENDER_DELAY_MS } from '../src/data/coop.js'
import { IDLE_INPUT, viewAs } from '../src/utils/coopRun.js'
import { createSnapshotBuffer, getRenderRun, interpolateRuns, pushSnapshot } from '../src/utils/coopInterpolation.js'
import {
  buildInitMessage,
  buildStateMessage,
  createGuestInput,
  createInputSender,
  isHostStall,
  isStateSendDue,
} from '../src/utils/coopSession.js'
import { createRunDecoder } from '../src/utils/coopSnapshot.js'
import { createCoopScenarioRun, runCoopScenario } from './helpers/runDriver.js'

// A rede da partida: interpolação do convidado, teclas do convidado e o estado do host.

const at = (x, y) => ({ x, y })
const input = (x, y, attackDirection = null) => ({ movement: { x, y }, attackDirection })

// Uma run mínima para interpolar: dois jogadores e dois inimigos
function miniRun({ me, other, enemies = [], roomId = 'a', floorNumber = 1, transition = null }) {
  return {
    roomId,
    floor: { number: floorNumber },
    transition,
    player: { ...me, direction: 'down' },
    partners: [{ slot: 1, player: { ...other, direction: 'left' }, health: 8 }],
    targets: enemies.map(([id, x, y, dead = false]) => ({ id, x, y, dead, hp: 5 })),
    health: 6,
  }
}

describe('interpolação do convidado', () => {
  test('entre dois quadros, jogadores e inimigos ficam no meio do caminho; o resto vem do quadro novo', () => {
    const from = miniRun({ me: at(100, 100), other: at(500, 500), enemies: [['e1', 1000, 300]] })
    const to = { ...miniRun({ me: at(200, 100), other: at(500, 600), enemies: [['e1', 1100, 300]] }), health: 4 }
    const mid = interpolateRuns(from, to, 0.5)

    assert.deepEqual([mid.player.x, mid.player.y], [150, 100])
    assert.deepEqual([mid.partners[0].player.x, mid.partners[0].player.y], [500, 550])
    assert.deepEqual([mid.targets[0].x, mid.targets[0].y], [1050, 300])
    assert.equal(mid.health, 4, 'a vida é a do quadro novo')
    assert.equal(mid.player.direction, 'down')
    assert.equal(mid.partners[0].health, 8)
  })

  test('t = 0 e t = 1 dão as pontas', () => {
    const from = miniRun({ me: at(0, 0), other: at(0, 0) })
    const to = miniRun({ me: at(100, 0), other: at(0, 100) })

    assert.equal(interpolateRuns(from, to, 0).player.x, 0)
    assert.equal(interpolateRuns(from, to, 1).player.x, 100)
  })

  test('um salto grande (trocou de lugar) não desliza', () => {
    const from = miniRun({ me: at(100, 100), other: at(0, 0), enemies: [['e1', 0, 0]] })
    const to = miniRun({ me: at(1400, 100), other: at(0, 0), enemies: [['e1', 1500, 0]] })
    const mid = interpolateRuns(from, to, 0.5)

    assert.equal(mid.player.x, 1400)
    assert.equal(mid.targets[0].x, 1500)
  })

  test('sala nova, andar novo ou troca de sala em andamento: vale o quadro novo', () => {
    const base = miniRun({ me: at(100, 100), other: at(0, 0) })

    assert.equal(interpolateRuns(base, miniRun({ me: at(150, 100), other: at(0, 0), roomId: 'b' }), 0.5).player.x, 150)
    assert.equal(interpolateRuns(base, miniRun({ me: at(150, 100), other: at(0, 0), floorNumber: 2 }), 0.5).player.x, 150)
    assert.equal(interpolateRuns(base, miniRun({ me: at(150, 100), other: at(0, 0), transition: { type: 'room' } }), 0.5).player.x, 150)
  })

  test('inimigo novo ou morto não é interpolado', () => {
    const from = miniRun({ me: at(0, 0), other: at(0, 0), enemies: [['velho', 100, 100, true]] })
    const to = miniRun({ me: at(0, 0), other: at(0, 0), enemies: [['velho', 140, 100, true], ['novo', 600, 600]] })
    const mid = interpolateRuns(from, to, 0.5)

    assert.deepEqual(mid.targets.map((target) => target.x), [140, 600])
  })

  test('o quadro novo sem parceiros (solo) também funciona', () => {
    const solo = { roomId: 'a', floor: { number: 1 }, player: at(0, 0), targets: [] }

    assert.equal(interpolateRuns(solo, { ...solo, player: at(10, 0) }, 0.5).player.x, 5)
  })

  test('getRenderRun desenha RENDER_DELAY_MS no passado e interpola entre os dois quadros que cercam esse instante', () => {
    const buffer = createSnapshotBuffer()
    pushSnapshot(buffer, { at: 1000, run: miniRun({ me: at(0, 0), other: at(0, 0) }) })
    pushSnapshot(buffer, { at: 1033, run: miniRun({ me: at(33, 0), other: at(0, 0) }) })
    pushSnapshot(buffer, { at: 1066, run: miniRun({ me: at(66, 0), other: at(0, 0) }) })
    pushSnapshot(buffer, { at: 1099, run: miniRun({ me: at(99, 0), other: at(0, 0) }) })

    const render = getRenderRun(buffer, 1000 + RENDER_DELAY_MS + 16.5) // instante 1016,5: entre o 1º e o 2º
    assert.ok(Math.abs(render.player.x - 16.5) < 1e-9)
    assert.equal(getRenderRun(buffer, 1000 + RENDER_DELAY_MS + 50).player.x, 50)
  })

  test('antes do primeiro quadro, depois do último, com um só ou sem nenhum', () => {
    const buffer = createSnapshotBuffer()
    assert.equal(getRenderRun(buffer, 5000), null)

    pushSnapshot(buffer, { at: 1000, run: miniRun({ me: at(1, 0), other: at(0, 0) }) })
    assert.equal(getRenderRun(buffer, 5000).player.x, 1)

    pushSnapshot(buffer, { at: 1033, run: miniRun({ me: at(2, 0), other: at(0, 0) }) })
    assert.equal(getRenderRun(buffer, 500).player.x, 1, 'antes do primeiro')
    assert.equal(getRenderRun(buffer, 9000).player.x, 2, 'depois do último: sem inventar movimento')
  })

  test('o buffer guarda só os últimos quadros', () => {
    const buffer = createSnapshotBuffer()
    for (let index = 0; index < MAX_SNAPSHOTS + 15; index += 1) pushSnapshot(buffer, { at: index, run: miniRun({ me: at(index, 0), other: at(0, 0) }) })

    assert.equal(buffer.length, MAX_SNAPSHOTS)
    assert.equal(buffer[0].run.player.x, 15)
  })
})

describe('as teclas do convidado', () => {
  test('manda quando muda e reenvia a cada 100 ms mesmo sem mudar; cada envio tem um número', () => {
    const sender = createInputSender()

    const first = sender.next(input(0, 0), 0)
    assert.deepEqual(first, { t: 'game:input', seq: 1, movement: { x: 0, y: 0 }, attackDirection: null })
    assert.equal(sender.next(input(0, 0), 50), null, 'igual e cedo demais')
    assert.equal(sender.next(input(1, 0), 60).seq, 2, 'mudou: manda já')
    assert.equal(sender.next(input(1, 0), 120), null)
    assert.equal(sender.next(input(1, 0), 160).seq, 3, 'passaram 100 ms: reenvia')
    assert.equal(sender.next(input(1, 0, 'up'), 165).attackDirection, 'up', 'o golpe também conta como mudança')
    assert.equal(sender.lastSeq(), 4)
  })

  test('o host usa a última entrada, e sem notícia por 500 ms o convidado fica parado', () => {
    const guest = createGuestInput()

    assert.equal(guest.current(0), IDLE_INPUT)
    guest.receive({ seq: 4, movement: { x: 1, y: 0 }, attackDirection: 'left' }, 1000)
    assert.deepEqual(guest.current(1100), { movement: { x: 1, y: 0 }, attackDirection: 'left' })
    assert.deepEqual(guest.current(1500), { movement: { x: 1, y: 0 }, attackDirection: 'left' }, 'no limite ainda vale')
    assert.equal(guest.current(1501), IDLE_INPUT)
    assert.equal(guest.ack(), 4)
  })

  test('um número atrasado (fora de ordem) não faz o ack voltar', () => {
    const guest = createGuestInput()
    guest.receive({ seq: 9, movement: { x: 0, y: 0 }, attackDirection: null }, 0)
    guest.receive({ seq: 7, movement: { x: 1, y: 0 }, attackDirection: null }, 10)

    assert.equal(guest.ack(), 9)
  })
})

describe('o estado que o host manda e o convidado remonta', () => {
  const options = { seed: 5 }

  test('primeiro quadro leva tudo; os seguintes só o estado; o quadro-chave leva tudo de novo', () => {
    const run = runCoopScenario(createCoopScenarioRun({ seed: 5, floorNumber: 1 }), 0, 50, options)
    const init = buildInitMessage({ run, elapsedMs: 1666.7 })

    assert.equal(init.message.t, 'game:init')
    assert.equal(init.message.elapsedMs, 1667)
    assert.ok(init.message.fixed && init.message.floor && init.message.state)

    const first = buildStateMessage({ run, tick: 1, elapsedMs: 1700, previousTexts: init.texts, ack: 3 })
    assert.equal(first.message.fixed, null)
    assert.equal(first.message.floor, null)
    assert.equal(first.message.ack, 3)

    const keyframe = buildStateMessage({ run, tick: 30, elapsedMs: 2700, previousTexts: first.texts, ack: 3, keyframe: true })
    assert.ok(keyframe.message.fixed && keyframe.message.floor, 'o quadro-chave leva o andar e a parte fixa')
  })

  test('o convidado remonta cada quadro com o decodificador e fica igual ao host, vendo do lado dele', () => {
    let run = createCoopScenarioRun({ seed: 5, floorNumber: 1 })
    const decoder = createRunDecoder()
    const init = buildInitMessage({ run, elapsedMs: 0 })
    decoder.decode(init.message)
    let texts = init.texts

    for (let tick = 0; tick < 300; tick += 1) {
      run = runCoopScenario(run, tick, 1, options)
      const { message, texts: next } = buildStateMessage({ run, tick, elapsedMs: tick * 33, previousTexts: texts, ack: 0 })
      texts = next
      const received = decoder.decode(message)
      if (tick % 25 === 0) {
        assert.equal(viewAs(received, 1).characterId, 'tung-tung-sabor')
        assert.deepEqual(JSON.parse(JSON.stringify(received.partners)), JSON.parse(JSON.stringify(run.partners)))
        assert.equal(received.roomId, run.roomId)
      }
    }
  })

  test('um quadro perdido com o andar novo é recuperado no quadro-chave', () => {
    let run = createCoopScenarioRun({ seed: 5, floorNumber: 1 })
    const decoder = createRunDecoder()
    const init = buildInitMessage({ run, elapsedMs: 0 })
    decoder.decode(init.message)
    let texts = init.texts
    let staleFloorFrames = 0

    for (let tick = 0; tick < 600; tick += 1) {
      run = runCoopScenario(run, tick, 1, options)
      const keyframe = tick % 30 === 0
      const { message, texts: next } = buildStateMessage({ run, tick, elapsedMs: tick * 33, previousTexts: texts, ack: 0, keyframe })
      texts = next
      const lost = message.floor !== null && !keyframe && tick % 2 === 0 // perde os quadros com andar novo (de propósito)
      if (lost) continue
      const received = decoder.decode(message)
      if (received.floor.rooms.filter((room) => room.visited).length !== run.floor.rooms.filter((room) => room.visited).length) staleFloorFrames += 1
    }

    // Nunca fica com o andar velho por mais de 1 s (30 quadros) seguidos
    assert.ok(staleFloorFrames < 60, `${staleFloorFrames} quadros com o andar velho`)
    const last = decoder.decode(buildStateMessage({ run, tick: 600, elapsedMs: 0, previousTexts: texts, ack: 0, keyframe: true }).message)
    assert.equal(last.floor.rooms.filter((room) => room.visited).length, run.floor.rooms.filter((room) => room.visited).length)
  })

  test('um quadro sem a parte fixa e sem nunca ter recebido o primeiro não serve', () => {
    const decoder = createRunDecoder()
    const run = createCoopScenarioRun({ seed: 5, floorNumber: 1 })

    assert.throws(() => decoder.decode({ fixed: null, floor: null, state: buildInitMessage({ run, elapsedMs: 0 }).message.state }), /sem a parte fixa/)
  })
})

describe('ritmo do envio do estado', () => {
  function sendsPerSecond(stepMs) {
    let lastSentAt = -Infinity
    let sent = 0
    for (let now = 0; now < 10000; now += stepMs) {
      if (isStateSendDue(now, lastSentAt)) {
        lastSentAt = now
        sent += 1
      }
    }
    return sent / 10
  }

  test('~30 por segundo simulando no rAF (16,7 ms) e no relógio do Worker com a aba escondida (32 ms)', () => {
    const visible = sendsPerSecond(1000 / 60)
    const hidden = sendsPerSecond(32)

    assert.ok(visible >= 29 && visible <= 31, `aba visível: ${visible}/s`)
    assert.ok(hidden >= 29 && hidden <= 32, `aba escondida: ${hidden}/s`)
  })

  test('nunca passa de ~38 por segundo, mesmo simulando muito rápido', () => {
    assert.ok(sendsPerSecond(4) <= 38, `${sendsPerSecond(4)}/s`)
  })
})

describe('o host travou e voltou', () => {
  test('um passo da simulação de mais de 3 s é uma trava; os normais e o rAF lento não são', () => {
    assert.equal(isHostStall(16), false)
    assert.equal(isHostStall(1000), false, 'a aba em segundo plano pode atrasar um segundo')
    assert.equal(isHostStall(3000), false)
    assert.equal(isHostStall(3001), true)
    assert.equal(isHostStall(7000), true)
  })
})
