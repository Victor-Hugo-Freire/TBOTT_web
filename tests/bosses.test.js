import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { BOSS_BODIES, BOSS_STUN_MS } from '../src/data/bossBehavior.js'
import { getBossBar, LOST_CHUNK_MS } from '../src/pages/SalaInicial/scene/drawBossBar.js'
import { getMinimapRoomState } from '../src/pages/SalaInicial/scene/drawMinimap.js'
import { getBossPhase, pickRunBosses } from '../src/utils/bosses.js'
import { getRoomDoors, SIDE_VECTORS } from '../src/utils/doors.js'
import { createRoomBoss } from '../src/utils/enemies.js'
import { generateFloor, getPactRoomType, LAST_FLOOR, setPactRoomType } from '../src/utils/floorGenerator.js'
import { getDeathCauseLabel } from '../src/utils/health.js'
import { buildBossCatalog } from '../src/utils/itemCatalog.js'
import { getRoomPedestals, offerRoomItems } from '../src/utils/pedestals.js'
import { createPlayer, getAttackHitbox } from '../src/utils/player.js'
import { normalizeProgressPayload } from '../src/utils/progress.js'
import { getCellPoint, getLayout, getLayoutPoints } from '../src/utils/roomLayout.js'
import { getFeetBox, ROOM_PLAYER_BOUNDS } from '../src/utils/roomMovement.js'
import { overlaps } from '../src/utils/collision.js'
import { createRun, createRunSnapshot, DRUM_AFTER_BOSS_MS, getCurrentRoom, getDrumBox, hasPactItem, isDrumVisible, updateRun } from '../src/utils/run.js'
import { damageTarget, stunTarget } from '../src/utils/targets.js'
import { TEST_BOSSES, TEST_CATALOG, TEST_ENEMIES } from './helpers/testCatalog.js'

const STEP = 1 / 20
const IDLE = { movement: { x: 0, y: 0 }, attackDirection: null }
const GROUP_A = ['brr-brr-patapim', 'chimpanzini-bananini', 'cinquecento-turbo', 'nonna-lasagnona'] // andares 1 e 2
const GROUP_B = ['ballerina-cappuccina', 'bombardiro-crocodilo', 'cappuccino-assassino'] // andares 3 e 4 (e a Nonna)
const { minX, maxX, minY, maxY } = ROOM_PLAYER_BOUNDS
// Pés encostados na parede, no meio do vão de cada porta
const DOOR_EDGES = { up: { x: 800, y: minY }, down: { x: 800, y: maxY }, left: { x: minX, y: 536 }, right: { x: maxX, y: 536 } }

// Primeira seed em que o andar tem uma sala que passa no `check`
function findSeed(floorNumber, check) {
  for (let seed = 1; seed < 1000; seed++) {
    if (generateFloor(seed, floorNumber).rooms.some(check)) return seed
  }
  throw new Error('nenhuma seed serviu')
}

function bossRoomOf(floor) {
  return floor.rooms.find((room) => room.type === 'chefe')
}

// Run começando na sala do chefe do andar, com o catálogo de teste (itens, inimigos e chefes)
function bossRun(seed, floorNumber, fields = {}) {
  const roomId = bossRoomOf(generateFloor(seed, floorNumber)).id
  return createRun({
    seed,
    floorNumber,
    roomId,
    characterId: 'tung-tung-sahur',
    catalog: TEST_CATALOG,
    enemyCatalog: TEST_ENEMIES,
    bossCatalog: TEST_BOSSES,
    ...fields,
  })
}

function steps(run, count, input = IDLE) {
  for (let i = 0; i < count; i++) run = updateRun(run, input, STEP)
  return run
}

function getBoss(run) {
  return run.targets.find((target) => target.boss)
}

// Mata o chefe de uma vez e roda um quadro (a sala fica limpa nesse quadro)
function killBoss(run) {
  run = { ...run, targets: run.targets.map((target) => (target.boss ? damageTarget(target, 999) : target)) }
  return updateRun(run, IDLE, STEP)
}

// Espera o tambor começar a cair (DRUM_AFTER_BOSS_MS depois da morte do chefe)
function waitDrum(run) {
  while (!getCurrentRoom(run).drumDropped) run = updateRun(run, IDLE, STEP)
  return run
}

// Encosta no chefe por um quadro (os pés dentro da área de contato dele)
function touchBoss(run) {
  const boss = getBoss(run)
  run.player = createPlayer({ x: boss.x, y: boss.y - 10 })
  return updateRun(run, IDLE, STEP)
}

// Sai da run e continua: o progresso vira JSON (como na API) e a run é recriada com o que voltou
function continueRun(run, change = (saved) => saved) {
  const saved = change(normalizeProgressPayload(JSON.parse(JSON.stringify(createRunSnapshot(run, 5000)))))
  return createRun({
    seed: saved.seed,
    floorNumber: saved.floor,
    roomId: saved.roomId,
    position: { x: saved.playerX, y: saved.playerY },
    characterId: saved.characterId,
    visitedRoomIds: saved.visitedRoomIds,
    clearedRoomIds: saved.clearedRoomIds,
    roomStates: saved.roomStates,
    health: saved.health,
    items: saved.items,
    catalog: TEST_CATALOG,
    enemyCatalog: TEST_ENEMIES,
    bossCatalog: TEST_BOSSES,
    pactRoomType: saved.pactRoomType,
    seenItems: saved.seenItems,
  })
}

describe('pickRunBosses (o chefe de cada andar)', () => {
  test('a mesma seed dá sempre os mesmos chefes; seeds diferentes variam', () => {
    assert.deepEqual(pickRunBosses(42, TEST_BOSSES), pickRunBosses(42, TEST_BOSSES))
    const firstFloors = new Set()
    for (let seed = 1; seed <= 60; seed++) firstFloors.add(pickRunBosses(seed, TEST_BOSSES)[0])
    assert.deepEqual([...firstFloors].sort(), GROUP_A, 'os 4 chefes do grupo dos andares 1 e 2 aparecem no andar 1')
  })

  test('segue os andares do catálogo, sem repetir chefe, e o andar 5 é sempre o Tralalero', () => {
    for (let seed = 1; seed <= 300; seed++) {
      const bosses = pickRunBosses(seed, TEST_BOSSES)
      assert.equal(bosses.length, LAST_FLOOR)
      assert.equal(new Set(bosses).size, LAST_FLOOR, `seed ${seed}: chefe repetido`)
      assert.ok(GROUP_A.includes(bosses[0]) && GROUP_A.includes(bosses[1]), `seed ${seed}: andares 1 e 2`)
      for (const floorBoss of [bosses[2], bosses[3]]) {
        const nonnaFree = floorBoss === 'nonna-lasagnona' && !bosses.slice(0, 2).includes('nonna-lasagnona')
        assert.ok(GROUP_B.includes(floorBoss) || nonnaFree, `seed ${seed}: andares 3 e 4`)
      }
      assert.equal(bosses[4], 'tralalero-tralala')
    }
  })

  test('a Nonna aparece nos andares 3 e 4 só quando não saiu nos andares 1 e 2', () => {
    let nonnaLate = 0
    for (let seed = 1; seed <= 300; seed++) {
      const bosses = pickRunBosses(seed, TEST_BOSSES)
      if (bosses[2] === 'nonna-lasagnona' || bosses[3] === 'nonna-lasagnona') nonnaLate++
    }
    assert.ok(nonnaLate > 0)
  })

  test('a ordem do catálogo da API não muda os chefes', () => {
    const reversed = Object.fromEntries(Object.entries(TEST_BOSSES).reverse())
    assert.deepEqual(pickRunBosses(7, reversed), pickRunBosses(7, TEST_BOSSES))
  })

  test('sem catálogo, nenhum andar tem chefe', () => {
    assert.deepEqual(pickRunBosses(1, {}), [null, null, null, null, null])
  })
})

describe('buildBossCatalog e o chefe criado', () => {
  test('os 8 chefes com sprite entram por id; sem sprite (ou sem catálogo) são anotados', () => {
    const { bosses, missingSprite, missingInCatalog } = buildBossCatalog([...Object.values(TEST_BOSSES), { id: 'pizza-margheritron' }])
    assert.equal(Object.keys(bosses).length, 8)
    assert.deepEqual(missingSprite, ['pizza-margheritron'])
    assert.deepEqual(missingInCatalog, [])
    assert.deepEqual(buildBossCatalog(null).missingInCatalog.length, 8)
  })

  test('o chefe nasce na casa "i" da sala do chefe, com a vida, o dano e o nome do catálogo', () => {
    const floor = generateFloor(1, 1)
    const room = bossRoomOf(floor)
    const [boss] = createRoomBoss('cinquecento-turbo', TEST_BOSSES, room)
    const { col, row } = getLayoutPoints(room.layoutId).enemies[0]
    assert.deepEqual({ x: boss.x, y: boss.y }, getCellPoint(col, row))
    assert.equal(boss.boss, true)
    assert.equal(boss.health, TEST_BOSSES['cinquecento-turbo'].health)
    assert.equal(boss.damage, 1)
    assert.equal(boss.name, 'Cinquecento Turbo')
    assert.equal(boss.width, BOSS_BODIES['cinquecento-turbo'].width)
    assert.ok(boss.base.width > 44, 'a base do chefe é maior que a dos inimigos')
    assert.deepEqual(createRoomBoss(null, TEST_BOSSES, room), [])
  })

  test('a Muçarela prende o chefe só por BOSS_STUN_MS', () => {
    const [boss] = createRoomBoss('cinquecento-turbo', TEST_BOSSES, bossRoomOf(generateFloor(1, 1)))
    assert.equal(stunTarget(boss, 2000).stunMs, BOSS_STUN_MS)
  })

  test('a fase do chefe muda nas marcas da barra', () => {
    const [tralalero] = createRoomBoss('tralalero-tralala', TEST_BOSSES, bossRoomOf(generateFloor(1, 5)))
    assert.equal(getBossPhase(tralalero), 1)
    assert.equal(getBossPhase({ ...tralalero, health: 81 }), 2) // 60%
    assert.equal(getBossPhase({ ...tralalero, health: 40 }), 3) // 30%
    const [car] = createRoomBoss('cinquecento-turbo', TEST_BOSSES, bossRoomOf(generateFloor(1, 1)))
    assert.equal(getBossPhase({ ...car, health: 1 }), 1, 'o Cinquecento tem uma fase só')
  })

  test('morrer para um chefe tem o nome dele no aviso', () => {
    assert.equal(getDeathCauseLabel('cinquecento-turbo'), 'o Cinquecento Turbo')
    assert.equal(getDeathCauseLabel('nonna-lasagnona'), 'a Nonna Lasagnona')
  })
})

describe('luta na sala do chefe', () => {
  test('ao entrar: o chefe sorteado do andar, portas fechadas, sem tambor e sem pedestal', () => {
    const run = bossRun(1, 1)
    const room = getCurrentRoom(run)
    const boss = getBoss(run)
    assert.equal(boss.enemyId, run.bosses[0])
    assert.equal(room.cleared, false)
    assert.ok(getRoomDoors(run.floor, room).every((door) => door.state === 'closed'))
    assert.equal(isDrumVisible(room), false)
    assert.equal(run.drumDrop, null)
    assert.ok(!run.obstacles.some((obstacle) => obstacle.mechanic === 'tambor'), 'o tambor não é parede invisível')
    assert.deepEqual(getRoomPedestals(run, room), [])
  })

  test('encostar no chefe machuca com o dano dele', () => {
    const run = touchBoss(bossRun(1, 1))
    assert.equal(run.health, 6 - TEST_BOSSES[run.bosses[0]].damage)
  })

  test('o chefe morre: a sala fica limpa e as portas abrem, sem recompensa de sala limpa', () => {
    const run = killBoss(bossRun(1, 1))
    const room = getCurrentRoom(run)
    assert.equal(room.cleared, true)
    assert.ok(getRoomDoors(run.floor, room).every((door) => door.state === 'open'))
    assert.equal(room.rewards, 0, 'o prêmio da sala do chefe é só o item')
    assert.deepEqual(room.drops, [])
  })

  test('o tambor e o pedestal do Rolo esperam DRUM_AFTER_BOSS_MS depois da morte do chefe', () => {
    let run = killBoss(bossRun(1, 1))
    const room = getCurrentRoom(run)
    run = steps(run, DRUM_AFTER_BOSS_MS / 50 - 2)
    assert.equal(run.drumDrop, null, 'a morte do chefe ainda está tocando')
    assert.ok(!run.obstacles.some((obstacle) => obstacle.mechanic === 'tambor'))
    assert.deepEqual(getRoomPedestals(run, room), [])
    run = waitDrum(run)
    assert.ok(run.drumDrop, 'o tambor está caindo')
    assert.ok(run.obstacles.some((obstacle) => obstacle.mechanic === 'tambor'))
    const rewards = getRoomPedestals(run, room).map((pedestal) => pedestal.itemId)
    assert.equal(rewards.length, 1)
    assert.ok(TEST_CATALOG[rewards[0]].roomTypes.includes('chefe'), 'a recompensa é um item da lista do Chefe')
    run = steps(run, 40)
    assert.equal(run.drumDrop, null, 'o tambor terminou de cair')
  })

  test('sair da sala antes de o tambor cair: ele cai ao voltar', () => {
    const [side, neighborId] = Object.entries(bossRoomOf(generateFloor(1, 1)).neighbors).find(([, id]) => id)
    let run = killBoss(bossRun(1, 1, { clearedRoomIds: [neighborId] })) // a vizinha sem inimigos: dá para voltar
    const room = getCurrentRoom(run)
    run.player = createPlayer(DOOR_EDGES[side])
    run = updateRun(run, { movement: SIDE_VECTORS[side], attackDirection: null }, STEP)
    while (run.transition) run = updateRun(run, IDLE, STEP)
    assert.notEqual(run.roomId, room.id)
    assert.equal(run.drumWaitMs, 0)
    assert.equal(room.drumDropped, false)
    const back = { up: 'down', down: 'up', left: 'right', right: 'left' }[side]
    run.player = createPlayer(DOOR_EDGES[back])
    run = updateRun(run, { movement: SIDE_VECTORS[back], attackDirection: null }, STEP)
    while (run.transition) run = updateRun(run, IDLE, STEP)
    assert.equal(run.roomId, room.id)
    assert.ok(run.drumDrop, 'o tambor cai ao entrar')
  })

  test('sem catálogo de chefes a sala do chefe fica limpa ao entrar (como antes da luta)', () => {
    const run = bossRun(1, 1, { bossCatalog: {} })
    assert.equal(getCurrentRoom(run).cleared, true)
    assert.equal(getBoss(run), undefined)
    assert.ok(run.drumDrop)
  })

  test('o Tung em cima do lugar do tambor quando o chefe morre vai para a casa livre mais perto', () => {
    let run = bossRun(1, 1)
    const drum = getDrumBox()
    run.player = createPlayer({ x: drum.x + drum.width / 2, y: drum.y + drum.height - 2 })
    run = waitDrum(killBoss(run))
    assert.ok(!overlaps(getFeetBox(run.player), drum), 'ele não ficou preso dentro do tambor')
  })

  test('a porta para a sala do chefe abre com ela ainda não limpa (a luta começa ao chegar)', () => {
    const seed = 1
    const floor = generateFloor(seed, 1)
    const bossRoom = bossRoomOf(floor)
    const [side, neighborId] = Object.entries(bossRoom.neighbors).find(([, id]) => id)
    let run = createRun({ seed, roomId: neighborId, clearedRoomIds: [neighborId], characterId: 'x', bossCatalog: TEST_BOSSES })
    const towardBoss = { up: 'down', down: 'up', left: 'right', right: 'left' }[side]
    run.player = createPlayer(DOOR_EDGES[towardBoss])
    run = updateRun(run, { movement: SIDE_VECTORS[towardBoss], attackDirection: null }, STEP)
    assert.equal(run.transition?.type, 'room')
    assert.equal(bossRoomOf(run.floor).cleared, false, 'as portas aparecem fechadas no deslize')
    while (run.transition) run = updateRun(run, IDLE, STEP)
    assert.equal(getBoss(run).health, getBoss(run).maxHealth)
  })

  test('andar 5: o tambor só aparece com o Tralalero morto e as 3 batidas terminam a run', () => {
    let run = bossRun(1, LAST_FLOOR)
    assert.equal(getBoss(run).enemyId, 'tralalero-tralala')
    run = waitDrum(killBoss(run))
    while (run.drumDrop) run = updateRun(run, IDLE, STEP)
    const drum = getDrumBox()
    for (let hit = 0; hit < 3; hit++) {
      run.player = createPlayer({ x: drum.x + drum.width / 2, y: drum.y + drum.height + 45 })
      run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
      while (run.player.attack && !run.transition) run = updateRun(run, IDLE, STEP)
    }
    while (run.transition && !run.finished) run = updateRun(run, IDLE, STEP)
    assert.equal(run.finished, true)
    assert.equal(run.death, null)
  })
})

describe('Pacto ou Tung Tung God depois do chefe', () => {
  const PACT_SEED = findSeed(2, (room) => room.type === 'pacto') // a geração do andar 2 pôs o Pacto

  test('vencer sem perder vida faz a sala ao lado ser a do God (mesmo que a geração tenha posto o Pacto)', () => {
    const run = killBoss(bossRun(PACT_SEED, 2))
    assert.equal(getPactRoomType(run.floor), 'god')
    const layout = getLayout(run.floor.rooms.find((room) => room.type === 'god').layoutId)
    assert.equal(layout.type, 'god')
  })

  test('perder vida na luta faz a sala ser o Pacto', () => {
    const run = killBoss(touchBoss(bossRun(findSeed(2, (room) => room.type === 'god'), 2)))
    assert.equal(getPactRoomType(run.floor), 'pacto')
  })

  test('um golpe anulado pelo escudo do Caldo não conta como dano', () => {
    let run = bossRun(PACT_SEED, 2, { items: ['caldo-da-mamae'] })
    run = touchBoss(run)
    assert.equal(run.health, 6, 'o escudo anulou o dano')
    run = killBoss(run)
    assert.equal(getPactRoomType(run.floor), 'god')
  })

  test('depois de pegar um item do Pacto, vencer sem perder vida ainda dá o Pacto: a sala do God não aparece mais', () => {
    const noItem = killBoss(bossRun(PACT_SEED, 2))
    assert.equal(getPactRoomType(noItem.floor), 'god', 'sem o item do Pacto, vencer sem dano dá o God')
    const withPactItem = killBoss(bossRun(PACT_SEED, 2, { items: ['dente-de-tubarao'] }))
    assert.equal(withPactItem.hurtInRoom, false, 'ele não perdeu vida')
    assert.equal(getPactRoomType(withPactItem.floor), 'pacto')
    assert.ok(withPactItem.floor.rooms.every((room) => room.type !== 'god'), 'nenhuma sala do God no andar')
    assert.equal(getLayout(withPactItem.floor.rooms.find((room) => room.type === 'pacto').layoutId).type, 'pacto')
  })

  test('vale em qualquer andar com a sala do Pacto/God (2 a 4) e também quando a geração tinha posto o God', () => {
    for (const floorNumber of [2, 3, 4]) {
      const seed = findSeed(floorNumber, (room) => room.type === 'god')
      const run = killBoss(bossRun(seed, floorNumber, { items: ['dente-de-tubarao'] }))
      assert.equal(getPactRoomType(run.floor), 'pacto', `andar ${floorNumber}`)
    }
  })

  test('item de outro tipo de sala (ou o do God) não fecha o God: só o do Pacto', () => {
    for (const itemId of ['caldo-da-mamae', 'cafe-duplo', 'rolo-de-bronze']) {
      const run = killBoss(bossRun(PACT_SEED, 2, { items: [itemId] }))
      assert.equal(getPactRoomType(run.floor), 'god', itemId)
    }
  })

  test('hasPactItem: lê o campo roomTypes do catálogo; sem catálogo ou com item desconhecido, não tem', () => {
    assert.equal(hasPactItem({ items: ['dente-de-tubarao'], catalog: TEST_CATALOG }), true)
    assert.equal(hasPactItem({ items: ['cafe-duplo', 'dente-de-tubarao'], catalog: TEST_CATALOG }), true)
    assert.equal(hasPactItem({ items: ['cafe-duplo'], catalog: TEST_CATALOG }), false)
    assert.equal(hasPactItem({ items: [], catalog: TEST_CATALOG }), false)
    assert.equal(hasPactItem({ items: ['dente-de-tubarao'], catalog: {} }), false)
    assert.equal(hasPactItem({ items: ['item-que-nao-existe'], catalog: TEST_CATALOG }), false)
  })

  test('a troca muda só a sala do Pacto/God: o resto do andar fica igual', () => {
    const floor = generateFloor(PACT_SEED, 2)
    const before = JSON.parse(JSON.stringify(floor.rooms))
    setPactRoomType(floor, 'god')
    for (let index = 0; index < floor.rooms.length; index++) {
      if (before[index].type === 'pacto') continue
      assert.deepEqual(floor.rooms[index], before[index])
    }
    assert.equal(getPactRoomType(floor), 'god')
  })

  test('no minimapa, a sala do Pacto/God só aparece com o chefe vencido', () => {
    let run = bossRun(PACT_SEED, 2)
    const pact = run.floor.rooms.find((room) => room.type === 'pacto')
    assert.equal(getMinimapRoomState(run.floor, pact, run.roomId), 'hidden')
    run = killBoss(run)
    const decided = run.floor.rooms.find((room) => room.id === pact.id)
    assert.equal(getMinimapRoomState(run.floor, decided, run.roomId), 'seen')
  })
})

describe('progresso salvo com o chefe', () => {
  const PACT_SEED = findSeed(2, (room) => room.type === 'pacto')

  test('sair no meio da luta: ao continuar, o chefe volta com a vida cheia', () => {
    let run = bossRun(1, 1)
    run.targets = run.targets.map((target) => (target.boss ? damageTarget(target, 30) : target))
    run = updateRun(run, IDLE, STEP)
    const snapshot = createRunSnapshot(run, 5000)
    assert.ok(!snapshot.clearedRoomIds.includes(run.roomId))
    assert.equal(snapshot.pactRoomType, null)
    const again = continueRun(run)
    assert.equal(getBoss(again).health, getBoss(again).maxHealth)
    assert.equal(getCurrentRoom(again).cleared, false)
  })

  test('depois da vitória, continuar mantém a sala que a luta decidiu', () => {
    const run = killBoss(bossRun(PACT_SEED, 2))
    assert.equal(createRunSnapshot(run, 5000).pactRoomType, 'god')
    const again = continueRun(run)
    assert.equal(getPactRoomType(again.floor), 'god')
    assert.equal(getBoss(again), undefined, 'o chefe vencido não volta')
  })

  test('o item do Pacto vem no save (items): ao continuar num andar seguinte, o God continua fechado', () => {
    // o Dente está nos itens do save; depois de salvar e continuar, vencer o chefe sem perder vida dá o Pacto
    const saved = continueRun(bossRun(PACT_SEED, 2, { items: ['dente-de-tubarao'] }))
    assert.deepEqual(saved.items, ['dente-de-tubarao'])
    assert.equal(getPactRoomType(killBoss(saved).floor), 'pacto')
  })

  test('save antigo, sem o campo: vale a sala da geração do andar', () => {
    const run = killBoss(bossRun(PACT_SEED, 2))
    const again = continueRun(run, (saved) => ({ ...saved, pactRoomType: null }))
    assert.equal(getPactRoomType(again.floor), 'pacto')
  })

  test('tipo estranho no save vira null', () => {
    assert.equal(normalizeProgressPayload({ pactRoomType: 'loja' }).pactRoomType, null)
    assert.equal(normalizeProgressPayload({ pactRoomType: 'god' }).pactRoomType, 'god')
  })
})

describe('getBossBar (barra de vida do chefe)', () => {
  function barOf(boss) {
    return getBossBar([boss])
  }
  const [nonna] = createRoomBoss('nonna-lasagnona', TEST_BOSSES, bossRoomOf(generateFloor(1, 1)))

  test('nome sem acento em maiúsculas, vida cheia, marcas das fases e estado normal', () => {
    const bar = barOf(nonna)
    assert.equal(bar.name, 'NONNA LASAGNONA')
    assert.equal(bar.health, 1)
    assert.deepEqual(bar.marks, [0.75, 0.5, 0.25])
    assert.equal(bar.state, 'normal')
    assert.equal(bar.low, false)
  })

  test('o pedaço perdido aparece logo depois do golpe e apaga em LOST_CHUNK_MS', () => {
    const hit = damageTarget(nonna, 9)
    const bar = barOf(hit)
    assert.equal(bar.health, (nonna.maxHealth - 9) / nonna.maxHealth)
    assert.equal(bar.lost, 1)
    assert.equal(bar.lostAlpha, 1)
    const later = barOf({ ...hit, damageTexts: hit.damageTexts.map((text) => ({ ...text, ageMs: LOST_CHUNK_MS })) })
    assert.equal(later.lost, later.health)
  })

  test('fase 2 depois da 1ª marca, pouca vida abaixo de 20% e vulnerável na janela de bater', () => {
    assert.equal(barOf({ ...nonna, health: 50 }).state, 'fase2')
    assert.equal(barOf({ ...nonna, health: 10 }).low, true)
    const [car] = createRoomBoss('cinquecento-turbo', TEST_BOSSES, bossRoomOf(generateFloor(1, 1)))
    assert.equal(barOf({ ...car, animation: 'esfriando' }).state, 'vulneravel')
  })

  test('morto: a barra fica vazia e some quando a morte dele acaba', () => {
    const dead = damageTarget(nonna, 999)
    assert.equal(barOf(dead).state, 'vazia')
    assert.equal(barOf({ ...dead, deadMs: 999999 }), null)
    assert.equal(getBossBar([]), null)
  })
})

describe('o tambor fica fora da luta', () => {
  test('o golpe no lugar do tambor, com o chefe vivo, não conta batida', () => {
    let run = bossRun(1, LAST_FLOOR)
    // O chefe vai para o canto: encostar nele machucaria e cortaria o golpe
    run.targets = run.targets.map((target) => (target.boss ? { ...target, x: 300 } : target))
    const drum = getDrumBox()
    run.player = createPlayer({ x: drum.x + drum.width / 2, y: drum.y + drum.height + 45 })
    run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
    let activeFrames = 0
    while (run.player.attack) {
      run = updateRun(run, IDLE, STEP)
      if (getAttackHitbox(run.player)) activeFrames++
    }
    assert.ok(activeFrames > 0, 'o golpe passou pelo lugar do tambor')
    assert.equal(getCurrentRoom(run).hits, 0)
  })
})

describe('itens da sala do Pacto/God (só o tipo final, uma sala só da run)', () => {
  // Bate no tambor 3 vezes (a luta já acabou): o andar acaba e a run vai para o seguinte
  function finishFloor(run) {
    run = waitDrum(run)
    while (run.drumDrop) run = updateRun(run, IDLE, STEP)
    const drum = getDrumBox()
    for (let hit = 0; hit < 3; hit++) {
      run.player = createPlayer({ x: drum.x + drum.width / 2, y: drum.y + drum.height + 45 })
      run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
      while (run.player.attack && !run.transition) run = updateRun(run, IDLE, STEP)
    }
    while (run.transition) run = updateRun(run, IDLE, STEP)
    return run
  }
  const branchRoomOf = (run) => run.floor.rooms.find((room) => ['pacto', 'god'].includes(room.type))
  // O jogador entra na sala do Pacto/God: só então ela sorteia os itens (do tipo final, decidido pela luta com o chefe)
  const enterBranchRoom = (run) => ({ ...run, seenItems: offerRoomItems(run, run.floor.number, branchRoomOf(run)) })
  const itemsOf = (run) => getRoomPedestals(enterBranchRoom(run), branchRoomOf(run)).map((pedestal) => pedestal.itemId)
  // Seed em que o andar 2 sorteou o God e o andar 3 também tem a sala (a geração do 3 nem importa: o tipo final vem da luta)
  const SEED = findSeed(2, (room) => room.type === 'god')
  const ROOM_GOD_LAYOUT = 'god'

  test('a geração do andar não dá item à sala do Pacto/God: ele depende de como a luta termina e de o jogador entrar na sala', () => {
    const run = bossRun(SEED, 2)
    assert.equal(branchRoomOf(run).offered, null)
    assert.deepEqual(getRoomPedestals(run, branchRoomOf(run)), [], 'sem entrar, não tem pedestal')
  })

  // A sala do God tem 2 pedestais (2 casas 't' no layout) e sorteia os 2 da lista dos itens do God
  const GOD_IDS = Object.keys(TEST_CATALOG).filter((id) => TEST_CATALOG[id].roomTypes.includes('god'))
  const isGodPair = (ids) => ids.length === 2 && ids[0] !== ids[1] && ids.every((id) => GOD_IDS.includes(id))
  // A sala do Pacto sorteia os itens dela entre os da lista do Pacto (11 depois da leva D)
  const PACT_IDS = Object.keys(TEST_CATALOG).filter((id) => TEST_CATALOG[id].roomTypes.includes('pacto'))
  const isPactItems = (ids) => ids.length >= 1 && new Set(ids).size === ids.length && ids.every((id) => PACT_IDS.includes(id))

  test('vencendo sem perder vida a sala é a do God e mostra 2 itens do God; perdendo vida, a do Pacto e o do Pacto', () => {
    const won = killBoss(bossRun(SEED, 2))
    assert.ok(isGodPair(itemsOf(won)), itemsOf(won).join(', '))
    const hurt = killBoss(touchBoss(bossRun(SEED, 2)))
    assert.ok(isPactItems(itemsOf(hurt)), itemsOf(hurt).join(', '))
  })

  test('sempre do tipo final, nas duas trocas possíveis (geração do God virando Pacto e a do Pacto virando God)', () => {
    for (const generated of ['pacto', 'god']) {
      const seed = findSeed(2, (room) => room.type === generated)
      const won = killBoss(bossRun(seed, 2))
      assert.ok(isGodPair(itemsOf(won)), `gerada ${generated}, vencida sem dano`)
      const pact = killBoss(touchBoss(bossRun(seed, 2)))
      assert.ok(isPactItems(itemsOf(pact)), `gerada ${generated}, com dano`)
    }
  })

  test('ao trocar de andar, o que a sala mostrou fica guardado e não volta (mesmo recusado)', () => {
    let run = enterBranchRoom(killBoss(bossRun(SEED, 2))) // venceu sem dano e entrou na sala: viu os 2 itens do God, que não pegou
    const shown = run.seenItems
    assert.ok(isGodPair(shown))
    run = finishFloor(run) // o tambor caiu: o item do chefe também foi visto
    assert.equal(run.floor.number, 3)
    assert.equal(run.seenItems.length, 3)
    assert.deepEqual(run.seenItems.slice(0, 2), shown)
    assert.ok(TEST_CATALOG[run.seenItems[2]].roomTypes.includes('chefe'), 'o item do chefe')
    // salva e continua num andar adiante: o que foi visto continua no save
    const saved = normalizeProgressPayload(JSON.parse(JSON.stringify(createRunSnapshot(run, 5000))))
    assert.deepEqual(saved.seenItems, run.seenItems)
  })

  test('a sala do Pacto/God que ele nem visitou não gasta o item: ele continua nas listas', () => {
    let run = killBoss(bossRun(SEED, 2)) // venceu sem dano, mas não entrou na sala do God
    run = finishFloor(run)
    assert.equal(run.floor.number, 3)
    assert.equal(run.seenItems.length, 1, 'só o item do chefe (o tambor caiu) foi visto')
    assert.ok(TEST_CATALOG[run.seenItems[0]].roomTypes.includes('chefe'))
    assert.equal(run.seenItems.some((id) => GOD_IDS.includes(id)), false, 'os itens do God continuam para outro andar')
    assert.ok(GOD_IDS.every((id) => run.itemPools.god.includes(id)))
  })

  test('salvar e continuar dentro da sala do Pacto/God: ela mostra os mesmos itens e eles contam como vistos', () => {
    const run = enterBranchRoom(killBoss(bossRun(SEED, 2)))
    const back = continueRun(run)
    const offered = branchRoomOf(back).offered
    assert.ok(isGodPair(offered))
    assert.ok(offered.every((id) => back.seenItems.includes(id)))
    assert.deepEqual(getRoomPedestals(back, branchRoomOf(back)).map((pedestal) => pedestal.itemId), offered)
  })

  test('no andar seguinte, o item já oferecido não volta: o God fica sem pedestal e o Pacto ainda oferece o dele', () => {
    const floor3Seed = findSeed(3, (room) => room.type === 'god')
    const boss = (fields) => bossRun(floor3Seed, 3, { seenItems: GOD_IDS, ...fields })
    const god = killBoss(boss())
    assert.equal(getPactRoomType(god.floor), 'god')
    assert.deepEqual(itemsOf(god), [], 'todos os itens do God já foram oferecidos')
    const pact = killBoss(touchBoss(boss()))
    assert.ok(isPactItems(itemsOf(pact)), 'os do Pacto ainda não foram oferecidos')
  })

  test('os itens do Pacto já oferecidos não voltam no seguinte, e o item do Pacto pego fecha o God', () => {
    const floor3Seed = findSeed(3, (room) => room.type === 'pacto')
    const run = killBoss(bossRun(floor3Seed, 3, { items: ['dente-de-tubarao'], seenItems: PACT_IDS }))
    assert.equal(getPactRoomType(run.floor), 'pacto', 'com o item do Pacto, vencer sem dano ainda dá o Pacto')
    assert.deepEqual(itemsOf(run), [], 'sem item para oferecer')
  })

  test('save antigo, sem seenItems: começa sem nada visto (e o branchOffered antigo conta como visto)', () => {
    assert.deepEqual(normalizeProgressPayload({}).seenItems, [])
    assert.deepEqual(normalizeProgressPayload({ seenItems: 'x' }).seenItems, [])
    assert.deepEqual(normalizeProgressPayload({ seenItems: ['caldo-da-mamae', 'caldo-da-mamae', 3] }).seenItems, ['caldo-da-mamae'])
    assert.deepEqual(normalizeProgressPayload({ branchOffered: ['caldo-da-mamae'] }).seenItems, ['caldo-da-mamae'])
  })

  test('offerRoomItems não oferece o item que o jogador já tem (a tecla I dá itens sem ele ter visto numa sala): mostra o próximo', () => {
    const room = { type: 'tesouro', layoutId: 'tesouro-05', offered: null } // dois pedestais
    const seen = offerRoomItems({ itemPools: { tesouro: ['a', 'b', 'c'] }, seenItems: [], items: ['a'] }, 1, room)
    assert.deepEqual(room.offered, ['b', 'c'], 'sem o "a", que ele já tem')
    assert.deepEqual(seen, ['b', 'c'])
    const chefe = { type: 'chefe', layoutId: 'chefe', drumDropped: true, offered: null }
    offerRoomItems({ itemPools: { chefe: ['x', 'y'] }, seenItems: [], items: ['x'] }, 1, chefe)
    assert.deepEqual(chefe.offered, ['y'], 'a sala do chefe também')
  })

  test('offerRoomItems no Pacto e no God: um item por casa do layout atual, só do tipo da sala, sem os já vistos', () => {
    const itemPools = { pacto: ['a', 'b', 'c'], god: ['x', 'y'] }
    const count = (id) => getLayoutPoints(id).items.length
    // a sala sorteia os itens e guarda em room.offered
    const offer = (seenItems, type, layoutId, pools = itemPools) => {
      const room = { type, layoutId, offered: null }
      offerRoomItems({ itemPools: pools, seenItems, items: [] }, 2, room)
      return room.offered
    }
    for (const id of ['pacto', 'pacto-02', 'pacto-03']) {
      assert.deepEqual(offer([], 'pacto', id), itemPools.pacto.slice(0, count(id)), id)
    }
    assert.deepEqual(offer(['a'], 'pacto', 'pacto-03'), ['b', 'c'].slice(0, count('pacto-03')))
    assert.deepEqual(offer(['x', 'y'], 'god', ROOM_GOD_LAYOUT), [])
    assert.deepEqual(offer([], 'god', ROOM_GOD_LAYOUT), itemPools.god.slice(0, count(ROOM_GOD_LAYOUT)))
    assert.deepEqual(offer([], 'god', ROOM_GOD_LAYOUT, {}), [], 'sem catálogo')
  })
})
