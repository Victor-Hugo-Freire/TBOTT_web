import { BOSS_BRANCH_TYPES, OPPOSITE_SIDE, SIDE_VECTORS, SIDES } from './doors.js'
import { chance, createRandom, mixSeed, pick, randomInt } from './random.js'
import { pickLayout } from './roomLayout.js'

// Geração do andar, seguindo o artigo do Boris the Brave sobre a geração de andares do Isaac:
// uma fila a partir da sala inicial cria salas vizinhas ao acaso, sem nunca fechar um laço.
// A função é pura: a mesma seed e o mesmo andar geram sempre o mesmo andar.

export const FLOORS = [
  { number: 1, name: 'CANTINA', theme: 'cantina', minRooms: 9, maxRooms: 10 },
  { number: 2, name: 'CUCINA', theme: 'cucina', minRooms: 9, maxRooms: 11 },
  { number: 3, name: 'PIAZZA', theme: 'piazza', minRooms: 10, maxRooms: 12 },
  { number: 4, name: 'PASTIFICIO', theme: 'pastificio', minRooms: 10, maxRooms: 12 },
  { number: 5, name: 'PORTO', theme: 'porto', minRooms: 11, maxRooms: 13 },
]

export const LAST_FLOOR = 5

export const ROOM_TYPES = ['inicial', 'comum', 'chefe', 'tesouro', 'loja', 'palco', 'fliperama', 'descanso', 'adega', 'pacto', 'god']
export const SPECIAL_ROOM_TYPES = ROOM_TYPES.filter((type) => type !== 'inicial' && type !== 'comum')

// Grade do andar: 9 colunas x 8 linhas. A sala inicial fica na mesma casa do Isaac.
export const FLOOR_COLS = 9
export const FLOOR_ROWS = 8
export const START_CELL = { col: 4, row: 3 }

// Não deve acontecer, mas evita um laço infinito se alguma regra mudar no futuro
const MAX_ATTEMPTS = 1000
// Quantas vezes a fila pode recomeçar com as salas que já existem antes de desistir da planta
const MAX_REFILLS = 3

export function getRoomId(col, row) {
  return `${col}-${row}`
}

function isInsideGrid(col, row) {
  return col >= 0 && col < FLOOR_COLS && row >= 0 && row < FLOOR_ROWS
}

// Casa vizinha da sala, do lado pedido
function getNextCell(room, side) {
  const vector = SIDE_VECTORS[side]
  return { col: room.col + vector.x, row: room.row + vector.y }
}

// Quantas casas vizinhas (na grade) já têm sala. `rooms` é um Map de id -> sala.
function countOccupiedNeighbors(rooms, col, row) {
  return SIDES.filter((side) => {
    const vector = SIDE_VECTORS[side]
    return rooms.has(getRoomId(col + vector.x, row + vector.y))
  }).length
}

function createRoom(col, row, type) {
  return {
    id: getRoomId(col, row),
    col,
    row,
    type,
    distance: 0,
    neighbors: { up: null, right: null, down: null, left: null },
    secret: null,
    layoutId: null,
    visited: false,
    cleared: false,
    removed: [],
    hits: 0,
    unlocked: false, // sala trancada já aberta com um garfo (fica aberta até o fim da run neste andar)
    slept: false, // Sala de Descanso: ele já dormiu na rede deste andar (não dorme de novo)
    emptied: [], // ids ('col-row') dos pedestais em que o item já foi pego (o pedestal fica vazio, veja pedestals.js)
    drops: [], // grãos, garfos e corações no chão (veja drops.js); a Adega começa com os dela (createRun)
    rewards: 0, // recompensas de sala limpa que a sala já deu (a de verdade é a 1ª; a tecla G sorteia mais)
    plays: 0, // Fliperama: jogadas já feitas no tambor (o número entra no sorteio do prêmio)
    prize: null, // Fliperama: o item que saiu no tambor e está no pedestal (null = nenhum)
    offered: null, // itens dos pedestais, sorteados quando o jogador vê a sala (offerRoomItems); null = ainda não viu; vai no save
    drumDropped: false, // Sala do chefe: o tambor já caiu do céu (não vai para o save: ao continuar, ele cai de novo)
  }
}

// Liga duas salas vizinhas por uma porta, nos dois sentidos
function linkRooms(room, side, other) {
  room.neighbors[side] = other.id
  other.neighbors[OPPOSITE_SIDE[side]] = room.id
}

function countLinks(room) {
  return SIDES.filter((side) => room.neighbors[side]).length
}

// Mapa base, como no artigo: para cada sala da fila, olha os 4 vizinhos e desiste se a casa sai da grade,
// já tem sala, tem mais de um vizinho ocupado (isso impede laços), o andar já está cheio ou o sorteio de 50% falha.
// Devolve as salas na ordem em que foram criadas, ou null se não chegou ao total.
export function buildFloorPlan(total, random) {
  const start = createRoom(START_CELL.col, START_CELL.row, 'inicial')
  const rooms = new Map([[start.id, start]])
  let queue = [start]
  let refills = 0

  while (rooms.size < total) {
    if (queue.length === 0) {
      // A fila acabou antes do total: percorre as salas de novo (o artigo faz o mesmo nos andares grandes)
      if (refills === MAX_REFILLS) return null
      refills += 1
      queue = [...rooms.values()]
    }

    const room = queue.shift()
    for (const side of SIDES) {
      const { col, row } = getNextCell(room, side)
      if (!isInsideGrid(col, row)) continue
      if (rooms.has(getRoomId(col, row))) continue
      if (countOccupiedNeighbors(rooms, col, row) > 1) continue
      if (rooms.size >= total) break
      if (!chance(random, 0.5)) continue

      const newRoom = createRoom(col, row, 'comum')
      rooms.set(newRoom.id, newRoom)
      linkRooms(room, side, newRoom)
      queue.push(newRoom)
    }
  }

  return [...rooms.values()]
}

// Distância de cada sala = passos pelas portas até a sala inicial (busca em largura)
function setDistances(rooms) {
  const byId = new Map(rooms.map((room) => [room.id, room]))
  const start = rooms[0]
  const seen = new Set([start.id])
  const queue = [start]
  start.distance = 0

  while (queue.length > 0) {
    const room = queue.shift()
    for (const side of SIDES) {
      const id = room.neighbors[side]
      if (!id || seen.has(id)) continue
      const next = byId.get(id)
      next.distance = room.distance + 1
      seen.add(id)
      queue.push(next)
    }
  }
}

// Escolhe as salas especiais entre os becos (salas com uma porta só, fora a inicial).
// Muda o tipo das salas escolhidas e devolve a lista, ou null quando a planta não serve
// (menos de 3 becos, ou o chefe ficaria colado na inicial): aí o andar é gerado de novo.
export function pickSpecialRooms(rooms, number, random) {
  const deadEnds = rooms.filter((room) => room.type !== 'inicial' && countLinks(room) === 1)
  if (deadEnds.length < 3) return null

  // Chefe: o beco mais distante. No empate fica o primeiro criado (o reduce só troca com ">").
  const boss = deadEnds.reduce((best, room) => (room.distance > best.distance ? room : best))
  if (boss.distance < 2) return null
  boss.type = 'chefe'

  let free = deadEnds.filter((room) => room !== boss)
  function takeDeadEnd(type) {
    const room = pick(random, free)
    room.type = type
    free = free.filter((other) => other !== room)
  }

  takeDeadEnd('tesouro')
  takeDeadEnd('loja')
  if (number >= 2 && free.length > 0) takeDeadEnd('palco')
  if (free.length > 0 && chance(random, 1 / 3)) takeDeadEnd('fliperama')
  if (free.length > 0 && chance(random, 1 / 4)) takeDeadEnd('descanso')
  // Beco que sobra continua sala comum
  return rooms
}

// Lados da sala com casa livre para uma sala extra: dentro da grade, vazia
// e com esta sala como ÚNICA vizinha ocupada (assim a extra só encosta na sala de onde sai).
function getFreeSides(occupied, room) {
  return SIDES.filter((side) => {
    const { col, row } = getNextCell(room, side)
    if (!isInsideGrid(col, row) || occupied.has(getRoomId(col, row))) return false
    return countOccupiedNeighbors(occupied, col, row) === 1
  })
}

// Adega secreta: em todo andar, menos no último (pedido do Victor). Fica ao lado de uma sala comum, de
// preferência a 3 ou mais passos do início; se não houver, serve uma mais perto (2 passos, depois 1).
// A sala de origem NÃO guarda a adega em `neighbors`: a passagem é a porta secreta (`secret`),
// que só abre com 3 golpes. A adega guarda a origem em `neighbors` (a porta de volta).
// Devolve false quando o andar precisa de adega e não há onde colocá-la (generateFloor tenta outro andar).
function addCellar(rooms, occupied, number, random) {
  if (number >= LAST_FLOOR) return true

  let origins = []
  for (let distance = 3; distance >= 1 && origins.length === 0; distance--) {
    origins = rooms.filter((room) => room.type === 'comum' && room.distance >= distance && getFreeSides(occupied, room).length > 0)
  }
  if (origins.length === 0) return false

  const origin = pick(random, origins)
  const side = pick(random, getFreeSides(occupied, origin))
  const { col, row } = getNextCell(origin, side)
  const cellar = createRoom(col, row, 'adega')
  cellar.distance = origin.distance + 1
  cellar.neighbors[OPPOSITE_SIDE[side]] = origin.id
  origin.secret = { side, roomId: cellar.id }
  rooms.push(cellar)
  occupied.set(cellar.id, cellar)
  return true
}

// Pacto ou sala do Tung Tung God, tipo 'god' (andares 2 a 4): ao lado da sala do chefe. Nunca no andar 1 (pedido do Victor).
// A seed escolhe uma das duas, meio a meio; com a luta, quem decide é a morte do chefe (setPactRoomType).
// A porta é normal nos dois sentidos; quem esconde a porta até o chefe ficar limpo é doors.js.
//
// Chance de a sala existir: PACT_ROOM_CHANCE (3 em 4). Na prática sai em cerca de 60% dos andares, porque em 1 de cada 5
// o chefe não tem casa livre ao lado (veja getFreeSides). Era 1 em 2 (cerca de 40% dos andares).
// Como o aumento não mexe no resto do andar: o sorteio original de 1 em 2 continua no sorteio do andar (como era), e o
// que ele não deu tem uma segunda chance com um sorteio PRÓPRIO (bonusRandom). Assim os andares que já existiam ficam
// iguais e só ganham a sala; o sorteio do andar não anda a mais e os layouts das outras salas não mudam.
export const PACT_ROOM_CHANCE = 0.75
const PACT_BASE_CHANCE = 0.5 // o sorteio que já estava no sorteio do andar
const PACT_BONUS_SEED = 7500 // separa o sorteio da segunda chance (e das escolhas dela) do sorteio do andar

function addPactRoom(rooms, occupied, number, random, bonusRandom) {
  // A chance é sorteada também no andar 1 (e descartada): assim o resto do sorteio do andar 1 quase não muda
  const rolled = chance(random, PACT_BASE_CHANCE)
  const bonus = !rolled && chance(bonusRandom, (PACT_ROOM_CHANCE - PACT_BASE_CHANCE) / (1 - PACT_BASE_CHANCE))
  if (number < 2 || number > 4 || !(rolled || bonus)) return
  const picker = rolled ? random : bonusRandom // o lado e o tipo vêm do sorteio de quem deu a chance

  const boss = rooms.find((room) => room.type === 'chefe')
  // Como no Isaac, a sala nunca fica embaixo do chefe: assim a porta dela nunca é a de cima, e a estátua do God
  // e a poça do Tralalero ficam no alto da sala sem tapar a porta
  const sides = getFreeSides(occupied, boss).filter((side) => side !== 'down')
  if (sides.length === 0) return

  const side = pick(picker, sides)
  const { col, row } = getNextCell(boss, side)
  const pact = createRoom(col, row, pick(picker, ['pacto', 'god']))
  pact.distance = boss.distance + 1
  linkRooms(boss, side, pact)
  rooms.push(pact)
  occupied.set(pact.id, pact)
}

const PACT_SEED = 7400 // separa o sorteio do layout da sala do Pacto/God (depois da luta) do sorteio do andar

// Depois da luta com o chefe (issue #47), a sala ao lado dele vira a do Tung Tung God (vencer sem perder vida) ou o
// Pacto. Troca o tipo e o layout da sala; o resto do andar não muda, porque o layout novo sai de um sorteio próprio,
// e não do sorteio do andar. Com o mesmo tipo da geração, a sala fica como estava. Andar sem essa sala (andares 1 e 5,
// ou a chance não saiu): nada acontece. Ninguém viu a sala antes: a porta dela só aparece com o chefe morto.
export function setPactRoomType(floor, type) {
  const pact = floor.rooms.find((room) => BOSS_BRANCH_TYPES.includes(room.type))
  if (!pact || pact.type === type) return
  pact.type = type
  pact.layoutId = pickLayout(type, getLinkedSides(pact), createRandom(mixSeed(floor.floorSeed, PACT_SEED)))
}

// Tipo da sala do Pacto/God do andar ('pacto' ou 'god'), ou null se o andar não tem essa sala
export function getPactRoomType(floor) {
  const pact = floor.rooms.find((room) => BOSS_BRANCH_TYPES.includes(room.type))
  return pact ? pact.type : null
}

// Lados com porta, contando a porta secreta da adega (o layout tem que deixar o caminho livre até ela)
export function getLinkedSides(room) {
  return SIDES.filter((side) => room.neighbors[side] || (room.secret && room.secret.side === side))
}

// Gera o andar `number` (1 a 5) da run com a seed `seed`. Tudo sai de um sorteio só,
// criado com a seed do andar, do começo ao fim (inclusive o layout de cada sala).
export function generateFloor(seed, number) {
  const info = FLOORS.find((floor) => floor.number === number)
  if (!info) throw new Error(`Andar inválido: ${number}`)

  const floorSeed = mixSeed(seed, number)
  const random = createRandom(floorSeed)
  const bonusRandom = createRandom(mixSeed(floorSeed, PACT_BONUS_SEED)) // só da segunda chance da sala do Pacto/God

  for (let attempts = 1; attempts <= MAX_ATTEMPTS; attempts++) {
    const total = randomInt(random, info.minRooms, info.maxRooms)
    const rooms = buildFloorPlan(total, random)
    if (!rooms) continue

    setDistances(rooms)
    if (!pickSpecialRooms(rooms, number, random)) continue

    const occupied = new Map(rooms.map((room) => [room.id, room]))
    if (!addCellar(rooms, occupied, number, random)) continue
    addPactRoom(rooms, occupied, number, random, bonusRandom)

    for (const room of rooms) {
      room.layoutId = room.type === 'inicial' ? 'inicial' : pickLayout(room.type, getLinkedSides(room), random)
    }

    return {
      seed,
      number,
      name: info.name,
      theme: info.theme,
      floorSeed,
      attempts,
      startRoomId: rooms[0].id,
      rooms,
    }
  }

  throw new Error(`O andar ${number} da seed ${seed} não foi gerado em ${MAX_ATTEMPTS} tentativas`)
}
