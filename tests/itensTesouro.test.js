import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { ITEM_SPRITES } from '../src/data/itemSprites.js'
import { PLAYER_SPRITE_SCALE } from '../src/pages/SalaInicial/scene/drawSprite.js'
import { createItemEffects, startSwing, updateProjectiles } from '../src/utils/itemEffects.js'
import { ATTACK_DURATION_MS, createPlayer, FLY_HOVER, getAttackArc } from '../src/utils/player.js'
import { PLAYER_FEET_BOX, ROOM_FLOOR, ROOM_PLAYER_SPEED } from '../src/utils/roomMovement.js'
import { STICKY_SPEED } from '../src/utils/roomObstacles.js'
import { createRun, getRunStats, giveNextItem, toggleTrainingTarget, updateRun } from '../src/utils/run.js'
import { createTrainingTarget } from '../src/utils/targets.js'
import { TEST_CATALOG } from './helpers/testCatalog.js'

// Os 7 itens novos da Sala do Tesouro (leva A): Bambolê, Estilingue, Tênis de Mola, Marmita, Macarrão de Piscina,
// Dicionário e Lupa. Mesmo padrão dos testes de itemEffects.test.js.

const STEP = 1 / 20
const STEP_MS = 50
const IDLE = { movement: { x: 0, y: 0 }, attackDirection: null }
const RIGHT = { movement: { x: 1, y: 0 }, attackDirection: null }

function steps(run, count, input = IDLE) {
  for (let i = 0; i < count; i++) run = updateRun(run, input, STEP)
  return run
}

// Run na sala inicial (vazia) com os itens pedidos
function runWith(items, fields = {}) {
  return createRun({ seed: 1, characterId: 'x', catalog: TEST_CATALOG, items, ...fields })
}

// Run com o alvo de treino e o Tung logo abaixo dele (o golpe para cima acerta)
function runWithTarget(items, fields = {}) {
  const run = toggleTrainingTarget(runWith(items, fields))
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

// Começa um golpe e anda até o quadro em que a caixa dele acerta (swing.hitAny, ou o aro/a pedra já saíram)
function swingUntilHit(run, direction = 'up') {
  run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: direction }, STEP)
  while (run.player.attack && !run.swing.hitAny && !run.swing.spinShown && !run.swing.stoneFired) run = updateRun(run, IDLE, STEP)
  return run
}

// Um alvo de treino a mais, com outro id, em (x, y)
function extraTarget(id, x, y) {
  return { ...createTrainingTarget({ x, y }), id }
}

function closeTo(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ''} ${actual} != ${expected}`)
}

describe('Bambolê', () => {
  test('o golpe fica 15% mais lento (attackSpeed 0,85)', () => {
    closeTo(getRunStats(runWith(['bambole'])).attackSpeed, 0.85)
  })

  test('o giro acerta quem está atrás e dos lados, até 110 u, com 70% do dano', () => {
    let run = runWithTarget(['bambole'])
    const front = run.targets[0]
    const behind = extraTarget('atras', front.x, run.player.y + 70) // 70 u abaixo dos pés do Tung
    const side = extraTarget('lado', front.x + 100, run.player.y)
    run.targets = [front, behind, side]
    run = swing(run)
    for (const target of run.targets) closeTo(target.health, 30 - 3 * 0.7, target.id)
  })

  test('quem está além do alcance (110 u) não leva dano', () => {
    let run = runWithTarget(['bambole'])
    const far = extraTarget('longe', run.targets[0].x, run.player.y + 260) // o corpo (120 u de altura) também fica a mais de 110 u
    run.targets = [run.targets[0], far]
    run = swing(run)
    assert.equal(run.targets[1].health, 30)
  })

  test('vale a BORDA do corpo: um chefe largo, com o centro a mais de 110 u mas a borda dentro do aro, é acertado', () => {
    let run = runWithTarget(['bambole'])
    const wide = { ...extraTarget('largo', run.player.x + 170, run.player.y), width: 160 } // borda a 90 u dos pés
    const tooFar = { ...extraTarget('longe', run.player.x - 200, run.player.y), width: 160 } // borda a 120 u
    run.targets = [wide, tooFar]
    run = swing(run)
    closeTo(run.targets[0].health, 30 - 3 * 0.7, 'o largo')
    assert.equal(run.targets[1].health, 30, 'a borda a 120 u fica fora do aro')
  })

  test('quem aparece dentro do aro leva o dano, mesmo com os pés fora dele: o corpo sobe do chão, como no golpe normal', () => {
    let run = runWithTarget(['bambole'])
    // pés a 160 u abaixo dos pés do Tung (fora de 110 u), mas o corpo de 120 u de altura chega a 94 u do centro do aro
    run.targets = [extraTarget('corpo-dentro', run.player.x, run.player.y + 160)]
    run = swing(run)
    closeTo(run.targets[0].health, 30 - 3 * 0.7)
  })

  test('com a área do golpe maior (Concha Longa, ×1,3) o alcance e o aro crescem juntos', () => {
    const edge = 110 * 1.2 // dentro com a Concha (143 u), fora sem ela (110 u)
    let withLadle = runWithTarget(['bambole', 'concha-longa'])
    withLadle.targets = [extraTarget('lado', withLadle.player.x + edge + 28, withLadle.player.y)] // a borda do corpo (largura 56) a 132 u
    withLadle = swing(withLadle)
    closeTo(withLadle.targets[0].health, 30 - 3 * 0.7, 'com a Concha')
    let without = runWithTarget(['bambole'])
    without.targets = [extraTarget('lado', without.player.x + edge + 28, without.player.y)]
    without = swing(without)
    assert.equal(without.targets[0].health, 30, 'sem a Concha')
    const ring = swingUntilHit(runWithTarget(['bambole', 'concha-longa'])).flashes.find((flash) => flash.variant === 'giro')
    const plain = swingUntilHit(runWithTarget(['bambole'])).flashes.find((flash) => flash.variant === 'giro')
    closeTo(ring.scale / plain.scale, 1.3, 'o aro cresce na mesma proporção')
  })

  test('o aro desenhado cabe no alcance: a borda de fora (35 px da folha) não passa de spinRange', () => {
    const run = swingUntilHit(runWithTarget(['bambole']))
    const ring = run.flashes.find((flash) => flash.variant === 'giro')
    const outerRadius = 35 * ITEM_SPRITES.bambole.variants.giro.scale * PLAYER_SPRITE_SCALE * ring.scale
    const range = run.catalog.bambole.effect.spinRange
    assert.ok(outerRadius <= range && outerRadius > range * 0.95, `aro ${outerRadius.toFixed(1)} u, alcance ${range} u`)
  })

  test('o aro anda com o Tung enquanto o golpe dura', () => {
    let run = swingUntilHit(runWithTarget(['bambole']))
    const startX = run.player.x
    for (let i = 0; i < 3; i++) run = updateRun(run, { movement: { x: 1, y: 0 }, attackDirection: 'up' }, STEP)
    const ring = run.flashes.find((flash) => flash.variant === 'giro')
    assert.ok(run.player.x > startX + 10, 'o Tung andou')
    assert.deepEqual([ring.x, ring.y], [run.player.x, run.player.y - 54], 'o aro está em volta do corpo dele')
  })

  test('o Tung fica no MEIO do aro: o centro do aro (e do dano) está no meio do corpo dele, 54 u acima dos pés', () => {
    const run = swingUntilHit(runWithTarget(['bambole']))
    const ring = run.flashes.find((flash) => flash.variant === 'giro')
    assert.deepEqual([ring.x, ring.y], [run.player.x, run.player.y - 54])
    const god = swingUntilHit(runWithTarget(['bambole'], { characterId: 'tung-tung-god' }))
    const godRing = god.flashes.find((flash) => flash.variant === 'giro')
    assert.equal(godRing.y, god.player.y - 54 - FLY_HOVER, 'quem voa (o God) está mais alto, e o aro vai com ele')
  })

  test('o dano vale em volta do centro do aro: a 110 u do meio do corpo, e não dos pés', () => {
    let run = runWithTarget(['bambole'])
    // pés 150 u acima dos pés do Tung: o corpo (120 u de altura) vai de y - 270 a y - 150, e a borda de baixo fica a 96 u do centro (y - 54)
    const above = extraTarget('em-cima', run.player.x, run.player.y - 150)
    const farAbove = extraTarget('longe-em-cima', run.player.x + 300, run.player.y - 190)
    run.targets = [above, farAbove]
    run = swing(run)
    closeTo(run.targets[0].health, 30 - 3 * 0.7, 'o de cima, a 96 u do centro')
    assert.equal(run.targets[1].health, 30)
  })

  test('um alvo atrás de obstáculo não é acertado (como no golpe normal)', () => {
    let run = runWithTarget(['bambole'])
    const behind = extraTarget('atras', run.player.x, run.player.y + 90)
    const wall = { id: 'parede', col: 0, row: 0, kind: 'barril', mechanic: 'bloco', blocking: true, box: { x: run.player.x - 40, y: run.player.y + 40, width: 80, height: 20 } }
    run.targets = [behind]
    run.obstacles = [wall]
    run = swing(run)
    assert.equal(run.targets[0].health, 30)
  })

  test('o aro colorido aparece uma vez por golpe, e o arco branco do golpe original continua (mostra para onde ele ataca)', () => {
    let run = runWithTarget(['bambole'])
    run = swingUntilHit(run)
    assert.equal(run.flashes.filter((flash) => flash.variant === 'giro').length, 1)
    const arc = getAttackArc({ ...run.player, attack: { ...run.player.attack, elapsed: 250 } })
    assert.equal(arc.direction, 'up')
    const normal = swingUntilHit(runWithTarget([]))
    assert.deepEqual(getAttackArc({ ...normal.player, attack: { ...normal.player.attack, elapsed: 250 } }), arc, 'o mesmo arco de sempre')
  })

  test('com o Dicionário, o giro empurra para longe do Tung (e não para a direção do golpe)', () => {
    let run = runWithTarget(['bambole', 'dicionario'])
    const behind = extraTarget('atras', run.targets[0].x, run.player.y + 60)
    run.targets = [behind]
    const startY = behind.y
    run = swingUntilHit(run)
    run = steps(run, 4)
    assert.ok(run.targets[0].y > startY + 20, `o alvo de trás foi empurrado para baixo (${startY} -> ${run.targets[0].y})`)
  })

  test('o God e o Sabor continuam com os efeitos deles no giro (luz atordoa, respingo deixa lento)', () => {
    const god = swing(runWithTarget(['bambole'], { characterId: 'tung-tung-god' }))
    assert.ok(god.targets[0].stunMs > 0 || god.targets[0].stunImmuneMs > 0, 'a luz do cetro atordoa')
    const sabor = swing(runWithTarget(['bambole'], { characterId: 'tung-tung-sabor' }))
    assert.ok(sabor.targets[0].slowMs > 0, 'o respingo deixa lento')
  })
})

describe('Estilingue', () => {
  test('só o 3º golpe solta uma pedra (e o 6º, o 9º...)', () => {
    let run = runWith(['estilingue'])
    const stones = []
    for (let n = 1; n <= 6; n++) {
      run = steps(run, 12) // espera passar o cooldown
      run = swing(run) // o golpe inteiro; run.swing guarda o que valeu nele
      stones.push(run.swing.stoneFired)
    }
    assert.deepEqual(stones, [false, false, true, false, false, true])
  })

  test('a pedra sai do golpe, voa na direção dele e dá stoneDamage no alvo (sem o golpe acertar)', () => {
    let run = runWith(['estilingue'])
    run.effects = { ...run.effects, swingCount: 2 } // o próximo golpe é o 3º
    const far = extraTarget('longe', run.player.x, run.player.y - 200) // dentro do piso e fora do alcance do golpe
    run.targets = [far]
    run = swingUntilHit(run)
    assert.equal(run.projectiles.length, 1, 'a pedra saiu')
    for (let i = 0; i < 40 && run.targets[0].health === 30; i++) run = updateRun(run, IDLE, STEP) // até a pedra chegar
    assert.deepEqual(run.projectiles, [], 'acertou e sumiu')
    assert.equal(run.targets[0].health, 28)
    assert.ok(run.flashes.some((flash) => flash.variant === 'pedrada'), 'o impacto aparece enquanto dura (280 ms)')
  })

  test('a pedra quica 2 vezes nas paredes e some na 3ª batida', () => {
    let run = { ...runWith(['estilingue']), projectiles: [{ kind: 'pedra', x: 800, y: 600, vx: 0, vy: -700, damage: 2, bounces: 2 }] }
    let flips = 0
    let direction = -1
    for (let i = 0; i < 400 && run.projectiles.length > 0; i++) {
      run = updateProjectiles(run, STEP)
      const vy = run.projectiles[0]?.vy
      if (vy && Math.sign(vy) !== direction) {
        flips += 1
        direction = Math.sign(vy)
      }
    }
    assert.deepEqual(run.projectiles, [])
    assert.equal(flips, 2, 'quicou duas vezes antes de sumir')
  })

  test('a pedra nunca passa do piso da sala enquanto voa', () => {
    let run = { ...runWith(['estilingue']), projectiles: [{ kind: 'pedra', x: 400, y: 500, vx: 500, vy: -300, damage: 2, bounces: 2 }] }
    for (let i = 0; i < 80 && run.projectiles.length > 0; i++) {
      run = updateProjectiles(run, STEP)
      for (const stone of run.projectiles) {
        assert.ok(stone.x >= ROOM_FLOOR.left && stone.x <= ROOM_FLOOR.right && stone.y >= ROOM_FLOOR.top && stone.y <= ROOM_FLOOR.bottom)
      }
    }
  })

  test('a pedra quica no obstáculo como na parede (gasta uma quicada) e some quando não sobra nenhuma', () => {
    const block = [{ x: 780, y: 540, width: 40, height: 40 }]
    const stone = (bounces) => ({ kind: 'pedra', x: 800, y: 600, vx: 0, vy: -700, damage: 2, bounces })
    let run = updateProjectiles({ ...runWith(['estilingue']), projectiles: [stone(2)] }, STEP, block)
    assert.equal(run.projectiles.length, 1, 'quicou e continua voando')
    assert.deepEqual([run.projectiles[0].vy, run.projectiles[0].bounces], [700, 1], 'voltou para baixo, com uma quicada a menos')
    assert.equal(run.projectiles[0].y, 600, 'não ficou dentro do obstáculo')
    run = updateProjectiles({ ...runWith(['estilingue']), projectiles: [stone(0)] }, STEP, block)
    assert.deepEqual(run.projectiles, [], 'sem quicada, a pedra some no obstáculo')
  })

  test('no obstáculo a pedra só inverte o eixo em que bateu (de lado, inverte o x e mantém o y)', () => {
    const wall = [{ x: 900, y: 500, width: 40, height: 200 }] // uma parede em pé à direita da pedra
    const run = updateProjectiles({ ...runWith(['estilingue']), projectiles: [{ kind: 'pedra', x: 860, y: 600, vx: 700, vy: -100, damage: 2, bounces: 2 }] }, STEP, wall)
    assert.deepEqual([run.projectiles[0].vx, run.projectiles[0].vy], [-700, -100])
    assert.equal(run.projectiles[0].x, 860)
  })

  test('a pedra acerta só o primeiro alvo do caminho', () => {
    let run = { ...runWith(['estilingue']), projectiles: [{ kind: 'pedra', x: 800, y: 600, vx: 0, vy: -700, damage: 2, bounces: 2 }] }
    run.targets = [extraTarget('primeiro', 800, 560), extraTarget('segundo', 800, 520)]
    run = updateProjectiles(run, STEP)
    assert.deepEqual(run.projectiles, [])
    assert.deepEqual(run.targets.map((target) => target.health), [28, 30])
  })

  test('as pedras não vão para a sala seguinte (a lista zera ao entrar)', () => {
    const run = runWith(['estilingue'])
    assert.deepEqual(run.projectiles, [])
  })
})

describe('Tênis de Mola', () => {
  const STICKY = { id: 'grude', col: 0, row: 0, kind: 'grudento', mechanic: 'grudento', blocking: false, box: { x: 500, y: 400, width: 600, height: 300 } }

  test('anda 20% mais rápido (396 u/s)', () => {
    closeTo(getRunStats(runWith(['tenis-de-mola'])).moveSpeed, 1.2)
  })

  test('o piso grudento não o afeta: anda a velocidade cheia, e sem o tênis anda devagar', () => {
    const walk = (items) => {
      const run = runWith(items)
      run.obstacles = [STICKY]
      run.player = createPlayer({ x: 700, y: 540 })
      return updateRun(run, RIGHT, STEP).player.x - 700
    }
    closeTo(walk(['tenis-de-mola']), ROOM_PLAYER_SPEED * 1.2 * STEP)
    closeTo(walk([]), ROOM_PLAYER_SPEED * STICKY_SPEED * STEP)
  })

  test('a chapa quente continua machucando', () => {
    const run = runWith(['tenis-de-mola'])
    run.obstacles = [{ id: 'chapa', col: 0, row: 0, kind: 'chapa', mechanic: 'quente', blocking: true, box: { x: 900, y: 500, width: 84, height: 60 } }]
    run.player = createPlayer({ x: 900 - PLAYER_FEET_BOX.width / 2, y: 540 })
    const next = updateRun(run, IDLE, STEP)
    assert.ok(next.health < run.health)
  })

  test('um "boing" aparece ao pisar num piso ruim, no máximo um a cada 400 ms', () => {
    let run = runWith(['tenis-de-mola'])
    run.obstacles = [STICKY]
    run.player = createPlayer({ x: 700, y: 540 })
    run = updateRun(run, RIGHT, STEP)
    assert.equal(run.flashes.filter((flash) => flash.variant === 'mola').length, 1)
    run = updateRun(run, RIGHT, STEP)
    assert.equal(run.flashes.filter((flash) => flash.variant === 'mola').length, 1, 'ainda dentro dos 400 ms')
    run = steps(run, 400 / STEP_MS, RIGHT)
    assert.ok(run.flashes.filter((flash) => flash.variant === 'mola').length >= 1)
  })

  test('sem o piso ruim, não tem boing', () => {
    const run = updateRun(runWith(['tenis-de-mola']), RIGHT, STEP)
    assert.equal(run.flashes.filter((flash) => flash.variant === 'mola').length, 0)
  })
})

describe('Marmita', () => {
  const ONLY_MARMITA = { marmita: TEST_CATALOG.marmita }

  test('dá +1 coração de vida máxima (6 → 8)', () => {
    assert.equal(getRunStats(runWith(['marmita'])).maxHealth, 8)
  })

  test('ao pegar, enche toda a vida e mostra os corações subindo', () => {
    const run = giveNextItem(runWith([], { catalog: ONLY_MARMITA, health: 2 }))
    assert.deepEqual(run.items, ['marmita'])
    assert.equal(run.health, 8)
    assert.ok(run.flashes.some((flash) => flash.variant === 'cura'))
  })

  test('o teto de 5 corações corta o aumento, e a cura vale: Sabor 4 corações + Marmita = 5 cheios', () => {
    const run = giveNextItem(runWith([], { catalog: ONLY_MARMITA, characterId: 'tung-tung-sabor', health: 1 }))
    assert.equal(getRunStats(run).maxHealth, 10)
    assert.equal(run.health, 10)
    const full = runWith(['marmita', 'mucarela', 'dente-de-tubarao'], { characterId: 'tung-tung-sabor' })
    assert.ok(getRunStats(full).maxHealth <= 10)
  })

  test('com a Muçarela os dois somam: Sahur 3 + 1 + 1 = 5 corações', () => {
    assert.equal(getRunStats(runWith(['marmita', 'mucarela'])).maxHealth, 10)
  })
})

describe('Macarrão de Piscina', () => {
  test('o golpe fica 80% mais rápido e o dano cai pela metade', () => {
    const stats = getRunStats(runWith(['macarrao-de-piscina']))
    closeTo(stats.attackSpeed, 1.8)
    closeTo(stats.damage, 1.5)
    assert.ok(ATTACK_DURATION_MS / stats.attackSpeed < 360, 'o golpe dura bem menos que os 630 ms normais')
  })

  test('o dano nunca fica abaixo do mínimo (1), nem com o God (2,5)', () => {
    closeTo(getRunStats(runWith(['macarrao-de-piscina'], { characterId: 'tung-tung-god' })).damage, 1.25)
    const weak = { ...TEST_CATALOG['macarrao-de-piscina'], effect: { ...TEST_CATALOG['macarrao-de-piscina'].effect, damageMultiplier: 0.1 } }
    const run = runWith(['macarrao-de-piscina'], { catalog: { ...TEST_CATALOG, 'macarrao-de-piscina': weak } })
    assert.equal(getRunStats(run).damage, 1)
  })

  test('o golpe acerta o alvo com o dano pela metade e mostra a espuma', () => {
    const run = swing(runWithTarget(['macarrao-de-piscina']))
    closeTo(run.targets[0].health, 28.5)
    assert.ok(run.flashes.some((flash) => flash.variant === 'espuma'))
  })

  test('com o Bambolê e o Dicionário (golpes lentos) o golpe nunca fica mais lento que o mínimo (0,5)', () => {
    const stats = getRunStats(runWith(['bambole', 'dicionario']))
    closeTo(stats.attackSpeed, 1 - 0.15 - 0.2)
    assert.ok(stats.attackSpeed >= 0.5)
  })
})

describe('Dicionário', () => {
  test('+1,5 de dano e o golpe 20% mais lento', () => {
    const stats = getRunStats(runWith(['dicionario']))
    closeTo(stats.damage, 4.5)
    closeTo(stats.attackSpeed, 0.8)
  })

  test('o golpe que acerta empurra o alvo 30 u e mostra as folhas', () => {
    let run = runWithTarget(['dicionario'])
    const startY = run.targets[0].y
    run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
    while (!run.swing.hitAny) run = updateRun(run, IDLE, STEP)
    closeTo(run.targets[0].health, 30 - 4.5)
    run = steps(run, 4)
    const pushed = startY - run.targets[0].y
    assert.ok(pushed > 25 && pushed < 36, `empurrou ${pushed} u`)
    assert.ok(run.flashes.some((flash) => flash.variant === 'folhas'))
  })

  test('com o Rolo de Bronze vale só o empurrão do Rolo (60 u), sem somar', () => {
    let run = runWithTarget(['dicionario', 'rolo-de-bronze'])
    const startY = run.targets[0].y
    run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
    while (!run.swing.hitAny) run = updateRun(run, IDLE, STEP)
    run = steps(run, 6)
    const pushed = startY - run.targets[0].y
    assert.ok(pushed > 50 && pushed < 70, `empurrou ${pushed} u`)
  })
})

describe('Lupa', () => {
  function withChance(critChance) {
    return { ...TEST_CATALOG, lupa: { ...TEST_CATALOG.lupa, effect: { ...TEST_CATALOG.lupa.effect, critChance } } }
  }

  test('com chance 1 todo golpe é crítico (dano ×2,5) e mostra a estrela; com chance 0 nenhum', () => {
    let crit = updateRun(runWithTarget(['lupa'], { catalog: withChance(1) }), { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
    while (!crit.swing.hitAny) crit = updateRun(crit, IDLE, STEP)
    closeTo(crit.targets[0].health, 30 - 3 * 2.5)
    assert.ok(crit.flashes.some((flash) => flash.variant === 'critico'), 'a estrela aparece enquanto dura (300 ms)')
    const none = swing(runWithTarget(['lupa'], { catalog: withChance(0) }))
    assert.equal(none.targets[0].health, 27)
    assert.ok(!none.flashes.some((flash) => flash.variant === 'critico'))
  })

  test('cerca de 15% dos golpes são críticos', () => {
    let run = runWith(['lupa'])
    const stats = getRunStats(run)
    let crits = 0
    const total = 1000
    for (let i = 0; i < total; i++) {
      run = startSwing(run, true, stats)
      if (run.swing.crit) crits += 1
    }
    const share = crits / total
    assert.ok(share > 0.11 && share < 0.19, `${crits} de ${total} (${(share * 100).toFixed(1)}%)`)
  })

  test('o sorteio é da seed e do número do golpe: a mesma run dá os mesmos críticos', () => {
    const sequence = () => {
      let run = runWith(['lupa'])
      const result = []
      for (let i = 0; i < 40; i++) {
        run = startSwing(run, true, getRunStats(run))
        result.push(run.swing.crit)
      }
      return result
    }
    assert.deepEqual(sequence(), sequence())
  })

  test('sem a Lupa nunca há crítico', () => {
    const run = startSwing(runWith([]), true, getRunStats(runWith([])))
    assert.equal(run.swing.crit, false)
  })

  test('o crítico vale também no giro do Bambolê (todos do giro, com 70% do dano)', () => {
    const run = swing(runWithTarget(['lupa', 'bambole'], { catalog: withChance(1) }))
    closeTo(run.targets[0].health, 30 - 3 * 0.7 * 2.5)
  })
})

describe('estado novo dos efeitos', () => {
  test('o golpe novo começa sem giro, crítico nem pedra, e o tempo do boing em 0', () => {
    const effects = createItemEffects()
    assert.equal(effects.springMs, 0)
    const run = runWith([])
    assert.deepEqual([run.swing.spin, run.swing.crit, run.swing.stoneReady], [false, false, false])
  })
})
