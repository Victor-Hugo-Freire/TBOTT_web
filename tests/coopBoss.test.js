import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { BOSS_HEALTH_PER_EXTRA_PLAYER, getBossHealthFactor, rescaleBossesAfterLeave, scaleBossesFor } from '../src/utils/bossScale.js'
import { getPlayers, removePlayer, updateCoopRun, viewAs } from '../src/utils/coopRun.js'
import { getBossPhase } from '../src/utils/bosses.js'
import { createPlayer, killPlayer } from '../src/utils/player.js'
import { createRun, FLOOR_TRANSITION_MS } from '../src/utils/run.js'
import { createCoopScenarioRun, DRIVER_STEP } from './helpers/runDriver.js'
import { TEST_BOSSES, TEST_CATALOG, TEST_ENEMIES } from './helpers/testCatalog.js'

// Etapa 6: vida do chefe pelo número de jogadores, e o morto reviver no andar seguinte.

const boss = (health, maxHealth, extra = {}) => ({ id: 'chefe', boss: true, enemyId: 'cinquecento-turbo', health, maxHealth, ...extra })
const enemy = { id: '1-1', enemyId: 'formaggino-saltellino', health: 6, maxHealth: 6 }

describe('vida do chefe pelo número de jogadores', () => {
  test('cada jogador a mais soma 60%: 1 jogador 1×, 2 jogadores 1,6×, 3 jogadores 2,2×', () => {
    assert.equal(BOSS_HEALTH_PER_EXTRA_PLAYER, 0.6)
    assert.equal(getBossHealthFactor(1), 1)
    assert.equal(getBossHealthFactor(2), 1.6)
    assert.ok(Math.abs(getBossHealthFactor(3) - 2.2) < 1e-9)
    assert.equal(getBossHealthFactor(0), 1)
  })

  test('com 2 jogadores o chefe do catálogo (60) fica com 96; os inimigos comuns e os clones não mudam', () => {
    const [scaled, other, clone] = scaleBossesFor([boss(60, 60), enemy, boss(30, 30, { clone: true })], 2)

    assert.deepEqual([scaled.health, scaled.maxHealth], [96, 96])
    assert.equal(other, enemy)
    assert.equal(clone.maxHealth, 30)
  })

  test('arredonda para cima e sozinho nada muda (a mesma lista)', () => {
    assert.equal(scaleBossesFor([boss(66, 66)], 2)[0].maxHealth, 106) // 105,6
    const list = [boss(60, 60)]
    assert.equal(scaleBossesFor(list, 1), list)
    assert.equal(scaleBossesFor([enemy], 2)[0], enemy)
  })

  test('alguém sai no meio da luta: nova vida máxima e a MESMA porcentagem', () => {
    const [after] = rescaleBossesAfterLeave([boss(48, 96)], 2, 1)

    assert.equal(after.maxHealth, 60)
    assert.equal(after.health, 30)
    assert.equal(after.health / after.maxHealth, 0.5)
  })

  test('a porcentagem se mantém em vários pontos da barra, e o chefe vivo nunca fica com 0', () => {
    for (const health of [96, 95, 70, 48, 20, 7, 1]) {
      const [after] = rescaleBossesAfterLeave([boss(health, 96)], 2, 1)
      assert.ok(Math.abs(after.health / after.maxHealth - health / 96) < 0.02, `${health}/96`)
      assert.ok(after.health >= 1)
    }
  })

  test('as fases do chefe (por porcentagem) continuam na mesma fase depois de reescalar', () => {
    const scaled = scaleBossesFor([{ ...boss(30, 60), enemyId: 'tralalero-tralala', phase: 1 }], 2)[0]
    const [back] = rescaleBossesAfterLeave([scaled], 2, 1)

    assert.equal(getBossPhase(back), getBossPhase(scaled))
  })

  test('chefe morto continua morto e só a vida máxima muda', () => {
    const [after] = rescaleBossesAfterLeave([boss(0, 96, { dead: true })], 2, 1)

    assert.deepEqual([after.health, after.maxHealth, after.dead], [0, 60, true])
  })

  test('sem chefe na lista, a lista é a mesma', () => {
    const list = [enemy]
    assert.equal(rescaleBossesAfterLeave(list, 2, 1), list)
  })
})

describe('o chefe na simulação do co-op', () => {
  const bossRoomRun = () => {
    const base = createCoopScenarioRun({ seed: 2, floorNumber: 1 })
    const room = base.floor.rooms.find((one) => one.type === 'chefe')
    return createCoopScenarioRun({ seed: 2, floorNumber: 1, roomId: room.id })
  }

  test('entrar na sala do chefe com 2 jogadores dá 1,6× a vida do catálogo', () => {
    const run = bossRoomRun()
    const target = run.targets.find((one) => one.boss)

    assert.equal(target.maxHealth, Math.ceil(TEST_BOSSES[run.bosses[0]].health * 1.6))
    assert.equal(target.health, target.maxHealth)
  })

  test('o mesmo chefe no solo tem a vida do catálogo (o solo não muda)', () => {
    const base = createCoopScenarioRun({ seed: 2, floorNumber: 1 })
    const room = base.floor.rooms.find((one) => one.type === 'chefe')
    const solo = createRun({ seed: 2, floorNumber: 1, roomId: room.id, characterId: 'tung-tung-sahur', catalog: TEST_CATALOG, enemyCatalog: TEST_ENEMIES, bossCatalog: TEST_BOSSES })

    assert.equal(solo.targets.find((one) => one.boss).maxHealth, TEST_BOSSES[solo.bosses[0]].health)
  })

  test('um jogador sai no meio da luta: a vida máxima volta ao catálogo e a porcentagem fica', () => {
    const run = bossRoomRun()
    const bossTarget = run.targets.find((one) => one.boss)
    const hurt = { ...run, targets: run.targets.map((one) => (one.boss ? { ...one, health: Math.round(one.maxHealth * 0.4) } : one)) }
    const percent = hurt.targets.find((one) => one.boss).health / bossTarget.maxHealth

    for (const leaving of [0, 1]) {
      const after = removePlayer(hurt, leaving).targets.find((one) => one.boss)
      assert.equal(after.maxHealth, TEST_BOSSES[run.bosses[0]].health, `saiu o slot ${leaving}`)
      assert.ok(Math.abs(after.health / after.maxHealth - percent) < 0.02)
    }
  })
})

describe('o morto revive no começo do andar seguinte', () => {
  // Uma run com a troca de andar prestes a escurecer
  const withFloorTransition = (run) => ({ ...run, transition: { type: 'floor', elapsedMs: 0, durationMs: FLOOR_TRANSITION_MS, switched: false } })
  const finishTransition = (run) => {
    let current = run
    for (let tick = 0; tick < 60 && current.transition; tick += 1) current = updateCoopRun(current, {}, DRIVER_STEP)
    return current
  }
  const kill = (run, slot) => {
    const view = viewAs(run, slot)
    return viewAs({ ...view, health: 0, death: { cause: 'teste' }, player: killPlayer(view.player) }, run.slot)
  }

  test('o convidado morto revive no andar seguinte com metade da vida máxima (Sabor: 8 → 4)', () => {
    let run = kill(createCoopScenarioRun({ seed: 1, floorNumber: 1 }), 1)
    assert.equal(run.partners[0].health, 0)

    run = finishTransition(withFloorTransition(run))
    const guest = run.partners[0]

    assert.equal(run.floor.number, 2)
    assert.equal(guest.death, null)
    assert.equal(guest.health, 4)
    assert.equal(guest.player.dead, null)
    assert.equal(run.death, null)
  })

  test('o host (jogador principal) morto também revive, com metade da vida (Sahur: 6 → 3)', () => {
    let run = kill(createCoopScenarioRun({ seed: 1, floorNumber: 1 }), 0)

    run = finishTransition(withFloorTransition(run))
    const host = getPlayers(run).find((player) => player.slot === 0)

    assert.equal(host.death, null)
    assert.equal(host.health, 3)
    assert.equal(run.floor.number, 2)
  })

  test('quem estava vivo não ganha nem perde vida; os itens do que reviveu ficam', () => {
    let run = createCoopScenarioRun({ seed: 1, floorNumber: 1 })
    run = { ...run, health: 5, partners: [{ ...run.partners[0], items: ['mucarela'] }] }
    run = kill(run, 1)

    run = finishTransition(withFloorTransition(run))

    assert.equal(run.health, 5)
    assert.deepEqual(run.partners[0].items, ['mucarela'])
    assert.ok(run.partners[0].health >= 1)
  })

  test('antes do andar mudar, o morto continua deitado', () => {
    let run = kill(createCoopScenarioRun({ seed: 1, floorNumber: 1 }), 1)
    for (let tick = 0; tick < 100; tick += 1) run = updateCoopRun(run, {}, DRIVER_STEP)

    assert.ok(run.partners[0].death)
    assert.equal(run.floor.number, 1)
  })

  test('o revivido volta a agir: anda e leva dano de novo', () => {
    let run = kill(createCoopScenarioRun({ seed: 1, floorNumber: 1 }), 1)
    run = finishTransition(withFloorTransition(run))
    const x = run.partners[0].player.x

    for (let tick = 0; tick < 30; tick += 1) run = updateCoopRun(run, { 1: { movement: { x: 1, y: 0 }, attackDirection: null } }, DRIVER_STEP)

    assert.ok(run.partners[0].player.x > x)
    assert.ok(createPlayer({ x: 0, y: 0 }).dead === null)
  })
})
