import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { FIRST_STATE_TIMEOUT_MS, HOST_SILENCE_TAKEOVER_MS } from '../src/data/coop.js'
import { getPlayers, removePlayer, takeOverRun, updateCoopRun, viewAs } from '../src/utils/coopRun.js'
import { buildStateMessage, createHostSilenceWatch } from '../src/utils/coopSession.js'
import { createRunDecoder, encodeRunParts, hydrateRun } from '../src/utils/coopSnapshot.js'
import { getCurrentRoom } from '../src/utils/run.js'
import { createCoopScenarioRun, DRIVER_STEP, runCoopScenario, runScenario, stepCoopScenario } from './helpers/runDriver.js'

// Saída e troca de host (etapa 5): quem fica continua a MESMA run sozinho.

const options = { seed: 5 }
const fresh = () => createCoopScenarioRun({ seed: 5, floorNumber: 1 })
const MOVE_RIGHT = { movement: { x: 1, y: 0 }, attackDirection: null }

// O meio de uma partida: os dois jogaram um tempo, há salas visitadas e alguém levou dano
function midGame(ticks = 900) {
  return runCoopScenario(fresh(), 0, ticks, options)
}

describe('um jogador sai da run (removePlayer)', () => {
  test('o convidado sai: o host continua como jogador principal, sozinho, e os itens do convidado somem', () => {
    let run = midGame()
    run = { ...run, partners: [{ ...run.partners[0], items: ['mucarela'] }] }
    const before = run

    const after = removePlayer(run, 1)

    assert.equal(after.slot, 0)
    assert.deepEqual(after.partners, [])
    assert.deepEqual(after.pendingHits, [])
    assert.equal(after.health, before.health)
    assert.deepEqual(after.items, before.items)
    assert.equal(JSON.stringify(after).includes('"slot":1'), false, 'nada do convidado sobra na run')
  })

  test('o host sai: o convidado vira o jogador principal, com a vida, os itens e a posição dele', () => {
    const run = midGame()
    const guest = run.partners[0]

    const after = removePlayer(run, 0)

    assert.equal(after.slot, 1)
    assert.equal(after.characterId, guest.characterId)
    assert.equal(after.health, guest.health)
    assert.deepEqual(after.items, guest.items)
    assert.deepEqual([after.player.x, after.player.y], [guest.player.x, guest.player.y])
    assert.deepEqual(after.partners, [])
  })

  test('o que é do grupo fica: andar, salas visitadas e limpas, grãos, garfos, inimigos', () => {
    const run = midGame()
    const after = removePlayer(run, 0)

    assert.equal(after.floor, run.floor)
    assert.equal(after.grains, run.grains)
    assert.equal(after.forks, run.forks)
    assert.equal(after.roomId, run.roomId)
    assert.equal(after.targets, run.targets)
    assert.ok(after.floor.rooms.some((room) => room.visited))
  })

  test('sem parceiros, a run segue o caminho do solo (updateRun) e continua jogável', () => {
    let run = removePlayer(midGame(), 0)
    const x = run.player.x
    for (let tick = 0; tick < 20; tick += 1) run = updateCoopRun(run, { 1: MOVE_RIGHT }, DRIVER_STEP)

    assert.ok(run.player.x > x || run.transition, 'o jogador que ficou anda')
    assert.deepEqual(run.partners, [])
  })

  test('slot que não existe, ou tirar o último jogador, é erro', () => {
    const run = fresh()

    assert.throws(() => removePlayer(run, 7), /slot 7/)
    assert.throws(() => removePlayer(removePlayer(run, 1), 0), /sem jogadores/)
  })

  test('no meio de uma troca de sala, a transição passa a lembrar só de quem ficou', () => {
    let run = fresh()
    for (let tick = 0; tick < 5000 && run.transition?.type !== 'room'; tick += 1) run = stepCoopScenario(run, tick, options)
    assert.equal(run.transition?.type, 'room', 'o cenário chegou a uma troca de sala')

    const after = removePlayer(run, 0)

    assert.equal(after.transition.fromPlayer, after.player)
    assert.deepEqual(after.transition.fromPlayers, { [after.slot]: after.player })
  })
})

describe('o convidado assume a partida (takeOverRun)', () => {
  test('a run do último quadro vira a do convidado, sem o host, vista por ele', () => {
    const hostRun = midGame()
    const lastFrame = hydrateRun(encodeRunParts(hostRun))

    const mine = takeOverRun(lastFrame, 1, 0)

    assert.equal(mine.slot, 1)
    assert.equal(mine.characterId, 'tung-tung-sabor')
    assert.deepEqual(mine.partners, [])
    assert.equal(mine.health, hostRun.partners[0].health)
    assert.equal(mine.roomId, hostRun.roomId)
    assert.equal(mine.floor.number, hostRun.floor.number)
    assert.deepEqual(mine.floor.rooms.map((room) => room.visited), hostRun.floor.rooms.map((room) => room.visited))
  })

  test('copia a run: simular depois de assumir não muda o quadro guardado para o desenho', () => {
    const lastFrame = hydrateRun(encodeRunParts(midGame()))
    const frozenText = JSON.stringify(lastFrame)

    // O robô atravessa portas e luta: a simulação marca salas visitadas e limpas NO LUGAR (run.floor.rooms)
    const mine = runScenario(takeOverRun(lastFrame, 1, 0), 900, 2000, options)

    assert.ok(mine.floor.rooms.filter((room) => room.visited).length > lastFrame.floor.rooms.filter((room) => room.visited).length || mine.floor.number > lastFrame.floor.number, 'a simulação mudou o andar')
    assert.equal(JSON.stringify(lastFrame), frozenText)
  })

  test('depois de assumir, a run continua até o fim do andar com o robô (sem travar)', () => {
    let mine = takeOverRun(hydrateRun(encodeRunParts(midGame(300))), 1, 0)
    const floorBefore = mine.floor.number

    mine = runScenario(mine, 300, 6000, options)

    assert.ok(mine.floor.number > floorBefore || mine.finished, `andar ${floorBefore} -> ${mine.floor.number}`)
  })

  test('o quadro que o convidado decodificou da rede serve para assumir (igual ao do host naquele quadro)', () => {
    let run = fresh()
    const decoder = createRunDecoder()
    let texts = null
    let received = null
    for (let tick = 0; tick < 600; tick += 1) {
      run = stepCoopScenario(run, tick, options)
      const { message, texts: next } = buildStateMessage({ run, tick, elapsedMs: tick * 33, previousTexts: texts, ack: 0, keyframe: tick % 30 === 0 })
      texts = next
      received = decoder.decode(message)
    }

    const mine = takeOverRun(received, 1, 0)
    const expected = removePlayer(viewAs(JSON.parse(JSON.stringify(run)), 1), 0)

    assert.deepEqual(JSON.parse(JSON.stringify(mine)), JSON.parse(JSON.stringify(expected)))
  })

  test('o convidado morto que assume: a run acaba em derrota (sozinho e morto)', () => {
    let run = midGame(200)
    const guest = run.partners[0]
    run = { ...run, partners: [{ ...guest, health: 0, death: { cause: 'teste' }, player: { ...guest.player, dead: { elapsed: 0 } } }] }

    let mine = takeOverRun(hydrateRun(encodeRunParts(run)), 1, 0)
    for (let tick = 0; tick < 300 && !mine.finished; tick += 1) mine = updateCoopRun(mine, {}, DRIVER_STEP)

    assert.equal(mine.finished, true)
    assert.ok(mine.death)
  })

  test('assumir no meio de uma luta: os inimigos continuam vivos e a sala continua não limpa', () => {
    let run = fresh()
    for (let tick = 0; tick < 5000; tick += 1) {
      run = stepCoopScenario(run, tick, options)
      if (run.targets.filter((target) => target.enemyId && !target.dead).length >= 2 && !run.transition) break
    }
    const alive = run.targets.filter((target) => target.enemyId && !target.dead).length
    assert.ok(alive >= 2, 'o cenário chegou a uma luta')

    const mine = takeOverRun(hydrateRun(encodeRunParts(run)), 1, 0)

    assert.equal(mine.targets.filter((target) => target.enemyId && !target.dead).length, alive)
    assert.equal(getCurrentRoom(mine).cleared, false)
    assert.equal(getPlayers(mine).length, 1)
  })
})

describe('o convidado percebe que o host sumiu (createHostSilenceWatch)', () => {
  test('sem quadro por mais de 5 s depois do último: sumiu', () => {
    const watch = createHostSilenceWatch({ startedAt: 0 })
    watch.noteState(1000)

    assert.equal(HOST_SILENCE_TAKEOVER_MS, 5000)
    assert.equal(watch.isSilent(1000 + HOST_SILENCE_TAKEOVER_MS), false, 'no limite ainda não')
    assert.equal(watch.isSilent(1000 + HOST_SILENCE_TAKEOVER_MS + 1), true)
    watch.noteState(7000)
    assert.equal(watch.isSilent(8000), false, 'um quadro novo zera a contagem')
    assert.equal(watch.lastStateAt(), 7000)
  })

  test('antes do primeiro quadro, espera mais (o host ainda carrega o catálogo)', () => {
    const watch = createHostSilenceWatch({ startedAt: 100 })

    assert.equal(watch.isSilent(100 + HOST_SILENCE_TAKEOVER_MS + 1), false)
    assert.equal(watch.isSilent(100 + FIRST_STATE_TIMEOUT_MS + 1), true)
  })

  test('depois do fim da partida (game:end) o host não manda mais quadros, e isso não é ele ter sumido', () => {
    const watch = createHostSilenceWatch({ startedAt: 0 })
    watch.noteState(1000)
    watch.noteEnd()

    assert.equal(watch.isSilent(1000 + HOST_SILENCE_TAKEOVER_MS + 1), false, 'a vigia para quando a partida acaba')
    assert.equal(watch.isSilent(1000 + FIRST_STATE_TIMEOUT_MS + 1), false, 'e nem com muito tempo depois')
  })

  test('com a rede ruim de mentira (5% de perda, 75 ms), o silêncio nunca dispara à toa', () => {
    const watch = createHostSilenceWatch({ startedAt: 0 })
    let now = 0
    let random = 7
    for (let frame = 0; frame < 3000; frame += 1) {
      now += 33
      random = (random * 1103515245 + 12345) % 2147483648
      if (random / 2147483648 >= 0.05) watch.noteState(now + 75)
      assert.equal(watch.isSilent(now), false, `quadro ${frame}`)
    }
  })
})
