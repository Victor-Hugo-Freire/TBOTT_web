import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { SHOP_PRICES } from '../src/data/economy.js'
import { PEDESTAL_SPRITES } from '../src/data/roomSprites.js'
import { overlaps } from '../src/utils/collision.js'
import { getEntryPosition, SIDES } from '../src/utils/doors.js'
import { generateFloor, LAST_FLOOR } from '../src/utils/floorGenerator.js'
import {
  buildItemPools,
  CELLAR_ITEM_CHANCE,
  CHOICE_ROOM_TYPES,
  ELIXIR_CHANCE,
  ELIXIR_FLOORS,
  findNearbyPedestal,
  findTouchedPedestal,
  getArcadeItem,
  getElixirFloor,
  getPedestalSolids,
  getRoomPedestals,
  hasGoods,
  INFO_DISTANCE,
  offerRoomItems,
  PEDESTAL_VARIANTS,
} from '../src/utils/pedestals.js'
import { FIN_LAP_MS, getSharkFinPosition, isInPuddle, isNearFin } from '../src/utils/roomInteractions.js'
import { getLayoutPoints, ROOM_LAYOUTS } from '../src/utils/roomLayout.js'
import { getFeetBox } from '../src/utils/roomMovement.js'
import { TEST_CATALOG, TREASURE_ITEMS } from './helpers/testCatalog.js'

// Sala e run mínimas, só com o que getRoomPedestals lê. items = os itens que a sala sorteou (room.offered), na ordem das
// casas 't': fakeRun já os põe na sala, como se o jogador a tivesse visto.
function fakeRoom(layoutId, fields = {}) {
  const type = ROOM_LAYOUTS.find((layout) => layout.id === layoutId).type
  return { id: '4-4', type, layoutId, cleared: true, emptied: [], offered: null, ...fields }
}
function fakeRun(room, items, fields = {}) {
  room.offered = items
  return { catalog: TEST_CATALOG, floor: { number: 1 }, items: [], ...fields }
}
// Pedestais de um layout com itens de Tesouro em todas as casas 't'
function pedestalsOf(layoutId) {
  const room = fakeRoom(layoutId)
  const count = getLayoutPoints(layoutId).items.length
  return getRoomPedestals(fakeRun(room, TREASURE_ITEMS.slice(0, count)), room)
}
const PEDESTAL_LAYOUTS = ROOM_LAYOUTS.filter((layout) => PEDESTAL_VARIANTS[layout.type])

describe('pedestais nos layouts', () => {
  test('cada sala usa um pedestal que existe; o God e o Palco usam o pedestal comum', () => {
    for (const variant of Object.values(PEDESTAL_VARIANTS)) assert.ok(PEDESTAL_SPRITES[variant], variant)
    assert.deepEqual(PEDESTAL_VARIANTS, { tesouro: 'base', chefe: 'base', god: 'base', adega: 'adega', pacto: 'pacto', palco: 'base' })
  })

  test('todo layout de sala com item tem de 1 a 3 casas de pedestal; só o Pacto passa de 2', () => {
    for (const layout of PEDESTAL_LAYOUTS) {
      const count = getLayoutPoints(layout.id).items.length
      const max = layout.type === 'pacto' ? 3 : 2
      assert.ok(count >= 1 && count <= max, `${layout.id}: ${count}`)
    }
  })

  test('salas de escolha: Tesouro e God (no Pacto, cada item tem o seu custo e dá para pegar mais de um)', () => {
    assert.deepEqual(CHOICE_ROOM_TYPES, ['tesouro', 'god'])
  })

  test('o pedestal do Pacto fica na fileira 4: um pouco abaixo do meio da sala (y 525), longe da porta de baixo', () => {
    const [pedestal] = pedestalsOf('pacto')
    assert.ok(pedestal.y > 590 && pedestal.y < 640, `y = ${pedestal.y}`)
  })

  test('nenhum pedestal tapa a entrada de uma porta', () => {
    for (const layout of PEDESTAL_LAYOUTS) {
      for (const pedestal of pedestalsOf(layout.id)) {
        for (const side of SIDES) {
          assert.equal(overlaps(getFeetBox(getEntryPosition(side), 16), pedestal.box), false, `${layout.id} ${side}`)
        }
      }
    }
  })

  test('na Sala do Pacto, pegar qualquer item não leva o Tung para a poça nem para perto da barbatana', () => {
    for (const layout of PEDESTAL_LAYOUTS.filter((item) => item.type === 'pacto')) {
      for (const pedestal of pedestalsOf(layout.id)) {
        // pés encostados no pedestal por cima (o lado mais perto da poça) e pelos lados
        const touches = [
          { x: pedestal.x, y: pedestal.box.y - 1 },
          { x: pedestal.box.x - 27, y: pedestal.y },
          { x: pedestal.box.x + pedestal.box.width + 27, y: pedestal.y },
        ]
        for (const feet of touches) {
          assert.equal(isInPuddle(feet), false, layout.id)
          for (let finMs = 0; finMs < FIN_LAP_MS; finMs += 50) {
            assert.equal(isNearFin(feet, getSharkFinPosition(finMs)), false, `${layout.id}: barbatana aos ${finMs} ms`)
          }
        }
      }
    }
  })
})

// Uma run de teste que PASSA POR TODAS as salas, do andar 1 ao 5, na ordem em que o gerador as lista, vendo os itens de
// cada uma (offerRoomItems). Devolve os itens de cada sala ('andar:sala': [ids]) e a run no fim.
function visitAllRooms(seed, catalog = TEST_CATALOG) {
  const run = { seed, catalog, itemPools: buildItemPools(seed, catalog), seenItems: [], items: [] }
  const offered = {}
  for (let floorNumber = 1; floorNumber <= LAST_FLOOR; floorNumber++) {
    for (const room of generateFloor(seed, floorNumber).rooms) {
      room.drumDropped = true // o tambor do chefe já caiu: o pedestal dele existe
      run.seenItems = offerRoomItems(run, floorNumber, room)
      if (room.offered) offered[`${floorNumber}:${room.id}`] = room.offered
    }
  }
  return { run, offered }
}

describe('itens das salas, sorteados quando o jogador as vê (offerRoomItems)', () => {
  test('a mesma seed dá sempre os mesmos itens nas mesmas salas', () => {
    assert.deepEqual(visitAllRooms(42).offered, visitAllRooms(42).offered)
  })

  test('nenhum item repete na run, nem nas salas de escolha', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const all = Object.values(visitAllRooms(seed).offered).flat()
      assert.equal(new Set(all).size, all.length, `seed ${seed}`)
    }
  })

  test('cada sala recebe um item por casa de pedestal, enquanto a lista do tipo dela tiver itens', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const { offered } = visitAllRooms(seed)
      let treasureLeft = TREASURE_ITEMS.length
      for (let floorNumber = 1; floorNumber <= LAST_FLOOR; floorNumber++) {
        for (const room of generateFloor(seed, floorNumber).rooms.filter((item) => item.type === 'tesouro')) {
          const items = offered[`${floorNumber}:${room.id}`]
          const expected = Math.min(getLayoutPoints(room.layoutId).items.length, treasureLeft)
          assert.equal(items.length, expected, `seed ${seed} andar ${floorNumber}`)
          for (const id of items) assert.ok(TREASURE_ITEMS.includes(id))
          treasureLeft -= items.length
        }
      }
    }
  })

  test('Chefe (7 itens na leva B): cada sala de chefe da run recebe um item diferente, da lista do Chefe', () => {
    const seed = 5
    const { offered } = visitAllRooms(seed)
    const bossItems = []
    for (let floorNumber = 1; floorNumber <= LAST_FLOOR; floorNumber++) {
      const boss = generateFloor(seed, floorNumber).rooms.find((room) => room.type === 'chefe')
      bossItems.push(offered[`${floorNumber}:${boss.id}`])
    }
    const flat = bossItems.flat()
    assert.equal(flat.length, LAST_FLOOR, 'uma recompensa por chefe, nos 5 andares')
    assert.equal(new Set(flat).size, flat.length, 'sem repetir')
    for (const id of flat) assert.ok(TEST_CATALOG[id].roomTypes.includes('chefe'), id)
  })

  test('sem catálogo, nenhuma sala tem item', () => {
    for (const items of Object.values(visitAllRooms(3, {}).offered)) assert.deepEqual(items, [])
  })

  test('há salas de escolha (2 itens) entre as seeds', () => {
    let choices = 0
    for (let seed = 1; seed <= 40; seed++) {
      for (const items of Object.values(visitAllRooms(seed).offered)) if (items.length === 2) choices += 1
    }
    assert.ok(choices > 0)
  })

  test('sala que o jogador nunca visita não gasta item: o que ela guardaria fica para a próxima', () => {
    const seed = 12345
    const rooms = []
    for (let floorNumber = 1; floorNumber <= LAST_FLOOR; floorNumber++) {
      for (const room of generateFloor(seed, floorNumber).rooms.filter((item) => item.type === 'tesouro')) rooms.push({ floorNumber, room })
    }
    assert.ok(rooms.length >= 2)
    const run = { seed, catalog: TEST_CATALOG, itemPools: buildItemPools(seed, TEST_CATALOG), seenItems: [], items: [] }
    const pool = run.itemPools.tesouro
    // pula a 1ª sala do Tesouro e entra direto na 2ª: ela recebe os PRIMEIROS itens da lista
    run.seenItems = offerRoomItems(run, rooms[1].floorNumber, rooms[1].room)
    const secondCount = getLayoutPoints(rooms[1].room.layoutId).items.length
    assert.deepEqual(rooms[1].room.offered, pool.slice(0, secondCount))
    // e só então ele entra na 1ª: ela recebe os itens seguintes (os que a 2ª não viu)
    run.seenItems = offerRoomItems(run, rooms[0].floorNumber, rooms[0].room)
    const firstCount = getLayoutPoints(rooms[0].room.layoutId).items.length
    assert.deepEqual(rooms[0].room.offered, pool.slice(secondCount, secondCount + firstCount))
    assert.equal(rooms[0].room.offered.some((id) => rooms[1].room.offered.includes(id)), false, 'nenhum item nas duas salas')
  })

  test('a sala sorteia uma vez só: ver de novo mostra os mesmos itens e não gasta outros', () => {
    const seed = 12345
    const room = generateFloor(seed, 1).rooms.find((item) => item.type === 'tesouro')
    const run = { seed, catalog: TEST_CATALOG, itemPools: buildItemPools(seed, TEST_CATALOG), seenItems: [], items: [] }
    const seen = offerRoomItems(run, 1, room)
    const offered = [...room.offered]
    assert.deepEqual(seen, offered)
    assert.deepEqual(offerRoomItems({ ...run, seenItems: seen }, 1, room), seen, 'a lista de vistos não muda')
    assert.deepEqual(room.offered, offered)
  })

  test('o item que o jogador já viu (pegou ou recusou) não volta em outra sala', () => {
    const seed = 12345
    const room = generateFloor(seed, 1).rooms.find((item) => item.type === 'tesouro')
    const pool = buildItemPools(seed, TEST_CATALOG).tesouro
    const run = { seed, catalog: TEST_CATALOG, itemPools: buildItemPools(seed, TEST_CATALOG), seenItems: [pool[0]], items: [] }
    offerRoomItems(run, 1, room)
    assert.equal(room.offered.includes(pool[0]), false)
    assert.equal(room.offered[0], pool[1])
  })

  test('sala sem pedestal de item (inicial, comum, Descanso, Fliperama) não sorteia nada', () => {
    const run = { seed: 7, catalog: TEST_CATALOG, itemPools: buildItemPools(7, TEST_CATALOG), seenItems: [], items: [] }
    for (const type of ['inicial', 'comum', 'descanso', 'fliperama']) {
      const room = { id: '4-4', type, layoutId: null, offered: null }
      assert.deepEqual(offerRoomItems(run, 1, room), [], type)
      assert.equal(room.offered, null, type)
    }
  })

  test('o pedestal do chefe só sorteia quando o tambor cai', () => {
    const run = { seed: 7, catalog: TEST_CATALOG, itemPools: buildItemPools(7, TEST_CATALOG), seenItems: [], items: [] }
    const boss = { id: '4-4', type: 'chefe', layoutId: 'chefe', drumDropped: false, offered: null }
    assert.deepEqual(offerRoomItems(run, 1, boss), [])
    assert.equal(boss.offered, null)
    boss.drumDropped = true
    const [itemId, ...others] = offerRoomItems(run, 1, boss)
    assert.deepEqual(others, [], 'um item só')
    assert.ok(TEST_CATALOG[itemId].roomTypes.includes('chefe'), itemId)
    assert.deepEqual(boss.offered, [itemId])
  })

  test('Loja: vende um item só por Loja, tirado da lista do tipo; sem item na lista, o pedestal vende coração', () => {
    const run = { seed: 7, catalog: TEST_CATALOG, itemPools: buildItemPools(7, TEST_CATALOG), seenItems: [], items: [] }
    const shop = { id: '4-4', type: 'loja', layoutId: 'loja', offered: null }
    const [first, second] = run.itemPools.loja
    assert.equal(run.itemPools.loja.length, 7, 'a Loja tem 7 itens')
    assert.deepEqual(offerRoomItems(run, 1, shop), [first], 'a lista de vistos ganha o item da Loja')
    assert.deepEqual(shop.offered, [first])
    const nextShop = { id: '2-2', type: 'loja', layoutId: 'loja', offered: null }
    offerRoomItems({ ...run, seenItems: [first] }, 2, nextShop)
    assert.deepEqual(nextShop.offered, [second], 'a próxima Loja vende o próximo da lista')
    const lastShop = { id: '3-3', type: 'loja', layoutId: 'loja', offered: null }
    offerRoomItems({ ...run, seenItems: run.itemPools.loja }, 3, lastShop)
    assert.deepEqual(lastShop.offered, [], 'sem item na lista, a Loja não oferece nenhum (o pedestal vende coração)')
  })
})

describe('pedestais da sala (getRoomPedestals)', () => {
  test('um pedestal em cada casa t do layout, com os itens na ordem', () => {
    const pedestals = pedestalsOf('tesouro-03')
    assert.deepEqual(pedestals.map((item) => item.id), ['3-3', '9-3'])
    assert.deepEqual(pedestals.map((item) => item.itemId), TREASURE_ITEMS.slice(0, 2))
    assert.equal(pedestals[0].variant, 'base')
    assert.equal(pedestals[0].box.y + pedestals[0].box.height, pedestals[0].y)
  })

  test('salas sem pedestal de item: inicial, comum e Descanso', () => {
    for (const type of ['inicial', 'comum', 'descanso']) {
      assert.deepEqual(getRoomPedestals(fakeRun({ id: '4-4' }, ['achocolatado']), { id: '4-4', type, layoutId: type === 'comum' ? 'comum-01' : type, cleared: true, emptied: [] }), [], type)
    }
  })

  test('na sala do chefe o pedestal só aparece junto com o tambor (depois da luta)', () => {
    const dirty = fakeRoom('chefe', { cleared: false })
    assert.deepEqual(getRoomPedestals(fakeRun(dirty, ['rolo-de-bronze']), dirty), [])
    const waiting = fakeRoom('chefe', { drumDropped: false })
    assert.deepEqual(getRoomPedestals(fakeRun(waiting, ['rolo-de-bronze']), waiting), [], 'chefe morto, tambor ainda no ar')
    const clean = fakeRoom('chefe', { drumDropped: true })
    assert.equal(getRoomPedestals(fakeRun(clean, ['rolo-de-bronze']), clean).length, 1)
  })

  test('item pego nesta visita: o pedestal fica vazio enquanto ele está na sala', () => {
    const room = fakeRoom('adega', { emptied: ['6-2'] })
    const here = { items: ['elixir-eletrico'], roomId: room.id, emptiedHere: ['6-2'] }
    const [pedestal] = getRoomPedestals(fakeRun(room, ['elixir-eletrico'], here), room)
    assert.equal(pedestal.itemId, null)
  })

  test('pedestal vazio de outra visita (saiu e voltou, ou continuou a run): não aparece mais', () => {
    const room = fakeRoom('adega', { emptied: ['6-2'] })
    assert.deepEqual(getRoomPedestals(fakeRun(room, ['elixir-eletrico'], { items: ['elixir-eletrico'], roomId: room.id }), room), [])
    // e na sala que entra deslizando (ainda não é a sala atual) ele também não aparece
    const sliding = { items: ['elixir-eletrico'], roomId: 'outra', emptiedHere: ['6-2'] }
    assert.deepEqual(getRoomPedestals(fakeRun(room, ['elixir-eletrico'], sliding), room), [])
  })

  test('item que já saiu na run por outro caminho: o pedestal dele não aparece', () => {
    const room = fakeRoom('tesouro-03')
    const pedestals = getRoomPedestals(fakeRun(room, ['cafe-duplo', 'mucarela'], { items: ['cafe-duplo'] }), room)
    assert.deepEqual(pedestals.map((item) => item.itemId), ['mucarela'])
  })

  test('o pedestal do Pacto mostra o custo em vida máxima; os outros são de graça', () => {
    const pact = fakeRoom('pacto')
    assert.equal(getRoomPedestals(fakeRun(pact, ['dente-de-tubarao']), pact)[0].maxHealthCost, 2)
    assert.equal(pedestalsOf('tesouro-01')[0].maxHealthCost, 0)
  })

  test('as caixas sólidas são as dos pedestais', () => {
    const pedestals = pedestalsOf('tesouro-04')
    assert.deepEqual(getPedestalSolids(pedestals), [pedestals[0].box, pedestals[1].box])
  })
})

describe('perto do pedestal: encostar e ler a descrição', () => {
  const [pedestal] = pedestalsOf('tesouro-01')

  test('os pés encostados na borda de baixo do pedestal contam; longe, não', () => {
    assert.equal(findTouchedPedestal([pedestal], { x: pedestal.x, y: pedestal.y + 21 }), pedestal)
    assert.equal(findTouchedPedestal([pedestal], { x: pedestal.x, y: pedestal.y + 80 }), null)
  })

  test('pedestal vazio não conta', () => {
    assert.equal(findTouchedPedestal([{ ...pedestal, itemId: null }], { x: pedestal.x, y: pedestal.y + 21 }), null)
  })

  test('a descrição aparece até INFO_DISTANCE do pedestal, do mais perto', () => {
    const [left, right] = pedestalsOf('tesouro-03')
    assert.equal(findNearbyPedestal([left, right], { x: left.x + 10, y: left.y + 30 }), left)
    assert.equal(findNearbyPedestal([left, right], { x: right.x, y: right.y + INFO_DISTANCE - 1 }), right)
    assert.equal(findNearbyPedestal([left, right], { x: 800, y: right.y + INFO_DISTANCE + 50 }), null)
    assert.equal(findNearbyPedestal([{ ...left, itemId: null }], { x: left.x, y: left.y + 30 }), null)
  })
})

describe('Loja: o balcão vende garfo, o item da Loja e coração, por grãos', () => {
  test('a Loja sem item sorteado (lista do tipo vazia) vende coração no pedestal do meio', () => {
    const shop = fakeRoom('loja')
    const middle = getRoomPedestals(fakeRun(shop, []), shop)[1]
    assert.deepEqual([middle.consumable, middle.itemId], ['coracao', null])
  })

  test('da esquerda para a direita: garfo (7), Achocolatado (preço do catálogo, 15) e coração (5), no pedestal da Loja (a plaquinha da arte só tem o grão)', () => {
    const shop = fakeRoom('loja')
    const pedestals = getRoomPedestals(fakeRun(shop, ['achocolatado']), shop)
    assert.deepEqual(
      pedestals.map((pedestal) => [pedestal.id, pedestal.consumable, pedestal.itemId, pedestal.price, pedestal.variant]),
      [
        ['4-3', 'garfo', null, SHOP_PRICES.garfo, 'loja'],
        ['6-3', null, 'achocolatado', TEST_CATALOG.achocolatado.price, 'loja'],
        ['8-3', 'coracao', null, SHOP_PRICES.coracao, 'loja'],
      ],
    )
  })

  test('com o Achocolatado já pego, o pedestal do meio vende um coração', () => {
    const shop = fakeRoom('loja')
    const middle = getRoomPedestals(fakeRun(shop, ['achocolatado'], { items: ['achocolatado'] }), shop)[1]
    assert.deepEqual([middle.consumable, middle.itemId, middle.price], ['coracao', null, SHOP_PRICES.coracao])
  })

  test('cada pedestal vende uma vez: o vendido fica vazio (e some ao sair da sala), os outros continuam', () => {
    const shop = fakeRoom('loja', { emptied: ['4-3'] })
    assert.equal(getRoomPedestals(fakeRun(shop, []), shop).length, 2, 'de outra visita, o vendido sumiu')
    const pedestals = getRoomPedestals(fakeRun(shop, [], { roomId: shop.id, emptiedHere: ['4-3'] }), shop)
    assert.equal(hasGoods(pedestals[0]), false)
    assert.equal(pedestals[0].price, 0)
    assert.equal(hasGoods(pedestals[1]), true)
    assert.equal(findTouchedPedestal([pedestals[0]], { x: pedestals[0].x, y: pedestals[0].y + 21 }), null)
    assert.equal(findTouchedPedestal([pedestals[2]], { x: pedestals[2].x, y: pedestals[2].y + 21 }), pedestals[2], 'garfo e coração contam ao encostar')
  })
})

describe('Fliperama: o pedestal à frente do tambor', () => {
  test('sem prêmio, não tem pedestal', () => {
    const arcade = fakeRoom('fliperama', { prize: null })
    assert.deepEqual(getRoomPedestals(fakeRun(arcade, []), arcade), [])
  })

  test('com o prêmio, o pedestal aparece na frente da máquina; enquanto o tambor gira, ainda não', () => {
    const arcade = fakeRoom('fliperama', { prize: 'chifre-da-sorte' })
    const [pedestal] = getRoomPedestals(fakeRun(arcade, []), arcade)
    assert.deepEqual([pedestal.id, pedestal.itemId], ['6-4', 'chifre-da-sorte'])
    const spinning = fakeRun(arcade, [], { arcadeSpin: { roomId: arcade.id, elapsedMs: 300 } })
    assert.deepEqual(getRoomPedestals(spinning, arcade), [])
  })

  test('pego o item, o pedestal fica vazio enquanto ele está na sala e some depois', () => {
    const taken = fakeRoom('fliperama', { prize: 'chifre-da-sorte', emptied: ['6-4'] })
    const here = fakeRun(taken, [], { roomId: taken.id, emptiedHere: ['6-4'] })
    assert.equal(getRoomPedestals(here, taken)[0].itemId, null)
    assert.deepEqual(getRoomPedestals(fakeRun(taken, [], { roomId: taken.id }), taken), [])
  })

  test('o item do prêmio: o primeiro da lista da seed que o jogador ainda não tem; com todos, nenhum', () => {
    const run = (items, pool = ['b', 'a']) => ({ itemPools: { fliperama: pool }, items })
    assert.equal(getArcadeItem(run([])), 'b')
    assert.equal(getArcadeItem(run(['b'])), 'a', 'com o primeiro, sai o outro')
    assert.equal(getArcadeItem(run(['a', 'b'])), null, 'com os dois, os grãos')
    assert.equal(getArcadeItem({ itemPools: {}, items: [] }), null)
    const pools = buildItemPools(9, TEST_CATALOG)
    assert.equal(getArcadeItem({ itemPools: pools, items: [] }), pools.fliperama[0], 'o primeiro da lista da seed (o Chifre da Sorte ou o Dado)')
  })

  test('os dois itens do Fliperama saem na ordem da seed: a lista tem os dois, sem repetir', () => {
    const catalog = { ...TEST_CATALOG, 'dado': { id: 'dado', name: 'Dado', rarity: 'incomum', roomTypes: ['fliperama'], effect: {} } }
    const firsts = new Set()
    for (let seed = 1; seed <= 40; seed++) {
      const pool = buildItemPools(seed, catalog).fliperama
      assert.deepEqual([...pool].sort(), ['chifre-da-sorte', 'dado'])
      firsts.add(pool[0])
    }
    assert.equal(firsts.size, 2, 'cada um sai primeiro em algumas seeds')
  })
})

// Itens (por 'andar:sala') das salas de Tesouro, Chefe e Palco da seed 12345 quando o jogador passa por todas, na ordem.
// Fotografia tirada em 2026-11-28, depois de o Tiramisu virar o Achocolatado e os Palitos de Pão virarem os Estalinhos: a API
// ordena os itens por nome, então os ids novos mudam o lugar deles no catálogo e a lista embaralhada do Tesouro (só ela mudou;
// o Chefe e o Palco ficaram iguais). Antes da troca, '1:6-4' tinha Café Duplo e Muçarela e '2:2-3' tinha os Palitos de Pão.
// Na leva A (2026-11-28) o Tesouro passou de 5 para 12 itens: as salas dos andares 4 e 5, que ficavam vazias, ganharam item.
// Na leva B (2026-11-28) o Chefe passou de 1 para 7 itens: os chefes dos andares 2 a 5 também ganharam recompensa.
// Na Adega e no Palco (2026-12-01) cada tipo passou de 1 para 6 ou 7 itens: os Palcos que ficavam vazios (andares 3, 4 e 5) ganharam item,
// e a Adega entrou na fotografia. O Tesouro e o Chefe não mudaram (a lista deles é sorteada antes das da Adega e do Palco).
// Com os 10 itens do Pacto (leva D, 2026-12-01) a lista do Pacto passou a gastar sorteios antes da do Palco: os Palcos mudaram de item.
// Se o sorteio dos itens mudar de novo, esta lista muda e o teste avisa.
const SEED_12345_ITEM_ROOMS = {
  '1:6-1': ['espumante'],
  '2:1-2': ['saca-rolhas'],
  '3:4-1': [],
  '4:6-6': ['gorgonzola'],
  '1:4-0': ['rolo-de-bronze'],
  '1:6-4': ['marmita', 'mucarela'],
  '2:3-4': ['guitarra'],
  '2:2-1': ['colher-de-pau'],
  '2:2-3': ['estilingue'],
  '3:6-3': ['pandeiro'],
  '3:6-0': ['retrovisor'],
  '3:7-1': ['concha-longa', 'dicionario'],
  '4:5-4': ['bambole'],
  '4:3-5': ['sapato-de-sapateado'],
  '4:5-7': ['coco-do-patapim'],
  '5:5-3': ['batuta-do-maestro'],
  '5:2-4': ['capuz-do-assassino'],
  '5:3-1': ['lupa', 'cafe-duplo'],
}

describe('seeds antigas: quem passa por todas as salas na ordem recebe os itens de antes', () => {
  test('Tesouro, Chefe e Palco da seed 12345', () => {
    const { offered } = visitAllRooms(12345)
    const wanted = {}
    for (const key of Object.keys(SEED_12345_ITEM_ROOMS)) wanted[key] = offered[key]
    assert.deepEqual(wanted, SEED_12345_ITEM_ROOMS)
  })
})

describe('Elixir Elétrico em 5% das runs (desbloqueia o Tung Tung Sabor)', () => {
  const SEEDS = 4000 // o sorteio do Elixir não gera andares, então é rápido

  test('só cerca de 5% das runs têm o Elixir', () => {
    let withElixir = 0
    for (let seed = 1; seed <= SEEDS; seed++) if (getElixirFloor(seed) !== 0) withElixir += 1
    const share = withElixir / SEEDS
    assert.ok(share > 0.035 && share < 0.065, `${withElixir} de ${SEEDS} runs (${(share * 100).toFixed(1)}%)`)
    assert.equal(ELIXIR_CHANCE, 0.05)
  })

  test('quando existe, cai num dos andares 1 a 4, e todos esses andares são sorteados', () => {
    const floors = new Set()
    for (let seed = 1; seed <= SEEDS; seed++) {
      const floor = getElixirFloor(seed)
      if (floor === 0) continue
      assert.ok(ELIXIR_FLOORS.includes(floor), `seed ${seed}: andar ${floor}`)
      floors.add(floor)
    }
    assert.deepEqual([...floors].sort(), [1, 2, 3, 4])
  })

  test('o sorteio é da seed: a mesma run sempre tem (ou não tem) o Elixir, no mesmo andar', () => {
    for (const seed of [3, 77, 2024, 99999]) assert.equal(getElixirFloor(seed), getElixirFloor(seed), `seed ${seed}`)
  })

  test('quando existe, o Elixir está na Adega daquele andar, e em nenhuma outra sala (e nunca mais de uma vez)', () => {
    let checked = 0
    for (let seed = 1; seed <= 400 && checked < 6; seed++) {
      const floor = getElixirFloor(seed)
      if (floor === 0) continue
      checked += 1
      const withElixir = Object.entries(visitAllRooms(seed).offered).filter(([, items]) => items.includes('elixir-eletrico'))
      assert.equal(withElixir.length, 1, `seed ${seed}`)
      const [key] = withElixir[0]
      const [floorNumber, roomId] = key.split(':')
      assert.equal(Number(floorNumber), floor)
      assert.equal(generateFloor(seed, floor).rooms.find((room) => room.id === roomId).type, 'adega')
    }
    assert.equal(checked, 6, 'achou seeds com Elixir para testar')
  })

  test('sem Elixir no catálogo, a Adega do andar sorteado fica sem item', () => {
    const { ['elixir-eletrico']: elixir, ...withoutElixir } = TEST_CATALOG
    assert.ok(elixir)
    for (let seed = 1; seed <= 400; seed++) {
      assert.equal(Object.values(visitAllRooms(seed, withoutElixir).offered).flat().includes('elixir-eletrico'), false)
    }
  })

  test('o sorteio do Elixir não mexe nos itens das outras salas (a lista do Tesouro é a mesma com ou sem Adega)', () => {
    for (const seed of [12345, 1, 2, 3]) {
      assert.deepEqual(buildItemPools(seed, TEST_CATALOG).tesouro, buildItemPools(seed, { ...TEST_CATALOG, 'adega-extra': { id: 'adega-extra', rarity: 'comum', roomTypes: ['adega'], effect: {} } }).tesouro)
    }
  })
})

describe('Adega: cada uma tem 25% de chance de levar um item comum', () => {
  // O catálogo de teste tem o Elixir e os 6 itens comuns da Adega (Saca-Rolhas, Espumante, Barril, Gorgonzola, Ampulheta e Lanterna)
  const CATALOG = TEST_CATALOG

  // As Adegas dos andares 1 a 4 de várias runs: { floorNumber, seed, items } (sem as do andar do Elixir)
  function collectCellars(seeds) {
    const cellars = []
    for (let seed = 1; seed <= seeds; seed++) {
      const { offered } = visitAllRooms(seed, CATALOG)
      for (let floorNumber = 1; floorNumber <= 4; floorNumber++) {
        if (getElixirFloor(seed) === floorNumber) continue
        const cellar = generateFloor(seed, floorNumber).rooms.find((room) => room.type === 'adega')
        if (cellar) cellars.push({ seed, floorNumber, items: offered[`${floorNumber}:${cellar.id}`] })
      }
    }
    return cellars
  }

  test('cerca de 25% das Adegas levam um item (um só, comum), e o Elixir não é um deles', () => {
    const cellars = collectCellars(300)
    assert.ok(cellars.length > 800, `${cellars.length} Adegas`)
    let withItem = 0
    for (const { items } of cellars) {
      assert.ok(items.length <= 1)
      if (items.length === 1) {
        withItem += 1
        assert.ok(CATALOG[items[0]].roomTypes.includes('adega') && items[0] !== 'elixir-eletrico', items[0])
      }
    }
    const share = withItem / cellars.length
    assert.ok(share > 0.19 && share < 0.31, `${withItem} de ${cellars.length} Adegas (${(share * 100).toFixed(1)}%)`)
    assert.equal(CELLAR_ITEM_CHANCE, 0.25)
  })

  test('a Adega que leva ou não item é da seed e do andar, e não do caminho do jogador', () => {
    const seed = 12345
    const { offered } = visitAllRooms(seed, CATALOG) // passou por todas as salas
    for (let floorNumber = 1; floorNumber <= 4; floorNumber++) {
      const cellar = generateFloor(seed, floorNumber).rooms.find((room) => room.type === 'adega')
      if (!cellar) continue
      // uma run que só vê esta Adega: leva (ou deixa de levar) item igual
      const run = { seed, catalog: CATALOG, itemPools: buildItemPools(seed, CATALOG), seenItems: [], items: [] }
      offerRoomItems(run, floorNumber, cellar)
      assert.equal(cellar.offered.length, offered[`${floorNumber}:${cellar.id}`].length, `andar ${floorNumber}`)
    }
  })

  test('nenhum item repete na run, nem os comuns da Adega', () => {
    for (let seed = 1; seed <= 200; seed++) {
      const all = Object.values(visitAllRooms(seed, CATALOG).offered).flat()
      assert.equal(new Set(all).size, all.length, `seed ${seed}`)
    }
  })
})
