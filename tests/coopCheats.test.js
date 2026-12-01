import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { applyCoopCheat, COOP_CHEATS } from '../src/utils/coopRun.js'
import { getCurrentRoom } from '../src/utils/run.js'
import { createCoopScenarioRun } from './helpers/runDriver.js'
import { TEST_CATALOG } from './helpers/testCatalog.js'

// O F3 do solo (I item, G recompensa, T alvo de treino) no co-op: o item vai para o jogador pedido; o resto é da sala.

const fresh = () => createCoopScenarioRun({ seed: 1, floorNumber: 1 })
const firstItem = Object.keys(TEST_CATALOG)[0]

describe('ferramentas de teste do F3 no co-op', () => {
  test('I dá o próximo item do catálogo ao jogador pedido, e só a ele', () => {
    const run = fresh()

    const toHost = applyCoopCheat(run, 'item', 0)
    assert.deepEqual(toHost.items, [firstItem])
    assert.deepEqual(toHost.partners[0].items, [])

    const toGuest = applyCoopCheat(run, 'item', 1)
    assert.deepEqual(toGuest.items, [])
    assert.deepEqual(toGuest.partners[0].items, [firstItem])
    assert.equal(toGuest.slot, 0, 'a run volta na visão original')
  })

  test('I de novo dá o item seguinte (não repete o que o jogador já tem)', () => {
    const twice = applyCoopCheat(applyCoopCheat(fresh(), 'item', 1), 'item', 1)

    assert.equal(twice.partners[0].items.length, 2)
    assert.equal(new Set(twice.partners[0].items).size, 2)
  })

  test('G dá a recompensa de sala limpa (conta mais uma na sala)', () => {
    const run = fresh()
    const before = getCurrentRoom(run).rewards

    const after = applyCoopCheat(run, 'reward', 1)

    assert.equal(getCurrentRoom(after).rewards, before + 1)
  })

  test('T põe o alvo de treino na sala e T de novo tira; training-off tira', () => {
    const on = applyCoopCheat(fresh(), 'training', 0)
    assert.equal(on.targets.filter((target) => target.training).length, 1)
    assert.equal(applyCoopCheat(on, 'training', 0).targets.filter((target) => target.training).length, 0)
    assert.equal(applyCoopCheat(on, 'training-off', 1).targets.filter((target) => target.training).length, 0)
  })

  test('o alvo de treino não bloqueia nada: a sala continua "sem inimigo"', () => {
    const on = applyCoopCheat(fresh(), 'training', 0)

    assert.equal(on.targets.some((target) => target.enemyId), false)
  })

  test('ferramenta desconhecida ou jogador que não existe: a run não muda', () => {
    const run = fresh()

    assert.equal(applyCoopCheat(run, 'apagar-tudo', 0), run)
    assert.equal(applyCoopCheat(run, 'item', 7), run)
    assert.deepEqual(COOP_CHEATS, ['item', 'reward', 'training', 'training-off'])
  })
})
