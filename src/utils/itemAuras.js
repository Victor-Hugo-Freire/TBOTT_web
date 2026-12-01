import { overlaps } from './collision.js'
import { createDrawnFlash, findNearestTarget, getEffect, getTargetCenter } from './itemEffects.js'
import { damageTarget, getTargetBox, isTargetable } from './targets.js'

// Coisas dos itens que andam sozinhas seguindo o jogador (leva C, Sala do God): a Auréola (um orbe de luz em órbita) e a
// Pomba da Paz (um familiar que bica). Funções puras, para testar com node:test.
//
// Dono no co-op: o estado de cada uma fica em run.effects, que é de cada jogador (PLAYER_KEYS em coopRun.js). Assim ela
// anda na passada do dono (updateAuras roda nas duas passadas, veja run.js), segue a posição dele, vai no snapshot junto
// com ele e some com ele em removePlayer, sem precisar de slot. Só os alvos (o mundo) são do grupo.

const HALO_FLATTEN = 0.6 // Auréola: a órbita é uma elipse achatada (o chão visto de cima), como o aro do Bambolê
export const HALO_LIFT = 50 // Auréola: o orbe gira na altura do meio do corpo (u acima dos pés)
const HALO_RADIUS = 14 // Auréola: a caixa do orbe (acerta quem ela toca)
const HALO_BLOCK_RANGE = 28 // Auréola: o tiro a até esta distância do ponto do chão embaixo do orbe é bloqueado
// Auréola: os tiros que ela bloqueia, os que voam reto (o caroço do Pistacchio, as notas do Tralalero e as gotas da
// Ballerina). A pizza (em arco), a bomba (cai do alto), as raízes (do chão), o anel de vapor e a banana do chefe passam.
const HALO_BLOCKS = ['caroco', 'nota', 'gota']
const HALO_SPARK_MS = 250 // Auréola: o brilho quando ela bloqueia um tiro (só desenho)
const HALO_SPARK_RANGE = 30

// Pomba: onde ela fica, em relação aos pés do dono: no ar, acima e à esquerda da cabeça (sem cobrir o personagem)
export const DOVE_HOME = { x: -80, y: -150 }
const DOVE_REACH = 20 // Pomba: a esta distância do meio do alvo ela bica

// Um quadro da Auréola e da Pomba do jogador desta passada (o jogador da visão)
export function updateAuras(run, stepMs) {
  let next = updateHalo(run, stepMs)
  next = updateDove(next, stepMs)
  return next
}

// ---------- Auréola ----------

// Onde o orbe está agora, a partir do ângulo: ground = o ponto do chão embaixo dele (bloqueia tiros), body = onde ele é
// desenhado e acerta (HALO_LIFT acima do chão)
export function getHaloPoints(player, halo) {
  const x = player.x + halo.dx
  const groundY = player.y + halo.dy
  return { ground: { x, y: groundY }, body: { x, y: groundY - HALO_LIFT } }
}

// O orbe gira orbitMs por volta, a orbitRadius dos pés. Quem ele toca leva orbDamage (cada alvo no máximo a cada
// orbTickMs). Ele também some com os tiros de HALO_BLOCKS que encostam nele. Sem o item, o estado fica null.
function updateHalo(run, stepMs) {
  const halo = getEffect(run, 'aureola')
  if (!halo?.orbitMs) return run.effects.halo ? { ...run, effects: { ...run.effects, halo: null } } : run
  const angle = (run.effects.halo?.angle ?? 0) + (Math.PI * 2 * stepMs) / halo.orbitMs
  const state = {
    angle: angle % (Math.PI * 2),
    dx: Math.cos(angle) * halo.orbitRadius,
    dy: Math.sin(angle) * halo.orbitRadius * HALO_FLATTEN,
    hits: [], // { id, ms }: os alvos que ele acertou há pouco e os ms até poder acertar de novo
  }
  for (const hit of run.effects.halo?.hits ?? []) {
    if (hit.ms > stepMs) state.hits.push({ id: hit.id, ms: hit.ms - stepMs })
  }
  const { ground, body } = getHaloPoints(run.player, state)

  // Acerta quem o orbe toca (só dano: não solta a luz do God nem o respingo do Sabor)
  const targets = [...run.targets]
  const box = { x: body.x - HALO_RADIUS, y: body.y - HALO_RADIUS, width: 2 * HALO_RADIUS, height: 2 * HALO_RADIUS }
  for (let index = 0; index < targets.length; index++) {
    const target = targets[index]
    if (!isTargetable(target) || state.hits.some((hit) => hit.id === target.id) || !overlaps(box, getTargetBox(target))) continue
    targets[index] = damageTarget(target, halo.orbDamage)
    state.hits.push({ id: target.id, ms: halo.orbTickMs })
  }

  // Bloqueia os tiros dos inimigos que voam reto (o tiro some, com um brilho)
  const enemyShots = []
  const flashes = [...run.flashes]
  for (const shot of run.enemyShots) {
    if (HALO_BLOCKS.includes(shot.kind) && Math.hypot(shot.x - ground.x, shot.y - ground.y) <= HALO_BLOCK_RANGE) {
      flashes.push(createDrawnFlash('luz', body.x, body.y, HALO_SPARK_RANGE, HALO_SPARK_MS))
      continue
    }
    enemyShots.push(shot)
  }
  return { ...run, targets, enemyShots, flashes, effects: { ...run.effects, halo: state } }
}

// ---------- Pomba da Paz ----------

// A pomba fica acima do ombro do dono. Com um inimigo vivo a até peckRange do dono, ela voa até ele (doveSpeed), fica em
// cima dele e bica (peckDamage, só dano) sempre que a espera de peckEveryMs acaba: assim as bicadas saem a cada
// peckEveryMs. Se o alvo morre ou se afasta mais de peckRange do dono, ela vai para o mais perto ou volta para o ombro.
// Sem o item, o estado fica null.
function updateDove(run, stepMs) {
  const dove = getEffect(run, 'pomba-da-paz')
  if (!dove?.peckEveryMs) return run.effects.dove ? { ...run, effects: { ...run.effects, dove: null } } : run
  const { player } = run
  const home = { x: player.x + DOVE_HOME.x, y: player.y + DOVE_HOME.y }
  // A pomba nasce no ombro do dono, pronta para bicar
  const state = { ...(run.effects.dove ?? { x: home.x, y: home.y, targetId: null, cooldownMs: 0, facing: 1 }) }
  state.cooldownMs = Math.max(0, state.cooldownMs - stepMs)
  const targets = [...run.targets]
  const flashes = [...run.flashes]

  // O alvo: o que ela já seguia, se continua vivo e no alcance do dono; senão, o inimigo vivo mais perto do dono, no alcance
  const inRange = (target) => Math.hypot(target.x - player.x, target.y - player.y) <= dove.peckRange
  let index = targets.findIndex((target) => target.id === state.targetId && isTargetable(target) && inRange(target))
  if (index === -1) {
    index = findNearestTarget(targets, player)
    if (index !== -1 && !inRange(targets[index])) index = -1
  }
  state.targetId = index === -1 ? null : targets[index].id

  // Voa até o alvo (ou de volta ao ombro)
  const goal = index !== -1 ? getTargetCenter(targets[index]) : home
  const distance = Math.hypot(goal.x - state.x, goal.y - state.y)
  const move = Math.min((dove.doveSpeed * stepMs) / 1000, distance)
  if (distance > 0) {
    state.x += ((goal.x - state.x) / distance) * move
    state.y += ((goal.y - state.y) / distance) * move
    if (Math.abs(goal.x - state.x) > 1) state.facing = goal.x > state.x ? 1 : -1
  }
  // Em cima do alvo e sem espera: bica
  if (index !== -1 && distance - move <= DOVE_REACH && state.cooldownMs === 0) {
    targets[index] = damageTarget(targets[index], dove.peckDamage)
    flashes.push(createDrawnFlash('luz', goal.x, goal.y, HALO_SPARK_RANGE, HALO_SPARK_MS))
    state.cooldownMs = dove.peckEveryMs
  }
  return { ...run, targets, flashes, effects: { ...run.effects, dove: state } }
}

// Troca de sala: a pomba nasce de novo no ombro (senão atravessaria a sala nova voando de onde estava na outra) e o orbe
// esquece os alvos da sala velha
export function resetAurasForNewRoom(effects) {
  return { ...effects, dove: null, halo: effects.halo ? { ...effects.halo, hits: [] } : null }
}
