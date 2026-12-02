import { overlaps } from './collision.js'
import { createDrawnFlash, createFlash, DIRECTION_VECTORS, endSwing, getEffect, hitTargets, hitWithSwing, startSwing } from './itemEffects.js'
import { fireGodShots, startGodSwing } from './itensGod.js'
import { moveRoomPlayer, PLAYER_FEET_BOX, ROOM_FLOOR, ROOM_PLAYER_SPEED } from './roomMovement.js'
import { damageTarget, findSwingHits, getTargetBox, isTargetable, poisonTarget, pushTarget, stunTarget } from './targets.js'

// Itens das salas especiais que a Sala do God não cobre: Loja, Adega e Palco. A lógica fica neste arquivo e o run.js
// só chama as funções nos quadros certos (como em itensGod.js). Os números de cada item vêm do campo effect do catálogo
// (getEffect, em itemEffects.js). Os efeitos que cabem em poucas linhas dentro do golpe (dano da Garrafa Térmica,
// puxão do Ímã) estão em itemEffects.js, junto dos outros efeitos de acerto.
// Regra do co-op: tudo o que o item solta no ar guarda o dono (slot: run.slot) e só anda na passada dele; o que é só do
// jogador fica em run.effects, que cada jogador tem o seu.

const REFLECTABLE_SHOTS = ['caroco', 'nota', 'gota'] // Guarda-Chuva: os tiros que voam reto (os outros não têm direção para voltar)
const REFLECT_BOX = 24 // Guarda-Chuva: o lado da caixa de um tiro, para ver se a caixa do golpe o toca
const REFLECT_SPEED = 700 // Guarda-Chuva: velocidade do tiro rebatido (u/s)
const REFLECT_RADIUS = 14 // Guarda-Chuva: a caixa do tiro rebatido (acerta quem ela toca)
const MAX_BODY_SIZE = 1.5 // Trembolona: o personagem nunca passa de 50% maior

// ---------- atributos ----------

// Bônus de atributo dos itens da Loja (somam com os do getItemBonuses, em itemEffects.js):
// - Seringa de Trembolona: mais dano e golpe mais rápido (o tamanho está em getBodySize);
// - Cofrinho: cada grão guardado dá damagePerGrain de dano, até maxDamageBonus (gastar os grãos tira o bônus);
// - Esparadrapo: um coração vazio a mais (a vida máxima sobe e a vida atual não);
// - Garrafa Térmica: mais tempo de invencibilidade depois de levar dano.
export function getShopItemBonuses(run) {
  const bonuses = []
  const syringe = getEffect(run, 'seringa-de-trembolona')
  if (syringe?.damageBonus) bonuses.push({ stat: 'damage', add: syringe.damageBonus })
  if (syringe?.attackSpeedMultiplier) bonuses.push({ stat: 'attackSpeed', multiply: syringe.attackSpeedMultiplier })
  const piggyBank = getEffect(run, 'cofrinho')
  if (piggyBank?.damagePerGrain) {
    const bonus = Math.round(run.grains * piggyBank.damagePerGrain * 100) / 100 // arredonda: 0,1 x 3 não vira 0,30000000000000004
    bonuses.push({ stat: 'damage', add: Math.min(bonus, piggyBank.maxDamageBonus ?? Infinity) })
  }
  const plaster = getEffect(run, 'esparadrapo')
  if (plaster?.emptyHeartBonus) bonuses.push({ stat: 'maxHealth', add: plaster.emptyHeartBonus })
  const flask = getEffect(run, 'garrafa-termica')
  if (flask?.invincibilityBonusMs) bonuses.push({ stat: 'invincibilityMs', add: flask.invincibilityBonusMs })
  return bonuses
}

// ---------- tamanho (Seringa de Trembolona) ----------

// O tamanho do personagem (1 = normal) com os itens da lista: o desenho e a caixa que leva dano crescem; a caixa dos pés
// que anda e passa pelas portas não muda (senão ele não passaria nas portas). Recebe items e catalog (e não a run) para
// servir também ao desenho do parceiro no co-op.
export function getBodySize(items, catalog) {
  let size = 1
  for (const id of items) {
    const multiplier = catalog[id]?.effect?.sizeMultiplier
    if (multiplier) size *= multiplier
  }
  return Math.min(MAX_BODY_SIZE, size)
}

// Quanto a caixa que leva dano (os pés) cresce para cada lado com esse tamanho, em u
export function getHurtMargin(size) {
  return ((size - 1) * PLAYER_FEET_BOX.width) / 2
}

// ---------- Ímã de Geladeira: o que está no chão vem até o Tung ----------

// Grãos, garfos e corações no chão a até magnetRange do Tung andam até ele, a magnetSpeed u/s. O que ainda não apareceu
// (o prêmio do Fliperama) e o coração com a vida cheia (que não seria pego) ficam onde estão.
export function pullDrops(run, drops, position, stepMs, health, maxHealth) {
  const magnet = getEffect(run, 'ima-de-geladeira')
  if (!magnet?.magnetRange) return drops
  const step = ((magnet.magnetSpeed ?? 0) * stepMs) / 1000
  return drops.map((drop) => {
    const waiting = drop.appearMs !== undefined && drop.appearMs < 0
    if (waiting || (drop.kind === 'coracao' && health >= maxHealth)) return drop
    const dx = position.x - drop.x
    const dy = position.y - drop.y
    const distance = Math.hypot(dx, dy)
    if (distance === 0 || distance > magnet.magnetRange) return drop
    const move = Math.min(step, distance)
    return { ...drop, x: drop.x + (dx / distance) * move, y: drop.y + (dy / distance) * move }
  })
}

// ---------- Esparadrapo: sala limpa sem levar dano cura ----------

// Chamado a cada quadro. Enquanto a sala tem luta (não está limpa), guarda qual é (effects.fightRoomKey). Quando ela fica
// limpa, quem lutou nela e não levou dano nela ganha cleanRoomHeal (em meios corações, sem passar da vida máxima).
// Sala que já estava limpa ao entrar não conta. No co-op cada jogador tem o seu fightRoomKey; levar dano é o do grupo (hurtInRoom).
export function healOnCleanRoom(run, room, maxHealth) {
  const plaster = getEffect(run, 'esparadrapo')
  if (!plaster?.cleanRoomHeal) return run
  const key = `${run.floor.number}:${room.id}`
  if (!room.cleared) {
    return run.effects.fightRoomKey === key ? run : { ...run, effects: { ...run.effects, fightRoomKey: key } }
  }
  if (run.effects.fightRoomKey !== key) return run
  const effects = { ...run.effects, fightRoomKey: null }
  if (run.hurtInRoom || run.health <= 0) return { ...run, effects }
  return { ...run, effects, health: Math.min(maxHealth, run.health + plaster.cleanRoomHeal) }
}

// ---------- Guarda-Chuva: o golpe rebate os tiros ----------

// Um golpe acertou a caixa do golpe (hitbox): os tiros dos inimigos que voam reto e estão dentro dela somem e voltam como
// tiros do jogador (kind 'refletido', com dono), na direção contrária e dando reflectDamage. Chamado em cada quadro de
// acerto do golpe, junto do hitWithSwing.
export function reflectEnemyShots(run, hitbox) {
  const umbrella = getEffect(run, 'guarda-chuva')
  if (!umbrella?.reflectDamage || run.enemyShots.length === 0) return run
  const kept = []
  const reflected = []
  const flashes = []
  for (const shot of run.enemyShots) {
    const box = { x: shot.x - REFLECT_BOX / 2, y: shot.y - REFLECT_BOX / 2, width: REFLECT_BOX, height: REFLECT_BOX }
    if (!REFLECTABLE_SHOTS.includes(shot.kind) || !overlaps(hitbox, box)) {
      kept.push(shot)
      continue
    }
    flashes.push(createFlash('guarda-chuva', 'rebote', shot.x, shot.y))
    const speed = Math.hypot(shot.vx, shot.vy) || 1
    reflected.push({
      kind: 'refletido',
      slot: run.slot, // o dono (co-op): só a passada dele anda com o tiro
      x: shot.x,
      y: shot.y,
      vx: (-shot.vx / speed) * REFLECT_SPEED,
      vy: (-shot.vy / speed) * REFLECT_SPEED,
      damage: umbrella.reflectDamage,
    })
  }
  if (reflected.length === 0) return run
  return { ...run, enemyShots: kept, projectiles: [...run.projectiles, ...reflected], flashes: [...run.flashes, ...flashes] }
}

// ---------- grupo (co-op) ----------

// Todas as listas de itens do grupo: a do jogador da visão e a dos parceiros (no solo, só a dele)
function getGroupViews(run) {
  return [run, ...(run.partners ?? [])]
}

// ---------- Ampulheta: o tempo dos inimigos e dos tiros anda devagar ----------

// Levou dano: o tempo dos inimigos e dos tiros anda a timeScale por slowMs (effects.hourglassMs, que o updateEffectTimers gasta)
export function onSpecialItemsHurt(run) {
  const hourglass = getEffect(run, 'ampulheta')
  if (!hourglass?.slowMs) return run
  const flashes = [...run.flashes, createFlash('ampulheta', 'areia', run.player.x, run.player.y - 50)]
  return { ...run, flashes, effects: { ...run.effects, hourglassMs: hourglass.slowMs } }
}

// A velocidade do mundo dos inimigos e dos tiros (1 = normal). Vale para o grupo: basta um jogador estar com a Ampulheta ligada.
export function getWorldTimeScale(run) {
  let scale = 1
  for (const view of getGroupViews(run)) {
    const timeScale = run.catalog.ampulheta?.effect?.timeScale
    if (view.items.includes('ampulheta') && view.effects.hourglassMs > 0 && timeScale) scale = Math.min(scale, timeScale)
  }
  return scale
}

// ---------- Megafone: ao começar a luta, todos os inimigos ficam atordoados ----------

// Atordoa todos os alvos da lista (os inimigos que acabaram de entrar) pelo megaphone.stunMs do melhor Megafone do grupo.
// O chefe fica pouco tempo (stunTarget). Chamado ao entrar numa sala com inimigos e a cada onda do Palco.
export function stunOnFightStart(run, targets) {
  const stunMs = getMegaphoneMs(run)
  if (stunMs === 0) return targets
  return targets.map((target) => (target.enemyId ? stunTarget(target, stunMs) : target))
}

function getMegaphoneMs(run) {
  let stunMs = 0
  for (const view of getGroupViews(run)) {
    if (view.items.includes('megafone')) stunMs = Math.max(stunMs, run.catalog.megafone?.effect?.stunMs ?? 0)
  }
  return stunMs
}

// O grito do Megafone aparece em cima de cada inimigo atordoado (os efeitos visuais da entrada na sala ou da onda)
export function megaphoneFlashes(run, targets) {
  if (getMegaphoneMs(run) === 0) return []
  return targets.filter((target) => target.enemyId).map((target) => createFlash('megafone', 'grito', target.x, target.y - target.height / 2))
}

// ---------- Gorgonzola: o veneno passa para os vizinhos de quem morre envenenado ----------

// killed = os alvos que acabaram de morrer neste quadro. Quem estava envenenado passa o veneno (o mesmo tempo e dano) aos vivos
// a até poisonSpread dele; o veneno do morto some, então não passa de novo.
export function spreadPoison(run, killed) {
  const carriers = killed.filter((target) => target.poisonMs > 0)
  if (carriers.length === 0) return run
  const targets = run.targets.map((target) => {
    if (target.poisonMs > 0 && target.dead) return { ...target, poisonMs: 0 }
    return target
  })
  for (const dead of carriers) {
    for (let index = 0; index < targets.length; index++) {
      const near = targets[index]
      if (near.id === dead.id || !isTargetable(near) || Math.hypot(near.x - dead.x, near.y - dead.y) > dead.poisonSpread) continue
      targets[index] = poisonTarget(near, dead.poisonMs, dead.poisonDamage, dead.poisonSpread)
    }
  }
  return { ...run, targets }
}

// ---------- golpe: o começo e os tiros dos itens da Adega e do Palco ----------

const ROLL_BOX = 90 // Barril: o lado da caixa que acerta quem a rolada encosta
// Barril: a rolada deixa o Tung invencível só enquanto rola, e no máximo uma rolada a cada ROLL_GUARD_MS (contado do
// começo dela). Antes (até 2026-12-01) toda rolada protegia, com 150 ms de folga: com golpe rápido, ele nunca levava dano.
export const ROLL_GUARD_MS = 1500

const CORK_SPEED = 700 // Espumante: velocidade da rolha (u/s)
const CORK_RADIUS = 12 // Espumante: a caixa da rolha
const ECHO_BOX_PAD = 10 // Pandeiro: o quanto a caixa do eco passa da caixa do golpe

// Um golpe novo começou (depois de startSwing, que já contou o golpe): este golpe é uma rolada (Barril)? Solta a rolha (Espumante)?
// Vem o eco (Pandeiro)?
export function startSpecialSwing(run, forcedDirection = null) {
  const swing = { ...run.swing }
  const effects = { ...run.effects }
  const flashes = [...run.flashes]
  const direction = forcedDirection ?? run.player.attack?.direction ?? run.player.direction
  const barrel = getEffect(run, 'barril')
  if (barrel?.rollDistance) {
    swing.roll = true // a caixa do golpe não acerta: quem acerta é a rolada (hitWithRoll)
    // guarded: esta rolada deixa invencível (a última que deixou foi há ROLL_GUARD_MS ou mais)
    const guarded = !(effects.rollGuardMs > 0)
    if (guarded) effects.rollGuardMs = ROLL_GUARD_MS
    effects.roll = { direction, leftMs: barrel.rollMs, speed: barrel.rollDistance / (barrel.rollMs / 1000), guarded }
    flashes.push(createFlash('barril', 'poeira', run.player.x, run.player.y - 12)) // a poeira da arrancada
  }
  const sparkling = getEffect(run, 'espumante')
  if (sparkling?.standMs) {
    // A rolha sai no 1º golpe depois de ficar parado standMs, e só de novo depois de andar e ficar parado outra vez
    if (run.player.stoppedMs < sparkling.standMs) effects.corkSpent = false
    else if (!effects.corkSpent) {
      swing.corkReady = true
      effects.corkSpent = true
    }
  }
  if (getEffect(run, 'pandeiro')?.echoDelayMs) swing.echoReady = true
  return { ...run, swing, effects, flashes }
}

// No quadro de acerto do golpe (hitbox): sai a rolha do Espumante (uma por golpe) e fica marcado o eco do Pandeiro
export function fireSpecialShots(run, hitbox, direction, stats) {
  const shots = []
  const flashes = []
  let swing = run.swing
  const sparkling = getEffect(run, 'espumante')
  if (sparkling && swing.corkReady && !swing.corkFired) {
    const vector = DIRECTION_VECTORS[direction]
    shots.push({
      kind: 'rolha',
      slot: run.slot, // o dono (co-op): só a passada dele anda com a rolha
      x: hitbox.x + hitbox.width / 2,
      y: hitbox.y + hitbox.height / 2,
      vx: vector.x * CORK_SPEED,
      vy: vector.y * CORK_SPEED,
      damage: sparkling.corkDamage,
      push: sparkling.corkPush,
    })
    swing = { ...swing, corkFired: true }
    flashes.push(createFlash('espumante', 'estouro', hitbox.x + hitbox.width / 2, hitbox.y + hitbox.height / 2))
  }
  const tambourine = getEffect(run, 'pandeiro')
  if (tambourine && swing.echoReady && !swing.echoFired) {
    // O eco bate na mesma caixa, depois de echoDelayMs, só com o dano (sem os efeitos dos outros itens). No giro do Bambolê, o eco
    // gira junto: bate em volta do Tung (no alcance do giro), e não só na frente.
    const spin = swing.spin ? getEffect(run, 'bambole') : null
    const area = spin ? spin.spinRange * stats.attackArea : 0
    const echoBox = spin
      ? { x: run.player.x - area, y: run.player.y - area - 54, width: area * 2, height: area * 2 }
      : hitbox
    shots.push({
      kind: 'eco',
      slot: run.slot,
      box: { x: echoBox.x - ECHO_BOX_PAD, y: echoBox.y - ECHO_BOX_PAD, width: echoBox.width + 2 * ECHO_BOX_PAD, height: echoBox.height + 2 * ECHO_BOX_PAD },
      leftMs: tambourine.echoDelayMs,
      damage: stats.damage * tambourine.echoDamageMultiplier,
    })
    swing = { ...swing, echoFired: true }
  }
  if (shots.length === 0) return run
  return { ...run, projectiles: [...run.projectiles, ...shots], swing, flashes: [...run.flashes, ...flashes] }
}

// ---------- Barril: a rolada ----------

// Um quadro da rolada: o Tung anda na direção do golpe (parando nas paredes e obstáculos). Na rolada que protege
// (roll.guarded, veja ROLL_GUARD_MS), fica invencível até ela acabar, sem folga depois.
// Devolve { player, effects }. Sem rolada, nada muda.
export function stepRoll(player, effects, deltaSeconds, solids) {
  const roll = effects.roll
  if (!roll) return { player, effects }
  const stepMs = deltaSeconds * 1000
  const vector = DIRECTION_VECTORS[roll.direction]
  const moved = moveRoomPlayer(player, vector, Math.min(deltaSeconds, roll.leftMs / 1000), roll.speed / ROOM_PLAYER_SPEED, solids)
  const left = roll.leftMs - stepMs
  return {
    player: { ...player, x: moved.x, y: moved.y, invincibleMs: roll.guarded ? Math.max(player.invincibleMs, left) : player.invincibleMs },
    effects: { ...effects, roll: left > 0 ? { ...roll, leftMs: left } : null },
  }
}

// A rolada acerta (uma vez por golpe) quem a caixa em volta do Tung encosta, com rollDamageMultiplier do dano; o caminho de
// acerto é o do golpe normal (hitTargets), então o God solta a luz e o Sabor, o respingo.
export function hitWithRoll(run, stats, solids) {
  const barrel = getEffect(run, 'barril')
  if (!barrel?.rollDistance || !run.effects.roll) return run
  const { x, y } = run.player
  const box = { x: x - ROLL_BOX / 2, y: y - ROLL_BOX, width: ROLL_BOX, height: ROLL_BOX }
  const indexes = findSwingHits(run.targets, box, run.swing.hitIds, run.player, solids)
  return hitTargets(run, indexes, run.effects.roll.direction, stats, barrel.rollDamageMultiplier)
}

// ---------- Guitarra: segurar a seta carrega o acorde ----------

const CHORD_CONE = 0.7 // Guitarra: o cone do acorde (cosseno do ângulo: 0,7 = 45 graus para cada lado)
const CHORD_FLASH_MS = 350 // Guitarra: quanto tempo o desenho do acorde fica na tela

// Chamado antes de o jogador agir. Com a Guitarra, segurar a seta NÃO bate: carrega (effects.charge = { ms, direction, maxMs }), e o golpe só
// sai quando a barra de carga enche (chargeMaxMs): aí sai o acorde na hora (effects.chord) e a carga recomeça se a seta continuar apertada.
// Soltar a seta antes de a barra encher cancela a carga: nenhum golpe sai.
// Devolve { run, attackDirection }: a direção que o golpe normal deve receber neste quadro (sempre null com a Guitarra).
export function chargeGuitar(run, attackDirection, stepMs) {
  const guitar = getEffect(run, 'guitarra')
  if (!guitar?.chargeMaxMs || run.player.dead) return { run, attackDirection }
  const charge = run.effects.charge
  if (!attackDirection) {
    // Soltou a seta antes de encher: a carga some, sem golpe
    return { run: charge ? { ...run, effects: { ...run.effects, charge: null } } : run, attackDirection: null }
  }
  if (run.player.attack || run.player.hurt) return { run, attackDirection: null } // não carrega no meio de um golpe nem no dano
  const ms = Math.min(guitar.chargeMaxMs, (charge?.ms ?? 0) + stepMs)
  if (ms >= guitar.chargeMaxMs) {
    // A barra encheu: o acorde sai agora, com o dano cheio
    const effects = { ...run.effects, charge: null, chord: { direction: attackDirection, multiplier: guitar.chordDamageMultiplier } }
    return { run: { ...run, effects }, attackDirection: null }
  }
  // maxMs vai junto para o desenho da barra de carga (drawChargeBar lê effects.charge de qualquer item que carregue)
  const next = { ms, direction: attackDirection, maxMs: guitar.chargeMaxMs }
  return { run: { ...run, effects: { ...run.effects, charge: next } }, attackDirection: null }
}

// O acorde saiu neste quadro (effects.chord): acerta quem está no cone de chordRange u na direção dele, por um golpe novo
// Onde o acorde acerta (effects.chord, ou null sem acorde): o alcance, a caixa comprida na direção dele e o quanto o cone abre (coseno do
// ângulo). Com o Arpão, o acorde vira um raio: alcança mais longe (a metade do aumento da estocada) e o cone fecha na mesma proporção da
// largura da estocada. Serve ao acorde (fireChord) e também ao que ele quebra e abre (obstáculos, tambor e a parede da Adega, no run.js).
export function getChordGeometry(run) {
  const chord = run.effects.chord
  if (!chord) return null
  const guitar = getEffect(run, 'guitarra')
  const harpoon = getEffect(run, 'arpao')
  const vector = DIRECTION_VECTORS[chord.direction]
  const { x, y } = run.player
  let range = guitar?.chordRange ?? 0
  let cone = CHORD_CONE
  if (harpoon?.thrustReach) {
    range *= 1 + (harpoon.thrustReach - 1) / 2
    cone = Math.cos((Math.PI / 4) * (harpoon.thrustWidth ?? 1))
  }
  const thickness = range / 1.25 * (harpoon?.thrustWidth ?? 1)
  const horizontal = chord.direction === 'left' || chord.direction === 'right'
  const box = {
    x: horizontal ? (vector.x > 0 ? x : x - range) : x - thickness / 2,
    y: horizontal ? y - thickness / 2 - 30 : (vector.y > 0 ? y - 60 : y - range),
    width: horizontal ? range : thickness,
    height: horizontal ? thickness : range + 60,
  }
  return { chord, vector, range, cone, box }
}

export function fireChord(run, stats, solids = []) {
  const chord = run.effects.chord
  if (!chord) return run
  const { vector, range, cone, box } = getChordGeometry(run)
  const { x, y } = run.player
  // O acorde é um golpe de verdade para os outros itens e SOMA com todos os efeitos deles: conta no ritmo (Estalinhos, Estilingue, Coco),
  // sorteia o crítico (Lupa), a emboscada (Capuz), o raio (Elixir), o golpe de trás (Retrovisor), o giro (Bambolê), a banana (Bumerangue), a
  // rolada (Barril), a rolha (Espumante) e o eco (Pandeiro); cada acerto leva o veneno, o medo, o puxão, a marca, a luz do God e o respingo do
  // Sabor. O dano de ×3 (chordMultiplier) multiplica a soma de todos os bônus de dano do golpe.
  let next = { ...run, effects: { ...run.effects, chord: null } }
  next = startSwing(next, true, stats)
  next = startGodSwing(next)
  next = startSpecialSwing(next, chord.direction)
  next = { ...next, swing: { ...next.swing, chordMultiplier: chord.multiplier } }
  // A caixa do acorde (comprida, na direção dele): ela acerta pelo caminho do golpe normal e solta os tiros dos itens
  next = hitWithSwing(next, box, chord.direction, stats, solids)
  next = fireGodShots(next, box, chord.direction)
  next = reflectEnemyShots(next, box)
  next = fireSpecialShots(next, box, chord.direction, stats)
  // O resto do cone (quem a caixa não pegou) leva o acorde também, pelo mesmo caminho de acerto
  const indexes = []
  for (let index = 0; index < next.targets.length; index++) {
    const target = next.targets[index]
    if (!isTargetable(target) || next.swing.hitIds.includes(target.id)) continue
    const dx = target.x - x
    const dy = target.y - target.height / 2 - (y - 50)
    const distance = Math.hypot(dx, dy)
    if (distance > range + target.width / 2) continue
    if (distance > 0 && (dx * vector.x + dy * vector.y) / distance < cone) continue
    indexes.push(index)
  }
  const flash = { ...createDrawnFlash('acorde', x, y - 50, range, CHORD_FLASH_MS), angle: Math.atan2(vector.y, vector.x), cone: Math.acos(cone) }
  const notes = createFlash('guitarra', 'notas', x, y - 70)
  next = { ...next, flashes: [...next.flashes, flash, notes] }
  next = hitTargets(next, indexes, chord.direction, stats, 1)
  return endSwing(next)
}

// ---------- tiros e ecos dos itens ----------

// Anda com os tiros do jogador da visão: o tiro rebatido do Guarda-Chuva e a rolha do Espumante voam reto e somem na parede ou no 1º
// alvo (a rolha empurra); o eco do Pandeiro espera echoDelayMs e bate na caixa dele (só o dano). Os de outro jogador, na passada dele.
export function updateSpecialShots(run, deltaSeconds) {
  const mine = (shot) => shot.slot === run.slot && ['refletido', 'rolha', 'eco'].includes(shot.kind)
  if (!run.projectiles.some(mine)) return run
  const targets = [...run.targets]
  const projectiles = []
  const flashes = [...run.flashes]
  for (const shot of run.projectiles) {
    if (!mine(shot)) {
      projectiles.push(shot) // os outros projéteis andam nas funções deles; os de outro jogador, na passada dele
      continue
    }
    if (shot.kind === 'eco') {
      const leftMs = shot.leftMs - deltaSeconds * 1000
      if (leftMs > 0) {
        projectiles.push({ ...shot, leftMs })
        continue
      }
      for (let index = 0; index < targets.length; index++) {
        if (isTargetable(targets[index]) && overlaps(shot.box, getTargetBox(targets[index]))) targets[index] = damageTarget(targets[index], shot.damage)
      }
      flashes.push(createFlash('pandeiro', 'tilintar', shot.box.x + shot.box.width / 2, shot.box.y + shot.box.height / 2))
      continue
    }
    const x = shot.x + shot.vx * deltaSeconds
    const y = shot.y + shot.vy * deltaSeconds
    if (x < ROOM_FLOOR.left || x > ROOM_FLOOR.right || y < ROOM_FLOOR.top || y > ROOM_FLOOR.bottom) continue // chegou na parede
    const radius = shot.kind === 'rolha' ? CORK_RADIUS : REFLECT_RADIUS
    const box = { x: x - radius, y: y - radius, width: radius * 2, height: radius * 2 }
    const hitIndex = targets.findIndex((target) => isTargetable(target) && overlaps(box, getTargetBox(target)))
    if (hitIndex !== -1) {
      targets[hitIndex] = damageTarget(targets[hitIndex], shot.damage)
      if (shot.push) {
        const speed = Math.hypot(shot.vx, shot.vy) || 1
        targets[hitIndex] = pushTarget(targets[hitIndex], shot.vx / speed, shot.vy / speed, shot.push)
      }
      continue // o tiro some ao acertar
    }
    projectiles.push({ ...shot, x, y })
  }
  return { ...run, targets, projectiles, flashes }
}

// ---------- Sapato de Sapateado: pegadas que machucam ----------

const PRINT_SPACING = 56 // Sapato: uma pegada nova a cada tanto que o Tung anda (u)
const PRINT_REACH = 36 // Sapato: o inimigo a até esta distância da pegada a pisa

// Anda com as pegadas do jogador da visão (kind 'pegada': somem depois de printMs e dão printDamage a cada printTickMs em quem as pisa)
// e deixa uma nova a cada PRINT_SPACING u andados. Sem o item, nada.
export function updateFootprints(run, stepMs) {
  const shoe = getEffect(run, 'sapato-de-sapateado')
  if (!shoe?.printMs || run.player.dead) return run
  const targets = [...run.targets]
  const prints = []
  const others = []
  const flashes = [...run.flashes]
  // Quanto falta para cada inimigo poder levar o dano das pegadas de novo: uma conta só por inimigo (pisar em várias pegadas juntas
  // não soma o dano)
  const waits = {}
  for (const [id, ms] of Object.entries(run.effects.printWaits ?? {})) if (ms > stepMs) waits[id] = ms - stepMs
  for (const shot of run.projectiles) {
    if (shot.kind !== 'pegada' || shot.slot !== run.slot) {
      others.push(shot)
      continue
    }
    const ageMs = shot.ageMs + stepMs
    if (ageMs >= shoe.printMs) continue
    for (let index = 0; index < targets.length; index++) {
      const target = targets[index]
      if (!isTargetable(target) || target.flying || waits[target.id] !== undefined) continue
      if (Math.hypot(target.x - shot.x, target.y - shot.y) > PRINT_REACH) continue
      targets[index] = damageTarget(target, shoe.printDamage)
      waits[target.id] = shoe.printTickMs
    }
    prints.push({ ...shot, ageMs })
  }
  // Uma pegada nova: o Tung andou PRINT_SPACING u desde a última (effects.lastPrint)
  let effects = { ...run.effects, printWaits: waits }
  const last = effects.lastPrint
  if (!last || Math.hypot(run.player.x - last.x, run.player.y - last.y) >= PRINT_SPACING) {
    if (last && run.player.stoppedMs === 0) {
      prints.push({ kind: 'pegada', slot: run.slot, x: run.player.x, y: run.player.y, ageMs: 0 })
      flashes.push(createFlash('sapato-de-sapateado', 'batida', run.player.x, run.player.y - 6))
    }
    effects = { ...effects, lastPrint: { x: run.player.x, y: run.player.y } }
  }
  return { ...run, targets, projectiles: [...others, ...prints], effects, flashes }
}

// ---------- Globo de Espelho: raios que giram ----------

const MIRROR_LIFT = 60 // Globo: os raios saem do meio do corpo do Tung
const MIRROR_STEP = 20 // Globo: de quantos em quantos u se testa se o raio encosta no alvo
const MIRROR_PAD = 10 // Globo: o alvo conta um pouco maior que a caixa dele

// Com inimigos vivos na sala, mirrorRays raios giram em volta do Tung (uma volta em mirrorTurnMs) e dão mirrorDamage a cada
// mirrorTickMs em quem cruzam. As pontas ficam em effects.mirrorRays (o desenho lê de lá); sem inimigos, os raios somem.
export function updateMirrorBall(run, stepMs) {
  const ball = getEffect(run, 'globo-de-espelho')
  if (!ball?.mirrorRays || run.player.dead) return run
  const fighting = run.targets.some((target) => target.enemyId && !target.dead)
  if (!fighting) return run.effects.mirrorRays ? { ...run, effects: { ...run.effects, mirrorRays: null } } : run
  const angle = ((run.effects.mirrorAngle ?? 0) + (stepMs / ball.mirrorTurnMs) * Math.PI * 2) % (Math.PI * 2)
  const origin = { x: run.player.x, y: run.player.y - MIRROR_LIFT }
  const rays = []
  for (let i = 0; i < ball.mirrorRays; i++) {
    const rayAngle = angle + (i * Math.PI * 2) / ball.mirrorRays
    rays.push({ x0: origin.x, y0: origin.y, x1: origin.x + Math.cos(rayAngle) * ball.mirrorRange, y1: origin.y + Math.sin(rayAngle) * ball.mirrorRange })
  }
  const waits = {}
  for (const [id, ms] of Object.entries(run.effects.mirrorWaits ?? {})) if (ms > stepMs) waits[id] = ms - stepMs
  const targets = [...run.targets]
  const flashes = [...run.flashes]
  for (let index = 0; index < targets.length; index++) {
    const target = targets[index]
    if (!isTargetable(target) || waits[target.id] !== undefined || !rays.some((ray) => rayTouches(ray, target))) continue
    targets[index] = damageTarget(target, ball.mirrorDamage)
    waits[target.id] = ball.mirrorTickMs
    flashes.push(createFlash('globo-de-espelho', 'brilho', target.x, target.y - target.height / 2))
  }
  return { ...run, targets, flashes, effects: { ...run.effects, mirrorAngle: angle, mirrorRays: rays, mirrorWaits: waits } }
}

// O raio (de x0,y0 a x1,y1) encosta na caixa do alvo? (testa pontos ao longo dele)
function rayTouches(ray, target) {
  const box = getTargetBox(target)
  const length = Math.hypot(ray.x1 - ray.x0, ray.y1 - ray.y0)
  for (let d = 0; d <= length; d += MIRROR_STEP) {
    const x = ray.x0 + ((ray.x1 - ray.x0) * d) / length
    const y = ray.y0 + ((ray.y1 - ray.y0) * d) / length
    if (x >= box.x - MIRROR_PAD && x <= box.x + box.width + MIRROR_PAD && y >= box.y - MIRROR_PAD && y <= box.y + box.height + MIRROR_PAD) return true
  }
  return false
}
