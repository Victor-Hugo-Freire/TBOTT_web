import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { existsSync } from 'node:fs'
import { APPEARANCE_SPRITES } from '../src/data/appearanceSprites.js'
import { getAppearanceLayers, getVisibleItems } from '../src/utils/appearance.js'
import { generateFloor } from '../src/utils/floorGenerator.js'
import { canFly, getEnemyShotSpeed, onGodItemsHurt, updateDove, updateFeathers, updateHalo, updateStars } from '../src/utils/itensGod.js'
import { createPlayer } from '../src/utils/player.js'
import { PUDDLE } from '../src/utils/roomInteractions.js'
import { normalizeProgressPayload } from '../src/utils/progress.js'
import { createRun, createRunSnapshot, getRunStats, updateRun } from '../src/utils/run.js'
import { TEST_CATALOG } from './helpers/testCatalog.js'
import { createDummyTarget } from './helpers/dummyTarget.js'

// Os 7 itens novos da Sala do God (leva C): Asas de Querubim, Auréola, Pão Bento, Sino, Pomba da Paz, Estrela-Guia e Vitral.
// Mesmo padrão dos testes de itensChefe.test.js. Os itens vêm do catálogo de teste (tests/helpers/testCatalog.js).

const CATALOG = TEST_CATALOG

const SAHUR = 'tung-tung-sahur'
const GOD = 'tung-tung-god'
const STEP = 1 / 20
const IDLE = { movement: { x: 0, y: 0 }, attackDirection: null }

function steps(run, count, input = IDLE) {
  for (let i = 0; i < count; i++) run = updateRun(run, input, STEP)
  return run
}

function runWith(items, fields = {}) {
  return createRun({ seed: 1, characterId: SAHUR, catalog: CATALOG, items, ...fields })
}

// Um golpe inteiro: aperta a seta e espera o golpe acabar
function swing(run, direction = 'up') {
  run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: direction }, STEP)
  while (run.player.attack) run = updateRun(run, IDLE, STEP)
  return run
}

// Começa um golpe e anda até a pena sair (o primeiro quadro de acerto)
function swingUntilFeather(run, direction = 'up') {
  run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: direction }, STEP)
  while (run.player.attack && !run.swing.featherFired) run = updateRun(run, IDLE, STEP)
  return run
}

// Um boneco dos testes com outro id, em (x, y) (os pés)
function target(id, x, y) {
  return { ...createDummyTarget({ x, y }), id }
}

describe('voo por item (canFly)', () => {
  test('o Sahur só voa com um item de voo; o God voa sempre', () => {
    assert.equal(canFly(SAHUR, [], CATALOG), false)
    assert.equal(canFly(SAHUR, ['asas-de-querubim'], CATALOG), true)
    assert.equal(canFly(GOD, [], CATALOG), true)
  })

  test('um item sem voo não faz voar', () => {
    assert.equal(canFly(SAHUR, ['retrovisor'], CATALOG), false)
  })

  test('os atributos da run mostram o voo, e as Asas não mudam mais nada', () => {
    const without = getRunStats(runWith([]))
    const withWings = getRunStats(runWith(['asas-de-querubim']))
    assert.equal(without.flying, false)
    assert.equal(withWings.flying, true)
    assert.deepEqual({ ...withWings, flying: false }, without)
  })

  test('o God com as Asas continua voando (só ganha a pena)', () => {
    assert.equal(getRunStats(runWith(['asas-de-querubim'], { characterId: GOD })).flying, true)
  })

  test('quem voa pelas Asas não sente o piso: a poça do Pacto mata quem anda, e quem sobrevoa passa', () => {
    // A sala do Pacto/God só existe em parte dos andares: procura uma seed que tenha
    let seed = 1
    let room = null
    for (; !room; seed++) room = generateFloor(seed, 2).rooms.find((one) => one.type === 'pacto' || one.type === 'god')
    const inPuddle = (items) => {
      const run = runWith(items, { seed: seed - 1, floorNumber: 2, roomId: room.id, pactRoomType: 'pacto' })
      run.player = createPlayer({ x: PUDDLE.x, y: PUDDLE.y }) // a entrada da sala fica fora da poça: põe o Tung no meio dela
      return run
    }
    assert.ok(steps(inPuddle([]), 2).death, 'andando, ele cai na poça')
    assert.equal(steps(inPuddle(['asas-de-querubim']), 2).death, null, 'voando, ele passa por cima')
  })
})

describe('Asas de Querubim: a pena de luz', () => {
  test('só o 4º golpe solta a pena (e o 8º...)', () => {
    let run = runWith(['asas-de-querubim'])
    const fired = []
    for (let n = 1; n <= 8; n++) {
      run = steps(run, 12) // espera passar o cooldown
      run = swing(run)
      fired.push(run.swing.featherFired === true)
    }
    assert.deepEqual(fired, [false, false, false, true, false, false, false, true])
  })

  test('sem o item, nenhum golpe solta a pena', () => {
    let run = runWith([])
    run.effects = { ...run.effects, swingCount: 3 }
    run = swingUntilFeather(run)
    assert.deepEqual(run.projectiles, [])
  })

  test('a pena sai com o dono (slot), voa na direção do golpe e dá featherDamage nos que atravessa, uma vez em cada', () => {
    let run = runWith(['asas-de-querubim'])
    run.effects = { ...run.effects, swingCount: 3 } // o próximo golpe é o 4º
    run.player = createPlayer({ x: 800, y: 740 })
    run.targets = [target('perto', 800, 500), target('longe', 800, 340)] // os dois fora do alcance do golpe, na linha dele
    run = swingUntilFeather(run)
    assert.equal(run.projectiles.length, 1, 'a pena saiu')
    assert.equal(run.projectiles[0].kind, 'pena')
    assert.equal(run.projectiles[0].slot, run.slot)
    for (let i = 0; i < 60 && run.projectiles.length > 0; i++) run = updateRun(run, IDLE, STEP)
    assert.deepEqual(run.projectiles, [], 'sumiu na parede')
    assert.equal(run.targets[0].health, 30 - 3, 'o 1º levou o dano uma vez')
    assert.equal(run.targets[1].health, 30 - 3, 'e a pena atravessou até o 2º')
  })

  test('quem está fora da linha da pena não leva dano', () => {
    let run = runWith(['asas-de-querubim'])
    run.effects = { ...run.effects, swingCount: 3 }
    run.player = createPlayer({ x: 800, y: 740 })
    run.targets = [target('ao-lado', 1100, 400)]
    run = swingUntilFeather(run)
    for (let i = 0; i < 60 && run.projectiles.length > 0; i++) run = updateRun(run, IDLE, STEP)
    assert.equal(run.targets[0].health, 30)
  })

  test('o God com as Asas também solta a pena', () => {
    let run = runWith(['asas-de-querubim'], { characterId: GOD })
    run.effects = { ...run.effects, swingCount: 3 }
    run = swingUntilFeather(run)
    assert.equal(run.projectiles.length, 1)
  })

  test('co-op: a pena é do dono; a passada de outro jogador não a move, e a do dono sim', () => {
    const feather = { kind: 'pena', slot: 0, x: 800, y: 600, vx: 0, vy: -800, damage: 3, hitIds: [] }
    const other = { ...runWith(['asas-de-querubim']), slot: 1, projectiles: [feather] }
    assert.deepEqual(updateFeathers(other, STEP).projectiles, [feather], 'o jogador 1 não anda com a pena do 0')
    const owner = { ...other, slot: 0 }
    assert.equal(updateFeathers(owner, STEP).projectiles[0].y, 600 - 40, 'o jogador 0 anda com a pena dele')
  })

  test('a pena não toca nos outros projéteis (pedras, bananas, cocos)', () => {
    const stone = { kind: 'pedra', slot: undefined, x: 700, y: 500, vx: 0, vy: -700, damage: 2, bounces: 2 }
    const feather = { kind: 'pena', slot: undefined, x: 800, y: 600, vx: 0, vy: -800, damage: 3, hitIds: [] }
    const next = updateFeathers({ ...runWith(['asas-de-querubim']), projectiles: [stone, feather] }, STEP)
    assert.deepEqual(next.projectiles[0], stone)
    assert.equal(next.projectiles[1].y, 600 - 40)
  })
})

// ---------- os outros 6 itens (etapa C2) ----------

// Um golpe inteiro de uma direção, contando os quadros até o golpe acabar (para os itens que saem a cada N golpes)
function swingUntilStar(run, direction = 'up') {
  run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: direction }, STEP)
  while (run.player.attack && !run.swing.starFired) run = updateRun(run, IDLE, STEP)
  return run
}

function seedShot(x, y, vx, vy = 0, kind = 'caroco') {
  return { kind, x, y, vx, vy, damage: 1, cause: 'teste', ageMs: 0 }
}

describe('Vitral', () => {
  test('anda 10% mais rápido', () => {
    closeTo(getRunStats(runWith(['vitral'])).moveSpeed, 1.1)
  })

  test('os tiros dos inimigos andam a 60%, e basta um jogador do grupo ter o item', () => {
    assert.equal(getEnemyShotSpeed(runWith([])), 1)
    assert.equal(getEnemyShotSpeed(runWith(['vitral'])), 0.6)
    assert.equal(getEnemyShotSpeed({ ...runWith([]), partners: [{ items: ['vitral'] }] }), 0.6, 'o item do parceiro vale para o grupo')
  })

  test('na sala, o caroço percorre 60% do caminho de sempre', () => {
    const moved = (items) => {
      const run = { ...runWith(items), enemyShots: [seedShot(300, 560, 200)] }
      return updateRun(run, IDLE, STEP).enemyShots[0].x - 300
    }
    closeTo(moved([]), 10)
    closeTo(moved(['vitral']), 6)
  })
})

describe('Pão Bento', () => {
  test('dá 1 coração de vida máxima e enche a vida ao pegar', () => {
    const without = getRunStats(runWith([])).maxHealth
    assert.equal(getRunStats(runWith(['pao-bento'])).maxHealth, without + 2)
  })

  test('entrar na Sala do Chefe cura 1 coração, uma vez por andar', () => {
    const boss = generateFloor(1, 1).rooms.find((room) => room.type === 'chefe')
    const bossRun = (items) => runWith(items, { roomId: boss.id, health: 2 })
    let run = steps(bossRun(['pao-bento']), 1)
    assert.equal(run.health, 4, 'curou 1 coração (2 meios corações)')
    run = steps(run, 5)
    assert.equal(run.health, 4, 'não cura de novo no mesmo andar')
    assert.equal(steps(bossRun([]), 1).health, 2, 'sem o item, não cura')
  })

  test('a cura do chefe vai no save: continuar a run no mesmo andar não cura de novo, e no andar seguinte sim', () => {
    const boss = generateFloor(1, 1).rooms.find((room) => room.type === 'chefe')
    const run = steps(runWith(['pao-bento'], { roomId: boss.id, health: 2 }), 1)
    const saved = createRunSnapshot(run, 0)
    assert.equal(saved.breadHealFloor, 1)
    const back = (breadHealFloor) => steps(runWith(['pao-bento'], { roomId: boss.id, health: 2, breadHealFloor }), 1)
    assert.equal(back(saved.breadHealFloor).health, 2, 'já usou neste andar: não cura de novo')
    assert.equal(back(0).health, 4, 'sem a marca no save, cura')
    assert.equal(back(3).health, 4, 'a marca é de outro andar: cura')
    assert.equal(normalizeProgressPayload({}).breadHealFloor, 0, 'save antigo, sem o campo')
    assert.equal(normalizeProgressPayload({ breadHealFloor: 'x' }).breadHealFloor, 0)
    assert.equal(normalizeProgressPayload({ breadHealFloor: 99 }).breadHealFloor, 9, 'o limite do save')
  })

  test('com a vida cheia ele não faz nada (e o uso do andar se gasta)', () => {
    const boss = generateFloor(1, 1).rooms.find((room) => room.type === 'chefe')
    const run = steps(runWith(['pao-bento'], { roomId: boss.id }), 1)
    assert.equal(run.health, getRunStats(run).maxHealth)
    assert.equal(run.effects.breadHealFloor, 1)
  })
})

describe('Sino', () => {
  test('levar dano atordoa só o inimigo mais perto do Tung, por stunMs', () => {
    let run = runWith(['sino'])
    run.targets = [target('longe', 1200, 400), target('perto', 700, 500)]
    run.enemyShots = [seedShot(run.player.x, run.player.y, 0)] // um caroço em cima do Tung
    run = updateRun(run, IDLE, STEP)
    assert.ok(run.health < getRunStats(run).maxHealth, 'o Tung levou dano')
    assert.equal(run.targets[1].stunMs, 1500, 'o mais perto')
    assert.equal(run.targets[0].stunMs, 0, 'o outro não')
  })

  test('sem inimigo vivo na sala o sino não faz nada (nem mostra a badalada)', () => {
    const run = runWith(['sino'])
    run.targets = [{ ...target('morto', 700, 500), dead: true, health: 0 }]
    assert.equal(onGodItemsHurt(run), run)
  })

  test('sem o item, o dano não atordoa ninguém', () => {
    let run = runWith([])
    run.targets = [target('um', 400, 400)]
    run.enemyShots = [seedShot(run.player.x, run.player.y, 0)]
    run = updateRun(run, IDLE, STEP)
    assert.equal(run.targets[0].stunMs, 0)
  })

  test('o mesmo inimigo só é atordoado de novo depois de restunDelayMs', () => {
    const run = runWith(['sino'])
    run.targets = [{ ...target('um', 400, 400), stunMs: 0, stunImmuneMs: 2000 }]
    assert.equal(onGodItemsHurt(run).targets[0].stunMs, 0)
  })
})

describe('Auréola', () => {
  const orbRun = () => {
    const run = runWith(['aureola'])
    run.player = createPlayer({ x: 800, y: 560 })
    return run
  }
  // onde a 1ª esfera fica depois do primeiro quadro de 50 ms (a órbita gira 2,2 rad/s)
  const orbPoint = (run) => updateHalo(run, 50).effects.haloOrbs[0]

  test('duas esferas giram a 70 u dos pés do Tung', () => {
    const { haloOrbs } = updateHalo(orbRun(), 50).effects
    assert.equal(haloOrbs.length, 2)
    for (const orb of haloOrbs) closeTo(Math.hypot(orb.x - 800, orb.y - 560), 70)
  })

  test('quem encosta numa esfera leva o dano e só leva de novo depois de haloTickMs', () => {
    let run = orbRun()
    const orb = orbPoint(run)
    run.targets = [target('alvo', orb.x, orb.y)]
    run = updateHalo(run, 50)
    assert.equal(run.targets[0].health, 28.5) // haloDamage 1,5
    run = updateHalo(run, 1)
    assert.equal(run.targets[0].health, 28.5, 'ainda esperando')
    run.effects = { ...run.effects, haloWaits: {} } // passou o tempo de espera
    run = updateHalo(run, 1)
    assert.equal(run.targets[0].health, 27)
  })

  test('quem está longe das esferas não leva dano', () => {
    const run = orbRun()
    run.targets = [target('longe', 800, 300)]
    assert.equal(updateHalo(run, 50).targets[0].health, 30)
  })

  test('as esferas apagam os tiros dos inimigos que tocam (caroço) e deixam passar os de área (anel)', () => {
    const run = orbRun()
    const orb = orbPoint(run)
    run.enemyShots = [seedShot(orb.x, orb.y, 0), seedShot(orb.x, orb.y, 0, 0, 'anel'), seedShot(300, 300, 0)]
    const kinds = updateHalo(run, 50).enemyShots.map((shot) => shot.kind)
    assert.deepEqual(kinds, ['anel', 'caroco'], 'o caroço longe e o anel ficam; o que tocou a esfera some')
    assert.equal(updateHalo(run, 50).enemyShots[1].x, 300)
  })

  test('sem o item, nada muda', () => {
    const run = runWith([])
    assert.equal(updateHalo(run, 50), run)
  })
})

describe('Pomba da Paz', () => {
  // Tung em (800, 560); a pomba pairando ao lado dele, com a bicada pronta (peckMs 0 = pode bicar assim que chegar)
  const doveRun = (peckMs = 0) => {
    const run = runWith(['pomba-da-paz'])
    run.player = createPlayer({ x: 800, y: 560 })
    run.effects = { ...run.effects, dove: { x: 744, y: 552, lift: 96, peckMs, peckAgeMs: Infinity, facing: 1, targetId: null } }
    return run
  }
  // Anda a pomba por `count` quadros de 50 ms
  const fly = (run, count) => {
    for (let i = 0; i < count; i++) run = updateDove(run, 50)
    return run
  }

  test('voa até o inimigo mais perto do Tung (a até doveRange) e o bica com doveDamage', () => {
    let run = doveRun()
    run.targets = [target('longe', 800, 270), target('perto', 1000, 520)] // o de longe está a 290 u do Tung: além de 250
    run = updateDove(run, 50)
    assert.equal(run.effects.dove.targetId, 'perto')
    assert.ok(run.effects.dove.x > 744, 'saiu do lado do Tung em direção ao inimigo')
    assert.equal(run.targets[1].health, 30, 'ainda voando: não bicou')
    run = fly(run, 20)
    assert.equal(run.targets[1].health, 27, 'chegou e bicou (doveDamage 3)')
    assert.equal(run.targets[0].health, 30, 'o de longe não')
    assert.ok(Math.hypot(run.effects.dove.x - 1000, run.effects.dove.y - 526) < 30, 'a pomba está em cima do inimigo')
    assert.ok(Number.isFinite(run.effects.dove.peckAgeMs), 'a bicada foi registrada (o desenho faz o mergulho dela)')
  })

  test('bica de novo só depois de doveEveryMs (1600 ms), sempre no mesmo inimigo vivo', () => {
    let run = fly((() => { const first = doveRun(); first.targets = [target('perto', 1000, 520)]; return first })(), 20)
    assert.equal(run.targets[0].health, 27) // a 1ª bicada foi por volta do quadro 9 (200 u a 520 u/s)
    run = fly(run, 15) // quadro 35: 1300 ms depois
    assert.equal(run.targets[0].health, 27, 'ainda esperando')
    run = fly(run, 10) // quadro 45: passou de 1600 ms
    assert.equal(run.targets[0].health, 24)
    assert.equal(run.effects.dove.targetId, 'perto')
  })

  test('sem inimigo a até doveRange do Tung ela não sai do lado dele', () => {
    let run = doveRun()
    run.targets = [target('muito-longe', 800, 270)] // 290 u: além de 250
    run = fly(run, 10)
    assert.equal(run.targets[0].health, 30)
    assert.equal(run.effects.dove.targetId, null)
    closeTo(run.effects.dove.x, 744)
  })

  test('quando o inimigo morre e não há outro por perto, ela volta para o lado do Tung', () => {
    let run = doveRun()
    run.targets = [target('perto', 1000, 520)]
    run = fly(run, 14)
    assert.ok(run.effects.dove.x > 950, 'está em cima do inimigo')
    run.targets = [{ ...run.targets[0], dead: true, health: 0 }]
    run = fly(run, 40)
    assert.equal(run.effects.dove.targetId, null)
    assert.ok(Math.hypot(run.effects.dove.x - 744, run.effects.dove.y - 552) < 6, 'voltou para o lado do Tung')
  })

  test('quando o inimigo morre e há outro perto, ela vai atrás do outro', () => {
    let run = doveRun()
    run.targets = [target('um', 1000, 520), target('dois', 600, 640)] // o 'um' está mais perto do Tung (204 u contra 215 u)
    run = fly(run, 14)
    assert.equal(run.effects.dove.targetId, 'um')
    run.targets = [{ ...run.targets[0], dead: true, health: 0 }, run.targets[1]]
    run = fly(run, 2)
    assert.equal(run.effects.dove.targetId, 'dois')
  })

  test('ela larga o inimigo que se afastou demais do Tung', () => {
    let run = doveRun()
    run.targets = [target('foge', 1000, 520)]
    run = fly(run, 6)
    assert.equal(run.effects.dove.targetId, 'foge')
    run.targets = [{ ...run.targets[0], x: 1300 }] // 500 u do Tung: além de 250 x 1,4
    run = fly(run, 2)
    assert.equal(run.effects.dove.targetId, null)
  })

  test('a pomba olha para onde voa e, se o Tung trocou de sala (longe demais), aparece ao lado dele', () => {
    let run = doveRun()
    run.targets = [target('esquerda', 600, 560)]
    run = updateDove(run, 50)
    assert.equal(run.effects.dove.facing, -1)
    run = doveRun()
    run.effects = { ...run.effects, dove: { ...run.effects.dove, x: 100, y: 100 } }
    run = updateDove(run, 50)
    assert.ok(Math.hypot(run.effects.dove.x - 744, run.effects.dove.y - 552) < 30)
  })

  test('sem o item, nada muda', () => {
    const run = runWith([])
    assert.equal(updateDove(run, 50), run)
  })
})

describe('Estrela-Guia', () => {
  test('só o 3º golpe solta uma estrela (e o 6º...)', () => {
    let run = runWith(['estrela-guia'])
    const fired = []
    for (let n = 1; n <= 6; n++) {
      run = steps(run, 12)
      run = swing(run)
      fired.push(run.swing.starFired === true)
    }
    assert.deepEqual(fired, [false, false, true, false, false, true])
  })

  test('a estrela faz a curva até o inimigo mais perto e dá starDamage nele (e some)', () => {
    let run = runWith(['estrela-guia'])
    run.effects = { ...run.effects, swingCount: 2 } // o próximo golpe é o 3º
    run.player = createPlayer({ x: 800, y: 700 })
    run.targets = [target('ao-lado', 1100, 420)] // fora da linha do golpe para cima
    run = swingUntilStar(run)
    assert.equal(run.projectiles.length, 1, 'a estrela saiu')
    assert.equal(run.projectiles[0].kind, 'estrela')
    for (let i = 0; i < 80 && run.projectiles.length > 0; i++) run = updateRun(run, IDLE, STEP)
    assert.deepEqual(run.projectiles, [])
    closeTo(run.targets[0].health, 30 - 4) // starDamage 4
    assert.ok(run.flashes.some((flash) => flash.itemId === 'estrela-guia'), 'o brilho da batida aparece no alvo')
  })

  test('sem inimigo, a estrela voa reta e some (na parede ou com o tempo)', () => {
    let run = runWith(['estrela-guia'])
    run.effects = { ...run.effects, swingCount: 2 }
    run.targets = []
    run = swingUntilStar(run)
    assert.equal(run.projectiles.length, 1)
    for (let i = 0; i < 100 && run.projectiles.length > 0; i++) run = updateRun(run, IDLE, STEP)
    assert.deepEqual(run.projectiles, [])
  })

  test('co-op: a estrela é do dono; a passada de outro jogador não a move', () => {
    const star = { kind: 'estrela', slot: 0, x: 800, y: 600, vx: 0, vy: -520, damage: 2.5, ageMs: 0 }
    const other = { ...runWith(['estrela-guia']), slot: 1, projectiles: [star] }
    assert.deepEqual(updateStars(other, STEP).projectiles, [star])
    assert.ok(updateStars({ ...other, slot: 0 }, STEP).projectiles[0].y < 600)
  })
})

describe('aparência da leva do God', () => {
  test('as Asas de Querubim ganham o slot das costas de qualquer item, até do raro (quem voa tem de mostrar as asas)', () => {
    assert.deepEqual(getVisibleItems(['elixir-eletrico', 'asas-de-querubim'], CATALOG, SAHUR), ['asas-de-querubim'])
    assert.deepEqual(getVisibleItems(['asas-de-querubim', 'concha-longa'], CATALOG, SAHUR), ['asas-de-querubim'])
  })

  test('o God já tem as asas dele: as Asas de Querubim não se desenham nele e não escondem o item das costas', () => {
    assert.deepEqual(getVisibleItems(['asas-de-querubim'], CATALOG, GOD), [])
    assert.deepEqual(getVisibleItems(['concha-longa', 'asas-de-querubim'], CATALOG, GOD), ['concha-longa'])
  })

  test('o bater de asas: o quadro vem do relógio do voo, 6 quadros por ciclo de 600 ms (o ritmo do God)', () => {
    const pose = { sheet: 'walk', direction: 'down', frame: 0, legs: { direction: 'down', frame: 12 } }
    const pathAt = (flyMs) => getAppearanceLayers(['asas-de-querubim'], pose, SAHUR, flyMs)[0].path
    const base = '/sprites/characters/tung-tung-sahur/aparencia/asas-de-querubim-baixo'
    assert.equal(pathAt(0), `${base}.png`)
    assert.equal(pathAt(99), `${base}.png`)
    assert.equal(pathAt(100), `${base}-f1.png`)
    assert.equal(pathAt(550), `${base}-f5.png`)
    assert.equal(pathAt(600), `${base}.png`, 'o ciclo recomeça')
    assert.equal(pathAt(1450), `${base}-f2.png`, 'no terceiro ciclo, 250 ms depois do começo dele')
  })

  test('sem o relógio de voo (reduzir movimento), as asas ficam paradas no primeiro quadro', () => {
    const pose = { sheet: 'walk', direction: 'left', frame: 0, legs: { direction: 'left', frame: 12 } }
    assert.equal(getAppearanceLayers(['asas-de-querubim'], pose, SAHUR)[0].path, '/sprites/characters/tung-tung-sahur/aparencia/asas-de-querubim-esquerda.png')
  })

  test('todos os quadros do bater de asas existem, nas 4 direções', () => {
    const { layers } = APPEARANCE_SPRITES['asas-de-querubim']
    for (const direction of ['down', 'left', 'right', 'up']) {
      assert.equal(layers[direction].frames.length, 6, direction)
      assert.equal(layers[direction].frames[0], layers[direction].path, 'o primeiro quadro é o normal')
      for (const frame of layers[direction].frames) assert.ok(existsSync(`public${frame}`), frame)
    }
  })

  test('a Auréola (cabeça) e o Sino (cintura) aparecem nos três personagens, cada um no seu slot', () => {
    for (const characterId of [SAHUR, 'tung-tung-sabor', GOD]) {
      assert.deepEqual(getVisibleItems(['aureola', 'sino'], CATALOG, characterId), ['aureola', 'sino'])
    }
  })
})

function closeTo(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ''} ${actual} != ${expected}`)
}
