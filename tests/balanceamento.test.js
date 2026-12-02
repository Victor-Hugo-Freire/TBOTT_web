import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { BOSS_HEALTH_PER_FLOOR, ENEMY_FLOOR_SCALING, ENEMY_WARNING_ANIMATIONS, MAX_ENEMY_DAMAGE, PEPERONCINO } from '../src/data/enemyBehavior.js'
import { ENEMY_SPRITES } from '../src/data/enemySprites.js'
import { generateFloor } from '../src/utils/floorGenerator.js'
import { createEnemy, createRoomBoss, createRoomEnemies, getBossFloorHealth, scaleEnemyData, updateEnemies } from '../src/utils/enemies.js'
import { ROOM_WALLS } from '../src/utils/roomMovement.js'
import { getTotalDuration } from '../src/utils/spriteAnimation.js'
import { getBaseStats } from '../src/utils/stats.js'
import { measureDps } from './helpers/dpsBench.js'
import { TEST_BOSSES, TEST_CATALOG, TEST_ENEMIES } from './helpers/testCatalog.js'

// Revisão de balanceamento (2026-12-01, docs/revisao-balanceamento.md): as metas viram testes. Os números vêm do catálogo de
// teste (o mesmo do seed da API) e das tabelas de src/data; se alguém mexer num número e sair da meta, o teste avisa.

const TUNG = getBaseStats('tung-tung-sahur')
const BASE_HIT = TUNG.damage // 3
const SWING_SECONDS = 0.63 // golpe de 630 ms com attackSpeed 1
const BASE_DPS = BASE_HIT / SWING_SECONDS
const enemiesOn = (floor) => Object.values(TEST_ENEMIES).filter((enemy) => enemy.minFloor <= floor)
const hitsToKill = (health, hit = BASE_HIT) => Math.ceil(health / hit - 1e-9)

describe('escala por andar dos inimigos comuns (ENEMY_FLOOR_SCALING)', () => {
  test('a tabela cobre os 5 andares e só cresce', () => {
    assert.deepEqual(Object.keys(ENEMY_FLOOR_SCALING).map(Number), [1, 2, 3, 4, 5])
    for (let floor = 2; floor <= 5; floor++) {
      const now = ENEMY_FLOOR_SCALING[floor]
      const before = ENEMY_FLOOR_SCALING[floor - 1]
      assert.ok(now.extraHealth >= before.extraHealth && now.extraDamage >= before.extraDamage && now.warningTempo >= before.warningTempo, `andar ${floor}`)
    }
  })

  test('golpes base (3) para matar: 2 a 3 no andar 1 e 5 a 7 no andar 5', () => {
    for (const enemy of enemiesOn(1)) {
      const hits = hitsToKill(scaleEnemyData(enemy, 1).health)
      assert.ok(hits >= 2 && hits <= 3, `${enemy.id} no andar 1: ${hits} golpes`)
    }
    for (const enemy of enemiesOn(5)) {
      const hits = hitsToKill(scaleEnemyData(enemy, 5).health)
      assert.ok(hits >= 5 && hits <= 7, `${enemy.id} no andar 5: ${hits} golpes`)
    }
  })

  test('dano: igual nos andares 1 a 3; +1 nos andares 4 e 5, sem passar de um coração (MAX_ENEMY_DAMAGE)', () => {
    assert.equal(MAX_ENEMY_DAMAGE, 2)
    for (const enemy of Object.values(TEST_ENEMIES)) {
      for (const floor of [1, 2, 3]) assert.equal(scaleEnemyData(enemy, floor).damage, enemy.damage, `${enemy.id} no andar ${floor}`)
      for (const floor of [4, 5]) assert.equal(scaleEnemyData(enemy, floor).damage, Math.max(enemy.damage, Math.min(MAX_ENEMY_DAMAGE, enemy.damage + 1)), `${enemy.id} no andar ${floor}`)
    }
    assert.equal(scaleEnemyData({ ...TEST_ENEMIES['formaggino-saltellino'], damage: 0 }, 5).damage, 0, 'quem não machuca continua sem machucar')
  })

  test('os inimigos da sala nascem com a escala do andar (e o andar 1 é o catálogo)', () => {
    const floorOf = (number) => generateFloor(3, number)
    for (const number of [1, 5]) {
      const floor = floorOf(number)
      const room = floor.rooms.find((one) => one.type === 'comum' && createRoomEnemies(3, number, one, TEST_ENEMIES).length > 0)
      for (const enemy of createRoomEnemies(3, number, room, TEST_ENEMIES)) {
        const data = TEST_ENEMIES[enemy.enemyId]
        assert.equal(enemy.maxHealth, data.health + ENEMY_FLOOR_SCALING[number].extraHealth)
        assert.equal(enemy.warningTempo, ENEMY_FLOOR_SCALING[number].warningTempo)
      }
    }
  })

  test('o aviso de ataque corre mais rápido nos andares finais, e só o aviso (andar e atacar seguem o ritmo normal)', () => {
    const world = () => ({ player: { x: 200, y: 300 }, solids: ROOM_WALLS, deltaSeconds: 0.05, hits: [], flashes: [], floor: [], shots: [] })
    const cannolo = { ...createEnemy(TEST_ENEMIES['cannolo-carica'], 6, 3), waitMs: 0, warningTempo: 1.2 }
    const preparing = updateEnemies([{ ...cannolo, animation: 'preparando', animationMs: 0 }], world())[0]
    assert.ok(Math.abs(preparing.animationMs - 60) < 1e-9, `preparando: ${preparing.animationMs} ms em 50 ms`)
  })

  test('nenhum aviso fica impossível de desviar: o mais curto, no andar 5, tem pelo menos 350 ms', () => {
    const tempo = Math.max(...Object.values(ENEMY_FLOOR_SCALING).map((floor) => floor.warningTempo))
    for (const [id, sprite] of Object.entries(ENEMY_SPRITES)) {
      for (const [name, animation] of Object.entries(sprite.animations)) {
        if (!ENEMY_WARNING_ANIMATIONS.includes(name)) continue
        const ms = (name === 'aceso' ? PEPERONCINO.fuseMs : getTotalDuration(animation.durations)) / tempo
        assert.ok(ms >= 350, `${id}/${name}: ${Math.round(ms)} ms`)
      }
    }
  })
})

describe('chefes: vida por andar e duração da luta', () => {
  test('a vida cresce BOSS_HEALTH_PER_FLOOR a cada andar depois do primeiro dele (a Nonna vai do 1 ao 4)', () => {
    const nonna = TEST_BOSSES['nonna-lasagnona']
    assert.equal(BOSS_HEALTH_PER_FLOOR, 0.2)
    assert.equal(getBossFloorHealth(nonna, 1), nonna.health)
    assert.equal(getBossFloorHealth(nonna, 4), Math.ceil(nonna.health * 1.6))
    const room = generateFloor(1, 4).rooms.find((one) => one.type === 'chefe')
    assert.equal(createRoomBoss('nonna-lasagnona', TEST_BOSSES, room, 4)[0].maxHealth, Math.ceil(nonna.health * 1.6))
  })

  test('sem itens, batendo sem parar, cada chefe leva de 25 a 60 s (com desvio e espera, a luta real fica entre 45 e 90 s)', () => {
    // A Ballerina tem menos vida (120) porque foge girando: o robô dos testes só a acerta em ~40% do tempo
    for (const boss of Object.values(TEST_BOSSES)) {
      for (let floor = boss.minFloor; floor <= boss.maxFloor; floor++) {
        const seconds = getBossFloorHealth(boss, floor) / BASE_DPS
        assert.ok(seconds >= 25 && seconds <= 60, `${boss.id} no andar ${floor}: ${seconds.toFixed(1)} s`)
      }
    }
  })
})

describe('dano dos itens e teto do acúmulo (medido na simulação, num boneco parado)', () => {
  const base = measureDps([])

  test('sem itens: 3 de dano a cada 630 ms', () => {
    assert.ok(Math.abs(base - BASE_DPS) / BASE_DPS < 0.03, `${base.toFixed(2)} por segundo`)
  })

  test('nenhum item comum passa de +35% de DPS', () => {
    for (const [id, item] of Object.entries(TEST_CATALOG)) {
      if (item.rarity !== 'comum') continue
      const extra = id === 'cofrinho' ? { grains: 99 } : {}
      const ratio = measureDps([id], { extra }) / base
      assert.ok(ratio <= 1.355, `${id}: ${ratio.toFixed(2)}x`)
    }
  })

  test('o melhor item de dano do Pacto e o da Sala do God passam o melhor comum', () => {
    const best = (rarityOrRoom) => Math.max(...Object.entries(TEST_CATALOG)
      .filter(([, item]) => item.rarity === rarityOrRoom || item.roomTypes.includes(rarityOrRoom))
      .map(([id]) => measureDps([id], { seconds: 10 })))
    const common = best('comum')
    assert.ok(best('pacto') > common, 'Pacto')
    assert.ok(best('god') > common, 'God')
  })

  test('a melhor build realista (6 itens de dano) fica em torno de 3x, e todos os 14 itens de dano juntos não passam de 5x', () => {
    const realistic = measureDps(['taco-de-vidro', 'bastao-cravado', 'parmesao-curado', 'guitarra', 'saca-rolhas', 'colher-de-pau']) / base
    assert.ok(realistic >= 2.6 && realistic <= 3.5, `melhor build realista: ${realistic.toFixed(2)}x`)
    const everything = measureDps([
      'taco-de-vidro', 'bastao-cravado', 'parmesao-curado', 'guitarra', 'saca-rolhas', 'colher-de-pau', 'pandeiro', 'lupa',
      'estilingue', 'dente-de-tubarao', 'elixir-eletrico', 'estrela-guia', 'pomba-da-paz', 'seringa-de-trembolona',
    ]) / base
    assert.ok(everything <= 5, `14 itens de dano: ${everything.toFixed(2)}x`)
  })
})
