import { CHARACTER_STATS } from '../data/characterStats.js'

// Atributos do jogador: a ficha do personagem (src/data/characterStats.js) com os bônus dos itens.
// Funções puras (sem React, sem canvas), para testar com node:test.

// Mínimo e máximo de cada atributo, depois de todos os bônus. Ajuste os limites aqui.
export const STAT_LIMITS = {
  damage: { min: 1, max: 20 }, // pontos por golpe
  moveSpeed: { min: 0.5, max: 1.6 }, // 1,6 = 528 u/s
  attackSpeed: { min: 0.5, max: 1.8 }, // 1,8 = golpe de 350 ms
  maxHealth: { min: 2, max: 10 }, // de 1 a 5 corações (o teto do jogo são 5)
  invincibilityMs: { min: 500, max: 2000 },
  attackArea: { min: 1, max: 1.5 }, // 1,5 = caixa do golpe 50% maior
}

// Teto do acúmulo de dano (revisão de balanceamento, 2026-12-01). Cada item sozinho continua valendo o número dele; o
// que tem teto é a SOMA de vários, para o DPS da build não passar de ~3 vezes o do personagem sem itens.
// - maxDamageMultiplier: o dano por golpe dos atributos vai no máximo a esse tanto do dano da ficha (3 → 6 no Tung);
// - maxSwingPower: dano x velocidade do golpe vai no máximo a esse tanto do da ficha. Passou, o dano baixa e a
//   velocidade fica (o golpe rápido continua rápido);
// - maxSwingMultiplier: um golpe com todos os bônus (crítico, marca, acorde, Saca-Rolhas...) dá no máximo esse tanto do
//   dano dos atributos (veja getSwingDamage em itemEffects.js).
export const DAMAGE_LIMITS = {
  maxDamageMultiplier: 2,
  maxSwingPower: 2,
  maxSwingMultiplier: 2.5,
}

// Ficha do personagem. Um id sem ficha (save antigo ou personagem que ainda não existe) usa a do Tung Tung.
export function getBaseStats(characterId) {
  return CHARACTER_STATS[characterId] ?? CHARACTER_STATS['tung-tung-sahur']
}

// Atributos com os bônus. Cada bônus mexe em um atributo:
// - { stat: 'attackSpeed', add: 0.4 } soma 0,4 (golpe 40% mais rápido);
// - { stat: 'moveSpeed', multiply: 1.05 } multiplica por 1,05 (anda 5% mais rápido).
// Primeiro entram todos os bônus que somam, depois os que multiplicam. No fim, cada atributo fica dentro de STAT_LIMITS
// e o dano, dentro de DAMAGE_LIMITS (contado a partir da ficha).
export function getPlayerStats(base, bonuses = []) {
  const stats = { ...base }
  for (const bonus of bonuses) {
    if (bonus.add) stats[bonus.stat] += bonus.add
  }
  for (const bonus of bonuses) {
    if (bonus.multiply) stats[bonus.stat] *= bonus.multiply
  }
  for (const name of Object.keys(STAT_LIMITS)) {
    const { min, max } = STAT_LIMITS[name]
    stats[name] = Math.min(max, Math.max(min, stats[name]))
  }
  return limitDamage(stats, base)
}

// O teto do dano (DAMAGE_LIMITS): o dano dos atributos e o produto dano x velocidade, contados a partir da ficha
export function limitDamage(stats, base) {
  const maxDamage = base.damage * DAMAGE_LIMITS.maxDamageMultiplier
  const maxPower = base.damage * base.attackSpeed * DAMAGE_LIMITS.maxSwingPower
  let damage = Math.min(stats.damage, maxDamage)
  if (damage * stats.attackSpeed > maxPower) damage = maxPower / stats.attackSpeed
  return { ...stats, damage: Math.max(STAT_LIMITS.damage.min, Math.min(damage, stats.damage)) }
}
