import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { armRoomDice, getDiceBonuses, getDiceRoll } from '../src/utils/itensFliperama.js'
import { createPlayer } from '../src/utils/player.js'
import { createRun, getCurrentRoom, getRunStats, updateRun } from '../src/utils/run.js'
import { ROOM_PLAYER_BOUNDS } from '../src/utils/roomMovement.js'
import { createTrainingTarget } from '../src/utils/targets.js'
import { TEST_CATALOG, TEST_ENEMIES } from './helpers/testCatalog.js'

// O Dado (Fliperama): ao entrar numa sala com inimigos rola 1 a 6 (pela seed); 3 e 6 dão +1 de dano, 4 e 6 dão golpe +0,3, 5 e 6 dão
// passo ×1,25. Vale até sair da sala. Os números vêm do catálogo de teste (tests/helpers/testCatalog.js).

const STEP = 1 / 20
const IDLE = { movement: { x: 0, y: 0 }, attackDirection: null }

function runWith(items, fields = {}) {
  return createRun({ seed: 1, characterId: 'tung-tung-sahur', catalog: TEST_CATALOG, items, ...fields })
}

// A run com um alvo vivo (a sala "tem inimigos"), já com o Dado rolado
function armed(items = ['dado'], fields = {}) {
  const run = runWith(items, fields)
  return armRoomDice({ ...run, targets: [createTrainingTarget({ x: 800, y: 500 })] })
}

// Uma run com o dado já rolado em `roll` (sem sortear), para ver os bônus de cada face
function rolled(roll, items = ['dado']) {
  const run = runWith(items)
  return { ...run, effects: { ...run.effects, diceRoll: roll } }
}

describe('Dado: a rolagem', () => {
  test('numa sala com inimigo vivo rola de 1 a 6 e mostra o aviso; o mesmo andar e sala dão o mesmo número', () => {
    const run = armed()
    assert.ok(run.effects.diceRoll >= 1 && run.effects.diceRoll <= 6)
    assert.match(run.notice.text, new RegExp(`^Dado ${run.effects.diceRoll}:`))
    assert.equal(armed().effects.diceRoll, run.effects.diceRoll, 'sem re-rolar')
  })

  test('as 6 faces aparecem em salas diferentes da seed', () => {
    const faces = new Set()
    for (let seed = 1; seed <= 40; seed++) faces.add(armed(['dado'], { seed }).effects.diceRoll)
    assert.deepEqual([...faces].sort(), [1, 2, 3, 4, 5, 6])
  })

  test('sem inimigo vivo não rola e zera o bônus da sala anterior', () => {
    const run = runWith(['dado'])
    const before = { ...run, effects: { ...run.effects, diceRoll: 5 }, targets: [] }
    assert.equal(armRoomDice(before).effects.diceRoll, 0)
    const dead = { ...run, targets: [{ ...createTrainingTarget({ x: 800, y: 500 }), dead: true, health: 0 }] }
    assert.equal(armRoomDice(dead), dead, 'sem bônus e sem aviso')
  })

  test('sem o item nada muda (nem o estado da run)', () => {
    const run = { ...runWith([]), targets: [createTrainingTarget({ x: 800, y: 500 })] }
    assert.equal(armRoomDice(run), run)
    assert.equal(run.effects.diceRoll, undefined)
  })
})

describe('Dado: os bônus de cada face', () => {
  const base = getRunStats(runWith([]))
  const stats = (roll) => getRunStats(rolled(roll))

  test('1 e 2 não dão nada', () => {
    for (const roll of [1, 2]) {
      assert.deepEqual(getDiceBonuses(rolled(roll)), [], `face ${roll}`)
      assert.equal(stats(roll).damage, base.damage)
    }
  })

  test('3 dá +1 de dano; 4 dá golpe mais rápido; 5 dá passo ×1,25', () => {
    assert.equal(stats(3).damage, base.damage + 1)
    assert.equal(stats(3).attackSpeed, base.attackSpeed)
    assert.equal(stats(4).attackSpeed, base.attackSpeed + 0.3)
    assert.equal(stats(4).damage, base.damage)
    assert.equal(stats(5).moveSpeed, base.moveSpeed * 1.25)
    assert.equal(stats(5).damage, base.damage)
  })

  test('6 dá os três', () => {
    assert.equal(stats(6).damage, base.damage + 1)
    assert.equal(stats(6).attackSpeed, base.attackSpeed + 0.3)
    assert.equal(stats(6).moveSpeed, base.moveSpeed * 1.25)
  })

  test('o bônus só vale com o item', () => {
    const run = rolled(6, [])
    assert.deepEqual(getDiceBonuses(run), [])
  })
})

describe('Dado: integração com updateRun', () => {
  test('o bônus vale enquanto fica na sala, mesmo depois de limpar, e o aviso some sozinho', () => {
    let run = armed(['dado'], { seed: 5 })
    const roll = run.effects.diceRoll
    run = updateRun({ ...run, targets: [] }, IDLE, STEP) // a sala ficou sem inimigos
    assert.equal(run.effects.diceRoll, roll, 'o bônus continua até sair da sala')
    for (let i = 0; i < 100; i++) run = updateRun(run, IDLE, STEP)
    assert.equal(run.notice, null, 'o aviso desapareceu')
  })

  test('cruzando uma porta: a sala com inimigos rola e traz o aviso; voltar para a sala vazia zera o bônus', () => {
    const { minX, maxX } = ROOM_PLAYER_BOUNDS
    const cross = (run, edge, movement) => {
      run = updateRun({ ...run, player: createPlayer(edge) }, { movement, attackDirection: null }, STEP)
      assert.ok(run.transition, 'a porta abriu a transição')
      while (run.transition) run = updateRun(run, IDLE, STEP)
      return run
    }
    const start = createRun({ seed: 1, floorNumber: 2, characterId: 'tung-tung-sahur', catalog: TEST_CATALOG, enemyCatalog: TEST_ENEMIES, items: ['dado'] })
    const inside = cross(start, { x: minX, y: 536 }, { x: -1, y: 0 }) // pela porta da esquerda, para a sala com inimigos
    assert.ok(inside.targets.some((target) => !target.dead), 'a sala tem inimigos')
    assert.ok(inside.effects.diceRoll >= 1 && inside.effects.diceRoll <= 6, 'o dado rolou')
    assert.match(inside.notice.text, /^Dado \d:/)
    getCurrentRoom(inside).cleared = true // a porta só abre com a sala limpa
    const back = cross({ ...inside, targets: [] }, { x: maxX, y: 536 }, { x: 1, y: 0 }) // volta para a sala de onde veio (vazia)
    assert.equal(back.effects.diceRoll, 0, 'sala sem inimigos: o bônus acabou')
  })
})

describe('Dado: o número no HUD', () => {
  test('sem o item não mostra nada; com o item mostra 0 antes de rolar e a face depois', () => {
    assert.equal(getDiceRoll(runWith([])), null)
    assert.equal(getDiceRoll(runWith(['dado'])), 0)
    const run = armed()
    assert.equal(getDiceRoll(run), run.effects.diceRoll)
  })
})
