// Vida do chefe no co-op: cada jogador a mais soma 60% da vida do catálogo (2 jogadores = 1,6 vez). Funções puras.
// Se alguém sai no meio da luta, a vida máxima é recalculada e a PORCENTAGEM atual da barra se mantém: ninguém perde o
// progresso e o chefe não fica mais fraco de graça. As fases (getBossPhase) usam porcentagem da vida máxima, então
// continuam certas.

export const BOSS_HEALTH_PER_EXTRA_PLAYER = 0.6

// Multiplicador da vida do chefe para esse número de jogadores (1 = solo = 1)
export function getBossHealthFactor(playerCount) {
  return 1 + BOSS_HEALTH_PER_EXTRA_PLAYER * (Math.max(1, playerCount) - 1)
}

const isScalable = (target) => target.boss && !target.clone && target.maxHealth > 0

// Os chefes da lista com a vida do catálogo (que é a de 1 jogador) escalada para playerCount jogadores
export function scaleBossesFor(targets, playerCount) {
  if (playerCount <= 1 || !targets.some(isScalable)) return targets
  const factor = getBossHealthFactor(playerCount)
  return targets.map((target) => {
    if (!isScalable(target)) return target
    const maxHealth = Math.ceil(target.maxHealth * factor)
    return { ...target, maxHealth, health: Math.ceil(target.health * factor) }
  })
}

// O número de jogadores mudou (alguém saiu) no meio da luta: nova vida máxima e a mesma porcentagem
export function rescaleBossesAfterLeave(targets, fromCount, toCount) {
  if (fromCount === toCount || !targets.some(isScalable)) return targets
  const ratio = getBossHealthFactor(toCount) / getBossHealthFactor(fromCount)
  return targets.map((target) => {
    if (!isScalable(target)) return target
    const maxHealth = Math.max(1, Math.ceil(target.maxHealth * ratio))
    if (target.health <= 0) return { ...target, maxHealth }
    const health = Math.min(maxHealth, Math.max(1, Math.round((target.health / target.maxHealth) * maxHealth)))
    return { ...target, maxHealth, health }
  })
}
