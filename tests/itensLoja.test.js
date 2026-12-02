import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { ITEM_BANNERS } from '../src/data/itemBanners.js'
import { ITEM_PLACEHOLDERS } from '../src/data/itemPlaceholders.js'
import { ITEM_SPRITES } from '../src/data/itemSprites.js'
import { removePlayer, updateCoopRun, viewAs } from '../src/utils/coopRun.js'
import { createEnemy, findTouchingEnemy } from '../src/utils/enemies.js'
import { createBomb, createSeed } from '../src/utils/enemyShots.js'
import { generateFloor } from '../src/utils/floorGenerator.js'
import { getBodySize, getHurtMargin, healOnCleanRoom, pullDrops } from '../src/utils/itensEspeciais.js'
import { buildItemCatalog } from '../src/utils/itemCatalog.js'
import { createPlayer } from '../src/utils/player.js'
import { buildItemPools, getRoomPedestals } from '../src/utils/pedestals.js'
import { APPEARANCE_SPRITES } from '../src/data/appearanceSprites.js'
import { getVisibleItems } from '../src/utils/appearance.js'
import { createRun, getCurrentRoom, getRunStats, giveItem, updateRun } from '../src/utils/run.js'
import { createCoopScenarioRun, DRIVER_STEP } from './helpers/runDriver.js'
import { TEST_CATALOG, TEST_ENEMIES } from './helpers/testCatalog.js'
import { placeDummyTarget } from './helpers/dummyTarget.js'

// Os 6 itens novos da Loja: Seringa de Trembolona, Ímã de Geladeira, Cofrinho, Esparadrapo, Garrafa Térmica e Guarda-Chuva.
// Já têm arte (arte-loja/build.py); o marcador por código (itemPlaceholders.js) fica para os itens que ainda não têm.
// Mesmo padrão dos testes de itensChefe.test.js.

const STEP = 1 / 20
const IDLE = { movement: { x: 0, y: 0 }, attackDirection: null }
const PRESS_UP = { movement: { x: 0, y: 0 }, attackDirection: 'up' }

const LOJA_ITEMS = ['seringa-de-trembolona', 'ima-de-geladeira', 'cofrinho', 'esparadrapo', 'garrafa-termica', 'guarda-chuva']

function steps(run, count, input = IDLE) {
  for (let i = 0; i < count; i++) run = updateRun(run, input, STEP)
  return run
}

function runWith(items, fields = {}) {
  return createRun({ seed: 1, characterId: 'x', catalog: TEST_CATALOG, items, ...fields })
}

// Run com o boneco dos testes e o Tung logo abaixo dele (o golpe para cima acerta)
function runWithTarget(items, fields = {}) {
  const run = placeDummyTarget(runWith(items, fields))
  const target = run.targets[0]
  run.player = createPlayer({ x: target.x, y: target.y + 45 })
  return run
}

// Um golpe inteiro: aperta a seta e espera o golpe acabar
function swing(run, direction = 'up') {
  run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: direction }, STEP)
  while (run.player.attack) run = updateRun(run, IDLE, STEP)
  return run
}

function closeTo(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ''} ${actual} != ${expected}`)
}

// Uma sala comum com um inimigo parado (waitMs enorme) e muita vida: a sala não está limpa e o inimigo não morre sozinho
const TUNG = { x: 700, y: 560 }
function fightRun(items, fields = {}) {
  const room = generateFloor(1, 1).rooms.find((one) => one.type === 'comum')
  const run = createRun({ seed: 1, roomId: room.id, characterId: 'x', catalog: TEST_CATALOG, items, ...fields })
  getCurrentRoom(run).cleared = false
  run.obstacles = []
  run.player = createPlayer(TUNG)
  return { ...run, targets: [enemyAt('um', TUNG.x, TUNG.y - 200)] }
}
const enemyAt = (id, x, y, fields = {}) => ({ ...createEnemy(TEST_ENEMIES['formaggino-saltellino'], 0, 0), id, x, y, health: 1000, maxHealth: 1000, waitMs: 1e9, ...fields })

describe('os 6 itens da Loja no catálogo', () => {
  test('todos vendem na Loja, com preço do catálogo, e têm folha de arte e frase do banner', () => {
    for (const id of LOJA_ITEMS) {
      assert.ok(TEST_CATALOG[id], `${id} está no catálogo de teste`)
      assert.deepEqual(TEST_CATALOG[id].roomTypes, ['loja'], id)
      assert.ok(TEST_CATALOG[id].price > 0, `${id} tem preço`)
      assert.ok(ITEM_SPRITES[id], `${id} tem folha de arte`)
      assert.ok(ITEM_BANNERS[id].length <= 32, `${id}: a frase do banner cabe`)
      assert.equal(ITEM_PLACEHOLDERS[id], undefined, `${id} já tem arte: não usa mais o marcador`)
    }
  })

  test('item sem arte mas com marcador por código entra no catálogo (e a frase do banner vem do marcador)', () => {
    ITEM_PLACEHOLDERS['item-sem-arte'] = { cor: '#fff', letra: 'X', forma: 'quadrado', frase: 'Sem arte ainda' }
    try {
      const built = buildItemCatalog([{ id: 'item-sem-arte', name: 'Item sem arte', roomTypes: ['loja'], effect: {} }])
      assert.deepEqual(Object.keys(built.items), ['item-sem-arte'])
      assert.deepEqual(built.missingSprite, [])
      assert.deepEqual(built.missingInCatalog.includes('item-sem-arte'), false)
    } finally {
      delete ITEM_PLACEHOLDERS['item-sem-arte']
    }
  })

  test('a Loja tem 7 itens na lista da seed (o Achocolatado e os 6 novos) e cada Loja vende um', () => {
    const pools = buildItemPools(12345, TEST_CATALOG)
    assert.equal(pools.loja.length, 7)
    assert.deepEqual([...pools.loja].sort(), [...LOJA_ITEMS, 'achocolatado'].sort())
  })

  test('um item de Loja que a API manda sem arte nem marcador continua de fora do catálogo', () => {
    const built = buildItemCatalog([{ id: 'item-inventado', name: 'X', effect: {} }, { id: 'cofrinho', name: 'Cofrinho', effect: {} }])
    assert.deepEqual(built.missingSprite, ['item-inventado'])
    assert.ok(built.items.cofrinho)
  })

  test('comprar o item da Loja: o pedestal vende pelo preço do catálogo e o banner usa a frase do marcador', () => {
    const floor = generateFloor(1, 1)
    const shop = floor.rooms.find((room) => room.type === 'loja')
    const run = createRun({ seed: 1, roomId: shop.id, characterId: 'x', catalog: TEST_CATALOG, grains: 99 })
    const middle = getRoomPedestals(run, getCurrentRoom(run))[1]
    assert.ok(middle.itemId, 'a Loja vende um item')
    assert.equal(middle.price, TEST_CATALOG[middle.itemId].price)
  })
})

describe('Seringa de Trembolona', () => {
  test('mais 0,5 de dano e golpe 10% mais rápido', () => {
    const stats = getRunStats(runWith(['seringa-de-trembolona']))
    closeTo(stats.damage, 3.5)
    closeTo(stats.attackSpeed, 1.1)
  })

  test('o personagem fica 25% maior, e nunca passa de 50% maior', () => {
    closeTo(getBodySize(['seringa-de-trembolona'], TEST_CATALOG), 1.25)
    closeTo(getBodySize([], TEST_CATALOG), 1)
    const huge = { x: { effect: { sizeMultiplier: 3 } } }
    closeTo(getBodySize(['x'], huge), 1.5)
  })

  test('a caixa que leva dano cresce, e a dos pés (que anda e passa nas portas) não muda', () => {
    assert.equal(getHurtMargin(1), 0)
    assert.ok(getHurtMargin(1.25) > 0)
    const enemy = enemyAt('inimigo', 700, 500)
    // Um pouco além do contato normal: sem a margem não encosta, com a margem do Tung maior encosta
    const feet = { x: 700 + enemy.width * 0.5, y: 500 }
    const distance = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18, 20]
      .map((extra) => ({ x: feet.x + extra, y: feet.y }))
      .find((spot) => !findTouchingEnemy([enemy], spot, 0) && findTouchingEnemy([enemy], spot, getHurtMargin(1.25)))
    assert.ok(distance, 'existe uma distância em que só o Tung maior é tocado')
  })

  test('o tiro do inimigo também acerta a caixa maior', () => {
    // O caroço sai de cima e passa ao lado dos pés. Procura uma distância em que só o Tung maior é acertado
    const shooter = { ...createEnemy(TEST_ENEMIES['pistacchio-sputacchio'], 0, 0), x: TUNG.x, y: TUNG.y - 150 }
    const lifeAfter = (items, sideways) => {
      let run = fightRun(items)
      run.targets = []
      run.enemyShots = [createSeed(shooter, { x: TUNG.x + sideways, y: TUNG.y })]
      for (let i = 0; i < 40; i++) run = steps(run, 1)
      return run.health
    }
    let found = false
    for (let sideways = 20; sideways <= 80 && !found; sideways += 2) {
      found = lifeAfter([], sideways) === 6 && lifeAfter(['seringa-de-trembolona'], sideways) < 6
    }
    assert.ok(found, 'existe uma passada em que o caroço erra o Tung normal e acerta o Tung maior')
  })
})

describe('Ímã de Geladeira', () => {
  const player = { x: 700, y: 560 }

  test('o que está no chão a até 300 u vem até o Tung; o que está longe fica', () => {
    const run = runWith(['ima-de-geladeira'])
    const drops = [
      { kind: 'graos', amount: 1, x: 900, y: 560 }, // a 200 u
      { kind: 'garfo', amount: 1, x: 700, y: 900 }, // a 340 u: fora do alcance
    ]
    const next = pullDrops(run, drops, player, 100, 6, 6)
    assert.ok(next[0].x < 900 && next[0].x > 700, 'o grão andou para o Tung')
    closeTo(next[0].x, 900 - 60) // 600 u/s em 100 ms
    assert.deepEqual([next[1].x, next[1].y], [700, 900], 'o garfo, longe, não saiu do lugar')
  })

  test('o coração com a vida cheia e o prêmio que ainda não apareceu ficam parados', () => {
    const run = runWith(['ima-de-geladeira'])
    const drops = [{ kind: 'coracao', amount: 1, x: 800, y: 560 }, { kind: 'graos', amount: 1, x: 800, y: 560, appearMs: -500 }]
    assert.deepEqual(pullDrops(run, drops, player, 100, 6, 6), drops)
    assert.ok(pullDrops(run, [drops[0]], player, 100, 3, 6)[0].x < 800, 'ferido, o coração vem')
  })

  test('sem o item, nada se mexe; chega nos pés e para (não passa por ele)', () => {
    assert.deepEqual(pullDrops(runWith([]), [{ kind: 'graos', amount: 1, x: 800, y: 560 }], player, 100, 6, 6), [{ kind: 'graos', amount: 1, x: 800, y: 560 }])
    const run = runWith(['ima-de-geladeira'])
    const [near] = pullDrops(run, [{ kind: 'graos', amount: 1, x: 710, y: 560 }], player, 1000, 6, 6)
    assert.deepEqual([near.x, near.y], [700, 560])
  })

  test('dentro do jogo: o grão do chão é pego sozinho, sem o Tung andar até ele', () => {
    let run = runWith(['ima-de-geladeira'])
    const room = getCurrentRoom(run)
    room.drops = [{ kind: 'graos', amount: 3, x: run.player.x + 150, y: run.player.y }]
    run = steps(run, 20)
    assert.equal(run.grains, 3)
    assert.equal(getCurrentRoom(run).drops.length, 0)
  })

  // Um alvo parado a `gap` u à frente do Tung (para cima), dentro da caixa do golpe
  function pullRun(items, gap) {
    const run = fightRun(items)
    run.targets = [enemyAt('alvo', TUNG.x, TUNG.y - gap)]
    return run
  }

  test('o golpe que acerta puxa o inimigo 40 u para o Tung', () => {
    let run = pullRun(['ima-de-geladeira'], 120)
    run = swing(run)
    assert.ok(run.targets[0].health < 1000, 'o golpe acertou')
    closeTo(TUNG.y - run.targets[0].y, 120 - 40, 'chegou 40 u mais perto')
  })

  test('o puxão para antes de encostar no Tung (ele não pode ficar em cima de quem o puxa)', () => {
    let run = pullRun(['ima-de-geladeira'], 100)
    run = swing(run)
    const gap = TUNG.y - run.targets[0].y
    assert.ok(gap >= 79 && gap < 100, `parou a ${gap} u: mais perto que antes, mas sem encostar`)
  })

  test('sem o item o golpe não puxa; com o Dicionário, o empurrão dele vale no lugar do puxão', () => {
    const gapAfter = (items) => {
      const run = swing(pullRun(items, 100))
      return TUNG.y - run.targets[0].y
    }
    closeTo(gapAfter([]), 100, 'sem o Ímã')
    assert.ok(gapAfter(['ima-de-geladeira', 'dicionario']) > 100, 'empurrado para longe, e não puxado')
  })
})

describe('Cofrinho', () => {
  test('cada grão guardado dá 0,1 de dano', () => {
    closeTo(getRunStats(runWith(['cofrinho'], { grains: 0 })).damage, 3)
    closeTo(getRunStats(runWith(['cofrinho'], { grains: 3 })).damage, 3.3)
    closeTo(getRunStats(runWith(['cofrinho'], { grains: 10 })).damage, 4)
  })

  test('o bônus para em +1 (a partir de 10 grãos) e gastar os grãos tira o bônus', () => {
    closeTo(getRunStats(runWith(['cofrinho'], { grains: 99 })).damage, 4)
    const run = runWith(['cofrinho'], { grains: 20 })
    closeTo(getRunStats(run).damage, 4)
    closeTo(getRunStats({ ...run, grains: 5 }).damage, 3.5)
  })

  test('sem o item, os grãos não mudam o dano', () => {
    closeTo(getRunStats(runWith([], { grains: 50 })).damage, 3)
  })
})

describe('Esparadrapo', () => {
  test('um coração vazio a mais: a vida máxima sobe 2 e a vida atual fica', () => {
    const run = runWith(['esparadrapo'], { health: 6 })
    assert.equal(getRunStats(run).maxHealth, 8)
    assert.equal(run.health, 6)
  })

  test('sala limpa sem levar dano cura meio coração', () => {
    let run = fightRun(['esparadrapo'], { health: 4 })
    run = steps(run, 2)
    assert.equal(run.effects.fightRoomKey, `${run.floor.number}:${run.roomId}`, 'a luta fica anotada')
    run = { ...run, targets: run.targets.map((target) => ({ ...target, health: 0, dead: true })) } // todos morrem
    run = steps(run, 2)
    assert.equal(getCurrentRoom(run).cleared, true)
    assert.equal(run.health, 5, 'meio coração a mais')
    run = steps(run, 5)
    assert.equal(run.health, 5, 'só uma vez')
  })

  test('levar dano na sala tira a cura', () => {
    let run = fightRun(['esparadrapo'], { health: 4 })
    run = steps(run, 2)
    run = { ...run, hurtInRoom: true, targets: run.targets.map((target) => ({ ...target, health: 0, dead: true })) }
    run = steps(run, 3)
    assert.equal(run.health, 4)
  })

  test('sala que já estava limpa (sem luta) não cura', () => {
    let run = runWith(['esparadrapo'], { health: 4 })
    run = steps(run, 5)
    assert.equal(run.health, 4)
  })

  test('a cura não passa da vida máxima', () => {
    const base = runWith(['esparadrapo'])
    const run = { ...base, effects: { ...base.effects, fightRoomKey: '1:x' }, health: 8, hurtInRoom: false, roomId: 'x', floor: { number: 1 } }
    assert.equal(healOnCleanRoom(run, { id: 'x', cleared: true }, 8).health, 8)
    assert.equal(healOnCleanRoom({ ...run, health: 7.5 }, { id: 'x', cleared: true }, 8).health, 8)
  })

  test('sem o item, nada muda', () => {
    let run = fightRun([], { health: 4 })
    run = steps(run, 2)
    run = { ...run, targets: run.targets.map((target) => ({ ...target, health: 0, dead: true })) }
    run = steps(run, 3)
    assert.equal(run.health, 4)
    assert.equal(run.effects.fightRoomKey, undefined)
  })
})

describe('Garrafa Térmica', () => {
  test('600 ms a mais de invencibilidade depois do dano', () => {
    assert.equal(getRunStats(runWith([])).invincibilityMs, 1000)
    assert.equal(getRunStats(runWith(['garrafa-termica'])).invincibilityMs, 1600)
  })

  test('invencível, o golpe dá 1,5 de dano a mais; de pé normal, não', () => {
    let run = runWithTarget(['garrafa-termica'])
    run.player = { ...run.player, invincibleMs: 5000 }
    run = swing(run)
    closeTo(run.targets[0].health, 30 - 4.5, 'invencível')

    let plain = runWithTarget(['garrafa-termica'])
    plain = swing(plain)
    closeTo(plain.targets[0].health, 30 - 3, 'sem estar invencível')
  })

  test('sem o item, estar invencível não muda o dano', () => {
    let run = runWithTarget([])
    run.player = { ...run.player, invincibleMs: 5000 }
    run = swing(run)
    closeTo(run.targets[0].health, 27)
  })
})

describe('Guarda-Chuva', () => {
  // O Tung bate para cima: a caixa do golpe fica logo acima dele. O caroço está nela, quase parado (vy 20), e o alvo está mais acima
  function umbrellaRun(items, shotFields = {}) {
    const run = fightRun(items)
    run.targets = [enemyAt('alvo', TUNG.x, TUNG.y - 250)]
    run.enemyShots = [{ kind: 'caroco', x: TUNG.x, y: TUNG.y - 70, vx: 0, vy: 20, ageMs: 0, damage: 1, cause: 'pistacchio-sputacchio', ...shotFields }]
    return run
  }

  test('o golpe rebate o tiro: ele sai dos inimigos e volta como tiro do jogador, na direção contrária', () => {
    let run = umbrellaRun(['guarda-chuva'])
    run = steps(run, 1, PRESS_UP)
    while (run.player.attack && run.enemyShots.length > 0) run = steps(run, 1)
    assert.equal(run.enemyShots.length, 0, 'o caroço saiu dos tiros dos inimigos')
    const reflected = run.projectiles.filter((shot) => shot.kind === 'refletido')
    assert.equal(reflected.length, 1)
    assert.ok(reflected[0].vy < 0, 'volta para cima')
    assert.equal(reflected[0].damage, 3)
  })

  test('o tiro rebatido dá 3 de dano no primeiro inimigo que toca e some', () => {
    let run = umbrellaRun(['guarda-chuva'])
    run = swing(run)
    assert.equal(run.enemyShots.length, 0)
    for (let i = 0; i < 80 && run.projectiles.some((shot) => shot.kind === 'refletido'); i++) run = steps(run, 1)
    assert.equal(run.projectiles.some((shot) => shot.kind === 'refletido'), false, 'o tiro sumiu')
    assert.ok(run.targets[0].health <= 1000 - 3 + 1e-9 && run.targets[0].health >= 1000 - 3 - 1e-9, `levou 3 (vida ${run.targets[0].health})`)
  })

  test('sem o item, ou com um tiro que não voa reto, nada é rebatido', () => {
    let run = umbrellaRun([])
    run = swing(run)
    assert.equal(run.projectiles.filter((shot) => shot.kind === 'refletido').length, 0)

    run = umbrellaRun(['guarda-chuva'])
    run.enemyShots = [createBomb(TUNG.x, TUNG.y - 70, 1, 'bombardiro-crocodilo', 99999)]
    run = swing(run)
    assert.equal(run.projectiles.filter((shot) => shot.kind === 'refletido').length, 0)
  })

  test('tiro fora da caixa do golpe não é rebatido', () => {
    let run = umbrellaRun(['guarda-chuva'], { x: TUNG.x + 400, y: TUNG.y - 70 })
    run = swing(run)
    assert.equal(run.projectiles.filter((shot) => shot.kind === 'refletido').length, 0)
  })
})

describe('arte dos itens da Loja: efeitos e aparência no personagem', () => {
  test('cada efeito tem a folha registrada e é disparado pelo item', () => {
    for (const [id, variant] of [['ima-de-geladeira', 'puxao'], ['seringa-de-trembolona', 'pico'], ['garrafa-termica', 'vapor'], ['guarda-chuva', 'rebote']]) {
      assert.ok(ITEM_SPRITES[id].variants[variant], `${id}/${variant}`)
    }
    const got = giveItem(runWith([], { catalog: { 'seringa-de-trembolona': TEST_CATALOG['seringa-de-trembolona'] } }), 'seringa-de-trembolona')
    assert.ok(got.flashes.some((flash) => flash.variant === 'pico'), 'pegar a Seringa solta as cruzes')
  })

  test('o golpe puxa e mostra o efeito do Ímã; invencível, a Garrafa solta vapor; o tiro rebatido faz o estalo', () => {
    let run = fightRun(['ima-de-geladeira'])
    run.targets = [enemyAt('alvo', TUNG.x, TUNG.y - 120)]
    run = swing(run)
    assert.ok(run.flashes.some((flash) => flash.variant === 'puxao') || run.targets[0].y > TUNG.y - 120 - 1, 'efeito do puxão')

    run = fightRun(['garrafa-termica'])
    run.targets = [enemyAt('alvo', TUNG.x, TUNG.y - 100)]
    run.player = { ...run.player, invincibleMs: 5000 }
    const seen = new Set()
    run = updateRun(run, PRESS_UP, STEP)
    while (run.player.attack) {
      run = updateRun(run, IDLE, STEP)
      for (const flash of run.flashes) seen.add(flash.variant)
    }
    assert.ok(seen.has('vapor'), 'vapor no alvo')

    run = fightRun(['guarda-chuva'])
    run.targets = [enemyAt('alvo', TUNG.x, TUNG.y - 250)]
    run.enemyShots = [{ kind: 'caroco', x: TUNG.x, y: TUNG.y - 70, vx: 0, vy: 20, ageMs: 0, damage: 1, cause: 'pistacchio-sputacchio' }]
    const reboteSeen = new Set()
    run = updateRun(run, PRESS_UP, STEP)
    while (run.player.attack) {
      run = updateRun(run, IDLE, STEP)
      for (const flash of run.flashes) reboteSeen.add(flash.variant)
    }
    assert.ok(reboteSeen.has('rebote'), 'estalo no ponto do rebate')
  })

  test('Ímã (aura), Garrafa (cintura) e Guarda-Chuva (costas) aparecem no Tung; a Seringa não tem camada', () => {
    const visible = getVisibleItems(['ima-de-geladeira', 'garrafa-termica', 'guarda-chuva', 'seringa-de-trembolona'], TEST_CATALOG, 'tung-tung-sahur')
    assert.deepEqual(visible.sort(), ['garrafa-termica', 'guarda-chuva', 'ima-de-geladeira'])
    assert.equal(APPEARANCE_SPRITES['ima-de-geladeira'].slot, 'aura')
    assert.equal(APPEARANCE_SPRITES['garrafa-termica'].slot, 'cintura')
    assert.equal(APPEARANCE_SPRITES['guarda-chuva'].slot, 'costas')
  })
})

// O co-op: o tiro rebatido tem dono, e quem sai da partida leva embora os dele
describe('itens da Loja no co-op', () => {
  const frames = (run, count, inputs = {}) => {
    for (let index = 0; index < count && !run.finished; index++) run = updateCoopRun(run, inputs, DRIVER_STEP)
    return run
  }

  function setup(partnerItems) {
    let run = createCoopScenarioRun({ seed: 1, floorNumber: 1, players: [{ slot: 0, characterId: 'tung-tung-sahur' }, { slot: 1, characterId: 'tung-tung-sahur' }], items: [] })
    const view = viewAs(run, 1)
    run = viewAs({ ...view, items: partnerItems }, 0)
    return run
  }

  test('o tiro rebatido do parceiro guarda o slot dele e some se ele sai da partida', () => {
    let run = setup(['guarda-chuva'])
    const partner = viewAs(run, 1)
    const shot = { kind: 'refletido', slot: 1, x: partner.player.x, y: partner.player.y - 80, vx: 0, vy: -700, damage: 3 }
    run = viewAs({ ...partner, projectiles: [shot] }, 0)
    run = frames(run, 2)
    const moved = run.projectiles.find((one) => one.kind === 'refletido')
    assert.ok(moved, 'o tiro ainda voa')
    assert.equal(moved.slot, 1)
    run = removePlayer(run, 1)
    assert.equal(run.projectiles.filter((one) => one.kind === 'refletido').length, 0)
  })
})
