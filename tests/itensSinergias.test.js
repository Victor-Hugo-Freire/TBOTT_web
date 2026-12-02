import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { updateCoopRun, viewAs } from '../src/utils/coopRun.js'
import { generateFloor } from '../src/utils/floorGenerator.js'
import { createRun, getCurrentRoom, getRunStats, updateRun } from '../src/utils/run.js'
import { createCoopScenarioRun, DRIVER_STEP } from './helpers/runDriver.js'
import { TEST_CATALOG, TEST_ENEMIES } from './helpers/testCatalog.js'

// Os itens novos da Loja, da Adega e do Palco somam com todos os que já existem: qualquer par de itens (e todos juntos) roda uma luta
// com golpes, andando e levando dano, sem erro e sem número quebrado (NaN) no estado. Cada personagem (Sahur, Sabor e God).

const STEP = 1 / 20
const ALL = Object.keys(TEST_CATALOG)
const NEW = [
  'seringa-de-trembolona', 'ima-de-geladeira', 'cofrinho', 'esparadrapo', 'garrafa-termica', 'guarda-chuva',
  'saca-rolhas', 'espumante', 'barril', 'gorgonzola', 'ampulheta', 'lanterna',
  'megafone', 'pandeiro', 'sapato-de-sapateado', 'guitarra', 'globo-de-espelho',
  'bastao-cravado', 'olho-do-tralalero', 'agulha-e-linha', 'taco-de-vidro', 'asas-do-bombardiro',
  'vela-preta', 'coroa-de-espinhos', 'meia-fedida', 'gato-preto', 'arpao',
]
const OLD = ALL.filter((id) => !NEW.includes(id))
const ATTACKS = ['up', 'right', 'down', 'left']

// Uma luta numa sala comum com os inimigos de verdade do catálogo de teste
function fightRun(characterId, items) {
  const room = generateFloor(1, 1).rooms.find((one) => one.type === 'comum')
  const run = createRun({ seed: 3, roomId: room.id, characterId, catalog: TEST_CATALOG, enemyCatalog: TEST_ENEMIES, items, grains: 12, health: 6 })
  getCurrentRoom(run).cleared = false
  return run
}

// Joga `frames` quadros: anda em círculos e bate mudando de direção, soltando a seta de vez em quando (Guitarra)
function play(run, frames) {
  for (let frame = 0; frame < frames; frame++) {
    const phase = Math.floor(frame / 8)
    const movement = { x: [1, 0, -1, 0][phase % 4], y: [0, 1, 0, -1][phase % 4] }
    const attackDirection = phase % 5 === 4 ? null : ATTACKS[phase % 4]
    run = updateRun(run, { movement, attackDirection }, STEP)
    if (frame % 40 === 20) run = { ...run, player: { ...run.player, invincibleMs: 0 }, health: Math.max(2, run.health) }
  }
  return run
}

function assertSane(run, label) {
  const numbers = [run.health, run.player.x, run.player.y, run.grains, ...run.targets.flatMap((target) => [target.x, target.y, target.health])]
  for (const value of numbers) assert.ok(Number.isFinite(value), `${label}: número quebrado (${value})`)
  const stats = getRunStats(run)
  for (const [name, value] of Object.entries(stats)) if (typeof value === 'number') assert.ok(Number.isFinite(value), `${label}: ${name}`)
}

describe('todos os itens juntos', () => {
  test('a sala de teste tem inimigos de verdade para os itens agirem', () => {
    assert.ok(fightRun('tung-tung-sahur', []).targets.filter((target) => target.enemyId).length >= 2)
  })

  for (const characterId of ['tung-tung-sahur', 'tung-tung-sabor', 'tung-tung-god']) {
    test(`${characterId} com os ${ALL.length} itens ao mesmo tempo`, () => {
      const run = play(fightRun(characterId, ALL), 400)
      assertSane(run, characterId)
    })
  }
})

describe('cada item novo com cada item que já existia', () => {
  test('nenhum par dá erro (Sahur)', () => {
    for (const novo of NEW) {
      for (const velho of OLD) assertSane(play(fightRun('tung-tung-sahur', [velho, novo]), 70), `${velho} + ${novo}`)
    }
  })

  test('nenhum par de itens novos dá erro (God e Sabor, que têm efeito próprio no golpe)', () => {
    for (const characterId of ['tung-tung-god', 'tung-tung-sabor']) {
      for (let i = 0; i < NEW.length; i++) {
        for (let j = i + 1; j < NEW.length; j++) assertSane(play(fightRun(characterId, [NEW[i], NEW[j]]), 60), `${characterId}: ${NEW[i]} + ${NEW[j]}`)
      }
    }
  })
})

describe('os itens novos valem para quem tem o item, no co-op', () => {
  test('dois jogadores, um com todos os itens novos e o outro com os que já existiam', () => {
    let run = createCoopScenarioRun({ seed: 3, floorNumber: 1, players: [{ slot: 0, characterId: 'tung-tung-sahur' }, { slot: 1, characterId: 'tung-tung-god' }], items: NEW })
    const partner = viewAs(run, 1)
    run = viewAs({ ...partner, items: OLD }, 0)
    for (let frame = 0; frame < 300; frame++) {
      const attack = ATTACKS[Math.floor(frame / 8) % 4]
      run = updateCoopRun(run, { 0: { movement: { x: 1, y: 0 }, attackDirection: attack }, 1: { movement: { x: -1, y: 0 }, attackDirection: attack } }, DRIVER_STEP)
      if (run.finished) break
    }
    for (const view of [viewAs(run, 0), viewAs(run, 1)]) assertSane(view, 'co-op')
  })
})
