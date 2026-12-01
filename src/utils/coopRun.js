import { rescaleBossesAfterLeave, scaleBossesFor } from './bossScale.js'
import { createItemEffects, createSwing } from './itemEffects.js'
import { normalizeHealth } from './health.js'
import { createPlayer, updatePlayer } from './player.js'
import { createRun, getPlayerPositions, getRunStats, giveNextItem, giveRoomReward, removeTrainingTarget, toggleTrainingTarget, updatePartnerRoom, updateRun } from './run.js'

// Run do co-op online: dois jogadores na MESMA run (a mesma sala, o mesmo mundo). Funções puras, sem React nem canvas,
// para testar com node:test. O solo não passa por aqui: uma run sem `partners` é a de sempre (updateRun).
//
// Como cabe num jogo escrito para um jogador só: o topo da run continua sendo UM jogador (o "da visão"), e os outros
// ficam em run.partners. Para cada jogador agir, a run é "vista" por ele (viewAs): os campos do jogador (PLAYER_KEYS)
// trocam de lugar com os do jogador principal, e as mesmas funções do solo (golpe, dano, itens, pedestais, portas)
// servem sem mudar. O mundo (inimigos, tiros, obstáculos, relógios) avança uma vez por quadro, na passada de quem lidera.
//
// O que é de cada jogador: vida, itens e efeitos, golpe, dano, o que pegou. O que é do grupo: grãos, garfos, a sala,
// os inimigos, os drops, a faixa do andar, o tempo.

// Campos de run que pertencem a UM jogador (viewAs troca estes)
export const PLAYER_KEYS = [
  'characterId', 'player', 'health', 'items', 'effects', 'swing', 'attackHeld', 'swingCounted', 'hurtInRoom',
  'death', 'pickup', 'notice', 'touchingPedestal', 'touchingMachine', 'slip', 'collecting',
]

export const IDLE_INPUT = { movement: { x: 0, y: 0 }, attackDirection: null }
const PARTNER_SPACING = 56

// Os campos de jogador da run, como um registro (o mesmo formato de run.partners)
export function extractPlayer(run) {
  const record = { slot: run.slot }
  for (const key of PLAYER_KEYS) record[key] = run[key]
  return record
}

function applyPlayer(run, record) {
  const next = { ...run, slot: record.slot }
  for (const key of PLAYER_KEYS) next[key] = record[key]
  return next
}

// Todos os jogadores da run (o da visão e os parceiros), em ordem de slot
export function getPlayers(run) {
  return [extractPlayer(run), ...run.partners].sort((left, right) => left.slot - right.slot)
}

// A run vista pelo jogador `slot`: ele vira o jogador principal e o que era principal vira parceiro.
// viewAs(viewAs(run, 1), 0) devolve a run original.
export function viewAs(run, slot) {
  if (slot === run.slot) return run
  const target = run.partners.find((other) => other.slot === slot)
  if (!target) throw new Error(`Não há jogador no slot ${slot}`)
  return { ...applyPlayer(run, target), partners: [extractPlayer(run), ...run.partners.filter((other) => other !== target)] }
}

function createPartner(base, slot, characterId, spot) {
  const record = {
    slot,
    characterId,
    player: { ...createPlayer(spot), direction: base.player.direction },
    health: 0,
    items: [],
    effects: createItemEffects(0),
    swing: createSwing(),
    attackHeld: false,
    swingCounted: false,
    hurtInRoom: false,
    death: null,
    pickup: null,
    notice: null,
    touchingPedestal: null,
    touchingMachine: false,
    slip: null,
    collecting: [],
  }
  return { ...record, health: normalizeHealth(undefined, getRunStats({ ...base, ...record }).maxHealth) }
}

// Run nova do co-op. players = [{ slot, characterId }]: o de menor slot (o host, 0) é o jogador principal; os outros
// viram parceiros, ao lado dele. runParams = o que createRun recebe (seed, catálogos...), sem characterId.
// Quem não passa por aqui (o solo) nunca ganha slot, partners nem pendingHits: o estado do solo não muda.
export function createCoopRun({ players, ...runParams }) {
  const [first, ...others] = [...players].sort((left, right) => left.slot - right.slot)
  const base = createRun({ ...runParams, characterId: first.characterId })
  const partners = others.map((other, index) => createPartner(
    base,
    other.slot,
    other.characterId,
    { x: base.player.x + PARTNER_SPACING * (index + 1), y: base.player.y },
  ))
  // Uma run que já começa numa sala com chefe (testes, continuar) o criou antes dos parceiros existirem: escala agora
  return { ...base, slot: first.slot, partners, pendingHits: [], targets: scaleBossesFor(base.targets, partners.length + 1) }
}

// Quem foi machucado nesta sala vale para o grupo: o chefe vencido sem ninguém ferido dá o God; senão, o Pacto
function withGroupHurt(view) {
  const hurt = view.hurtInRoom || view.partners.some((other) => other.hurtInRoom)
  return hurt === view.hurtInRoom ? view : { ...view, hurtInRoom: hurt }
}

// A troca de sala que um parceiro começou guarda onde cada um estava, na visão de quem lidera (é o que o desenho usa)
function fixTransition(view) {
  const { transition } = view
  if (transition?.type !== 'room') return view
  return { ...view, transition: { ...transition, fromPlayer: view.player, fromPlayers: getPlayerPositions(view) } }
}

// Quem morreu fica deitado: só a animação da morte anda
function animateDead(view, deltaSeconds) {
  if (!view.partners.some((other) => other.death)) return view
  const partners = view.partners.map((other) => (other.death ? { ...other, player: updatePlayer(other.player, IDLE_INPUT, deltaSeconds) } : other))
  return { ...view, partners }
}

// Todos mortos: a run acaba depois da animação do último que morreu (updateRun, com ele como jogador principal)
function updateAllDead(run, deltaSeconds) {
  const last = getPlayers(run).reduce((best, other) => ((other.player.dead?.elapsed ?? Infinity) < (best.player.dead?.elapsed ?? Infinity) ? other : best))
  const view = animateDead(viewAs(run, last.slot), deltaSeconds)
  return viewAs(updateRun(view, IDLE_INPUT, deltaSeconds), run.slot)
}

// Avança a run um quadro. inputs = { [slot]: { movement, attackDirection } } (quem não aparece fica parado).
// Quem lidera o quadro (o jogador da visão, se estiver vivo) roda o updateRun inteiro: o mundo anda e os golpes que
// deu nos outros jogadores ficam em pendingHits. Depois cada parceiro vivo roda a passada dele (updatePartnerRoom), que
// não avança o mundo de novo. Quem morreu fica deitado. Só acaba (finished) com todos mortos ou no fim do andar 5.
export function updateCoopRun(run, inputs, deltaSeconds) {
  if (!run.partners?.length) return updateRun(run, inputs[run.slot] ?? IDLE_INPUT, deltaSeconds)
  if (run.finished) return run

  const alive = getPlayers(run).filter((other) => !other.death)
  if (alive.length === 0) return updateAllDead(run, deltaSeconds)

  const leadSlot = alive.some((other) => other.slot === run.slot) ? run.slot : alive[0].slot
  const hadTransition = Boolean(run.transition)

  let view = withGroupHurt(viewAs(run, leadSlot))
  view = updateRun(view, inputs[leadSlot] ?? IDLE_INPUT, deltaSeconds)

  // Os parceiros vivos agem depois do mundo, no mesmo quadro. Numa troca de sala ou de andar, ninguém mais age.
  for (const other of alive) {
    if (other.slot === leadSlot || view.transition || view.finished) continue
    const partner = view.partners.find((item) => item.slot === other.slot)
    if (partner.death) continue
    const result = updatePartnerRoom(withGroupHurt(viewAs(view, other.slot)), inputs[other.slot] ?? IDLE_INPUT, deltaSeconds)
    view = viewAs(result, leadSlot)
  }

  if (!hadTransition && view.transition) view = fixTransition(view)
  view = { ...animateDead(view, deltaSeconds), pendingHits: [] }
  return viewAs(view, run.slot)
}

// Um jogador saiu da partida: sai da run, e os itens dele somem junto (decisão do jogo). Se era o jogador principal da
// run (o da visão), o próximo jogador (o de menor slot) é promovido. Os golpes que esperavam alguém são descartados e a
// troca de sala em andamento passa a lembrar só de quem ficou.
export function removePlayer(run, slot) {
  const remaining = getPlayers(run).filter((player) => player.slot !== slot)
  if (remaining.length === getPlayers(run).length) throw new Error(`Não há jogador no slot ${slot}`)
  if (remaining.length === 0) throw new Error('A run não pode ficar sem jogadores')

  const lead = slot === run.slot ? remaining[0].slot : run.slot
  const view = viewAs(run, lead)
  const next = { ...view, partners: view.partners.filter((other) => other.slot !== slot), pendingHits: [] }
  // A vida do chefe acompanha o número de jogadores: recalcula e mantém a porcentagem (bossScale.js)
  next.targets = rescaleBossesAfterLeave(next.targets, remaining.length + 1, remaining.length)
  // O que ele soltou no ar (pedra, banana, coco, pena, estrela) e o aro do Bambolê dele saem junto: ninguém mais anda com eles
  next.projectiles = next.projectiles.filter((shot) => shot.slot !== slot)
  next.flashes = next.flashes.filter((flash) => !(flash.followPlayer && flash.slot === slot))
  if (next.transition?.type === 'room') {
    next.transition = { ...next.transition, fromPlayer: next.player, fromPlayers: getPlayerPositions(next) }
  }
  return next
}

// O convidado assume a partida: a última run que o host mandou vira a run dele, sem o host. Copia a run antes (a
// simulação altera o andar no lugar, e o quadro recebido também está guardado para o desenho) e devolve a run vista
// por ele (mySlot como jogador principal). Andar, salas visitadas, itens, vida e grãos ficam como estavam no quadro.
export function takeOverRun(lastRun, mySlot, leavingSlot) {
  const copy = structuredClone(lastRun)
  return viewAs(removePlayer(copy, leavingSlot), mySlot)
}

// As ferramentas de teste do F3 do solo (só em desenvolvimento), no co-op: item (tecla I: o próximo item do catálogo que o
// jogador ainda não tem), reward (G: a recompensa de sala limpa) e training / training-off (T: põe ou tira o alvo de
// treino, que é da sala). O item vai para o jogador `slot`; o resto é da sala. Devolve a run na visão em que veio.
export const COOP_CHEATS = ['item', 'reward', 'training', 'training-off']

export function applyCoopCheat(run, kind, slot) {
  if (!COOP_CHEATS.includes(kind) || !getPlayers(run).some((player) => player.slot === slot)) return run
  const view = viewAs(run, slot)
  const actions = { item: giveNextItem, reward: giveRoomReward, training: toggleTrainingTarget, 'training-off': removeTrainingTarget }
  return viewAs(actions[kind](view), run.slot)
}
