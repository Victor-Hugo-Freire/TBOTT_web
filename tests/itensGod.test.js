import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { BOSS_STUN_MS } from '../src/data/bossBehavior.js'
import { getAppearanceLayers, getVisibleItems } from '../src/utils/appearance.js'
import { createCoopRun, removePlayer, updateCoopRun, viewAs } from '../src/utils/coopRun.js'
import { createEnemy } from '../src/utils/enemies.js'
import { createSeed, updateEnemyShots } from '../src/utils/enemyShots.js'
import { generateFloor } from '../src/utils/floorGenerator.js'
import { DOVE_HOME, updateAuras } from '../src/utils/itemAuras.js'
import { getEnemyShotTimeScale } from '../src/utils/itemEffects.js'
import { createPlayer } from '../src/utils/player.js'
import { normalizeProgressPayload } from '../src/utils/progress.js'
import { PUDDLE } from '../src/utils/roomInteractions.js'
import { createRun, createRunSnapshot, getRunStats, giveNextItem, ROOM_TRANSITION_MS, updateRun } from '../src/utils/run.js'
import { createTarget, createTrainingTarget, stunAllEnemiesInRoom } from '../src/utils/targets.js'
import { TEST_BOSSES, TEST_CATALOG, TEST_ENEMIES } from './helpers/testCatalog.js'

// Os 7 itens da Sala do God (leva C). Mesmo padrão dos testes de itensChefe.test.js.

const STEP = 1 / 20
const IDLE = { movement: { x: 0, y: 0 }, attackDirection: null }
// Os números dos itens vêm do catálogo de teste (os mesmos do seed da API)
const FEATHER = TEST_CATALOG['asas-de-querubim'].effect.featherDamage
const PECK = TEST_CATALOG['pomba-da-paz'].effect.peckDamage
const PECK_EVERY_MS = TEST_CATALOG['pomba-da-paz'].effect.peckEveryMs
const SAHUR = 'tung-tung-sahur'
const SABOR = 'tung-tung-sabor'
const GOD = 'tung-tung-god'

function steps(run, count, input = IDLE) {
  for (let i = 0; i < count; i++) run = updateRun(run, input, STEP)
  return run
}

// Um golpe inteiro: aperta a seta e espera o golpe acabar
function swing(run, direction = 'up') {
  run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: direction }, STEP)
  while (run.player.attack) run = updateRun(run, IDLE, STEP)
  return run
}

// Uma sala comum do andar 1, sem obstáculos, com o jogador em TUNG e os alvos que o teste quiser
const TUNG = { x: 700, y: 600 }
function roomRun(characterId, items, targets = []) {
  const room = generateFloor(1, 1).rooms.find((one) => one.type === 'comum')
  const run = createRun({ seed: 1, roomId: room.id, characterId, catalog: TEST_CATALOG, items })
  run.obstacles = []
  run.player = createPlayer(TUNG)
  return { ...run, targets }
}

// Alvo de treino com outro id, com os pés em (x, y)
const targetAt = (id, x, y) => ({ ...createTrainingTarget({ x, y }), id })
const feathers = (run) => run.projectiles.filter((shot) => shot.kind === 'pena')

describe('Asas de Querubim: voo por item', () => {
  test('quem anda passa a voar com as asas; sem elas, não', () => {
    for (const characterId of [SAHUR, SABOR]) {
      assert.equal(getRunStats(roomRun(characterId, [])).flying, false, characterId)
      assert.equal(getRunStats(roomRun(characterId, ['asas-de-querubim'])).flying, true, characterId)
    }
  })

  test('o God continua voando, com ou sem as asas', () => {
    assert.equal(getRunStats(roomRun(GOD, [])).flying, true)
    assert.equal(getRunStats(roomRun(GOD, ['asas-de-querubim'])).flying, true)
  })

  test('pegou as asas dentro da Sala do Pacto: sobrevoa a poça do Tralalero e não morre (sem as asas, morre)', () => {
    let seed = 1
    while (!generateFloor(seed, 2).rooms.some((room) => room.type === 'pacto')) seed++
    const pact = generateFloor(seed, 2).rooms.find((room) => room.type === 'pacto')
    for (const [items, dies] of [[[], true], [['asas-de-querubim'], false]]) {
      let run = createRun({ seed, floorNumber: 2, roomId: pact.id, characterId: SAHUR, catalog: TEST_CATALOG })
      run = steps(run, 2) // já está na sala, andando
      run = { ...run, items, player: createPlayer({ x: PUDDLE.x, y: PUDDLE.y }) }
      assert.equal(Boolean(steps(run, 2).death), dies, `itens: ${items.join(', ') || 'nenhum'}`)
    }
  })
})

describe('Asas de Querubim: pena de luz', () => {
  test('só o 4º golpe (8º...) solta a pena, na direção do golpe', () => {
    let run = roomRun(SAHUR, ['asas-de-querubim'])
    const fired = []
    for (let count = 1; count <= 8; count++) {
      run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
      fired.push(feathers(run).length > 0)
      run = { ...run, projectiles: [] } // a pena deste golpe não conta no próximo
      while (run.player.attack) run = updateRun(run, IDLE, STEP)
      run = { ...run, projectiles: [] }
    }
    assert.deepEqual(fired, [false, false, false, true, false, false, false, true])
    run = { ...run, effects: { ...run.effects, swingCount: 3 } }
    run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'left' }, STEP)
    const [feather] = feathers(run)
    assert.ok(feather.vx < 0 && feather.vy === 0, 'para a esquerda')
  })

  test('atravessa os inimigos (cada um leva o dano da pena uma vez) e some na parede', () => {
    const near = targetAt('perto', TUNG.x, TUNG.y - 180)
    const far = targetAt('longe', TUNG.x, TUNG.y - 300)
    let run = roomRun(SAHUR, ['asas-de-querubim'], [near, far])
    run.effects = { ...run.effects, swingCount: 3 }
    run = swing(run)
    run = steps(run, 20)
    assert.equal(run.targets[0].health, 30 - FEATHER, 'o de perto')
    assert.equal(run.targets[1].health, 30 - FEATHER, 'o de longe (a pena passou pelo de perto)')
    assert.equal(feathers(run).length, 0, 'a pena some ao chegar na parede')
  })

  test('sem as asas, o 4º golpe não solta nada', () => {
    let run = roomRun(SAHUR, [], [targetAt('longe', TUNG.x, TUNG.y - 300)])
    run.effects = { ...run.effects, swingCount: 3 }
    run = steps(swing(run), 20)
    assert.equal(run.targets[0].health, 30)
  })

  test('a pena é só dano: não solta a luz do God nem o respingo do Sabor', () => {
    const enemy = (id) => ({ ...createEnemy(TEST_ENEMIES['moka-scudiera'], 0, 0), id, x: TUNG.x, y: TUNG.y - 300, waitMs: 1e9 })
    for (const characterId of [GOD, SABOR]) {
      let run = roomRun(characterId, ['asas-de-querubim'], [enemy('alvo')])
      run.effects = { ...run.effects, swingCount: 3 }
      run = steps(swing(run), 10)
      const [target] = run.targets
      assert.ok(target.health < target.maxHealth, `${characterId}: a pena acertou`)
      assert.equal(target.stunMs, 0, `${characterId}: sem a luz do God`)
      assert.equal(target.slowMs, 0, `${characterId}: sem o respingo do Sabor`)
      assert.equal(target.whiskyMs, 0, `${characterId}: sem o whisky`)
    }
  })

  test('o God (que já voa) também ganha a pena', () => {
    let run = roomRun(GOD, ['asas-de-querubim'], [targetAt('longe', TUNG.x, TUNG.y - 300)])
    run.effects = { ...run.effects, swingCount: 3 }
    run = steps(swing(run), 20)
    assert.equal(run.targets[0].health, 30 - FEATHER)
  })
})

describe('Asas de Querubim no co-op (a pena tem dono)', () => {
  const COOP_STEP = 1 / 30

  // Dois jogadores numa sala comum sem obstáculos: o host (slot 0, sem itens) e o parceiro (slot 1, com as asas, a 1 golpe da pena)
  function coopRun() {
    const room = generateFloor(1, 1).rooms.find((one) => one.type === 'comum')
    let run = createCoopRun({
      players: [{ slot: 0, characterId: SAHUR }, { slot: 1, characterId: SABOR }],
      seed: 1,
      roomId: room.id,
      catalog: TEST_CATALOG,
      enemyCatalog: TEST_ENEMIES,
      bossCatalog: TEST_BOSSES,
    })
    run = { ...run, obstacles: [], player: createPlayer({ x: 400, y: 600 }), targets: [targetAt('alvo', TUNG.x, TUNG.y - 300)] }
    const partner = viewAs(run, 1)
    const withWings = {
      ...partner,
      items: ['asas-de-querubim'],
      effects: { ...partner.effects, swingCount: 3 },
      player: createPlayer(TUNG),
    }
    return viewAs(withWings, 0)
  }

  const partnerSwings = (run) => updateCoopRun(run, { 1: { movement: { x: 0, y: 0 }, attackDirection: 'up' } }, COOP_STEP)

  test('só o parceiro voa (os atributos são de cada jogador)', () => {
    const run = coopRun()
    assert.equal(getRunStats(run).flying, false, 'o host')
    assert.equal(getRunStats(viewAs(run, 1)).flying, true, 'o parceiro')
  })

  test('a pena guarda o slot do dono e anda uma vez por quadro, na passada dele', () => {
    let run = partnerSwings(coopRun())
    const [feather] = feathers(run)
    assert.equal(feather.slot, 1)
    const startY = feather.y
    for (let i = 0; i < 3; i++) run = updateCoopRun(run, {}, COOP_STEP)
    const moved = startY - feathers(run)[0].y
    assert.ok(Math.abs(moved - 700 * COOP_STEP * 3) < 1e-6, `andou ${moved} u em 3 quadros`)
    for (let i = 0; i < 30; i++) run = updateCoopRun(run, {}, COOP_STEP)
    assert.equal(run.targets[0].health, 30 - FEATHER, 'a pena do parceiro acertou o alvo uma vez')
  })

  test('quem sai da partida leva a pena dele junto', () => {
    const run = partnerSwings(coopRun())
    assert.equal(feathers(run).length, 1)
    assert.equal(feathers(removePlayer(run, 1)).length, 0)
  })

  test('a pena de quem morreu continua voando (a passada principal anda com ela)', () => {
    let run = partnerSwings(coopRun())
    const partner = viewAs(run, 1)
    run = viewAs({ ...partner, death: { cause: 'teste' } }, 0)
    const startY = feathers(run)[0].y
    run = updateCoopRun(run, {}, COOP_STEP)
    assert.ok(feathers(run)[0].y < startY)
  })
})

// Inimigo de verdade (Moka, parada) com os pés em (x, y)
const enemyAt = (id, x, y) => ({ ...createEnemy(TEST_ENEMIES['moka-scudiera'], 0, 0), id, x, y, waitMs: 1e9 })

describe('Pão Bento', () => {
  const ONLY_BREAD = { 'pao-bento': TEST_CATALOG['pao-bento'] }

  // Run no andar 1, numa sala ao lado da do chefe, com o catálogo de inimigos e chefes (a sala do chefe cria a luta)
  function nearBoss(items, fields = {}) {
    const run = createRun({ seed: 1, characterId: SAHUR, catalog: TEST_CATALOG, enemyCatalog: TEST_ENEMIES, bossCatalog: TEST_BOSSES, items, ...fields })
    return { ...run, targets: [] }
  }

  // Entra na sala do chefe pela troca de sala (o fim da transição chama o enterRoom)
  function enterBossRoom(run) {
    const boss = run.floor.rooms.find((room) => room.type === 'chefe')
    run = { ...run, transition: { type: 'room', side: 'up', fromRoomId: run.roomId, toRoomId: boss.id, fromObstacles: [], fromPlayer: run.player, elapsedMs: 0, durationMs: ROOM_TRANSITION_MS } }
    while (run.transition) run = updateRun(run, IDLE, STEP)
    return run
  }

  test('ao pegar, dá +1 coração e enche toda a vida', () => {
    const run = giveNextItem(createRun({ seed: 1, characterId: SAHUR, catalog: ONLY_BREAD, health: 2 }))
    assert.deepEqual(run.items, ['pao-bento'])
    assert.equal(getRunStats(run).maxHealth, 8)
    assert.equal(run.health, 8)
    assert.ok(run.flashes.some((flash) => flash.itemId === 'pao-bento' && flash.variant === 'cura'))
  })

  test('entrar na Sala do Chefe com vida faltando cura 1 coração, uma vez por andar', () => {
    let run = enterBossRoom(nearBoss(['pao-bento'], { health: 4 }))
    assert.equal(run.health, 6)
    assert.equal(run.effects.bossHealsUsed, 1)
    assert.ok(run.flashes.some((flash) => flash.itemId === 'pao-bento'))
    run = enterBossRoom({ ...run, health: 4 }) // sai e entra de novo no mesmo andar
    assert.equal(run.health, 4, 'a segunda entrada não cura')
  })

  test('com a vida cheia não cura e não gasta a vez: a próxima entrada com vida faltando cura', () => {
    let run = enterBossRoom(nearBoss(['pao-bento'], { health: 8 }))
    assert.equal(run.health, 8)
    assert.equal(run.effects.bossHealsUsed, 0)
    run = enterBossRoom({ ...run, health: 3 })
    assert.equal(run.health, 5)
  })

  test('sem o item, entrar no chefe não cura', () => {
    assert.equal(enterBossRoom(nearBoss([], { health: 2 })).health, 2)
  })

  test('a vez usada vai no save (save antigo, sem o campo: nenhuma) e volta no andar seguinte', () => {
    const run = enterBossRoom(nearBoss(['pao-bento'], { health: 4 }))
    const saved = normalizeProgressPayload(JSON.parse(JSON.stringify(createRunSnapshot(run, 0))))
    assert.equal(saved.bossHealsUsed, 1)
    assert.equal(normalizeProgressPayload({}).bossHealsUsed, 0)
    const back = createRun({ seed: 1, characterId: SAHUR, catalog: TEST_CATALOG, items: ['pao-bento'], bossHealsUsed: saved.bossHealsUsed })
    assert.equal(back.effects.bossHealsUsed, 1)
    let next = { ...run, transition: { type: 'floor', elapsedMs: 0, durationMs: 1000, switched: false } }
    while (next.transition) next = updateRun(next, IDLE, STEP)
    assert.equal(next.floor.number, 2)
    assert.equal(next.effects.bossHealsUsed, 0)
  })

  test('co-op: cada jogador com o item cura ao entrar (o host sem o item, não)', () => {
    let run = createCoopRun({
      players: [{ slot: 0, characterId: SAHUR }, { slot: 1, characterId: SABOR }],
      seed: 1,
      catalog: TEST_CATALOG,
      enemyCatalog: TEST_ENEMIES,
      bossCatalog: TEST_BOSSES,
    })
    const partner = viewAs({ ...run, health: 2 }, 1)
    run = viewAs({ ...partner, items: ['pao-bento'], health: 3 }, 0)
    const boss = run.floor.rooms.find((room) => room.type === 'chefe')
    run = { ...run, transition: { type: 'room', side: 'up', fromRoomId: run.roomId, toRoomId: boss.id, fromObstacles: [], fromPlayer: run.player, fromPlayers: {}, elapsedMs: 0, durationMs: ROOM_TRANSITION_MS } }
    while (run.transition) run = updateCoopRun(run, {}, STEP)
    assert.equal(run.health, 2, 'o host')
    assert.equal(viewAs(run, 1).health, 5, 'o parceiro')
  })
})

describe('Sino', () => {
  test('levar dano atordoa todos os inimigos da sala por 1,5 s', () => {
    let run = roomRun(SAHUR, ['sino'], [enemyAt('encostado', TUNG.x, TUNG.y), enemyAt('longe', TUNG.x + 500, TUNG.y - 200)])
    run = updateRun(run, IDLE, STEP)
    assert.ok(run.health < 6, 'levou dano')
    assert.deepEqual(run.targets.map((target) => target.stunMs), [1500, 1500])
    assert.ok(run.flashes.some((flash) => flash.drawn === 'sino'), 'as ondas do toque')
  })

  test('sem o item, ninguém fica atordoado', () => {
    const run = updateRun(roomRun(SAHUR, [], [enemyAt('encostado', TUNG.x, TUNG.y), enemyAt('longe', TUNG.x + 500, TUNG.y - 200)]), IDLE, STEP)
    assert.ok(run.health < 6)
    assert.deepEqual(run.targets.map((target) => target.stunMs), [0, 0])
  })

  test('o chefe fica só o tempo curto de sempre; quem está na espera não é preso; quem já estava preso fica com o maior', () => {
    const targets = [
      { ...enemyAt('chefe', 300, 300), boss: true },
      { ...enemyAt('espera', 400, 300), stunImmuneMs: 500 },
      { ...enemyAt('preso', 500, 300), stunMs: 2500 },
      { ...enemyAt('livre', 600, 300) },
    ]
    assert.deepEqual(stunAllEnemiesInRoom(targets, 1500).map((target) => target.stunMs), [BOSS_STUN_MS, 0, 2500, 1500])
  })

  test('o escudo do Caldo, que anula o dano, não toca o sino', () => {
    let run = roomRun(SAHUR, ['sino', 'caldo-da-mamae'], [enemyAt('encostado', TUNG.x, TUNG.y), enemyAt('longe', TUNG.x + 500, TUNG.y - 200)])
    run.effects = { ...run.effects, shieldHits: 1 }
    run = updateRun(run, IDLE, STEP)
    assert.equal(run.health, 6)
    assert.deepEqual(run.targets.map((target) => target.stunMs), [0, 0])
  })

  test('co-op: o parceiro com o sino leva dano e os inimigos ficam atordoados para o grupo', () => {
    const room = generateFloor(1, 1).rooms.find((one) => one.type === 'comum')
    let run = createCoopRun({
      players: [{ slot: 0, characterId: SAHUR }, { slot: 1, characterId: SABOR }],
      seed: 1,
      roomId: room.id,
      catalog: TEST_CATALOG,
      enemyCatalog: TEST_ENEMIES,
      bossCatalog: TEST_BOSSES,
    })
    run = { ...run, obstacles: [], player: createPlayer({ x: 300, y: 700 }), targets: [enemyAt('encostado', TUNG.x, TUNG.y), enemyAt('longe', 1000, 400)] }
    const partner = viewAs(run, 1)
    run = viewAs({ ...partner, items: ['sino'], player: createPlayer(TUNG) }, 0)
    run = updateCoopRun(run, {}, 1 / 30)
    assert.ok(viewAs(run, 1).health < 8, 'o parceiro (Sabor, 8 de vida) levou dano')
    assert.equal(run.health, 6, 'o host não')
    assert.ok(run.targets.every((target) => target.stunMs > 1400), run.targets.map((target) => target.stunMs).join(', '))
  })
})

describe('Vitral', () => {
  test('anda 10% mais rápido', () => {
    assert.ok(Math.abs(getRunStats(roomRun(SAHUR, ['vitral'])).moveSpeed - 1.1) < 1e-9)
  })

  test('os projéteis dos inimigos andam 40% mais devagar', () => {
    const moved = (items) => {
      const shooter = { ...enemyAt('atirador', 300, 400), damage: 1, enemyId: 'pistacchio-sputacchio' }
      const seed = createSeed(shooter, { x: 1200, y: 400 })
      let run = roomRun(SAHUR, items)
      run = { ...run, enemyShots: [seed] }
      run = updateRun(run, IDLE, STEP)
      return run.enemyShots[0].x - seed.x
    }
    const normal = moved([])
    assert.ok(normal > 0)
    assert.ok(Math.abs(moved(['vitral']) / normal - 0.6) < 1e-9)
  })

  test('updateEnemyShots devolve o tempo do quadro como estava (o resto do mundo não fica lento)', () => {
    const world = { player: { x: 0, y: 0 }, solids: [], deltaSeconds: 0.05, hits: [], shotTimeScale: 0.6 }
    updateEnemyShots([], world)
    assert.equal(world.deltaSeconds, 0.05)
  })

  test('co-op: vale para o grupo (basta um jogador vivo com o Vitral)', () => {
    let run = createCoopRun({
      players: [{ slot: 0, characterId: SAHUR }, { slot: 1, characterId: SABOR }],
      seed: 1,
      catalog: TEST_CATALOG,
      enemyCatalog: TEST_ENEMIES,
      bossCatalog: TEST_BOSSES,
    })
    assert.equal(getEnemyShotTimeScale(run), 1)
    const partner = viewAs(run, 1)
    run = viewAs({ ...partner, items: ['vitral'] }, 0)
    assert.equal(getEnemyShotTimeScale(run), 0.6, 'o parceiro tem')
    assert.equal(getEnemyShotTimeScale(viewAs(run, 1)), 0.6, 'na visão do parceiro também')
    const dead = viewAs({ ...viewAs(run, 1), death: { cause: 'teste' } }, 0)
    assert.equal(getEnemyShotTimeScale(dead), 1, 'morto, não conta')
  })
})

describe('Estrela-Guia', () => {
  const stars = (run) => run.projectiles.filter((shot) => shot.kind === 'estrela')

  test('só o 3º golpe (6º...) solta a estrela', () => {
    let run = roomRun(SAHUR, ['estrela-guia'], [targetAt('longe', TUNG.x + 400, TUNG.y - 200)])
    const fired = []
    for (let count = 1; count <= 6; count++) {
      run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
      fired.push(stars(run).length > 0)
      run = { ...run, projectiles: [] }
      while (run.player.attack) run = updateRun(run, IDLE, STEP)
      run = { ...run, projectiles: [] }
    }
    assert.deepEqual(fired, [false, false, true, false, false, true])
  })

  test('persegue o inimigo mais perto, mesmo fora da direção do golpe: 2,5 de dano, e some', () => {
    let run = roomRun(SAHUR, ['estrela-guia'], [targetAt('perto', TUNG.x + 300, TUNG.y), targetAt('longe', TUNG.x - 500, TUNG.y)])
    run.effects = { ...run.effects, swingCount: 2 }
    run = steps(swing(run, 'up'), 30)
    assert.equal(run.targets[0].health, 30 - 2.5)
    assert.equal(run.targets[1].health, 30)
    assert.equal(stars(run).length, 0)
  })

  test('se o alvo morre no caminho, vai atrás do próximo', () => {
    let run = roomRun(SAHUR, ['estrela-guia'], [targetAt('perto', TUNG.x + 300, TUNG.y), targetAt('outro', TUNG.x - 400, TUNG.y)])
    run.effects = { ...run.effects, swingCount: 2 }
    run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
    assert.equal(stars(run)[0].targetId, 'perto')
    run = { ...run, targets: [{ ...run.targets[0], dead: true }, run.targets[1]] }
    run = steps(run, 40)
    assert.equal(run.targets[1].health, 30 - 2.5)
  })

  test('sem inimigo vivo na sala, a estrela não sai', () => {
    let run = roomRun(SAHUR, ['estrela-guia'])
    run.effects = { ...run.effects, swingCount: 2 }
    run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
    assert.equal(stars(run).length, 0)
  })

  test('a estrela é só dano: não solta a luz do God nem o respingo do Sabor', () => {
    for (const characterId of [GOD, SABOR]) {
      let run = roomRun(characterId, ['estrela-guia'], [enemyAt('alvo', TUNG.x + 300, TUNG.y)])
      run.effects = { ...run.effects, swingCount: 2 }
      run = steps(swing(run, 'up'), 20)
      const [target] = run.targets
      assert.ok(target.health < target.maxHealth, `${characterId}: a estrela acertou`)
      assert.equal(target.stunMs, 0, `${characterId}: sem a luz`)
      assert.equal(target.slowMs, 0, `${characterId}: sem o respingo`)
    }
  })

  test('co-op: a estrela guarda o slot do dono', () => {
    const room = generateFloor(1, 1).rooms.find((one) => one.type === 'comum')
    let run = createCoopRun({
      players: [{ slot: 0, characterId: SAHUR }, { slot: 1, characterId: SABOR }],
      seed: 1,
      roomId: room.id,
      catalog: TEST_CATALOG,
      enemyCatalog: TEST_ENEMIES,
      bossCatalog: TEST_BOSSES,
    })
    run = { ...run, obstacles: [], player: createPlayer({ x: 300, y: 700 }), targets: [targetAt('alvo', TUNG.x + 300, TUNG.y)] }
    const partner = viewAs(run, 1)
    run = viewAs({ ...partner, items: ['estrela-guia'], effects: { ...partner.effects, swingCount: 2 }, player: createPlayer(TUNG) }, 0)
    run = updateCoopRun(run, { 1: { movement: { x: 0, y: 0 }, attackDirection: 'up' } }, 1 / 30)
    assert.equal(stars(run)[0].slot, 1)
    for (let i = 0; i < 40; i++) run = updateCoopRun(run, {}, 1 / 30)
    assert.equal(run.targets[0].health, 30 - 2.5)
    assert.equal(stars(removePlayer(partnerSwingStar(run), 1)).length, 0)
  })

  // Põe uma estrela do parceiro (slot 1) no ar, para conferir que removePlayer a apaga
  function partnerSwingStar(run) {
    return { ...run, projectiles: [...run.projectiles, { kind: 'estrela', slot: 1, x: 500, y: 500, vx: 0, vy: 0, targetId: 'x', speed: 450, damage: 2.5, ageMs: 0, lifeMs: 3000 }] }
  }
})

// Dois jogadores numa sala comum sem obstáculos: o host (slot 0) longe, à esquerda, e o parceiro (slot 1) em TUNG, com os
// itens pedidos. targets = os alvos da sala.
function coopWithPartnerItems(items, targets) {
  const room = generateFloor(1, 1).rooms.find((one) => one.type === 'comum')
  let run = createCoopRun({
    players: [{ slot: 0, characterId: SAHUR }, { slot: 1, characterId: SABOR }],
    seed: 1,
    roomId: room.id,
    catalog: TEST_CATALOG,
    enemyCatalog: TEST_ENEMIES,
    bossCatalog: TEST_BOSSES,
  })
  run = { ...run, obstacles: [], player: createPlayer({ x: 250, y: 700 }), targets }
  const partner = viewAs(run, 1)
  return viewAs({ ...partner, items, player: createPlayer(TUNG) }, 0)
}

describe('Auréola', () => {
  // Um alvo enorme em volta do Tung: o orbe fica o tempo todo dentro dele
  const bigTarget = (id = 'grande') => ({ ...createTarget({ id, x: TUNG.x, y: TUNG.y + 60, width: 300, height: 260, health: 30 }), training: true, home: { x: TUNG.x, y: TUNG.y + 60 } })

  test('o orbe gira em volta do Tung, a 70 u, e dá uma volta em 1,5 s', () => {
    let run = steps(roomRun(SAHUR, ['aureola']), 1)
    const { dx, dy } = run.effects.halo
    closeEnough(Math.hypot(dx, dy / 0.6), 70)
    run = steps(run, 29) // 30 quadros de 50 ms = 1,5 s
    const angle = run.effects.halo.angle
    assert.ok(angle < 1e-6 || Math.PI * 2 - angle < 1e-6, `ângulo ${angle}`)
    assert.equal(steps(roomRun(SAHUR, []), 1).effects.halo, null, 'sem o item, sem orbe')
  })

  test('quem o orbe toca leva 1 de dano, no máximo a cada 0,5 s', () => {
    let run = roomRun(SAHUR, ['aureola'], [bigTarget()])
    run = steps(run, 1)
    assert.equal(run.targets[0].health, 29)
    run = steps(run, 9) // 0,5 s depois do acerto ainda não
    assert.equal(run.targets[0].health, 29)
    run = steps(run, 1)
    assert.equal(run.targets[0].health, 28)
  })

  test('bloqueia o caroço, a nota e a gota que encostam nele; a pizza, a bomba e as raízes passam', () => {
    let run = steps(roomRun(SAHUR, ['aureola']), 1)
    const at = { x: TUNG.x + run.effects.halo.dx, y: TUNG.y + run.effects.halo.dy }
    const shots = ['caroco', 'nota', 'gota', 'pizza', 'bomba', 'raizes'].map((kind) => ({ kind, x: at.x, y: at.y }))
    run = updateAuras({ ...run, enemyShots: shots }, 0)
    assert.deepEqual(run.enemyShots.map((shot) => shot.kind), ['pizza', 'bomba', 'raizes'])
    const far = updateAuras({ ...run, enemyShots: [{ kind: 'caroco', x: at.x + 200, y: at.y }] }, 0)
    assert.equal(far.enemyShots.length, 1, 'longe do orbe, o caroço passa')
  })

  test('o orbe é só dano: não solta a luz do God nem o respingo do Sabor', () => {
    for (const characterId of [GOD, SABOR]) {
      const run = steps(roomRun(characterId, ['aureola'], [bigTarget()]), 1)
      assert.equal(run.targets[0].health, 29, characterId)
      assert.equal(run.targets[0].stunMs, 0, characterId)
      assert.equal(run.targets[0].slowMs, 0, characterId)
    }
  })

  test('co-op: o orbe é do dono (gira em volta dele e acerta na passada dele) e some quando ele sai', () => {
    let run = coopWithPartnerItems(['aureola'], [bigTarget()])
    run = updateCoopRun(run, {}, 1 / 30)
    assert.equal(run.effects.halo, null, 'o host não tem')
    assert.ok(viewAs(run, 1).effects.halo, 'o parceiro tem')
    assert.equal(run.targets[0].health, 29, 'acertou uma vez no quadro (e não uma por passada)')
    const left = removePlayer(run, 1)
    assert.equal(left.partners.length, 0)
    assert.equal(left.effects.halo, null)
  })
})

describe('Pomba da Paz', () => {
  // Anda até o primeiro quadro em que o alvo leva dano
  function untilHit(run, index = 0, limit = 100) {
    const before = run.targets[index].health
    for (let i = 0; i < limit && run.targets[index].health === before; i++) run = updateRun(run, IDLE, STEP)
    return run
  }

  test('bica o inimigo mais perto (até 250 u) com o dano dela, e de novo só depois da espera', () => {
    let run = untilHit(roomRun(SAHUR, ['pomba-da-paz'], [targetAt('alvo', TUNG.x + 200, TUNG.y)]))
    assert.equal(run.targets[0].health, 30 - PECK)
    assert.equal(run.effects.dove.cooldownMs, PECK_EVERY_MS)
    run = steps(run, PECK_EVERY_MS / 50 - 1) // um quadro antes do fim da espera
    assert.equal(run.targets[0].health, 30 - PECK)
    run = untilHit(run)
    assert.equal(run.targets[0].health, 30 - 2 * PECK)
  })

  test('longe demais (mais de 250 u do Tung), não bica', () => {
    const run = steps(roomRun(SAHUR, ['pomba-da-paz'], [targetAt('longe', TUNG.x + 320, TUNG.y)]), 60)
    assert.equal(run.targets[0].health, 30)
  })

  test('segue o Tung: depois de ele andar, ela volta para cima do ombro dele', () => {
    let run = steps(roomRun(SAHUR, ['pomba-da-paz']), 1)
    run = steps(run, 20, { movement: { x: 1, y: 0 }, attackDirection: null })
    run = steps(run, 20)
    closeEnough(run.effects.dove.x, run.player.x + DOVE_HOME.x)
    closeEnough(run.effects.dove.y, run.player.y + DOVE_HOME.y)
    assert.equal(steps(roomRun(SAHUR, []), 1).effects.dove, null, 'sem o item, sem pomba')
  })

  test('a bicada é só dano: não solta a luz do God nem o respingo do Sabor', () => {
    for (const characterId of [GOD, SABOR]) {
      const run = untilHit(roomRun(characterId, ['pomba-da-paz'], [enemyAt('alvo', TUNG.x + 200, TUNG.y)]))
      const [target] = run.targets
      assert.equal(target.health, target.maxHealth - PECK, characterId)
      assert.equal(target.stunMs, 0, characterId)
      assert.equal(target.slowMs, 0, characterId)
    }
  })

  test('co-op: a pomba é do dono (fica com ele e bica perto dele) e some quando ele sai', () => {
    let run = coopWithPartnerItems(['pomba-da-paz'], [targetAt('alvo', TUNG.x + 200, TUNG.y)])
    for (let i = 0; i < 40 && run.targets[0].health === 30; i++) run = updateCoopRun(run, {}, 1 / 30)
    assert.equal(run.targets[0].health, 30 - PECK, 'a pomba do parceiro bicou o alvo perto dele (o host está a mais de 250 u)')
    assert.equal(run.effects.dove, null, 'o host não tem pomba')
    assert.equal(removePlayer(run, 1).effects.dove, null)
  })
})

function closeEnough(actual, expected) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${actual} != ${expected}`)
}

// Casos que a revisão da leva C achou (cada um falhava antes da correção)
describe('revisão da leva C', () => {
  const stars = (run) => run.projectiles.filter((shot) => shot.kind === 'estrela')

  test('a estrela acerta um alvo alto (o Tralalero tem 354 u) vindo de cima', () => {
    const tall = { ...createTarget({ id: 'alto', x: 700, y: 600, width: 301, height: 354, health: 100 }), training: true, home: { x: 700, y: 600 } }
    let run = roomRun(SAHUR, ['estrela-guia'], [tall])
    run = { ...run, player: createPlayer({ x: 700, y: 300 }), effects: { ...run.effects, swingCount: 2 } }
    run = steps(swing(run, 'up'), 70)
    assert.equal(stars(run).length, 0)
    assert.equal(run.targets[0].health, 100 - 2.5)
  })

  test('colado na parede de cima, a estrela não some na hora e acerta o inimigo ao lado', () => {
    let run = roomRun(SAHUR, ['estrela-guia'], [targetAt('na-parede', 600, 295)])
    run = { ...run, player: createPlayer({ x: 380, y: 300 }), effects: { ...run.effects, swingCount: 2 } }
    run = steps(swing(run, 'down'), 40)
    assert.equal(run.targets[0].health, 30 - 2.5)
  })

  test('a pena não some na hora quando o Tung está colado na parede de cima', () => {
    let run = roomRun(SAHUR, ['asas-de-querubim'], [targetAt('ao-lado', 400, 300)])
    run = { ...run, player: createPlayer({ x: 800, y: 300 }), effects: { ...run.effects, swingCount: 3 } }
    run = steps(swing(run, 'left'), 20)
    assert.equal(run.targets[0].health, 30 - FEATHER)
  })

  test('a pomba bica a cada peckEveryMs (e não a espera mais o tempo de voo)', () => {
    let run = roomRun(SAHUR, ['pomba-da-paz'], [targetAt('alvo', TUNG.x + 240, TUNG.y)])
    const pecks = []
    for (let frame = 1; frame <= 200; frame++) {
      const before = run.targets[0].health
      run = updateRun(run, IDLE, STEP)
      if (run.targets[0].health < before) pecks.push(frame)
    }
    const gaps = pecks.slice(1).map((frame, index) => frame - pecks[index])
    assert.ok(gaps.length >= 4, `bicadas nos quadros ${pecks}`)
    for (const gap of gaps) assert.equal(gap, PECK_EVERY_MS / 50, `bicadas nos quadros ${pecks}`) // quadros de 50 ms
  })

  test('a pomba larga o alvo que se afastou mais de 250 u do dono', () => {
    let run = roomRun(SAHUR, ['pomba-da-paz'], [targetAt('alvo', TUNG.x + 240, TUNG.y)])
    run = steps(run, 2) // ela já escolheu o alvo e saiu voando
    run = { ...run, targets: [{ ...run.targets[0], x: TUNG.x + 500 }] }
    run = steps(run, 60)
    assert.equal(run.targets[0].health, 30)
  })

  test('na troca de sala a pomba volta para o ombro (não atravessa a sala nova)', () => {
    let run = steps(roomRun(SAHUR, ['pomba-da-paz']), 1)
    run = { ...run, effects: { ...run.effects, dove: { ...run.effects.dove, x: 1200, y: 300 } } }
    const other = run.floor.rooms.find((room) => room.id !== run.roomId)
    run = { ...run, transition: { type: 'room', side: 'right', fromRoomId: run.roomId, toRoomId: other.id, fromObstacles: [], fromPlayer: run.player, elapsedMs: 0, durationMs: ROOM_TRANSITION_MS } }
    while (run.transition) run = updateRun(run, IDLE, STEP)
    run = updateRun(run, IDLE, STEP)
    assert.ok(Math.hypot(run.effects.dove.x - (run.player.x + DOVE_HOME.x), run.effects.dove.y - (run.player.y + DOVE_HOME.y)) < 1, `pomba em ${run.effects.dove.x}, ${run.effects.dove.y}`)
  })
})

describe('aparência no personagem (asas nas costas e auréola na cabeça)', () => {
  const walk = (direction) => ({ sheet: 'walk', direction, frame: 0, legs: { direction, frame: 0 } })
  const NEW_ITEMS = ['asas-de-querubim', 'aureola']

  test('no Sahur e no Sabor aparecem as duas; a auréola vem da pasta de cada um e as asas da do Sahur', () => {
    for (const characterId of [SAHUR, SABOR]) {
      const visible = getVisibleItems(NEW_ITEMS, TEST_CATALOG, characterId)
      assert.deepEqual([...visible].sort(), [...NEW_ITEMS].sort(), characterId)
      for (const direction of ['down', 'left', 'right', 'up']) {
        const layers = getAppearanceLayers(visible, walk(direction), characterId)
        const halo = layers.find((layer) => layer.itemId === 'aureola')
        const wings = layers.find((layer) => layer.itemId === 'asas-de-querubim')
        assert.ok(halo.path.startsWith(`/sprites/characters/${characterId}/aparencia/aureola-`), halo.path)
        assert.ok(wings.path.startsWith('/sprites/characters/tung-tung-sahur/aparencia/asas-de-querubim-'), wings.path)
        assert.equal(wings.position, direction === 'up' ? 'frente' : 'atras', direction)
      }
    }
  })

  test('no God não aparece nenhuma das duas (ele já tem asas e auréola no desenho)', () => {
    assert.deepEqual(getVisibleItems(NEW_ITEMS, TEST_CATALOG, GOD), [])
    assert.deepEqual(getAppearanceLayers(NEW_ITEMS, walk('down'), GOD), [])
  })

  test('o item escondido não disputa o slot: o God com a Auréola e o Chifre mostra o Chifre; o Sahur mostra a Auréola', () => {
    assert.deepEqual(getVisibleItems(['chifre-da-sorte', 'aureola'], TEST_CATALOG, GOD), ['chifre-da-sorte'])
    assert.deepEqual(getVisibleItems(['chifre-da-sorte', 'aureola'], TEST_CATALOG, SAHUR), ['aureola'])
  })
})
