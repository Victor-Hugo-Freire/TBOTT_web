import { overlaps } from './collision.js'
import { createFlash, getEffect } from './itemEffects.js'
import { createPlayer } from './player.js'
import { PUDDLE_FALL_CAUSE, TRALALERO_CAUSE } from './roomInteractions.js'
import { ROOM_FLOOR, ROOM_PLAYER_START } from './roomMovement.js'
import { damageTarget, findTargetsNear, getTargetBox, isTargetable } from './targets.js'

// Itens da Sala do Pacto (leva D): cada um custa 1 coração de vida máxima (effect.maxHealthCost, veja pedestals.js). A lógica fica
// neste arquivo e o run.js só chama as funções nos quadros certos. Os números vêm do campo effect do catálogo (getEffect).
// Regra do co-op: o que o item solta no ar (espinhos e bombas) guarda o dono (slot: run.slot) e só anda na passada dele; o resto do
// estado (contagens, a aura da Meia) fica em run.effects, que é de cada jogador. O voo das Asas do Bombardiro é o canFly, em itensGod.js.

const BOMB_FALL_MS = 700 // Asas do Bombardiro: tempo da bomba caindo até o inimigo
const SPIKE_SPEED = 520 // Coroa de Espinhos: velocidade do espinho (u/s)
const SPIKE_RANGE = 240 // Coroa de Espinhos: até onde o espinho vai (u)
const SPIKE_RADIUS = 12 // Coroa de Espinhos: a caixa do espinho (acerta quem ela toca)
const CAT_INVINCIBLE_MS = 2000 // Gato Preto: o Tung volta invencível por este tempo
export const PACT_COST_CAUSE = 'custo-do-pacto' // morreu ao pegar um item do Pacto sem vida máxima para pagar (texto em health.js)
const MAX_BLASTS = 30 // Vela Preta: no máximo tantas explosões em cadeia por quadro
const EXPLOSION_RADIUS = 34 // o raio da bola de fogo da folha `explosao` no quadro maior, em u: o efeito cresce até o alcance do dano

// ---------- atributos ----------

// Bônus de atributo dos itens do Pacto: Bastão Cravado e Arpão (dano +), Asas do Bombardiro (passo) e Taco de Vidro (dano ×2 até
// quebrar). O Olho do Tralalero depende da vida máxima e fica em getEmptyHeartDamage.
export function getPactItemBonuses(run) {
  const bonuses = []
  for (const id of ['bastao-cravado', 'arpao', 'agulha-e-linha']) {
    const damageBonus = getEffect(run, id)?.damageBonus
    if (damageBonus) bonuses.push({ stat: 'damage', add: damageBonus })
  }
  const bomber = getEffect(run, 'asas-do-bombardiro')
  if (bomber?.speedMultiplier) bonuses.push({ stat: 'moveSpeed', multiply: bomber.speedMultiplier })
  // Taco de Vidro: quebrou neste andar (effects.glassBrokenFloor é o andar em que quebrou), o bônus só volta no andar seguinte
  const glass = getEffect(run, 'taco-de-vidro')
  if (glass?.damageMultiplier && run.effects.glassBrokenFloor !== run.floor?.number) bonuses.push({ stat: 'damage', multiply: glass.damageMultiplier })
  return bonuses
}

// Olho do Tralalero: +damagePerEmptyHeart de dano por coração vazio (maxHealth e run.health em meios corações), até maxEmptyHeartDamage
export function getEmptyHeartDamage(run, maxHealth) {
  const eye = getEffect(run, 'olho-do-tralalero')
  if (!eye?.damagePerEmptyHeart) return 0
  const emptyHearts = Math.floor(Math.max(0, maxHealth - run.health) / 2)
  return Math.min(eye.maxEmptyHeartDamage ?? Infinity, emptyHearts * eye.damagePerEmptyHeart)
}

// ---------- golpe ----------

// Um golpe novo começou. Arpão: o golpe vira estocada (a caixa fica comprida e fina, veja getAttackBox em player.js). Vale junto
// com o giro do Bambolê e a banana do Bumerangue.
export function startPactSwing(run) {
  const harpoon = getEffect(run, 'arpao')
  if (!harpoon?.thrustReach || !run.player.attack) return run
  const thrust = { reach: harpoon.thrustReach, width: harpoon.thrustWidth ?? 1 }
  return { ...run, player: { ...run.player, attack: { ...run.player.attack, thrust } } }
}

// ---------- entrar na sala: bombas das Asas do Bombardiro ----------

// Ao entrar numa sala com inimigos, cai uma bomba em cada um dos bombCount inimigos mais perto do Tung (bombDamage em bombRange)
export function dropEntryBombs(run) {
  const wings = getEffect(run, 'asas-do-bombardiro')
  if (!wings?.bombCount) return run
  const player = run.player
  const nearest = run.targets
    .filter(isTargetable)
    .sort((a, b) => Math.hypot(a.x - player.x, a.y - player.y) - Math.hypot(b.x - player.x, b.y - player.y))
    .slice(0, wings.bombCount)
  const bombs = nearest.map((target) => ({
    kind: 'bomba-item',
    slot: run.slot, // o dono (co-op): só a passada dele anda com ela
    x: target.x,
    y: target.y,
    ageMs: 0,
    fallMs: BOMB_FALL_MS,
    damage: wings.bombDamage ?? 0,
    range: wings.bombRange ?? 0,
  }))
  return bombs.length > 0 ? { ...run, projectiles: [...run.projectiles, ...bombs] } : run
}

// ---------- levar dano: Coroa de Espinhos e Taco de Vidro ----------

// O Tung perdeu vida. Coroa de Espinhos: solta `spikes` espinhos em círculo. Taco de Vidro: o taco quebra e o dobro de dano some até
// o andar seguinte.
export function onPactItemsHurt(run) {
  let next = run
  const crown = getEffect(run, 'coroa-de-espinhos')
  if (crown?.spikes) {
    const spikes = []
    for (let i = 0; i < crown.spikes; i++) {
      const angle = (i * Math.PI * 2) / crown.spikes
      spikes.push({
        kind: 'espinho',
        slot: run.slot,
        x: run.player.x,
        y: run.player.y,
        vx: Math.cos(angle) * SPIKE_SPEED,
        vy: Math.sin(angle) * SPIKE_SPEED,
        travelled: 0,
        damage: crown.spikeDamage ?? 0,
      })
    }
    next = { ...next, projectiles: [...next.projectiles, ...spikes] }
  }
  const glass = getEffect(run, 'taco-de-vidro')
  if (glass?.damageMultiplier && run.effects.glassBrokenFloor !== run.floor.number) {
    const flash = createFlash('taco-de-vidro', 'quebra', run.player.x, run.player.y - 60)
    next = { ...next, flashes: [...next.flashes, flash], effects: { ...next.effects, glassBrokenFloor: run.floor.number } }
  }
  return next
}

// ---------- tiros: espinhos e bombas ----------

// Anda com os espinhos e as bombas que são do jogador da visão. O espinho dá o dano no primeiro inimigo que toca e some (também na
// parede ou depois de SPIKE_RANGE). A bomba cai em BOMB_FALL_MS e explode: bombDamage em todos a até bombRange dela.
export function updatePactShots(run, deltaSeconds) {
  const mine = (shot) => (shot.kind === 'espinho' || shot.kind === 'bomba-item') && shot.slot === run.slot
  if (!run.projectiles.some(mine)) return run
  const targets = [...run.targets]
  const flashes = [...run.flashes]
  const projectiles = []
  for (const shot of run.projectiles) {
    if (!mine(shot)) {
      projectiles.push(shot) // os outros projéteis andam nas funções deles; os de outro jogador, na passada dele
      continue
    }
    if (shot.kind === 'espinho') {
      const x = shot.x + shot.vx * deltaSeconds
      const y = shot.y + shot.vy * deltaSeconds
      const travelled = shot.travelled + SPIKE_SPEED * deltaSeconds
      if (x < ROOM_FLOOR.left || x > ROOM_FLOOR.right || y < ROOM_FLOOR.top || y > ROOM_FLOOR.bottom || travelled >= SPIKE_RANGE) continue
      const box = { x: x - SPIKE_RADIUS, y: y - SPIKE_RADIUS, width: SPIKE_RADIUS * 2, height: SPIKE_RADIUS * 2 }
      const index = targets.findIndex((target) => isTargetable(target) && overlaps(box, getTargetBox(target)))
      if (index !== -1) {
        targets[index] = damageTarget(targets[index], shot.damage)
        continue
      }
      projectiles.push({ ...shot, x, y, travelled })
      continue
    }
    const ageMs = shot.ageMs + deltaSeconds * 1000
    if (ageMs < shot.fallMs) {
      projectiles.push({ ...shot, ageMs })
      continue
    }
    for (const index of findTargetsNear(targets, shot.x, shot.y, shot.range)) targets[index] = damageTarget(targets[index], shot.damage)
    flashes.push(createFlash('asas-do-bombardiro', 'explosao', shot.x, shot.y - 20, shot.range / EXPLOSION_RADIUS))
  }
  return { ...run, targets, flashes, projectiles }
}

// ---------- Meia Fedida: a aura que machuca de perto ----------

// A cada stinkTickMs, quem está a até stinkRange dos pés do Tung leva stinkDamage. Sem ninguém perto, a próxima espera zero (o
// primeiro que chegar já leva). effects.stinkRadius guarda o tamanho da aura para o desenho.
export function updateStink(run, stepMs) {
  const sock = getEffect(run, 'meia-fedida')
  if (!sock?.stinkRange || run.player.dead) return run
  let wait = Math.max(0, (run.effects.stinkWaitMs ?? 0) - stepMs)
  let { targets } = run
  if (wait === 0) {
    const near = findTargetsNear(targets, run.player.x, run.player.y, sock.stinkRange)
    if (near.length > 0) {
      targets = [...targets]
      for (const index of near) targets[index] = damageTarget(targets[index], sock.stinkDamage)
      wait = sock.stinkTickMs
    }
  }
  return { ...run, targets, effects: { ...run.effects, stinkWaitMs: wait, stinkRadius: sock.stinkRange } }
}

// ---------- abates: Vela Preta e Agulha e Linha ----------

// killed = os alvos que morreram neste quadro; maxHealth = a vida máxima do Tung. Vela Preta: cada abate explode (blastDamage em
// blastRange) e quem morre da explosão explode também, em cadeia (até MAX_BLASTS). Agulha e Linha: a cada killsPerHeal abates
// (os da explosão também contam) cura healAmount.
export function onPactKills(run, killed, maxHealth) {
  if (killed.length === 0) return run
  let next = run
  let kills = killed.length
  const candle = getEffect(run, 'vela-preta')
  if (candle?.blastRange) {
    const targets = [...run.targets]
    const flashes = [...run.flashes]
    const queue = [...killed]
    for (let blasts = 0; queue.length > 0 && blasts < MAX_BLASTS; blasts++) {
      const dead = queue.shift()
      flashes.push(createFlash('vela-preta', 'explosao', dead.x, dead.y - 20, candle.blastRange / EXPLOSION_RADIUS))
      for (const index of findTargetsNear(targets, dead.x, dead.y, candle.blastRange)) {
        targets[index] = damageTarget(targets[index], candle.blastDamage)
        if (targets[index].dead) {
          queue.push(targets[index])
          kills++
        }
      }
    }
    next = { ...next, targets, flashes }
  }
  const needle = getEffect(run, 'agulha-e-linha')
  if (needle?.killsPerHeal) {
    const total = (next.effects.needleKills ?? 0) + kills
    const heals = Math.floor(total / needle.killsPerHeal)
    const effects = { ...next.effects, needleKills: total % needle.killsPerHeal }
    if (heals === 0 || next.health <= 0) return { ...next, effects }
    const flash = createFlash('agulha-e-linha', 'cura', next.player.x, next.player.y - 60)
    return { ...next, health: Math.min(maxHealth, next.health + heals * needle.healAmount), flashes: [...next.flashes, flash], effects }
  }
  return next
}

// ---------- Gato Preto: a volta depois de morrer ----------

// O Tung morreu (death) e tem o Gato Preto que ainda não foi usado: ele volta com reviveHealth de vida e invencível por um tempo.
// Na poça do Tralalero (que mata de qualquer jeito) ele volta na porta por onde entrou na sala (run.entry); nas outras mortes, onde está.
// Devolve { player, health, effects } ou null (sem gato, ou ele já foi usado: effects.catUsed vai no save).
export function reviveWithCat(run, player, death, effects) {
  const cat = getEffect(run, 'gato-preto')
  if (!cat?.reviveHealth || !death || effects.catUsed) return null
  const inPuddle = death.cause === PUDDLE_FALL_CAUSE || death.cause === TRALALERO_CAUSE
  const spot = inPuddle ? (run.entry ?? ROOM_PLAYER_START) : { x: player.x, y: player.y }
  return {
    player: { ...createPlayer(spot), direction: player.direction, invincibleMs: CAT_INVINCIBLE_MS },
    health: cat.reviveHealth,
    effects: { ...effects, catUsed: 1 },
  }
}

// Vidas a mais que o jogador ainda tem (o HUD mostra): 1 com o Gato Preto que ainda não foi usado, senão 0
export function getExtraLives(run) {
  return getEffect(run, 'gato-preto')?.reviveHealth && !run.effects.catUsed ? 1 : 0
}

// Pegar um item do Pacto que deixaria a vida máxima abaixo do mínimo: com o Gato Preto ainda por usar, o Tung paga com a vida extra
// (ele "morre" ao pegar e volta na hora, com reviveHealth de vida); o gato fica usado.
export function payCostWithCat(run) {
  const cat = getEffect(run, 'gato-preto')
  const flash = createFlash('gato-preto', 'ressurge', run.player.x, run.player.y - 40)
  return {
    ...run,
    health: cat.reviveHealth,
    player: { ...run.player, invincibleMs: CAT_INVINCIBLE_MS },
    flashes: [...run.flashes, flash],
    effects: { ...run.effects, catUsed: 1 },
  }
}