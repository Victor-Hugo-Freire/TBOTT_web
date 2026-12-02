import { createHash } from 'node:crypto'
import { createScenarioRun, stepScenario } from './runDriver.js'

// Cenários do modo solo com entradas roteirizadas (o robô de runDriver.js) e seeds fixas.
// Servem para provar que mexer na simulação para o co-op não muda o solo: o estado da run em quadros fixos
// vira um hash, e o hash esperado fica em tests/soloRegression.test.js.

const ALL_ITEMS = [
  'cafe-duplo', 'concha-longa', 'mucarela', 'estalinhos', 'parmesao-curado', 'achocolatado',
  'elixir-eletrico', 'dente-de-tubarao', 'rolo-de-bronze', 'batuta-do-maestro', 'caldo-da-mamae', 'chifre-da-sorte',
]

// Os itens das levas A e B (Tesouro e Chefe), que usam projéteis, giro, golpe para trás e marca
const NEW_ITEMS = [
  'bambole', 'estilingue', 'tenis-de-mola', 'marmita', 'macarrao-de-piscina', 'dicionario', 'lupa',
  'retrovisor', 'bumerangue-de-banana', 'colher-de-pau', 'sapatilha-de-ponta', 'coco-do-patapim', 'capuz-do-assassino',
]

export const SOLO_CHECKPOINTS = [500, 1000, 1500, 2000]

// startRoom = tipo da sala em que a run começa (a primeira do andar com esse tipo); godMode: false deixa o
// jogador morrer; shop: nas salas limpas ele vai ao pedestal
export const SOLO_SCENARIOS = [
  { name: 'andar 1, seed 1', seed: 1, floorNumber: 1 },
  { name: 'andar 2, seed 7', seed: 7, floorNumber: 2 },
  { name: 'andar 3, seed 42, com itens e grãos', seed: 42, floorNumber: 3, items: ['cafe-duplo', 'mucarela', 'parmesao-curado'], grains: 7 },
  { name: 'andar 4, seed 99', seed: 99, floorNumber: 4 },
  { name: 'andar 5, seed 1234, sala do chefe final', seed: 1234, floorNumber: 5, startRoom: 'chefe' },
  { name: 'andar 1, seed 5, sala do chefe', seed: 5, floorNumber: 1, startRoom: 'chefe' },
  { name: 'andar 2, seed 3, todos os itens', seed: 3, floorNumber: 2, items: ALL_ITEMS, grains: 9, forks: 3 },
  { name: 'andar 1, seed 11, sem proteção (morre)', seed: 11, floorNumber: 1, godMode: false },
  { name: 'andar 2, seed 7, começa na sala do tesouro (pega o item)', seed: 7, floorNumber: 2, startRoom: 'tesouro', shop: true },
  { name: 'andar 3, seed 21, começa na Loja (compra)', seed: 21, floorNumber: 3, startRoom: 'loja', shop: true, grains: 30 },
  { name: 'andar 1, seed 2, Cinquecento Turbo', seed: 2, floorNumber: 1, startRoom: 'chefe' },
  { name: 'andar 4, seed 1, Bombardiro Crocodilo', seed: 1, floorNumber: 4, startRoom: 'chefe' },
  // Com os itens novos o mapa e o ritmo mudaram e o robô não chega mais ao Cappuccino Assassino no andar 3 (seed 42): este começa nele
  { name: 'andar 3, seed 42, Cappuccino Assassino', seed: 42, floorNumber: 3, startRoom: 'chefe' },
  { name: 'andar 2, seed 3, itens das levas A e B', seed: 3, floorNumber: 2, items: NEW_ITEMS, grains: 9 },
]

// As opções do robô (runDriver.js) de um cenário
export function getDriverOptions(scenario) {
  return { seed: scenario.seed, godMode: scenario.godMode ?? true, shop: scenario.shop ?? false }
}

export function createSoloScenarioRun({ seed, floorNumber, startRoom = null, items, grains, forks }) {
  const extra = {}
  if (items) extra.items = items
  if (grains !== undefined) extra.grains = grains
  if (forks !== undefined) extra.forks = forks
  let run = createScenarioRun({ seed, floorNumber, ...extra })
  if (startRoom) {
    const room = run.floor.rooms.find((one) => one.type === startRoom)
    run = createScenarioRun({ seed, floorNumber, roomId: room.id, ...extra })
  }
  return run
}

// Forma canônica do estado para o hash: números arredondados (a 6ª casa) e Infinity escrito como texto.
// Não usa nada do co-op de propósito: o hash tem que ser o mesmo antes e depois da mudança.
function canonicalize(value) {
  if (typeof value === 'number') {
    if (!Number.isFinite(value)) return String(value)
    return Math.round(value * 1e6) / 1e6
  }
  if (Array.isArray(value)) return value.map(canonicalize)
  if (value !== null && typeof value === 'object') {
    const result = {}
    for (const key of Object.keys(value).sort()) {
      if (value[key] !== undefined) result[key] = canonicalize(value[key])
    }
    return result
  }
  return value
}

export function hashRunState(run) {
  return createHash('sha256').update(JSON.stringify(canonicalize(run))).digest('hex').slice(0, 16)
}

// Roda o cenário e devolve o hash do estado em cada quadro de SOLO_CHECKPOINTS
export function hashSoloScenario(scenario) {
  const options = getDriverOptions(scenario)
  let run = createSoloScenarioRun(scenario)
  const hashes = []
  for (let tick = 0; tick < SOLO_CHECKPOINTS.at(-1); tick++) {
    run = stepScenario(run, tick, options)
    if (SOLO_CHECKPOINTS.includes(tick + 1)) hashes.push(hashRunState(run))
  }
  return hashes
}
