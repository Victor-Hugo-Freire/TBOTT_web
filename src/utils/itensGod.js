import { overlaps } from './collision.js'
import { createFlash, DIRECTION_VECTORS, getEffect } from './itemEffects.js'
import { ROOM_FLOOR } from './roomMovement.js'
import { getBaseStats } from './stats.js'
import { damageTarget, getTargetBox, isTargetable, stunTarget } from './targets.js'

// Itens da Sala do God (leva C). A lógica fica neste arquivo e o run.js só chama as funções nos quadros certos.
// Os números de cada item vêm do campo effect do catálogo (getEffect, em itemEffects.js), como nos outros itens.
// Regra do co-op: tudo o que o item solta no ar guarda o dono (slot: run.slot) e só anda na passada dele; o que é só do
// jogador (a órbita da Auréola, a Pomba) fica em run.effects, que cada jogador tem o seu.

const FEATHER_SPEED = 800 // Asas de Querubim: velocidade da pena de luz (u/s)
const FEATHER_RADIUS = 14 // Asas de Querubim: a caixa da pena (acerta quem ela toca)
const HALO_SPEED = 2.2 // Auréola: velocidade da órbita das esferas (radianos por segundo)
const HALO_HIT = 36 // Auréola: a esfera toca quem está a até esta distância dela
const HALO_BLOCKS = ['caroco', 'nota', 'banana', 'gota'] // Auréola: os tiros dos inimigos que ela bloqueia (anel, pizza, bomba e raízes não)
const DOVE_SPEED = 520 // Pomba da Paz: velocidade do voo até o inimigo (u/s)
const DOVE_PECK_DISTANCE = 24 // Pomba da Paz: ela bica quando chega a esta distância do ponto em cima do inimigo
const DOVE_LEASH = 1.4 // Pomba da Paz: ela larga o inimigo que se afastar mais que doveRange vezes isto do Tung
const DOVE_HOME_LIFT = 96 // Pomba da Paz: a altura dela ao lado do Tung (em cima do inimigo ela desce até o corpo dele)
const DOVE_TELEPORT = 500 // Pomba da Paz: mais longe que isto do Tung (ele trocou de sala), ela aparece ao lado dele
const STAR_SPEED = 520 // Estrela-Guia: velocidade da estrela (u/s)
const STAR_TURN = 7 // Estrela-Guia: com que pressa ela vira para o alvo (quanto maior, mais fechada a curva)
const STAR_RADIUS = 16 // Estrela-Guia: a caixa da estrela
const STAR_LIFE_MS = 3000 // Estrela-Guia: sem alvo nem parede, a estrela some depois disto

// ---------- voo ----------

// O personagem voa? O God voa pela ficha; quem tem um item com `flying` (Asas de Querubim e do Bombardiro) também.
// O voo por item é igual ao do God: o piso e os perigos do chão não o afetam e os obstáculos não o bloqueiam.
export function canFly(characterId, items, catalog) {
  if (getBaseStats(characterId).flying) return true
  return items.some((id) => catalog[id]?.effect?.flying)
}

// ---------- atributos e regras de grupo ----------

// Bônus de atributo dos itens do God que o getItemBonuses (itemEffects.js) não cobre: o passo do Vitral.
// A vida do Pão Bento (maxHealthBonus) o getItemBonuses já soma.
export function getGodItemBonuses(run) {
  const bonuses = []
  const stainedGlass = getEffect(run, 'vitral')
  if (stainedGlass?.speedMultiplier) bonuses.push({ stat: 'moveSpeed', multiply: stainedGlass.speedMultiplier })
  return bonuses
}

// Vitral: a velocidade dos tiros dos inimigos (1 = normal). Vale para o grupo todo: basta um jogador ter o item.
export function getEnemyShotSpeed(run) {
  let speed = 1
  const everyone = [run.items, ...(run.partners ?? []).map((other) => other.items)]
  for (const items of everyone) {
    for (const id of items) {
      const multiplier = run.catalog[id]?.effect?.enemyShotSpeedMultiplier
      if (multiplier) speed = Math.min(speed, multiplier)
    }
  }
  return speed
}

// O alvo vivo mais perto de (x, y) a até `range` de distância, ou -1 se não há nenhum
function findNearestTarget(targets, x, y, range = Infinity) {
  let best = -1
  let bestDistance = range
  for (let index = 0; index < targets.length; index++) {
    if (!isTargetable(targets[index])) continue
    const distance = Math.hypot(targets[index].x - x, targets[index].y - y)
    if (distance <= bestDistance) {
      best = index
      bestDistance = distance
    }
  }
  return best
}

// ---------- Pão Bento e Sino ----------

// Pão Bento: no primeiro quadro dele na Sala do Chefe de cada andar, cura bossRoomHeal (1 coração). Cada jogador tem o seu
// (a conta fica em effects.breadHealFloor, o número do andar em que ela foi usada). Com a vida cheia o uso do andar também se gasta.
// Vai no save (breadHealFloor, em progress.js): continuar a run no meio do andar não dá a cura de novo.
export function healInBossRoom(run, room, maxHealth) {
  const bread = getEffect(run, 'pao-bento')
  if (!bread?.bossRoomHeal || room.type !== 'chefe' || run.death || run.health <= 0) return run
  if (run.effects.breadHealFloor === run.floor.number) return run
  const effects = { ...run.effects, breadHealFloor: run.floor.number }
  const health = Math.min(maxHealth, run.health + bread.bossRoomHeal)
  if (health === run.health) return { ...run, effects }
  return { ...run, health, effects, flashes: [...run.flashes, createFlash('pao-bento', 'cura', run.player.x, run.player.y - 60)] }
}

// O Tung levou dano (perdeu vida). Sino: a badalada atordoa SÓ o inimigo mais perto do Tung, por stunMs (o chefe, pelo tempo curto
// de sempre; o mesmo inimigo só é atordoado de novo depois de restunDelayMs). Sem inimigo vivo na sala, nada acontece.
export function onGodItemsHurt(run) {
  const bell = getEffect(run, 'sino')
  if (!bell?.stunMs) return run
  const index = findNearestTarget(run.targets, run.player.x, run.player.y)
  if (index === -1) return run
  const targets = [...run.targets]
  targets[index] = stunTarget(targets[index], bell.stunMs, bell.restunDelayMs)
  const flashes = [...run.flashes, createFlash('sino', 'badalada', run.player.x, run.player.y - 40)]
  return { ...run, targets, flashes }
}

// ---------- Asas de Querubim: a cada everySwings golpes, uma pena de luz ----------

// Um golpe novo começou (depois de startSwing, que já contou o golpe): este é o golpe da pena? E o da estrela?
export function startGodSwing(run) {
  const wings = getEffect(run, 'asas-de-querubim')
  const star = getEffect(run, 'estrela-guia')
  const swing = { ...run.swing }
  if (wings?.everySwings && run.effects.swingCount % wings.everySwings === 0) swing.featherReady = true
  if (star?.everySwings && run.effects.swingCount % star.everySwings === 0) swing.starReady = true
  return { ...run, swing }
}

// No primeiro quadro de acerto do golpe, a pena e a estrela saem do meio da caixa do golpe (uma vez por golpe cada)
export function fireGodShots(run, hitbox, direction) {
  const origin = { x: hitbox.x + hitbox.width / 2, y: hitbox.y + hitbox.height / 2 }
  const vector = DIRECTION_VECTORS[direction]
  const shots = []
  let swing = run.swing
  const wings = getEffect(run, 'asas-de-querubim')
  if (wings && swing.featherReady && !swing.featherFired) {
    shots.push({
      kind: 'pena',
      slot: run.slot, // o dono (co-op): só a passada dele anda com ela
      x: origin.x,
      y: origin.y,
      vx: vector.x * FEATHER_SPEED,
      vy: vector.y * FEATHER_SPEED,
      damage: wings.featherDamage ?? 0,
      hitIds: [], // quem a pena já atravessou: cada um leva o dano uma vez só
    })
    swing = { ...swing, featherFired: true }
  }
  const star = getEffect(run, 'estrela-guia')
  if (star && swing.starReady && !swing.starFired) {
    shots.push({
      kind: 'estrela',
      slot: run.slot,
      x: origin.x,
      y: origin.y,
      vx: vector.x * STAR_SPEED,
      vy: vector.y * STAR_SPEED,
      damage: star.starDamage ?? 0,
      ageMs: 0,
    })
    swing = { ...swing, starFired: true }
  }
  if (shots.length === 0) return run
  return { ...run, projectiles: [...run.projectiles, ...shots], swing }
}

// Anda com os tiros do God que são do jogador da visão (pena e estrela); os outros ficam como estão
export function updateGodShots(run, deltaSeconds) {
  if (!run.projectiles.some((shot) => (shot.kind === 'pena' || shot.kind === 'estrela') && shot.slot === run.slot)) return run
  return updateStars(updateFeathers(run, deltaSeconds), deltaSeconds)
}

// A pena atravessa os inimigos (dá o dano em cada um, uma vez) e some na parede
export function updateFeathers(run, deltaSeconds) {
  if (!run.projectiles.some((shot) => shot.kind === 'pena' && shot.slot === run.slot)) return run
  const targets = [...run.targets]
  const projectiles = []
  for (const shot of run.projectiles) {
    if (shot.kind !== 'pena' || shot.slot !== run.slot) {
      projectiles.push(shot) // os outros projéteis andam nas funções deles; os de outro jogador, na passada dele
      continue
    }
    const x = shot.x + shot.vx * deltaSeconds
    const y = shot.y + shot.vy * deltaSeconds
    if (isOutOfRoom(x, y)) continue // chegou na parede
    const box = { x: x - FEATHER_RADIUS, y: y - FEATHER_RADIUS, width: FEATHER_RADIUS * 2, height: FEATHER_RADIUS * 2 }
    const hitIds = [...shot.hitIds]
    for (let index = 0; index < targets.length; index++) {
      const target = targets[index]
      if (!isTargetable(target) || hitIds.includes(target.id) || !overlaps(box, getTargetBox(target))) continue
      targets[index] = damageTarget(target, shot.damage)
      hitIds.push(target.id)
    }
    projectiles.push({ ...shot, x, y, hitIds })
  }
  return { ...run, targets, projectiles }
}

function isOutOfRoom(x, y) {
  return x < ROOM_FLOOR.left || x > ROOM_FLOOR.right || y < ROOM_FLOOR.top || y > ROOM_FLOOR.bottom
}

// ---------- Estrela-Guia: a estrela vai atrás do inimigo mais perto ----------

// A estrela vira aos poucos para o alvo vivo mais perto dela e some ao acertá-lo (o dano e um brilho), na parede ou depois de STAR_LIFE_MS
export function updateStars(run, deltaSeconds) {
  if (!run.projectiles.some((shot) => shot.kind === 'estrela' && shot.slot === run.slot)) return run
  const targets = [...run.targets]
  const flashes = [...run.flashes]
  const projectiles = []
  for (const shot of run.projectiles) {
    if (shot.kind !== 'estrela' || shot.slot !== run.slot) {
      projectiles.push(shot)
      continue
    }
    // Vira para o alvo mais perto da estrela: a velocidade dela segue o rumo dele aos poucos (sem alvo, segue reta)
    let { vx, vy } = shot
    const index = findNearestTarget(targets, shot.x, shot.y)
    if (index !== -1) {
      const distance = Math.hypot(targets[index].x - shot.x, targets[index].y - shot.y - targets[index].height / 2) || 1
      const turn = Math.min(1, STAR_TURN * deltaSeconds)
      vx += ((targets[index].x - shot.x) / distance * STAR_SPEED - vx) * turn
      vy += ((targets[index].y - targets[index].height / 2 - shot.y) / distance * STAR_SPEED - vy) * turn
    }
    const x = shot.x + vx * deltaSeconds
    const y = shot.y + vy * deltaSeconds
    const ageMs = shot.ageMs + deltaSeconds * 1000
    if (isOutOfRoom(x, y) || ageMs >= STAR_LIFE_MS) continue
    const box = { x: x - STAR_RADIUS, y: y - STAR_RADIUS, width: STAR_RADIUS * 2, height: STAR_RADIUS * 2 }
    const hitIndex = targets.findIndex((target) => isTargetable(target) && overlaps(box, getTargetBox(target)))
    if (hitIndex !== -1) {
      targets[hitIndex] = damageTarget(targets[hitIndex], shot.damage)
      flashes.push(createFlash('estrela-guia', 'estrelada', targets[hitIndex].x, targets[hitIndex].y - targets[hitIndex].height / 2))
      continue
    }
    projectiles.push({ ...shot, x, y, vx, vy, ageMs })
  }
  return { ...run, targets, projectiles, flashes }
}

// ---------- Auréola: esferas de luz em órbita ----------

// As esferas giram em volta dos pés do Tung (haloOrbs esferas, a haloRadius dele): quem encosta numa leva haloDamage a cada
// haloTickMs, e os tiros dos inimigos que ela alcança somem. As posições ficam em effects.haloOrbs (o desenho lê de lá).
export function updateHalo(run, stepMs) {
  const halo = getEffect(run, 'aureola')
  if (!halo?.haloRadius || run.player.dead) return run
  const angle = ((run.effects.haloAngle ?? 0) + (HALO_SPEED * stepMs) / 1000) % (Math.PI * 2)
  const orbs = []
  for (let i = 0; i < halo.haloOrbs; i++) {
    const orbAngle = angle + (i * Math.PI * 2) / halo.haloOrbs
    orbs.push({ x: run.player.x + Math.cos(orbAngle) * halo.haloRadius, y: run.player.y + Math.sin(orbAngle) * halo.haloRadius })
  }
  const touches = (point, reach) => orbs.some((orb) => Math.hypot(orb.x - point.x, orb.y - point.y) <= reach)

  // Quanto falta para cada alvo poder levar o dano da Auréola de novo
  const waits = {}
  for (const [id, ms] of Object.entries(run.effects.haloWaits ?? {})) {
    if (ms > stepMs) waits[id] = ms - stepMs
  }
  const targets = [...run.targets]
  for (let index = 0; index < targets.length; index++) {
    const target = targets[index]
    if (!isTargetable(target) || waits[target.id] !== undefined || !touches(target, HALO_HIT)) continue
    targets[index] = damageTarget(target, halo.haloDamage)
    waits[target.id] = halo.haloTickMs
  }
  const enemyShots = run.enemyShots.filter((shot) => !(HALO_BLOCKS.includes(shot.kind) && touches(shot, HALO_HIT + 8)))
  return { ...run, targets, enemyShots, effects: { ...run.effects, haloAngle: angle, haloOrbs: orbs, haloWaits: waits } }
}

// ---------- Pomba da Paz: um familiar que voa até o inimigo, bica e volta ----------

// A pomba (effects.dove = { x, y, lift, peckMs, peckAgeMs, facing, targetId }; x e y são no chão e lift é a altura do corpo):
// - com um inimigo a até doveRange do Tung, ela VOA até ele (DOVE_SPEED), fica em cima dele e o bica a cada doveEveryMs com
//   doveDamage de dano; ela segue o mesmo inimigo até ele morrer ou se afastar demais do Tung, e então vai atrás do mais perto;
// - sem nenhum inimigo por perto, ela VOLTA para o lado do Tung e fica pairando ali.
export function updateDove(run, stepMs) {
  const dove = getEffect(run, 'pomba-da-paz')
  if (!dove?.doveRange || run.player.dead) return run
  const seconds = stepMs / 1000
  const { player } = run
  const home = { x: player.x - 56, y: player.y - 8 }
  let state = run.effects.dove ?? { ...home, lift: DOVE_HOME_LIFT, peckMs: dove.doveEveryMs, peckAgeMs: Infinity, facing: 1, targetId: null }
  if (Math.hypot(home.x - state.x, home.y - state.y) > DOVE_TELEPORT) state = { ...state, ...home, targetId: null } // o Tung trocou de sala: ela aparece ao lado dele

  // Quem ela ataca: o mesmo inimigo, enquanto ele vive e não se afastou demais do Tung; senão o mais perto do Tung (a até doveRange)
  let targets = run.targets
  let index = targets.findIndex((one) => one.id === state.targetId && isTargetable(one) && Math.hypot(one.x - player.x, one.y - player.y) <= dove.doveRange * DOVE_LEASH)
  if (index === -1) index = findNearestTarget(targets, player.x, player.y, dove.doveRange)
  const target = index === -1 ? null : targets[index]

  // Para onde voa: em cima do inimigo (um pouco na frente dele, para o desenho não ficar atrás) ou de volta para o lado do Tung
  const goal = target
    ? { x: target.x, y: target.y + 6, lift: Math.min(DOVE_HOME_LIFT, Math.max(40, target.height * 0.7)) }
    : { ...home, lift: DOVE_HOME_LIFT }
  const dx = goal.x - state.x
  const dy = goal.y - state.y
  const distance = Math.hypot(dx, dy)
  const speed = target ? DOVE_SPEED : Math.max(DOVE_SPEED * 0.4, distance * 5) // na volta ela freia ao chegar perto do Tung
  const step = Math.min(distance, speed * seconds)
  const x = distance > 0 ? state.x + (dx / distance) * step : state.x
  const y = distance > 0 ? state.y + (dy / distance) * step : state.y
  const lift = state.lift + (goal.lift - state.lift) * Math.min(1, 8 * seconds)

  // Chegou no inimigo e o tempo de espera acabou: bicada
  let peckMs = Math.max(0, state.peckMs - stepMs)
  let peckAgeMs = state.peckAgeMs + stepMs
  let { flashes } = run
  if (target && peckMs === 0 && Math.hypot(goal.x - x, goal.y - y) <= DOVE_PECK_DISTANCE) {
    targets = [...targets]
    targets[index] = damageTarget(target, dove.doveDamage)
    flashes = [...flashes, createFlash('pomba-da-paz', 'bicada', target.x, target.y - target.height / 2)]
    peckMs = dove.doveEveryMs
    peckAgeMs = 0
  }
  const facing = Math.abs(dx) > 4 ? Math.sign(dx) : state.facing
  const next = { x, y, lift, peckMs, peckAgeMs, facing, targetId: target ? target.id : null }
  return { ...run, targets, flashes, effects: { ...run.effects, dove: next } }
}
