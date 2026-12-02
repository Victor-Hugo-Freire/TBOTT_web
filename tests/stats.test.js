import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { CHARACTER_STATS } from '../src/data/characterStats.js'
import { DAMAGE_LIMITS, getBaseStats, getPlayerStats, STAT_LIMITS } from '../src/utils/stats.js'

const TUNG = getBaseStats('tung-tung-sahur')

describe('ficha do personagem', () => {
  test('o Tung Tung: golpe de 3, velocidades normais, 3 corações, 1 s de invencibilidade, golpe de tamanho normal e não voa', () => {
    assert.deepEqual(TUNG, { name: 'Tung Tung Sahur', damage: 3, moveSpeed: 1, attackSpeed: 1, maxHealth: 6, invincibilityMs: 1000, attackArea: 1, flying: false })
  })

  test('o Sabor (garrafa lenta e resistente) e o God (rápido, frágil e voa) têm a ficha combinada', () => {
    assert.deepEqual(getBaseStats('tung-tung-sabor'), {
      name: 'Tung Tung Sabor', damage: 3, moveSpeed: 0.9, attackSpeed: 0.9, maxHealth: 8, invincibilityMs: 1000, attackArea: 1, flying: false,
      splash: { range: 110, speedMultiplier: 0.6, ms: 1500, puddleMultiplier: 0.4 },
    })
    assert.deepEqual(getBaseStats('tung-tung-god'), {
      name: 'Tung Tung God', damage: 2.5, moveSpeed: 1.1, attackSpeed: 1, maxHealth: 4, invincibilityMs: 1000, attackArea: 1, flying: true,
      lightBurst: { damage: 1, range: 160, stunMs: 500, restunDelayMs: 2000 },
    })
  })

  test('só o God voa, e as fichas dos três ficam dentro dos limites', () => {
    for (const [id, stats] of Object.entries(CHARACTER_STATS)) {
      assert.equal(stats.flying, id === 'tung-tung-god', id)
      for (const [name, { min, max }] of Object.entries(STAT_LIMITS)) assert.ok(stats[name] >= min && stats[name] <= max, id + ' ' + name)
    }
  })

  test('id sem ficha (save antigo ou personagem que ainda não existe) usa a do Tung Tung', () => {
    for (const id of ['x', undefined, null, '']) assert.equal(getBaseStats(id), CHARACTER_STATS['tung-tung-sahur'], String(id))
  })

  test('a ficha do Tung fica dentro dos limites', () => {
    for (const [name, { min, max }] of Object.entries(STAT_LIMITS)) {
      assert.ok(TUNG[name] >= min && TUNG[name] <= max, name)
    }
  })
})

describe('getPlayerStats (atributos com bônus)', () => {
  test('sem bônus, os atributos são a ficha', () => {
    assert.deepEqual(getPlayerStats(TUNG), TUNG)
    assert.deepEqual(getPlayerStats(TUNG, []), TUNG)
  })

  test('bônus que somam: velocidades do golpe de itens diferentes se somam', () => {
    const stats = getPlayerStats(TUNG, [
      { stat: 'attackSpeed', add: 0.4 },
      { stat: 'attackSpeed', add: 0.25 },
    ])
    assert.ok(Math.abs(stats.attackSpeed - 1.65) < 1e-9)
  })

  test('bônus que multiplicam: 1,05 e 1,4 dão 1,47', () => {
    const stats = getPlayerStats(TUNG, [
      { stat: 'moveSpeed', multiply: 1.05 },
      { stat: 'moveSpeed', multiply: 1.4 },
    ])
    assert.ok(Math.abs(stats.moveSpeed - 1.47) < 1e-9)
  })

  test('primeiro somam, depois multiplicam (a ordem da lista não importa)', () => {
    const multiplyFirst = getPlayerStats(TUNG, [
      { stat: 'attackSpeed', multiply: 1.2 },
      { stat: 'attackSpeed', add: 0.5 },
    ])
    assert.ok(Math.abs(multiplyFirst.attackSpeed - 1.8) < 1e-9, '(1 + 0,5) x 1,2')
  })

  test('vida máxima menor: o bônus negativo tira meios corações', () => {
    assert.equal(getPlayerStats(TUNG, [{ stat: 'maxHealth', add: -2 }]).maxHealth, 4)
  })

  test('nenhum bônus passa dos limites', () => {
    const high = getPlayerStats(TUNG, [
      { stat: 'damage', add: 100 },
      { stat: 'moveSpeed', multiply: 10 },
      { stat: 'attackSpeed', add: 5 },
      { stat: 'maxHealth', add: 40 },
      { stat: 'invincibilityMs', multiply: 10 },
      { stat: 'attackArea', multiply: 10 },
    ])
    const low = getPlayerStats(TUNG, [
      { stat: 'damage', add: -100 },
      { stat: 'moveSpeed', multiply: 0.01 },
      { stat: 'attackSpeed', add: -5 },
      { stat: 'maxHealth', add: -40 },
      { stat: 'invincibilityMs', multiply: 0.01 },
      { stat: 'attackArea', multiply: 0.01 },
    ])
    for (const [name, { min, max }] of Object.entries(STAT_LIMITS)) {
      // o dano tem também o teto do acúmulo (DAMAGE_LIMITS, testado abaixo), que é mais baixo
      if (name === 'damage') assert.ok(high.damage <= max, 'damage no máximo')
      else assert.equal(high[name], max, `${name} no máximo`)
      assert.equal(low[name], min, `${name} no mínimo`)
    }
  })

  test('o máximo são 5 corações (10 meios corações), mesmo com vida de sobra', () => {
    assert.equal(STAT_LIMITS.maxHealth.max, 10)
    for (const id of Object.keys(CHARACTER_STATS)) {
      assert.ok(getBaseStats(id).maxHealth <= STAT_LIMITS.maxHealth.max, `${id} começa dentro do teto`)
    }
    // o Sabor (4 corações) com a Muçarela (+1) chega em 5; mais um coração é cortado
    const sabor = getBaseStats('tung-tung-sabor')
    assert.equal(getPlayerStats(sabor, [{ stat: 'maxHealth', add: 2 }]).maxHealth, 10)
    assert.equal(getPlayerStats(sabor, [{ stat: 'maxHealth', add: 4 }]).maxHealth, 10)
  })

  test('teto da velocidade do golpe: 1,8 (golpe de 350 ms)', () => {
    assert.equal(STAT_LIMITS.attackSpeed.max, 1.8)
    assert.equal(getPlayerStats(TUNG, [{ stat: 'attackSpeed', add: 2 }]).attackSpeed, 1.8)
  })

  test('a ficha não muda', () => {
    const copy = { ...TUNG }
    getPlayerStats(TUNG, [{ stat: 'damage', add: 2 }])
    assert.deepEqual(TUNG, copy)
  })
})

describe('teto do acúmulo de dano (DAMAGE_LIMITS, revisão de balanceamento)', () => {
  test('os números do teto: dano até 2x a ficha, dano x velocidade até 2x, golpe até 2,5x', () => {
    assert.deepEqual(DAMAGE_LIMITS, { maxDamageMultiplier: 2, maxSwingPower: 2, maxSwingMultiplier: 2.5 })
  })

  test('um item sozinho continua valendo o número dele (Bastão Cravado: +2)', () => {
    assert.equal(getPlayerStats(TUNG, [{ stat: 'damage', add: 2 }]).damage, 5)
  })

  test('o dano dos atributos vai no máximo a 2x o da ficha, contado de cada personagem', () => {
    // Taco de Vidro (x2) + Bastão Cravado (+2): (3 + 2) x 2 = 10, cortado em 6
    assert.equal(getPlayerStats(TUNG, [{ stat: 'damage', add: 2 }, { stat: 'damage', multiply: 2 }]).damage, 6)
    // God: dano 2,5 na ficha, teto 5
    const god = getBaseStats('tung-tung-god')
    assert.equal(getPlayerStats(god, [{ stat: 'damage', add: 10 }]).damage, 5)
  })

  test('dano x velocidade passa de 2x o da ficha: o dano baixa e a velocidade fica', () => {
    const stats = getPlayerStats(TUNG, [{ stat: 'damage', add: 3 }, { stat: 'attackSpeed', add: 0.5 }])
    assert.equal(stats.attackSpeed, 1.5)
    assert.ok(Math.abs(stats.damage * stats.attackSpeed - 6) < 1e-9, `${stats.damage} x ${stats.attackSpeed}`)
    assert.ok(Math.abs(stats.damage - 4) < 1e-9)
  })

  test('golpe rápido e fraco (Macarrão de Piscina) não é cortado: 1,8 x 1,5 fica abaixo do teto', () => {
    const stats = getPlayerStats(TUNG, [{ stat: 'attackSpeed', add: 0.8 }, { stat: 'damage', multiply: 0.5 }])
    assert.equal(stats.attackSpeed, 1.8)
    assert.equal(stats.damage, 1.5)
  })

  test('o teto nunca deixa o dano abaixo do mínimo nem acima do que os itens deram', () => {
    assert.equal(getPlayerStats(TUNG, [{ stat: 'damage', multiply: 0.1 }]).damage, STAT_LIMITS.damage.min)
    assert.equal(getPlayerStats(TUNG, [{ stat: 'damage', add: 0.5 }]).damage, 3.5)
  })
})
