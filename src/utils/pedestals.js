import { ELIXIR_ITEM_ID } from '../data/characterUnlocks.js'
import { SHOP_PRICES } from '../data/economy.js'
import { overlaps } from './collision.js'
import { createRandom, mixSeed, shuffle } from './random.js'
import { getCellRect, getLayoutPoints } from './roomLayout.js'
import { getFeetBox } from './roomMovement.js'

// Pedestais dos itens nas salas especiais. Funções puras (sem React, sem canvas), para testar com node:test.
// Os pedestais ficam nas casas 't' do layout da sala (src/data/roomLayouts.json).
// - No Tesouro e no God, sala com 2 casas 't' é uma sala de ESCOLHA: pegar um item esvazia os dois pedestais,
//   e o outro item some (não aparece mais na run).
// - No Pacto, cada pedestal é como um da Loja, mas pago com coração (vida máxima): dá para pegar todos os itens
//   que der para pagar, cada um com o seu custo.
// - Na Loja, 3 pedestais no balcão vendem por grãos: garfo, o item da Loja (ou um coração, se ele já saiu) e coração.
// - No Fliperama, o pedestal à frente do tambor recebe o item que sair na jogada (veja arcade.js).
// - No Palco, pegar a Batuta começa a luta das ondas (run.js).
// Cada item vem do catálogo da API: o campo roomTypes diz em que sala ele aparece.
// Os itens de uma sala são sorteados quando o jogador a VÊ (offerRoomItems), e não de uma vez no começo da run:
// a sala que ele nunca visita não gasta item da lista do tipo dela.

// Salas com pedestal de item e a imagem do pedestal de cada uma (PEDESTAL_SPRITES, em roomSprites.js).
// A sala do God e o Palco não têm pedestal próprio: usam o comum. O Palco fica por último: assim o sorteio dos
// itens das outras salas não muda (cada tipo embaralha a sua lista nesta ordem).
export const PEDESTAL_VARIANTS = { tesouro: 'base', chefe: 'base', god: 'base', adega: 'adega', pacto: 'pacto', palco: 'base' }

// Os tipos de sala que sorteiam itens no offerRoomItems (o Fliperama de fora: o item dele sai da jogada)
const ITEM_ROOM_TYPES = [...Object.keys(PEDESTAL_VARIANTS), 'loja']
// Os tipos que têm uma lista de itens (buildItemPools). A Loja e o Fliperama vêm depois do Palco, pelo mesmo motivo dele:
// o sorteio das listas dos outros tipos não muda.
const ITEM_POOL_TYPES = [...ITEM_ROOM_TYPES, 'fliperama']

// Salas de escolha: pegar um item esvazia todos os pedestais da sala
export const CHOICE_ROOM_TYPES = ['tesouro', 'god']

// O que cada pedestal da Loja vende, da esquerda para a direita (as casas 't' do layout da Loja)
const SHOP_GOODS = ['garfo', 'item', 'coracao']

// Caixa sólida do pedestal (o desenho tem cerca de 68 x 36 u, com a base em x, y): bloqueia o jogador,
// que pega o item ao encostar nela
const PEDESTAL_BOX = { width: 64, height: 30 }

// Folga em volta dos pés para contar como "encostou" no pedestal (ele é sólido: os pés param na borda)
const TOUCH_MARGIN = 4

// Até esta distância (dos pés à base do pedestal) aparece a caixa com a descrição do item
export const INFO_DISTANCE = 230

// Altura do tampo do pedestal acima da base, em u (medida na arte): o garfo e o coração da Loja ficam em cima dele
export const PEDESTAL_TOP_HEIGHT = 30

// Número que separa o sorteio dos itens dos outros sorteios da run (os andares usam mixSeed(seed, 1 a 5))
const ITEM_DRAW_SEED = 9100

// O Elixir Elétrico (o item mais raro da Adega) só existe em ELIXIR_CHANCE das runs: ele desbloqueia o Tung Tung Sabor, então
// é raro de propósito. Quando existe, fica na Adega de um andar sorteado entre os de ELIXIR_FLOORS. Sorteio próprio da seed,
// para não mudar o dos outros itens.
export const ELIXIR_CHANCE = 0.05
export const ELIXIR_FLOORS = [1, 2, 3, 4]
const ELIXIR_SEED = 9200

// As outras Adegas (todas as dos andares 1 a 4 que o jogador achar) levam um item comum em CELLAR_ITEM_CHANCE das vezes;
// as outras ficam sem item (só os grãos e garfos delas). Sorteio próprio da seed e do andar.
export const CELLAR_ITEM_CHANCE = 0.25
const CELLAR_SEED = 9400

// Os itens de cada tipo de sala, embaralhados pela seed: { tipo: [ids] }. É de onde as salas tiram os itens (offerRoomItems).
// O sorteio anda tipo por tipo na ordem de ITEM_POOL_TYPES, então a lista de um tipo não depende das outras.
export function buildItemPools(seed, catalog) {
  const random = createRandom(mixSeed(seed, ITEM_DRAW_SEED))
  const pools = {}
  for (const type of ITEM_POOL_TYPES) {
    const candidates = []
    for (const id of Object.keys(catalog)) {
      const { roomTypes } = catalog[id]
      if (Array.isArray(roomTypes) && roomTypes.includes(type)) candidates.push(id)
    }
    pools[type] = shuffle(random, candidates)
  }
  return pools
}

// Em que andar o Elixir cai nesta run (0 = a run não tem Elixir): sorteio próprio da seed
export function getElixirFloor(seed) {
  const random = createRandom(mixSeed(seed, ELIXIR_SEED))
  const hasElixir = random() < ELIXIR_CHANCE
  const floor = ELIXIR_FLOORS[Math.floor(random() * ELIXIR_FLOORS.length)]
  return hasElixir ? floor : 0
}

// Quantos itens a sala mostra: um por casa 't' do layout. A Loja vende um item só (os outros pedestais são garfo e coração).
function getItemCount(room) {
  if (room.type === 'loja') return 1
  return getLayoutPoints(room.layoutId).items.length
}

// Adega: no andar do Elixir ela leva o Elixir. Nas outras, cada Adega tem CELLAR_ITEM_CHANCE de levar um item comum
// (sorteio da seed e do andar, então não depende do caminho do jogador). Devolve a lista com 0 ou 1 item.
function pickCellarItems(run, floorNumber, pool) {
  if (getElixirFloor(run.seed) === floorNumber && pool.includes(ELIXIR_ITEM_ID)) return [ELIXIR_ITEM_ID]
  const random = createRandom(mixSeed(mixSeed(run.seed, CELLAR_SEED), floorNumber))
  if (random() >= CELLAR_ITEM_CHANCE) return []
  for (const id of pool) {
    if (id !== ELIXIR_ITEM_ID && !run.seenItems.includes(id) && !run.items.includes(id)) return [id]
  }
  return []
}

// O jogador VÊ a sala (cruza a porta dela, começa ou continua a run nela, ou, no Chefe, o tambor cai): ela sorteia os
// itens dos pedestais. Cada item sai da lista do tipo (run.itemPools) quando é visto, e só então: sala que ele nunca
// visita não gasta item, e o item que ele viu (pegou ou recusou) não volta. Os itens ficam guardados na sala (room.offered,
// que vai no save), então ela mostra sempre os mesmos. O Fliperama não entra aqui: o item dele sai da jogada (arcade.js).
// Devolve a lista de itens vistos da run (run.seenItems) já com os desta sala.
export function offerRoomItems(run, floorNumber, room) {
  if (room.offered || !ITEM_ROOM_TYPES.includes(room.type)) return run.seenItems
  if (room.type === 'chefe' && !room.drumDropped) return run.seenItems // o pedestal do chefe só aparece com o tambor
  const pool = run.itemPools[room.type] ?? []
  let items = []
  if (room.type === 'adega') {
    items = pickCellarItems(run, floorNumber, pool)
  } else {
    for (const id of pool) {
      if (items.length >= getItemCount(room)) break
      // Quem já tem o item (ganhou pela tecla I, por exemplo, sem ter visto numa sala) não o vê de novo: a sala mostra o próximo da lista
      if (!run.seenItems.includes(id) && !run.items.includes(id)) items.push(id)
    }
  }
  room.offered = items
  return [...run.seenItems, ...items]
}

// O item que sai no prêmio de item do Fliperama: o primeiro da lista da seed que o jogador ainda não tem, ou null
// (quem já tem os dois itens recebe grãos no lugar). Só sai um por Fliperama, ou seja, um por andar (run.js).
export function getArcadeItem(run) {
  for (const id of run.itemPools.fliperama ?? []) {
    if (!run.items.includes(id)) return id
  }
  return null
}

// Pedestais da sala. Cada um: { id, x, y, box, variant, itemId, consumable, price, maxHealthCost }.
// - id = a casa ('col-row'); x, y = o meio da base; box = a caixa sólida;
// - itemId = o item em cima, ou null se o item já foi pego nesta sala (o pedestal fica vazio);
// - consumable = 'garfo' ou 'coracao' (só na Loja), ou null;
// - price = o preço em grãos (só na Loja); 0 = de graça;
// - maxHealthCost = quanto de vida máxima o item cobra ao ser pego (Sala do Pacto), em meios corações; 0 = de graça.
// Não aparece pedestal: na sala sem item, na sala do chefe antes de ela ficar limpa e quando o item já saiu
// na run por outro caminho (as recompensas de "repetição" dos item.md ficam de fora, por decisão do Victor).
export function getRoomPedestals(run, room) {
  if (room.type === 'loja') return getShopPedestals(run, room)
  if (room.type === 'fliperama') return getArcadePedestals(run, room)
  const variant = PEDESTAL_VARIANTS[room.type]
  if (!variant) return []
  if (room.type === 'chefe' && !room.drumDropped) return [] // o pedestal do chefe aparece junto com o tambor

  const items = room.offered ?? [] // os itens que a sala sorteou quando o jogador a viu (offerRoomItems)
  const points = getLayoutPoints(room.layoutId).items
  const pedestals = []
  for (let index = 0; index < items.length; index++) {
    const itemId = items[index]
    const { col, row } = points[index]
    const id = `${col}-${row}`
    const emptied = room.emptied.includes(id)
    if (isGone(run, room, id)) continue
    if (!emptied && run.items.includes(itemId)) continue

    const maxHealthCost = run.catalog[itemId]?.effect?.maxHealthCost ?? 0
    pedestals.push(createPedestal(col, row, variant, { itemId: emptied ? null : itemId, maxHealthCost }))
  }
  return pedestals
}

// Um pedestal na casa (col, row). goods = { itemId, consumable, price, maxHealthCost } (o que faltar fica vazio ou 0)
function createPedestal(col, row, variant, goods) {
  const rect = getCellRect(col, row)
  const x = rect.x + rect.width / 2
  const y = rect.y + rect.height * 0.75
  const box = { x: x - PEDESTAL_BOX.width / 2, y: y - PEDESTAL_BOX.height, width: PEDESTAL_BOX.width, height: PEDESTAL_BOX.height }
  return {
    id: `${col}-${row}`,
    x,
    y,
    box,
    variant,
    itemId: goods.itemId ?? null,
    consumable: goods.consumable ?? null,
    price: goods.price ?? 0,
    maxHealthCost: goods.maxHealthCost ?? 0,
  }
}

// Loja: o balcão vende SHOP_GOODS, cada pedestal uma vez só (o vendido fica vazio). O pedestal do meio vende o item
// da Loja pelo preço do catálogo; se o jogador já tem o item, ele vende um coração. O pedestal-loja tem uma plaquinha
// com o grão (sem número); o preço de verdade é desenhado embaixo dela, por drawPedestals.js.
function getShopPedestals(run, room) {
  // O item à venda é o que a Loja sorteou quando o jogador a viu; se ele já o tem (ou a lista acabou), vende um coração
  const offered = room.offered?.[0] ?? null
  const shopItem = offered && !run.items.includes(offered) ? offered : null
  const points = getLayoutPoints(room.layoutId).items
  const pedestals = []
  for (let index = 0; index < points.length && index < SHOP_GOODS.length; index++) {
    const { col, row } = points[index]
    if (room.emptied.includes(`${col}-${row}`)) {
      if (!isGone(run, room, `${col}-${row}`)) pedestals.push(createPedestal(col, row, 'loja', {}))
      continue
    }
    let goods = { consumable: SHOP_GOODS[index], price: SHOP_PRICES[SHOP_GOODS[index]] }
    if (SHOP_GOODS[index] === 'item' && shopItem) goods = { itemId: shopItem, price: run.catalog[shopItem].price ?? 0 }
    else if (SHOP_GOODS[index] === 'item') goods = { consumable: 'coracao', price: SHOP_PRICES.coracao }
    pedestals.push(createPedestal(col, row, 'loja', goods))
  }
  return pedestals
}

// Fliperama: o pedestal à frente do tambor aparece com o item que sair na jogada (room.prize), depois que o tambor
// para de girar. Pego o item, ele fica vazio até o jogador sair da sala (como os outros).
function getArcadePedestals(run, room) {
  const point = getLayoutPoints(room.layoutId).items[0]
  if (!point || !room.prize) return []
  const id = `${point.col}-${point.row}`
  if (run.arcadeSpin?.roomId === room.id || isGone(run, room, id)) return []
  const emptied = room.emptied.includes(id)
  return [createPedestal(point.col, point.row, 'base', { itemId: emptied ? null : room.prize })]
}

// O pedestal vazio some: ele só continua aparecendo enquanto o jogador está na sala em que o esvaziou
// (run.emptiedHere). Ao sair e voltar, ou ao continuar a run, ele não está mais lá.
function isGone(run, room, id) {
  const emptiedHere = room.id === run.roomId && (run.emptiedHere ?? []).includes(id)
  return room.emptied.includes(id) && !emptiedHere
}

// O pedestal tem alguma coisa em cima (item, garfo ou coração)?
export function hasGoods(pedestal) {
  return Boolean(pedestal.itemId || pedestal.consumable)
}

// Pedestal com alguma coisa em que os pés do jogador encostam, ou null
export function findTouchedPedestal(pedestals, position) {
  const feet = getFeetBox(position, TOUCH_MARGIN)
  for (const pedestal of pedestals) {
    if (hasGoods(pedestal) && overlaps(feet, pedestal.box)) return pedestal
  }
  return null
}

// Pedestal com alguma coisa mais perto dos pés, até INFO_DISTANCE, ou null: a caixa de descrição mostra o que tem nele
export function findNearbyPedestal(pedestals, position) {
  let nearest = null
  let nearestDistance = INFO_DISTANCE
  for (const pedestal of pedestals) {
    if (!hasGoods(pedestal)) continue
    const distance = Math.hypot(pedestal.x - position.x, pedestal.y - position.y)
    if (distance <= nearestDistance) {
      nearest = pedestal
      nearestDistance = distance
    }
  }
  return nearest
}

// Caixas sólidas dos pedestais, para juntar às paredes e aos obstáculos (getRoomSolids)
export function getPedestalSolids(pedestals) {
  const boxes = []
  for (const pedestal of pedestals) boxes.push(pedestal.box)
  return boxes
}
