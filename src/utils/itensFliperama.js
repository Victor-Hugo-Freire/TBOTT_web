import { getEffect } from './itemEffects.js'
import { createRandom, mixSeed, randomInt } from './random.js'

// Itens do Fliperama (hoje só o Dado). A lógica fica neste arquivo e o run.js só chama as funções nos quadros certos
// (como em itensGod.js). Os números vêm do campo effect do catálogo (getEffect, em itemEffects.js).
// Regra do co-op: o que é só do jogador fica em run.effects, que cada jogador tem o seu.

const DICE_SEED = 9700 // separa o sorteio do Dado dos outros sorteios da run

// Dado: ao entrar numa sala com inimigos vivos, rola um dado de 6 faces. O resultado sai da seed + andar + sala (o mesmo
// resultado se salvar e continuar no meio da sala, sem dar para "re-rolar") e fica em effects.diceRoll (0 = sem bônus).
// Vale até sair da sala: a sala seguinte rola de novo (ou zera, se não tiver inimigos). Devolve a run com o aviso do número
// que saiu (run.notice) quando rolou.
export function armRoomDice(run) {
  const dice = getEffect(run, 'dado')
  if (!dice) return run
  if (!run.targets.some((target) => !target.dead)) {
    return run.effects.diceRoll ? { ...run, effects: { ...run.effects, diceRoll: 0 } } : run
  }
  const room = run.floor.rooms.find((one) => one.id === run.roomId)
  const random = createRandom(mixSeed(mixSeed(run.seed, DICE_SEED + run.floor.number), room.col * 16 + room.row))
  const roll = randomInt(random, 1, 6)
  const gains = []
  if (dice.damageRolls.includes(roll)) gains.push('dano')
  if (dice.attackSpeedRolls.includes(roll)) gains.push('golpe')
  if (dice.speedRolls.includes(roll)) gains.push('passo')
  const text = gains.length > 0 ? `Dado ${roll}: mais ${gains.join(', ')}` : `Dado ${roll}: nada`
  return { ...run, effects: { ...run.effects, diceRoll: roll }, notice: { text, elapsedMs: 0 } }
}

// Bônus do Dado (somam com os dos outros itens): dano, velocidade do golpe e passo, conforme a face que saiu
export function getDiceBonuses(run) {
  const dice = getEffect(run, 'dado')
  const roll = run.effects.diceRoll
  if (!dice || !roll) return []
  const bonuses = []
  if (dice.damageRolls.includes(roll)) bonuses.push({ stat: 'damage', add: dice.damageBonus })
  if (dice.attackSpeedRolls.includes(roll)) bonuses.push({ stat: 'attackSpeed', add: dice.attackSpeedBonus })
  if (dice.speedRolls.includes(roll)) bonuses.push({ stat: 'moveSpeed', multiply: dice.speedMultiplier })
  return bonuses
}

// O número que o HUD mostra ao lado dos grãos e garfos: null = sem o Dado (não mostra nada); 0 = ainda não rolou; 1 a 6 = a face
export function getDiceRoll(run) {
  return getEffect(run, 'dado') ? (run.effects.diceRoll ?? 0) : null
}
