import { BOSS_STUN_MS } from '../data/bossBehavior.js'
import { isLineBlocked, moveAndCollide, overlaps } from './collision.js'

// Alvo: tudo o que o golpe e os efeitos dos itens podem acertar. Hoje é só o alvo de treino (F3 + T, só no
// npm run dev); na issue dos inimigos, cada inimigo vai ser um alvo também, e os efeitos passam a valer neles.
// Funções puras (sem React, sem canvas), para testar com node:test. Tempos em ms, distâncias em unidades da sala.
// A posição (x, y) é o meio da base do alvo (os "pés"), como a do jogador. Dano em pontos (veja characterStats.js).

export const DAMAGE_TEXT_MS = 700 // os números de dano sobem e somem neste tempo
export const POISON_TICK_MS = 1000 // o veneno tira o dano dele a cada tanto tempo
export const PUSH_MS = 150 // o empurrão percorre a distância toda neste tempo
export const TRAINING_HEALTH = 30 // vida do alvo de treino (10 golpes de 3)
export const TRAINING_RESPAWN_MS = 1000 // o alvo de treino volta com a vida cheia este tempo depois de morrer
const TRAINING_SIZE = { width: 56, height: 120 } // caixa que o golpe acerta
const BASE_BOX = { width: 44, height: 18 } // caixa da base: é ela que bate nas paredes e nos obstáculos no empurrão

export function createTarget({ id, x, y, width, height, health }) {
  return {
    id,
    x,
    y,
    width,
    height,
    health,
    maxHealth: health,
    dead: false,
    deadMs: 0, // há quanto tempo morreu
    slowMs: 0, // lento: ms que faltam
    slowMultiplier: 1, // velocidade enquanto está lento (0,5 = metade)
    whiskyMs: 0, // respingo de whisky do Sabor: ms que faltam (só desenho: tinge e pinga; a lentidão é o slowMs)
    stunMs: 0, // preso: ms que faltam (não anda nem ataca)
    stunImmuneMs: 0, // ms até poder ser preso de novo (Muçarela)
    markMs: 0, // Colher de Pau: ms que faltam da marca (o próximo golpe leva dano a mais)
    hurtMs: Infinity, // ms desde o último dano (a animação "dano" dos inimigos toca no começo)
    push: null, // empurrão: { x, y } em u/s e os ms que faltam
    damageTexts: [], // { amount, ageMs }: números de dano subindo
  }
}

// Alvo de treino: parado, com vida 30. Ao morrer, volta com a vida cheia TRAINING_RESPAWN_MS depois,
// no lugar onde foi posto (home), mesmo que tenha sido empurrado.
export function createTrainingTarget(position) {
  const target = createTarget({ id: 'treino', x: position.x, y: position.y, ...TRAINING_SIZE, health: TRAINING_HEALTH })
  return { ...target, training: true, home: { x: position.x, y: position.y } }
}

// Fundura máxima (u) da caixa que o golpe e as lascas acertam, contada dos pés para cima: a do inimigo comum mais alto
// (o Fenicottero, 136 u). Na sala vista de cima, a altura do desenho também vira fundura: sem o limite, o golpe para
// baixo acertava a cabeça de um chefe alto (o Tralalero tem 354 u) estando quase 400 u acima dos pés dele.
// Os inimigos comuns e o alvo de treino cabem no limite e não mudam; só os chefes ficam com a caixa mais baixa.
export const MAX_HIT_DEPTH = 136

// Caixa que o golpe acerta: a largura do corpo e, na altura, o corpo até MAX_HIT_DEPTH
export function getTargetBox(target) {
  const height = Math.min(target.height, MAX_HIT_DEPTH)
  return { x: target.x - target.width / 2, y: target.y - height, width: target.width, height }
}

// Caixa da base (os pés): é ela que bate nas paredes e nos obstáculos, no empurrão e quando o inimigo anda.
// O chefe tem uma base maior (target.base, veja bosses.js); os outros usam BASE_BOX.
export function getBaseBox(target) {
  const size = target.base ?? BASE_BOX
  return { x: target.x - size.width / 2, y: target.y - size.height, width: size.width, height: size.height }
}

// Dá para acertar o alvo? Morto não, escondido também não (a Polpetta debaixo do molho) e invencível também não (o
// Tralalero trocando de fase): nenhum golpe, lasca, raio, onda, poça ou empurrão chega nele
export function isTargetable(target) {
  return !target.dead && !target.hidden && !target.invincible
}

// Tira `amount` pontos de vida e mostra o número. Com 0 de vida o alvo morre; morto, não leva mais dano.
// Com o escudo de vapor da Moka (shielded), o dano não passa: o escudo some no lugar.
export function damageTarget(target, amount) {
  if (!isTargetable(target)) return target
  if (target.shielded) return { ...target, shielded: false }
  const health = Math.max(0, target.health - amount)
  const damageTexts = [...target.damageTexts, { amount, ageMs: 0 }]
  return { ...target, health, dead: health === 0, deadMs: 0, hurtMs: 0, damageTexts }
}

// Fica lento por `ms`, andando a `multiplier` da velocidade. Se já estava lento, vale o tempo maior e a lentidão MAIS
// FORTE (a menor velocidade): o respingo do Sabor (0,6) e a poça da Concha (0,5 ou 0,4) não se somam, vale a mais forte.
// Limite: só guardamos uma velocidade; se a mais forte acabar antes, a mais fraca só volta quando o tempo todo acabar.
export function slowTarget(target, multiplier, ms) {
  if (!isTargetable(target)) return target
  const slowMultiplier = target.slowMs > 0 ? Math.min(target.slowMultiplier, multiplier) : multiplier
  return { ...target, slowMultiplier, slowMs: Math.max(target.slowMs, ms) }
}

// Fica preso por `ms`: não anda nem ataca. Se já estava preso, vale o tempo maior.
// immuneMs: depois de preso, só pode ser preso de novo passado esse tempo (contado agora); até lá, nada muda.
// O chefe fica preso no máximo BOSS_STUN_MS.
export function stunTarget(target, ms, immuneMs = 0) {
  if (!isTargetable(target) || target.stunImmuneMs > 0) return target
  const stunMs = target.boss ? Math.min(ms, BOSS_STUN_MS) : ms
  return { ...target, stunMs: Math.max(target.stunMs, stunMs), stunImmuneMs: immuneMs }
}

// Veneno (Gorgonzola): o alvo perde `damage` de vida por segundo durante `ms`; o veneno pode passar para quem está a até `spreadRange` se ele
// morrer envenenado (itensEspeciais.js). Envenenar de novo renova o tempo. O chefe também se envenena.
export function poisonTarget(target, ms, damage, spreadRange) {
  if (!isTargetable(target)) return target
  return { ...target, poisonMs: ms, poisonDamage: damage, poisonSpread: spreadRange }
}

// Medo (Lanterna): o alvo foge do Tung por `ms`; de novo só depois de `immuneMs` (contado agora). O chefe não foge.
export function scareTarget(target, ms, immuneMs = 0) {
  if (!isTargetable(target) || target.boss || target.fearImmuneMs > 0) return target
  return { ...target, fearMs: Math.max(target.fearMs ?? 0, ms), fearImmuneMs: immuneMs }
}

// Empurrão: desliza `distance` na direção (directionX, directionY) em PUSH_MS, parando no que bloqueia.
// A direção tem tamanho 1: { x: 1, y: 0 } empurra para a direita.
// wallDamage = dano a mais se ele bater numa parede ou obstáculo no caminho (Rolo de Bronze); 0 = nenhum.
export function pushTarget(target, directionX, directionY, distance, wallDamage = 0) {
  // O chefe não é empurrado: empurrado, ele para de agir e ficaria sem reação enquanto o Tung bate
  if (!isTargetable(target) || target.boss) return target
  const speed = distance / (PUSH_MS / 1000)
  return { ...target, push: { x: directionX * speed, y: directionY * speed, ms: PUSH_MS, wallDamage } }
}

// Os números de dano envelhecem e somem depois de DAMAGE_TEXT_MS
function ageDamageTexts(texts, stepMs) {
  const aged = []
  for (const text of texts) {
    const ageMs = text.ageMs + stepMs
    if (ageMs < DAMAGE_TEXT_MS) aged.push({ ...text, ageMs })
  }
  return aged
}

// O alvo de treino volta no lugar de onde saiu, com a vida cheia e sem efeitos
function respawn(target) {
  return {
    ...target,
    x: target.home.x,
    y: target.home.y,
    health: target.maxHealth,
    dead: false,
    deadMs: 0,
    slowMs: 0,
    slowMultiplier: 1,
    whiskyMs: 0,
    stunMs: 0,
    stunImmuneMs: 0,
    markMs: 0,
    push: null,
  }
}

// Avança o alvo um quadro: os tempos de lento e preso diminuem, o empurrão anda (parando no que bloqueia),
// os números de dano sobem e o alvo de treino volta TRAINING_RESPAWN_MS depois de morrer.
// Se o empurrão bate em alguma coisa, bumped fica true neste quadro (e o alvo leva o wallDamage do empurrão).
// solids: as caixas que bloqueiam o empurrão (as paredes e os obstáculos da sala, veja getRoomSolids).
export function updateTarget(target, deltaSeconds, solids) {
  const stepMs = deltaSeconds * 1000
  let next = {
    ...target,
    slowMs: Math.max(0, target.slowMs - stepMs),
    whiskyMs: Math.max(0, target.whiskyMs - stepMs),
    stunMs: Math.max(0, target.stunMs - stepMs),
    stunImmuneMs: Math.max(0, target.stunImmuneMs - stepMs),
    markMs: Math.max(0, target.markMs - stepMs),
    hurtMs: target.hurtMs + stepMs,
    damageTexts: ageDamageTexts(target.damageTexts, stepMs),
    bumped: false,
  }
  if (next.slowMs === 0) next.slowMultiplier = 1
  // Medo (Lanterna) e veneno (Gorgonzola): só existem nos alvos que os pegaram (campos opcionais)
  if (target.fearMs > 0) next.fearMs = Math.max(0, target.fearMs - stepMs)
  if (target.fearImmuneMs > 0) next.fearImmuneMs = Math.max(0, target.fearImmuneMs - stepMs)
  if (target.poisonMs > 0 && !target.dead) {
    next.poisonMs = Math.max(0, target.poisonMs - stepMs)
    next.poisonTickMs = (target.poisonTickMs ?? 0) + stepMs
    if (next.poisonTickMs >= POISON_TICK_MS) {
      next.poisonTickMs -= POISON_TICK_MS
      next = damageTarget(next, target.poisonDamage ?? 1)
    }
  }

  if (target.push) {
    const seconds = Math.min(stepMs, target.push.ms) / 1000
    const box = getBaseBox(target)
    const dx = target.push.x * seconds
    const dy = target.push.y * seconds
    const moved = moveAndCollide(box, dx, dy, solids)
    next.x = moved.x + box.width / 2
    next.y = moved.y + box.height
    // Bateu em alguma coisa (andou menos que o pedido) ou o tempo acabou: o empurrão para
    const blocked = moved.x !== box.x + dx || moved.y !== box.y + dy
    const ms = target.push.ms - stepMs
    next.push = blocked || ms <= 0 ? null : { ...target.push, ms }
    if (blocked) {
      next.bumped = true
      if (target.push.wallDamage > 0) next = damageTarget(next, target.push.wallDamage)
    }
  }

  if (target.dead) {
    next.deadMs = target.deadMs + stepMs
    if (target.training && next.deadMs >= TRAINING_RESPAWN_MS) return respawn(next)
  }
  return next
}

export function updateTargets(targets, deltaSeconds, solids) {
  const next = []
  for (const target of targets) next.push(updateTarget(target, deltaSeconds, solids))
  return next
}

// Posições (na lista) dos alvos vivos que a caixa do golpe (hitbox) toca e que ainda não levaram dano DESTE golpe
// (hitIds). Assim cada alvo é acertado uma vez por golpe, mesmo com a caixa ativa por vários quadros.
// O golpe não atravessa obstáculo: com `origin` (os pés de quem bate), o alvo só conta se a linha até os pés dele não
// passa por dentro de nenhum dos `solids` (obstáculos e pedestais). Quem voa está no ar, por cima deles: sempre conta.
// Quem chama aplica o dano e os efeitos dos itens (itemEffects.js).
export function findSwingHits(targets, hitbox, hitIds, origin = null, solids = []) {
  const indexes = []
  for (let index = 0; index < targets.length; index++) {
    const target = targets[index]
    if (!isTargetable(target) || hitIds.includes(target.id) || !overlaps(hitbox, getTargetBox(target))) continue
    if (origin && !target.flying && isLineBlocked(origin, target, solids)) continue
    indexes.push(index)
  }
  return indexes
}

// Alvos vivos a até `range` do ponto (x, y) (medido até a base de cada um)
export function findTargetsNear(targets, x, y, range) {
  const indexes = []
  for (let index = 0; index < targets.length; index++) {
    const target = targets[index]
    if (isTargetable(target) && Math.hypot(target.x - x, target.y - y) <= range) indexes.push(index)
  }
  return indexes
}

// Os alvos que morreram entre `before` e `after` (a mesma lista, um quadro depois): os abates do quadro.
// O alvo de treino que voltou (estava morto e ficou vivo) não conta.
export function findNewKills(before, after) {
  const killed = []
  for (let index = 0; index < after.length; index++) {
    if (before[index] && !before[index].dead && after[index].dead) killed.push(after[index])
  }
  return killed
}
