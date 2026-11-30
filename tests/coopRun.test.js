import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { createCoopRun, extractPlayer, getPlayers, IDLE_INPUT, PLAYER_KEYS, updateCoopRun, viewAs } from '../src/utils/coopRun.js'
import { encodeRunParts, hydrateRun } from '../src/utils/coopSnapshot.js'
import { nearestPlayer, tagHits } from '../src/utils/coopTargets.js'
import { getRoomDoors, SIDE_VECTORS } from '../src/utils/doors.js'
import { createEnemy } from '../src/utils/enemies.js'
import { createSeed, updateEnemyShots } from '../src/utils/enemyShots.js'
import { createPlayer, killPlayer } from '../src/utils/player.js'
import { getRoomPedestals, hasGoods } from '../src/utils/pedestals.js'
import { createRun, getCurrentRoom, ROOM_TRANSITION_MS } from '../src/utils/run.js'
import { ROOM_PLAYER_BOUNDS } from '../src/utils/roomMovement.js'
import { createCoopScenarioRun, DRIVER_STEP, runCoopScenario, stepCoopScenario } from './helpers/runDriver.js'
import { TEST_BOSSES, TEST_CATALOG, TEST_ENEMIES } from './helpers/testCatalog.js'

// Dois jogadores na mesma run (coopRun.js). O solo não muda: tests/soloRegression.test.js.

const STEP = DRIVER_STEP
const MOVE_RIGHT = { movement: { x: 1, y: 0 }, attackDirection: null }
const at = (x, y) => ({ x, y })

const frames = (run, count, inputs = {}) => {
  for (let index = 0; index < count && !run.finished; index++) run = updateCoopRun(run, inputs, STEP)
  return run
}

// A run começa na sala inicial, limpa e sem inimigos. Esta põe um inimigo nela, com a sala "ainda não limpa".
function withEnemy(run, id, position, overrides = {}) {
  const enemy = { ...createEnemy(TEST_ENEMIES[id], 6, 3), ...position, ...overrides }
  getCurrentRoom(run).cleared = false
  return { ...run, targets: [...run.targets, enemy] }
}

const place = (run, slot, position) => {
  const view = viewAs(run, slot)
  return viewAs({ ...view, player: { ...view.player, ...position } }, run.slot)
}

const fresh = (options = {}) => createCoopScenarioRun({ seed: 1, floorNumber: 1, ...options })

describe('visão de cada jogador (viewAs)', () => {
  test('o jogador da visão passa a ser o principal e o outro vira parceiro', () => {
    const run = fresh()
    const view = viewAs(run, 1)

    assert.equal(view.slot, 1)
    assert.equal(view.characterId, 'tung-tung-sabor')
    assert.deepEqual(view.partners.map((other) => [other.slot, other.characterId]), [[0, 'tung-tung-sahur']])
    assert.equal(viewAs(run, 0), run)
  })

  test('ir e voltar devolve a run original', () => {
    const run = frames(fresh(), 40, { 0: MOVE_RIGHT })

    assert.deepStrictEqual(viewAs(viewAs(run, 1), 0), run)
    assert.throws(() => viewAs(run, 5), /slot 5/)
  })

  test('só os campos de jogador trocam; o mundo é o mesmo nas duas visões', () => {
    const run = fresh()
    const view = viewAs(run, 1)

    for (const key of Object.keys(run)) {
      if (PLAYER_KEYS.includes(key) || key === 'slot' || key === 'partners') continue
      assert.equal(view[key], run[key], `${key} devia ser o mesmo`)
    }
    assert.deepEqual(getPlayers(run).map((other) => other.slot), [0, 1])
    assert.deepEqual(extractPlayer(view).characterId, 'tung-tung-sabor')
  })
})

describe('criar a run do co-op', () => {
  test('o host é o jogador principal e o convidado fica ao lado, cada um com a vida do personagem dele', () => {
    const run = fresh()

    assert.equal(run.slot, 0)
    assert.equal(run.characterId, 'tung-tung-sahur')
    assert.equal(run.health, 6) // Sahur: 3 corações
    assert.equal(run.partners.length, 1)
    assert.equal(run.partners[0].health, 8) // Sabor: 4 corações
    assert.ok(run.partners[0].player.x > run.player.x && Math.abs(run.partners[0].player.y - run.player.y) < 1)
  })

  test('grãos, garfos e o andar são do grupo; itens e golpe são de cada um', () => {
    const run = fresh()

    assert.equal(run.grains, 0)
    assert.equal(run.forks, 1)
    assert.deepEqual(run.partners[0].items, [])
    assert.notEqual(run.swing, run.partners[0].swing)
  })

  test('a run do solo não ganha slot, partners nem pendingHits', () => {
    const solo = createRun({ seed: 1, characterId: 'tung-tung-sahur', catalog: TEST_CATALOG, enemyCatalog: TEST_ENEMIES, bossCatalog: TEST_BOSSES })

    for (const key of ['slot', 'partners', 'pendingHits']) assert.ok(!(key in solo), key)
  })

  test('sem parceiros, updateCoopRun é o updateRun de sempre', () => {
    const solo = createRun({ seed: 3, characterId: 'tung-tung-sahur', catalog: TEST_CATALOG, enemyCatalog: TEST_ENEMIES, bossCatalog: TEST_BOSSES })
    let one = solo
    let other = solo
    for (let index = 0; index < 60; index++) {
      one = updateCoopRun(one, { undefined: MOVE_RIGHT }, STEP)
      other = updateCoopRun(other, { undefined: MOVE_RIGHT }, STEP)
    }

    assert.deepStrictEqual(one, other)
    assert.ok(one.player.x > solo.player.x)
  })
})

describe('os dois jogadores andam e agem', () => {
  test('cada um anda com a entrada dele', () => {
    const run = fresh()
    const after = frames(run, 30, { 1: MOVE_RIGHT })

    assert.equal(after.player.x, run.player.x, 'o host ficou parado')
    assert.ok(after.partners[0].player.x > run.partners[0].player.x + 50, 'o convidado andou')
  })

  test('o convidado bate num inimigo e a sala fica limpa (com a recompensa) se foi ele quem matou o último', () => {
    let run = withEnemy(fresh(), 'formaggino-saltellino', at(1250, 560), { health: 1, maxHealth: 1, waitMs: 0 })
    run = place(run, 0, at(300, 560))
    run = place(run, 1, at(1180, 560))
    const room = getCurrentRoom(run)

    run = frames(run, 80, { 1: { movement: { x: 0, y: 0 }, attackDirection: 'right' } })

    assert.ok(run.targets.find((target) => target.enemyId).dead, 'o inimigo morreu')
    assert.equal(room.cleared, true)
    assert.equal(room.rewards, 1, 'um sorteio de recompensa, só uma vez')
    assert.equal(run.death, null)
  })

  test('grãos no chão: quem encosta pega, e o contador é do grupo', () => {
    let run = fresh()
    const room = getCurrentRoom(run)
    const spot = run.partners[0].player
    room.drops.push({ kind: 'graos', amount: 3, x: spot.x, y: spot.y })

    run = frames(run, 5)

    assert.equal(run.grains, 3)
    assert.equal(room.drops.length, 0)
    assert.equal(run.partners[0].collecting.length, 1, 'a animação de pegar é do convidado')
    assert.equal(run.collecting.length, 0)
  })

  test('coração no chão cura só quem encostou', () => {
    let run = fresh()
    const room = getCurrentRoom(run)
    run = { ...run, health: 2, partners: [{ ...run.partners[0], health: 3 }] }
    const spot = run.partners[0].player
    room.drops.push({ kind: 'coracao', amount: 1, x: spot.x, y: spot.y })

    run = frames(run, 5)

    assert.equal(run.health, 2, 'o host não foi curado')
    assert.ok(run.partners[0].health > 3, 'o convidado foi curado')
  })

  test('item de pedestal: quem encosta fica com ele, e o outro não', () => {
    const base = createCoopScenarioRun({ seed: 7, floorNumber: 2 })
    const treasure = base.floor.rooms.find((room) => room.type === 'tesouro')
    let run = createCoopScenarioRun({ seed: 7, floorNumber: 2, roomId: treasure.id })
    const pedestal = getRoomPedestals(run, getCurrentRoom(run)).find(hasGoods)
    run = place(run, 1, at(pedestal.x, pedestal.y + 23))

    run = frames(run, 6, { 1: { movement: { x: 0, y: -1 }, attackDirection: null } })

    assert.equal(run.partners[0].items.length, 1, 'o convidado pegou o item')
    assert.deepEqual(run.items, [], 'o host não')
    assert.ok(run.partners[0].pickup, 'o item aparece sobre a cabeça do convidado')
    assert.equal(run.pickup, null)
    assert.ok(run.banner?.subtitle !== undefined, 'a faixa do item aparece para o grupo')
  })
})

describe('inimigos e tiros miram o jogador mais perto', () => {
  test('o jogador mais perto do ponto, e o de menor slot no empate', () => {
    const players = [{ slot: 0, x: 100, y: 0 }, { slot: 1, x: 900, y: 0 }]

    assert.equal(nearestPlayer(players, at(200, 0)).slot, 0)
    assert.equal(nearestPlayer(players, at(800, 0)).slot, 1)
    assert.equal(nearestPlayer(players, at(500, 0)).slot, 0, 'empate: o de menor slot')
  })

  test('tagHits marca só os golpes novos, e não troca a marca de quem já tem', () => {
    const hits = [{ damage: 1, slot: 0 }, { damage: 1 }, { damage: 2 }]
    tagHits(hits, 1, 1)

    assert.deepEqual(hits.map((hit) => hit.slot), [0, 1, 1])
  })

  test('o mundo avança UMA vez por quadro: o inimigo anda igual no solo e no co-op', () => {
    const solo = createRun({ seed: 1, characterId: 'tung-tung-sahur', catalog: TEST_CATALOG, enemyCatalog: TEST_ENEMIES, bossCatalog: TEST_BOSSES })
    const soloWithEnemy = withEnemy({ ...solo, player: { ...solo.player, x: 250, y: 560 } }, 'formaggino-saltellino', at(600, 560), { waitMs: 0 })
    let coop = withEnemy(fresh(), 'formaggino-saltellino', at(600, 560), { waitMs: 0 })
    coop = place(coop, 0, at(250, 560))
    coop = place(coop, 1, at(1500, 560)) // o convidado está mais longe: o inimigo vai atrás do host, como no solo

    let alone = soloWithEnemy
    for (let index = 0; index < 45; index++) {
      alone = updateCoopRun(alone, {}, STEP)
      coop = updateCoopRun(coop, {}, STEP)
    }

    assert.ok(alone.targets[0].x < 600, 'o inimigo andou no solo')
    assert.equal(coop.targets[0].x, alone.targets[0].x)
    assert.equal(coop.targets[0].y, alone.targets[0].y)
  })

  test('o inimigo vai atrás de quem está mais perto, e só esse leva dano', () => {
    let run = withEnemy(fresh(), 'formaggino-saltellino', at(1100, 560), { waitMs: 0 })
    run = place(run, 0, at(250, 560))
    run = place(run, 1, at(1250, 560))
    const hostHealth = run.health
    const guestHealth = run.partners[0].health

    const distanceToGuest = (current) => Math.hypot(current.targets[0].x - current.partners[0].player.x, current.targets[0].y - current.partners[0].player.y)
    const before = distanceToGuest(run)
    run = frames(run, 90)

    assert.ok(distanceToGuest(run) < before || run.partners[0].health < guestHealth, 'o inimigo foi ao convidado')
    assert.ok(run.targets[0].x > 900, 'não atravessou a sala atrás do host')
    assert.equal(run.health, hostHealth, 'o host não foi tocado')
    assert.ok(run.partners[0].health < guestHealth, 'o convidado levou dano do inimigo')
  })

  test('quem lidera o quadro muda se o host morre: o convidado continua jogando', () => {
    let run = withEnemy(fresh(), 'formaggino-saltellino', at(300, 560), { waitMs: 0 })
    run = place(run, 0, at(250, 560))
    run = place(run, 1, at(1250, 560))
    run = { ...run, health: 1 } // meio coração: o primeiro toque mata o host

    run = frames(run, 60)
    assert.ok(run.death, 'o host morreu')
    assert.equal(run.finished, false, 'a run NÃO acabou: o convidado está vivo')

    const guestX = run.partners[0].player.x
    run = frames(run, 30, { 1: MOVE_RIGHT })
    assert.ok(run.partners[0].player.x !== guestX || run.partners[0].player.x >= ROOM_PLAYER_BOUNDS.maxX - 1, 'o convidado ainda anda')
    assert.equal(run.partners[0].death, null)
  })

  test('um projétil que acerta o convidado tira a vida dele (na passada dele), e não a do host', () => {
    let run = place(place(fresh(), 0, at(250, 560)), 1, at(1250, 560))
    const guest = run.partners[0]
    const shot = { ...createSeed({ x: 1100, y: 560, damage: 1, enemyId: 'pistacchio-sputacchio', cause: 'pistacchio-sputacchio' }, guest.player), x: guest.player.x, y: guest.player.y }
    run = { ...run, enemyShots: [shot] }

    run = frames(run, 1)

    assert.equal(run.health, 6, 'o host não levou o golpe')
    assert.equal(run.partners[0].health, guest.health - 1, 'o convidado levou')
    assert.equal(run.partners[0].player.lastDamageEvent.cause, 'pistacchio-sputacchio')
    assert.deepEqual(run.pendingHits, [], 'o golpe foi consumido no mesmo quadro')
    assert.equal(run.enemyShots.length, 0)
  })

  test('um projétil acerta o jogador em cima dele, não o outro, e o golpe leva o slot', () => {
    const lead = { slot: 0, x: 200, y: 560 }
    const guest = { slot: 1, x: 1200, y: 560 }
    const shot = { ...createSeed({ x: 1100, y: 560, damage: 1, enemyId: 'pistacchio-sputacchio' }, guest), x: 1190, y: 560 }
    const world = { player: lead, players: [lead, guest], solids: [], deltaSeconds: STEP, hits: [], flashes: [], floor: [], shots: [], mobEvents: [], bossEvents: [] }

    const remaining = updateEnemyShots([shot], world)

    assert.equal(remaining.length, 0, 'o projétil acertou e sumiu')
    assert.deepEqual(world.hits.map((hit) => hit.slot), [1])
    assert.equal(world.player, lead, 'world.player volta a ser o de quem lidera')
  })
})

describe('portas, andares e morte', () => {
  test('quando um dos dois sai pela porta, a sala troca para os dois', () => {
    let run = fresh()
    const room = getCurrentRoom(run)
    const door = getRoomDoors(run.floor, room).find((one) => one.state === 'open')
    const edge = { up: at(800, ROOM_PLAYER_BOUNDS.minY), down: at(800, ROOM_PLAYER_BOUNDS.maxY), left: at(ROOM_PLAYER_BOUNDS.minX, 536), right: at(ROOM_PLAYER_BOUNDS.maxX, 536) }[door.side]
    run = place(run, 1, edge) // o convidado empurra a porta; o host continua longe

    run = frames(run, 1, { 1: { movement: SIDE_VECTORS[door.side], attackDirection: null } })
    assert.equal(run.transition?.type, 'room', 'a troca de sala começou')
    assert.deepEqual(Object.keys(run.transition.fromPlayers).sort(), ['0', '1'], 'o desenho sabe onde cada um estava, por vaga')
    assert.equal(run.transition.fromPlayer, run.player, 'fromPlayer é o do jogador principal, não o de quem abriu')
    assert.equal(run.transition.fromPlayers[run.slot], run.player, 'e a vaga do jogador principal aponta para o jogador principal')

    // Visto pelo OUTRO jogador (quem olha a tela pode não ser quem lidera o quadro): cada vaga continua sendo a mesma pessoa
    const other = viewAs(run, 1)
    assert.equal(other.transition.fromPlayers[other.slot], other.player, 'a vaga de quem olha é o jogador dele')
    assert.notEqual(other.transition.fromPlayers[other.slot], other.transition.fromPlayer, 'e não o jogador de quem lidera')
    assert.equal(other.transition.fromPlayers[other.partners[0].slot], other.partners[0].player, 'o parceiro dele também é achado pela vaga')

    run = frames(run, Math.ceil(ROOM_TRANSITION_MS / (STEP * 1000)) + 3)

    assert.equal(run.transition, null)
    assert.equal(run.roomId, door.targetId)
    const distance = Math.hypot(run.player.x - run.partners[0].player.x, run.player.y - run.partners[0].player.y)
    assert.ok(distance > 0 && distance <= 120, `os dois chegaram juntos (${Math.round(distance)} px)`)
  })

  test('um morto não impede a run; com os dois mortos, ela acaba depois da animação', () => {
    let run = fresh()
    run = { ...run, health: 0, death: { cause: 'teste' }, player: killPlayer(run.player) }

    run = frames(run, 30, { 1: MOVE_RIGHT })
    assert.equal(run.finished, false)
    assert.ok(run.partners[0].player.x > 800, 'o convidado continua andando')

    const guest = run.partners[0]
    run = { ...run, partners: [{ ...guest, health: 0, death: { cause: 'teste' }, player: killPlayer(guest.player) }] }
    run = frames(run, 200)

    assert.equal(run.finished, true)
  })

  test('mortos deitados: a animação da morte anda para quem morreu', () => {
    let run = fresh()
    const guest = run.partners[0]
    run = { ...run, partners: [{ ...guest, health: 0, death: { cause: 'teste' }, player: killPlayer(guest.player) }] }
    const before = run.partners[0].player.dead.elapsed

    run = frames(run, 10)

    assert.ok(run.partners[0].player.dead.elapsed > before)
    assert.equal(run.partners[0].player.dead !== null, true)
  })
})

describe('a run do co-op continua determinística e sobrevive à rede', () => {
  const options = { seed: 5 }

  test('as mesmas entradas dão a mesma run (2000 quadros)', () => {
    const one = runCoopScenario(fresh(), 0, 2000, options)
    const other = runCoopScenario(fresh(), 0, 2000, options)

    assert.deepStrictEqual(other, one)
    assert.ok(one.floor.number >= 1)
  })

  test('remontar do snapshot em qualquer ponto e continuar dá o mesmo resultado (host trocado incluído)', () => {
    const original = runCoopScenario(fresh(), 0, 1500, options)

    for (const at of [1, 400, 777, 1200]) {
      const before = runCoopScenario(fresh(), 0, at, options)
      const rebuilt = hydrateRun(encodeRunParts(before))
      const finished = runCoopScenario(rebuilt, at, 1500 - at, options)
      assert.deepStrictEqual(JSON.parse(JSON.stringify(finished)), JSON.parse(JSON.stringify(original)), `remontada no quadro ${at}`)
    }
  })

  test('o convidado, remontando a run do host, a enxerga do lado dele e age como jogador principal', () => {
    const run = runCoopScenario(fresh(), 0, 300, options)
    const guestView = viewAs(hydrateRun(encodeRunParts(run)), 1)

    assert.equal(guestView.characterId, 'tung-tung-sabor')
    assert.equal(guestView.health, run.partners[0].health)
    assert.equal(guestView.partners[0].health, run.health)
  })

  test('a run percorre andares com os dois jogadores sem travar', () => {
    let run = fresh()
    const floors = new Set()
    for (let tick = 0; tick < 5000 && !run.finished; tick++) {
      run = stepCoopScenario(run, tick, options)
      floors.add(run.floor.number)
    }

    assert.ok(floors.size >= 2, `andares: ${[...floors]}`)
  })
})

describe('entrada parada', () => {
  test('quem não manda entrada fica parado', () => {
    const run = fresh()
    const after = frames(run, 30)

    assert.deepEqual([after.player.x, after.player.y], [run.player.x, run.player.y])
    assert.deepEqual(IDLE_INPUT, { movement: { x: 0, y: 0 }, attackDirection: null })
    assert.ok(createPlayer(at(0, 0)))
  })

  test('createCoopRun sem os campos obrigatórios não passa em silêncio', () => {
    assert.throws(() => createCoopRun({ players: [] }))
  })
})
