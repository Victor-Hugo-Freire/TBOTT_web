import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { createEnemy } from '../src/utils/enemies.js'
import { generateFloor } from '../src/utils/floorGenerator.js'
import { createSwing, startSwing } from '../src/utils/itemEffects.js'
import { createPlayer, getAttackArc, getRearAttackArc, hurtPlayer } from '../src/utils/player.js'
import { createRun, getRunStats, toggleTrainingTarget, updateRun } from '../src/utils/run.js'
import { createTrainingTarget } from '../src/utils/targets.js'
import { TEST_CATALOG, TEST_ENEMIES } from './helpers/testCatalog.js'

// Os 6 itens novos da Sala do Chefe (leva B): Retrovisor, Bumerangue de Banana, Colher de Pau, Sapatilha de Ponta, Coco do
// Patapim e Capuz do Assassino. Mesmo padrão dos testes de itensTesouro.test.js.

const STEP = 1 / 20
const IDLE = { movement: { x: 0, y: 0 }, attackDirection: null }

function steps(run, count, input = IDLE) {
  for (let i = 0; i < count; i++) run = updateRun(run, input, STEP)
  return run
}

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

// Começa um golpe e anda até o quadro em que ele acerta (swing.hitAny)
function swingUntilHit(run, direction = 'up') {
  run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: direction }, STEP)
  while (run.player.attack && !run.swing.hitAny) run = updateRun(run, IDLE, STEP)
  return run
}

// Um alvo de treino a mais, com outro id, em (x, y) (os pés)
function extraTarget(id, x, y) {
  return { ...createTrainingTarget({ x, y }), id }
}

function closeTo(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${message ?? ''} ${actual} != ${expected}`)
}

describe('Retrovisor', () => {
  test('anda 10% mais rápido', () => {
    closeTo(getRunStats(runWith(['retrovisor'])).moveSpeed, 1.1)
  })

  test('o golpe também acerta quem está atrás, com 60% do dano; quem está na frente leva o dano todo', () => {
    let run = runWithTarget(['retrovisor'])
    run.targets = [run.targets[0], extraTarget('atras', run.player.x, run.player.y + 100)]
    run = swing(run) // golpe para cima: o de trás é o de baixo
    closeTo(run.targets[0].health, 30 - 3, 'a frente')
    closeTo(run.targets[1].health, 30 - 3 * 0.6, 'atrás')
  })

  test('sem o item, o golpe não acerta atrás', () => {
    let run = runWithTarget([])
    run.targets = [run.targets[0], extraTarget('atras', run.player.x, run.player.y + 100)]
    run = swing(run)
    assert.equal(run.targets[1].health, 30)
  })

  test('quem os dois lados do golpe alcançam leva só o golpe da frente (e não os dois)', () => {
    let run = runWithTarget(['retrovisor'])
    run.targets = [extraTarget('no-meio', run.player.x, run.player.y - 10)]
    run = swing(run)
    closeTo(run.targets[0].health, 30 - 3)
  })

  test('o arco branco do golpe também aparece atrás, mais fraco', () => {
    let run = runWithTarget(['retrovisor'])
    run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
    assert.equal(run.player.attack.rear, true)
    const attack = { ...run.player.attack, elapsed: 250 }
    const front = getAttackArc({ ...run.player, attack })
    const rear = getRearAttackArc({ ...run.player, attack })
    assert.equal(front.direction, 'up')
    assert.equal(rear.direction, 'down')
    closeTo(rear.opacity, front.opacity * 0.6)
    const plain = swing(runWithTarget([]), 'up')
    assert.equal(getRearAttackArc({ ...plain.player, attack: { direction: 'up', elapsed: 250, area: 1 } }), null)
  })

  test('o golpe de trás também quebra os obstáculos atrás do Tung (sem o item, não)', () => {
    for (const [items, removed] of [[['retrovisor'], true], [[], false]]) {
      let run = runWithTarget(items)
      const barrel = { id: 'barril', col: 0, row: 0, kind: 'barril', mechanic: 'quebravel', blocking: true, box: { x: run.player.x - 30, y: run.player.y + 30, width: 60, height: 40 } }
      run.obstacles = [barrel]
      run = swing(run) // golpe para cima: o barril está atrás
      assert.equal(run.obstacles[0].removed === true, removed, items.join() || 'sem o item')
    }
  })

  test('o God e o Sabor continuam com os efeitos deles nos acertos de trás', () => {
    for (const [characterId, check] of [
      ['tung-tung-god', (target) => target.stunMs > 0 || target.stunImmuneMs > 0],
      ['tung-tung-sabor', (target) => target.slowMs > 0],
    ]) {
      let run = runWithTarget(['retrovisor'], { characterId })
      run.targets = [extraTarget('atras', run.player.x, run.player.y + 100)] // só o golpe de trás acerta
      run = swing(run)
      assert.ok(check(run.targets[0]), characterId)
    }
  })
})

// Inimigos de verdade (do catálogo de teste) numa sala comum sem obstáculos, parados onde o teste quer
describe('Retrovisor com o Sabor e o God, em inimigos de verdade', () => {
  const TUNG = { x: 700, y: 560 }

  function roomRun(characterId, items, enemies) {
    const room = generateFloor(1, 1).rooms.find((one) => one.type === 'comum')
    const run = createRun({ seed: 1, roomId: room.id, characterId, catalog: TEST_CATALOG, items })
    run.obstacles = []
    run.player = createPlayer(TUNG)
    return { ...run, targets: enemies }
  }

  const enemyAt = (name, x, y) => ({ ...createEnemy(TEST_ENEMIES['moka-scudiera'], 0, 0), id: name, x, y, waitMs: 1e9 })

  test('Sabor: o inimigo de trás e os vizinhos dele ficam lentos e tingidos, com a mancha e o respingo desenhados nele', () => {
    let run = roomRun('tung-tung-sabor', ['retrovisor'], [enemyAt('atras', TUNG.x, TUNG.y + 100), enemyAt('vizinho', TUNG.x + 90, TUNG.y + 100), enemyAt('longe', TUNG.x, TUNG.y + 400)])
    run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
    const drawn = new Set()
    while (run.player.attack) {
      run = updateRun(run, IDLE, STEP)
      for (const flash of run.flashes) if (flash.drawn) drawn.add(flash.drawn)
    }
    const byName = (name) => run.targets.find((target) => target.id === name)
    assert.ok(byName('atras').health < byName('atras').maxHealth, 'o de trás levou o golpe')
    assert.ok(byName('atras').slowMs > 0 && byName('atras').whiskyMs > 0, 'lento e tingido')
    assert.ok(byName('vizinho').slowMs > 0, 'o vizinho também (a até 110 u)')
    assert.equal(byName('longe').slowMs, 0, 'quem está longe não')
    assert.ok(drawn.has('respingo') && drawn.has('mancha'), 'o respingo e a mancha de whisky aparecem')
  })

  test('God: a luz do cetro sai do inimigo de trás e atordoa quem está perto dele', () => {
    let run = roomRun('tung-tung-god', ['retrovisor'], [enemyAt('atras', TUNG.x, TUNG.y + 100), enemyAt('vizinho', TUNG.x + 90, TUNG.y + 100)])
    run = swing(run, 'up')
    const byName = (name) => run.targets.find((target) => target.id === name)
    assert.ok(byName('atras').stunMs > 0 || byName('atras').stunImmuneMs > 0, 'o de trás')
    assert.ok(byName('vizinho').stunMs > 0 || byName('vizinho').stunImmuneMs > 0, 'o vizinho')
  })
})

describe('Bumerangue de Banana', () => {
  function throwRun(items = ['bumerangue-de-banana'], fields = {}) {
    const run = runWith(items, fields)
    run.targets = [extraTarget('longe', run.player.x + 250, run.player.y)]
    return run
  }

  const PRESS_RIGHT = { movement: { x: 0, y: 0 }, attackDirection: 'right' }

  test('o golpe vira um arremesso: sai uma banana e o golpe em si não acerta ninguém', () => {
    let run = throwRun()
    run.targets = [extraTarget('perto', run.player.x + 60, run.player.y)] // dentro da caixa do golpe normal
    run = steps(run, 9, PRESS_RIGHT) // até o primeiro quadro de acerto
    assert.equal(run.projectiles.filter((shot) => shot.kind === 'banana').length, 1)
    assert.equal(run.swing.hitAny, false, 'o golpe não acertou')
  })

  test('acerta cada inimigo na ida e na volta (e some quando o Tung a pega)', () => {
    let run = throwRun()
    const health = []
    run = steps(run, 1, PRESS_RIGHT)
    for (let i = 0; i < 60; i++) {
      run = steps(run, 1)
      health.push(run.targets[0].health)
    }
    assert.ok(health.includes(27), 'levou o da ida')
    assert.equal(health.at(-1), 24, 'e o da volta (3 + 3)')
    assert.equal(run.projectiles.length, 0, 'a banana voltou')
  })

  test('não dá outro golpe até a banana voltar', () => {
    let run = throwRun()
    const counts = []
    for (let i = 0; i < 60; i++) {
      run = steps(run, 1, PRESS_RIGHT) // segura a seta o tempo todo
      counts.push(run.effects.swingCount)
    }
    // sem o bloqueio, o 2º golpe sairia assim que o 1º acabasse (por volta do quadro 13); com a banana voando, só depois da volta
    const second = counts.findIndex((count) => count >= 2)
    assert.ok(second > 20, `o 2º golpe só sai depois da volta da banana (saiu no quadro ${second})`)
    assert.ok(counts.at(-1) >= 2, 'depois da volta o golpe seguinte sai')
  })

  test('o Bambolê e o Bumerangue valem juntos, em qualquer ordem em que foram pegos', () => {
    const flags = (items) => {
      const { spin, boomerang } = startSwing(runWith(items), true, getRunStats(runWith(items))).swing
      return [spin, boomerang]
    }
    assert.deepEqual(flags(['bambole', 'bumerangue-de-banana']), [true, true])
    assert.deepEqual(flags(['bumerangue-de-banana', 'bambole']), [true, true])
  })

  test('com o Bambolê: o giro bate em volta, a banana voa na direção do golpe, o giro não fica bloqueado e só há uma banana por vez', () => {
    let run = runWith(['bambole', 'bumerangue-de-banana'])
    run.targets = [extraTarget('perto', run.player.x - 60, run.player.y), extraTarget('longe', run.player.x + 250, run.player.y)] // um atrás (o giro), um na frente
    const counts = []
    let bananas = 0
    const directions = new Set()
    for (let i = 0; i < 30; i++) {
      run = steps(run, 1, PRESS_RIGHT)
      counts.push(run.effects.swingCount)
      const flying = run.projectiles.filter((shot) => shot.kind === 'banana')
      bananas = Math.max(bananas, flying.length)
      for (const shot of flying) directions.add(shot.direction)
    }
    assert.ok(run.targets[0].health < 30, 'o giro bateu em quem estava atrás')
    assert.ok(run.targets[1].health < 30, 'a banana acertou quem estava na frente')
    assert.deepEqual([...directions], ['right'], 'a banana vai para onde o Tung bate')
    assert.equal(bananas, 1, 'uma banana por vez')
    assert.ok(counts.at(-1) >= 2, 'o 2º golpe (giro) saiu com a banana ainda voando')
  })

  test('com o Retrovisor e a banana, o golpe de trás bate nos inimigos (dano ×0,6 e os efeitos do Sabor)', () => {
    let run = runWith(['retrovisor', 'bumerangue-de-banana'], { characterId: 'tung-tung-sabor' })
    run.targets = [extraTarget('atras', run.player.x, run.player.y + 100)]
    run = swing(run, 'up') // a banana vai para cima, o Retrovisor bate embaixo e a banana de trás também sai
    assert.ok(run.targets[0].slowMs > 0, 'o respingo do Sabor')
    run = steps(run, 60)
    // o golpe de trás (0,6) + a banana de trás na ida (0,6) e na volta (0,6)
    closeTo(run.targets[0].health, 30 - 3 * 0.6 * 3)
  })

  test('o God e o Sabor continuam com os efeitos deles nos acertos da banana', () => {
    for (const [characterId, check] of [
      ['tung-tung-god', (target) => target.stunMs > 0 || target.stunImmuneMs > 0],
      ['tung-tung-sabor', (target) => target.slowMs > 0],
    ]) {
      let run = throwRun(['bumerangue-de-banana'], { characterId })
      run = steps(run, 1, PRESS_RIGHT)
      for (let i = 0; i < 30 && run.targets[0].health === 30; i++) run = steps(run, 1)
      assert.ok(run.targets[0].health < 30, `${characterId}: a banana acertou`)
      assert.ok(check(run.targets[0]), characterId)
    }
  })
})

describe('Retrovisor com os tiros (Parmesão, Estilingue e Bumerangue)', () => {
  // anda o golpe até aparecer o que ele solta
  function untilShot(run, direction, hasShot) {
    run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: direction }, STEP)
    for (let i = 0; i < 30 && run.player.attack && !hasShot(run); i++) run = updateRun(run, IDLE, STEP)
    return run
  }

  test('Parmesão: o leque de lascas sai para a frente e outro para trás (as de trás com 60% do dano)', () => {
    const count = TEST_CATALOG['parmesao-curado'].effect.shards
    const withMirror = untilShot(runWith(['parmesao-curado', 'retrovisor']), 'up', (run) => run.shards.length > 0)
    assert.equal(withMirror.shards.filter((shard) => shard.vy < 0).length, count, 'para cima')
    assert.equal(withMirror.shards.filter((shard) => shard.vy > 0).length, count, 'para baixo')
    assert.deepEqual([...new Set(withMirror.shards.map((shard) => shard.damageMultiplier))].sort(), [0.6, 1])
    const plain = untilShot(runWith(['parmesao-curado']), 'up', (run) => run.shards.length > 0)
    assert.equal(plain.shards.length, count, 'sem o Retrovisor, só para a frente')
  })

  test('Parmesão: a lasca de trás acerta quem está longe atrás, com 60% do dano', () => {
    let run = runWith(['parmesao-curado', 'retrovisor'])
    run.targets = [extraTarget('longe-atras', run.player.x, run.player.y + 350)] // fora do alcance dos dois golpes
    run = swing(run, 'up')
    run = steps(run, 20)
    const taken = 30 - run.targets[0].health
    const shardDamage = TEST_CATALOG['parmesao-curado'].effect.shardDamage * 0.6
    assert.ok(taken > 0, 'a lasca de trás acertou')
    closeTo(taken / shardDamage, Math.round(taken / shardDamage), 'em múltiplos do dano da lasca de trás')
  })

  test('Estilingue: no 3º golpe sai uma pedra para a frente e outra para trás (a de trás com 60% do dano)', () => {
    let run = runWith(['estilingue', 'retrovisor'])
    run.effects = { ...run.effects, swingCount: 2 }
    run = untilShot(run, 'up', (state) => state.projectiles.some((shot) => shot.kind === 'pedra'))
    const stones = run.projectiles.filter((shot) => shot.kind === 'pedra')
    assert.equal(stones.length, 2)
    assert.deepEqual(stones.map((stone) => Math.sign(stone.vy)).sort(), [-1, 1], 'uma para cada lado')
    const damage = TEST_CATALOG.estilingue.effect.stoneDamage
    assert.deepEqual(stones.map((stone) => stone.damage).sort(), [damage * 0.6, damage].sort())
  })

  test('Bumerangue: saem duas bananas (uma para cada lado) e cada uma acerta na ida e na volta', () => {
    let run = runWith(['bumerangue-de-banana', 'retrovisor'])
    run.targets = [extraTarget('frente', run.player.x + 250, run.player.y), extraTarget('atras', run.player.x - 250, run.player.y)]
    run = untilShot(run, 'right', (state) => state.projectiles.some((shot) => shot.kind === 'banana'))
    const bananas = run.projectiles.filter((shot) => shot.kind === 'banana')
    assert.deepEqual(bananas.map((banana) => banana.direction).sort(), ['left', 'right'])
    assert.deepEqual(bananas.map((banana) => banana.damageMultiplier).sort(), [0.6, 1])
    run = steps(run, 70)
    closeTo(run.targets[0].health, 30 - 3 * 2, 'a da frente: 3 na ida e 3 na volta')
    closeTo(run.targets[1].health, 30 - 3 * 0.6 * 2, 'a de trás: 60% na ida e na volta')
    assert.equal(run.projectiles.length, 0, 'as duas voltaram')
  })
})

describe('Colher de Pau', () => {
  test('o 1º golpe marca o alvo (2 s); o golpe seguinte dá +2 e tira a marca', () => {
    let run = runWithTarget(['colher-de-pau'])
    run = swing(run)
    closeTo(run.targets[0].health, 27, 'o 1º golpe: 3')
    assert.ok(run.targets[0].markMs > 0, 'marcado')
    assert.ok(run.flashes.some((flash) => flash.variant === 'marca'), 'a marca aparece')
    run = steps(run, 6) // o cooldown
    run = swing(run)
    closeTo(run.targets[0].health, 27 - 5, 'o 2º golpe: 3 + 2')
    assert.equal(run.targets[0].markMs, 0, 'a marca saiu')
    assert.ok(!run.flashes.some((flash) => flash.variant === 'marca'), 'e a figura dela também')
  })

  test('a marca some sozinha depois de 2 s: o golpe seguinte marca de novo, sem o dano a mais', () => {
    let run = runWithTarget(['colher-de-pau'])
    run = swing(run)
    run = steps(run, 2100 / 50)
    assert.equal(run.targets[0].markMs, 0)
    run = swing(run)
    closeTo(run.targets[0].health, 27 - 3, 'sem o dano a mais')
    assert.ok(run.targets[0].markMs > 0, 'marcou de novo')
  })

  test('o alvo que morre não fica marcado', () => {
    let run = runWithTarget(['colher-de-pau'])
    run.targets = [{ ...run.targets[0], health: 2 }]
    run = swing(run)
    assert.equal(run.targets[0].dead, true)
    assert.equal(run.targets[0].markMs, 0)
    assert.ok(!run.flashes.some((flash) => flash.variant === 'marca'))
  })

  test('o giro do Bambolê marca todos em volta', () => {
    let run = runWithTarget(['colher-de-pau', 'bambole'])
    run.targets = [run.targets[0], extraTarget('lado', run.player.x + 80, run.player.y)]
    run = swing(run)
    assert.ok(run.targets.every((target) => target.markMs > 0))
  })
})

describe('Sapatilha de Ponta', () => {
  test('anda 10% mais rápido', () => {
    closeTo(getRunStats(runWith(['sapatilha-de-ponta'])).moveSpeed, 1.1)
  })

  test('nos primeiros 150 ms de cada golpe o Tung é invencível; depois, não', () => {
    let run = runWithTarget(['sapatilha-de-ponta'])
    run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
    assert.ok(run.player.invincibleMs > 0, 'invencível ao começar o golpe')
    assert.equal(hurtPlayer(run.player), run.player, 'nada o machuca')
    assert.ok(run.flashes.some((flash) => flash.variant === 'pirueta'), 'a pirueta aparece')
    run = steps(run, 4)
    assert.equal(run.player.invincibleMs, 0)
    assert.notEqual(hurtPlayer(run.player), run.player, 'passou a janela: ele se machuca')
  })

  test('sem o item, começar o golpe não deixa invencível', () => {
    let run = runWithTarget([])
    run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
    assert.equal(run.player.invincibleMs, 0)
  })
})

describe('Coco do Patapim', () => {
  function coconutRun(fields = {}) {
    const run = runWith(['coco-do-patapim'], fields)
    run.effects = { ...run.effects, swingCount: 3 } // o próximo golpe é o 4º
    run.targets = [extraTarget('longe', run.player.x + 300, run.player.y)] // fora do alcance do golpe
    return run
  }

  test('só o 4º golpe (8º, 12º...) solta um coco, no inimigo mais perto', () => {
    let run = runWith(['coco-do-patapim'])
    run.targets = [extraTarget('longe', run.player.x + 300, run.player.y), extraTarget('perto', run.player.x + 200, run.player.y)]
    const coconuts = []
    for (let n = 1; n <= 8; n++) {
      run = steps(run, 12)
      run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'right' }, STEP) // o golpe começa: o coco sai agora
      coconuts.push(run.projectiles.filter((shot) => shot.kind === 'coco').length)
      while (run.player.attack) run = updateRun(run, IDLE, STEP)
    }
    assert.equal(coconuts[2], 0, 'o 3º golpe não solta')
    assert.equal(coconuts[3], 1, 'o 4º solta um')
    assert.equal(coconuts[7], 1, 'e o 8º também')
    assert.deepEqual(coconuts.map((count) => count > 0), [false, false, false, true, false, false, false, true])
  })

  test('o coco cai 0,5 s depois: 3 de dano em quem está a até 70 u, e só nele', () => {
    let run = coconutRun()
    run.targets = [...run.targets, extraTarget('vizinho', run.player.x + 300 + 60, run.player.y), extraTarget('longe-demais', run.player.x + 300 + 200, run.player.y)]
    run = steps(run, 1, { movement: { x: 0, y: 0 }, attackDirection: 'right' })
    assert.equal(run.projectiles.filter((shot) => shot.kind === 'coco').length, 1, 'o coco saiu')
    assert.equal(run.targets[0].health, 30, 'ainda não caiu')
    run = steps(run, 12)
    assert.equal(run.projectiles.filter((shot) => shot.kind === 'coco').length, 0, 'caiu')
    closeTo(run.targets[0].health, 27, 'o alvo')
    closeTo(run.targets[1].health, 27, 'o vizinho (60 u)')
    assert.equal(run.targets[2].health, 30, 'quem está a 200 u não leva')
  })

  test('sem inimigo vivo na sala, o coco não sai', () => {
    let run = runWith(['coco-do-patapim'])
    run.effects = { ...run.effects, swingCount: 3 }
    run.targets = []
    run = steps(run, 1, { movement: { x: 0, y: 0 }, attackDirection: 'right' })
    assert.deepEqual(run.projectiles, [])
  })

  test('o coco é só dano: não solta a luz do God nem o respingo do Sabor', () => {
    let run = coconutRun({ characterId: 'tung-tung-god' })
    run = steps(run, 1, { movement: { x: 0, y: 0 }, attackDirection: 'right' })
    run = steps(run, 12)
    closeTo(run.targets[0].health, 27)
    assert.equal(run.targets[0].stunMs, 0)
    assert.equal(run.targets[0].stunImmuneMs, 0)
  })
})

describe('Capuz do Assassino', () => {
  test('o 1º golpe que acerta na sala dá dano ×2,5, e os golpes seguintes são normais', () => {
    let run = runWithTarget(['capuz-do-assassino'])
    run = swingUntilHit(run)
    assert.ok(run.flashes.some((flash) => flash.variant === 'emboscada'), 'a emboscada aparece')
    while (run.player.attack) run = updateRun(run, IDLE, STEP)
    closeTo(run.targets[0].health, 30 - 7.5, 'a emboscada')
    run = steps(run, 6)
    run = swing(run)
    closeTo(run.targets[0].health, 30 - 7.5 - 3, 'o 2º golpe: normal')
  })

  test('o bônus vale no golpe todo: todos os alvos que o 1º golpe acerta levam ×2,5', () => {
    let run = runWithTarget(['capuz-do-assassino'])
    run.targets = [run.targets[0], extraTarget('outro', run.player.x, run.player.y - 20)]
    run = swing(run)
    closeTo(run.targets[0].health, 30 - 7.5)
    closeTo(run.targets[1].health, 30 - 7.5)
  })

  test('um inimigo novo na mesma sala NÃO leva outra emboscada (só o 1º golpe da sala)', () => {
    let run = runWithTarget(['capuz-do-assassino'])
    run = swing(run)
    run = steps(run, 6)
    run.targets = [...run.targets, extraTarget('novo', run.player.x, run.player.y - 20)]
    run = swing(run)
    closeTo(run.targets[1].health, 30 - 3, 'o inimigo novo leva o golpe normal')
  })

  test('errar o golpe não gasta o bônus: o 1º golpe que acertar leva', () => {
    let run = runWithTarget(['capuz-do-assassino'])
    const target = run.targets[0]
    run.targets = [{ ...target, y: target.y - 600 }] // longe demais: o golpe erra
    run = swing(run)
    assert.equal(run.targets[0].health, 30)
    assert.equal(run.effects.hoodRoomKey, null, 'o bônus continua guardado')
    run = steps(run, 6)
    run.targets = [target]
    run = swing(run)
    closeTo(run.targets[0].health, 30 - 7.5)
  })

  test('numa sala nova o bônus volta', () => {
    let run = runWithTarget(['capuz-do-assassino'])
    run = swing(run)
    assert.equal(run.effects.hoodRoomKey, `${run.floor.number}:${run.roomId}`, 'a sala fica anotada')
    run = steps(run, 6)
    run.effects = { ...run.effects, hoodRoomKey: '1:outra-sala' } // como se ele tivesse gasto o bônus em outra sala
    const before = run.targets[0].health
    run = swing(run)
    closeTo(run.targets[0].health, before - 7.5)
  })

  test('com o Bambolê o giro é a emboscada em todos (×0,7 do giro × ×2,5)', () => {
    let run = runWithTarget(['capuz-do-assassino', 'bambole'])
    run = swing(run)
    closeTo(run.targets[0].health, 30 - 3 * 0.7 * 2.5)
  })

  test('com a Colher de Pau, a emboscada já marca; o golpe seguinte dá +2 (e não é mais emboscada)', () => {
    let run = runWithTarget(['capuz-do-assassino', 'colher-de-pau'])
    run = swing(run)
    closeTo(run.targets[0].health, 30 - 7.5)
    assert.ok(run.targets[0].markMs > 0)
    run = steps(run, 6)
    run = swing(run)
    closeTo(run.targets[0].health, 30 - 7.5 - 5)
  })

  test('com a banana, só o acerto da ida leva a emboscada; o da volta é normal', () => {
    let run = runWith(['capuz-do-assassino', 'bumerangue-de-banana'])
    run.targets = [extraTarget('longe', run.player.x + 250, run.player.y)]
    run = steps(run, 1, { movement: { x: 0, y: 0 }, attackDirection: 'right' })
    run = steps(run, 60)
    closeTo(run.targets[0].health, 30 - 7.5 - 3)
  })
})

describe('contagem do golpe e do swing (itens da leva B)', () => {
  test('createSwing começa sem nenhum dos efeitos novos', () => {
    const swingState = createSwing()
    assert.deepEqual(
      [swingState.rear, swingState.boomerang, swingState.boomerangThrown, swingState.banana],
      [false, false, false, false],
    )
  })
})
