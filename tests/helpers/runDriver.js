import { createCoopRun, getPlayers, updateCoopRun, viewAs } from '../../src/utils/coopRun.js'
import { getRoomDoors, SIDE_VECTORS } from '../../src/utils/doors.js'
import { createPlayer } from '../../src/utils/player.js'
import { createRandom, mixSeed } from '../../src/utils/random.js'
import { getRoomPedestals, hasGoods } from '../../src/utils/pedestals.js'
import { createRun, getCurrentRoom, getDrumBox, getRunStats, isDrumVisible, updateRun } from '../../src/utils/run.js'
import { ROOM_PLAYER_BOUNDS } from '../../src/utils/roomMovement.js'
import { TEST_BOSSES, TEST_CATALOG, TEST_ENEMIES } from './testCatalog.js'

// Robô de teste da run: devolve a entrada de cada quadro olhando só o estado da run e o número do quadro
// (sem estado próprio). Assim duas runs com o mesmo estado recebem exatamente a mesma entrada, e uma run
// reconstruída de um snapshot continua de onde a outra estava. Ele luta, vai atravessando as salas em direção ao
// chefe, bate no tambor e passa de andar.

export const DRIVER_STEP = 1 / 30
const IDLE = { movement: { x: 0, y: 0 }, attackDirection: null }
const DOOR_EXIT_PERIOD = 100 // quadros entre uma saída de sala e outra (no meio, ele anda pela sala)
const DRUM_PERIOD = 45
const SHOP_PERIOD = 25 // de quantos em quantos quadros ele vai ao pedestal (com shop ligado)
const FEET_HEIGHT = 21 // altura da caixa dos pés (PLAYER_FEET_BOX)

const { minX, maxX, minY, maxY } = ROOM_PLAYER_BOUNDS
// Pés encostados na parede, no meio do vão de cada porta
const DOOR_EDGES = {
  up: { x: 800, y: minY },
  down: { x: 800, y: maxY },
  left: { x: minX, y: 536 },
  right: { x: maxX, y: 536 },
}

function hash01(seed, tick, salt) {
  return createRandom(mixSeed(mixSeed(seed, tick), salt))()
}

function aliveEnemies(run) {
  return run.targets.filter((target) => target.enemyId && !target.dead && !target.hidden)
}

function directionTo(from, to) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  if (Math.abs(dx) > Math.abs(dy)) return dx > 0 ? 'right' : 'left'
  return dy > 0 ? 'down' : 'up'
}

// Primeira porta do caminho mais curto até a sala do chefe (sem portas trancadas, escondidas ou rachadas)
function sideTowardBoss(run) {
  const { floor } = run
  const boss = floor.rooms.find((room) => room.type === 'chefe')
  const byId = new Map(floor.rooms.map((room) => [room.id, room]))
  const queue = [{ id: run.roomId, first: null }]
  const seen = new Set([run.roomId])
  while (queue.length > 0) {
    const { id, first } = queue.shift()
    if (id === boss.id) return first
    for (const door of getRoomDoors(floor, byId.get(id))) {
      if (door.state === 'locked' || door.state === 'hidden' || door.state === 'cracked' || seen.has(door.targetId)) continue
      seen.add(door.targetId)
      queue.push({ id: door.targetId, first: first ?? door.side })
    }
  }
  return null
}

// Um quadro do robô: devolve { run, input }. A run pode voltar alterada (ele ganha vida e é posto na porta).
// seed = muda o jeito de andar sem mudar a run; godMode = a vida nunca acaba; shop = nas salas limpas ele vai ao
// pedestal (pega o item ou compra na Loja).
export function driveRun(run, tick, { seed = 1, godMode = true, shop = false } = {}) {
  if (run.finished || run.death || run.sleep || run.transition) return { run, input: IDLE }

  const stats = getRunStats(run)
  if (godMode && run.health < 3) run = { ...run, health: stats.maxHealth }

  const room = getCurrentRoom(run)
  const enemies = aliveEnemies(run)

  // Luta: anda na direção do inimigo mais perto (ou de lado, sorteado) e bate nele
  if (enemies.length > 0) {
    const near = enemies.reduce((best, enemy) => {
      const distance = Math.hypot(enemy.x - run.player.x, enemy.y - run.player.y)
      return distance < best.distance ? { enemy, distance } : best
    }, { enemy: null, distance: Infinity })
    const toward = SIDE_VECTORS[directionTo(run.player, near.enemy)]
    const strafe = hash01(seed, Math.floor(tick / 15), 2) < 0.4
    const movement = near.distance > 130 && !strafe ? toward : { x: 0, y: 0 }
    return { run, input: { movement, attackDirection: directionTo(run.player, near.enemy) } }
  }

  // Pedestal com alguma coisa: encosta nele por baixo, empurrando para cima
  if (shop && room.cleared && tick % SHOP_PERIOD === 3) {
    const pedestal = getRoomPedestals(run, room).find(hasGoods)
    if (pedestal) {
      const player = createPlayer({ x: pedestal.x, y: pedestal.y + FEET_HEIGHT + 2 })
      return { run: { ...run, player }, input: { movement: { x: 0, y: -1 }, attackDirection: null } }
    }
  }

  // Sala do chefe limpa: bate no tambor, de baixo para cima, até a troca de andar
  if (room.type === 'chefe' && isDrumVisible(room) && !run.drumDrop && run.drumWaitMs <= 0) {
    if (tick % DRUM_PERIOD !== 0) return { run, input: IDLE }
    const drum = getDrumBox()
    const player = createPlayer({ x: drum.x + drum.width / 2, y: drum.y + drum.height + 45 })
    return { run: { ...run, player }, input: { movement: { x: 0, y: 0 }, attackDirection: 'up' } }
  }

  // Sala limpa: de tempos em tempos vai para a porta do caminho até o chefe e empurra
  if (room.cleared && tick % DOOR_EXIT_PERIOD === DOOR_EXIT_PERIOD - 1) {
    const side = sideTowardBoss(run)
    if (side) {
      const player = createPlayer(DOOR_EDGES[side])
      return { run: { ...run, player }, input: { movement: SIDE_VECTORS[side], attackDirection: null } }
    }
  }

  // No resto do tempo, anda sorteando a direção
  if (hash01(seed, Math.floor(tick / 10), 1) < 0.5) return { run, input: IDLE }
  const angle = hash01(seed, Math.floor(tick / 10), 3) * Math.PI * 2
  return { run, input: { movement: { x: Math.cos(angle), y: Math.sin(angle) }, attackDirection: null } }
}

// Uma run de teste com os catálogos de teste (o mesmo formato de GET /api/catalog)
// extra = outros campos de createRun (items, grains, forks, health...)
export function createScenarioRun({ seed, floorNumber = 1, roomId = null, characterId = 'tung-tung-sahur', ...extra }) {
  return createRun({
    ...extra,
    seed,
    floorNumber,
    roomId,
    characterId,
    catalog: TEST_CATALOG,
    enemyCatalog: TEST_ENEMIES,
    bossCatalog: TEST_BOSSES,
  })
}

// Um quadro completo: o robô decide e a run avança
export function stepScenario(run, tick, options) {
  const driven = driveRun(run, tick, options)
  return updateRun(driven.run, driven.input, DRIVER_STEP)
}

// Roda `ticks` quadros a partir de `from` (o número do quadro entra no robô). Para na hora em que a run termina.
export function runScenario(run, from, ticks, options) {
  for (let tick = from; tick < from + ticks && !run.finished; tick++) run = stepScenario(run, tick, options)
  return run
}

// ---------- co-op ----------
// O robô para a run com dois jogadores: cada jogador decide pela visão dele (viewAs), com as mesmas regras do solo.
// Fica depois do solo no arquivo para o solo e os hashes de soloScenarios.js não mudarem.

export function stepCoopScenario(run, tick, options) {
  const inputs = {}
  const original = run.slot
  for (const slot of getPlayers(run).map((other) => other.slot)) {
    const driven = driveRun(viewAs(run, slot), tick + slot * 7, { ...options, seed: (options.seed ?? 1) + slot })
    run = viewAs(driven.run, original)
    inputs[slot] = driven.input
  }
  return updateCoopRun(run, inputs, DRIVER_STEP)
}

export function runCoopScenario(run, from, ticks, options) {
  for (let tick = from; tick < from + ticks && !run.finished; tick++) run = stepCoopScenario(run, tick, options)
  return run
}

export function createCoopScenarioRun({ seed, floorNumber = 1, roomId = null, players = [{ slot: 0, characterId: 'tung-tung-sahur' }, { slot: 1, characterId: 'tung-tung-sabor' }], ...extra }) {
  return createCoopRun({
    ...extra,
    players,
    seed,
    floorNumber,
    roomId,
    catalog: TEST_CATALOG,
    enemyCatalog: TEST_ENEMIES,
    bossCatalog: TEST_BOSSES,
  })
}
