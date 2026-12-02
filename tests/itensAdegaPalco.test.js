import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { ITEM_BANNERS } from '../src/data/itemBanners.js'
import { ITEM_PLACEHOLDERS } from '../src/data/itemPlaceholders.js'
import { ITEM_SPRITES } from '../src/data/itemSprites.js'
import { removePlayer, updateCoopRun, viewAs } from '../src/utils/coopRun.js'
import { createEnemy } from '../src/utils/enemies.js'
import { DOOR_POINTS } from '../src/utils/doors.js'
import { generateFloor } from '../src/utils/floorGenerator.js'
import { createSwing, startSwing } from '../src/utils/itemEffects.js'
import { chargeGuitar, fireChord, getWorldTimeScale, onSpecialItemsHurt, ROLL_GUARD_MS, spreadPoison, stunOnFightStart } from '../src/utils/itensEspeciais.js'
import { APPEARANCE_SPRITES } from '../src/data/appearanceSprites.js'
import { getVisibleItems } from '../src/utils/appearance.js'
import { createPlayer } from '../src/utils/player.js'
import { buildItemPools } from '../src/utils/pedestals.js'
import { createRun, getCurrentRoom, getRunStats, updateRun } from '../src/utils/run.js'
import { poisonTarget, scareTarget } from '../src/utils/targets.js'
import { createCoopScenarioRun, DRIVER_STEP } from './helpers/runDriver.js'
import { TEST_CATALOG, TEST_ENEMIES } from './helpers/testCatalog.js'

// Os 11 itens novos da Adega (Saca-Rolhas, Espumante, Barril, Gorgonzola, Ampulheta e Lanterna) e do Palco (Megafone, Pandeiro,
// Sapato de Sapateado, Guitarra e Globo de Espelho). Já têm arte (arte-adega-palco/build.py).
// Mesmo padrão dos testes de itensLoja.test.js.

const STEP = 1 / 20
const IDLE = { movement: { x: 0, y: 0 }, attackDirection: null }
const PRESS_UP = { movement: { x: 0, y: 0 }, attackDirection: 'up' }
const ADEGA = ['saca-rolhas', 'espumante', 'barril', 'gorgonzola', 'ampulheta', 'lanterna']
const PALCO = ['megafone', 'pandeiro', 'sapato-de-sapateado', 'guitarra', 'globo-de-espelho']
const TUNG = { x: 700, y: 560 }

function steps(run, count, input = IDLE) {
  for (let i = 0; i < count; i++) run = updateRun(run, input, STEP)
  return run
}

// Uma sala comum com um alvo parado (waitMs enorme) e muita vida, a `gap` u à frente do Tung (para cima)
function fightRun(items, { gap = 100, health = 1000, fields = {} } = {}) {
  const room = generateFloor(1, 1).rooms.find((one) => one.type === 'comum')
  const run = createRun({ seed: 1, roomId: room.id, characterId: 'x', catalog: TEST_CATALOG, items, ...fields })
  getCurrentRoom(run).cleared = false
  run.obstacles = []
  run.player = createPlayer(TUNG)
  return { ...run, targets: [enemyAt('alvo', TUNG.x, TUNG.y - gap, { health, maxHealth: health })] }
}
const enemyAt = (id, x, y, fields = {}) => ({ ...createEnemy(TEST_ENEMIES['formaggino-saltellino'], 0, 0), id, x, y, health: 1000, maxHealth: 1000, waitMs: 1e9, ...fields })

function swing(run, direction = 'up') {
  run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: direction }, STEP)
  while (run.player.attack) run = updateRun(run, IDLE, STEP)
  return run
}

function closeTo(actual, expected, message) {
  assert.ok(Math.abs(actual - expected) < 1e-6, `${message ?? ''} ${actual} != ${expected}`)
}

const lost = (run, id = 'alvo') => 1000 - run.targets.find((target) => target.id === id).health

describe('os 11 itens da Adega e do Palco no catálogo', () => {
  test('a Adega tem 7 itens (com o Elixir) e o Palco 6, sem preço, todos com folha de arte', () => {
    const pools = buildItemPools(12345, TEST_CATALOG)
    assert.equal(pools.adega.length, 7)
    assert.equal(pools.palco.length, 6)
    for (const id of ADEGA) assert.deepEqual(TEST_CATALOG[id].roomTypes, ['adega'], id)
    for (const id of PALCO) assert.deepEqual(TEST_CATALOG[id].roomTypes, ['palco'], id)
    for (const id of [...ADEGA, ...PALCO]) {
      assert.equal(TEST_CATALOG[id].price, undefined, id)
      assert.ok(ITEM_SPRITES[id], `${id} tem folha de arte`)
      assert.ok(ITEM_BANNERS[id].length <= 32, `${id}: a frase do banner cabe`)
      assert.equal(ITEM_PLACEHOLDERS[id], undefined, `${id} já tem arte`)
    }
  })
})

describe('arte: efeitos e aparência no personagem', () => {
  const EFEITOS = {
    'saca-rolhas': 'aperto', espumante: 'estouro', barril: 'poeira', gorgonzola: 'veneno', ampulheta: 'areia', lanterna: 'susto',
    megafone: 'grito', pandeiro: 'tilintar', 'sapato-de-sapateado': 'batida', guitarra: 'notas', 'globo-de-espelho': 'brilho',
  }

  test('cada item tem a folha do efeito registrada', () => {
    for (const [id, variant] of Object.entries(EFEITOS)) assert.ok(ITEM_SPRITES[id].variants[variant], `${id}/${variant}`)
  })

  test('cada item tem camada no personagem, no slot certo', () => {
    const slots = { lanterna: 'cintura', 'saca-rolhas': 'cintura', ampulheta: 'cintura', pandeiro: 'cintura', gorgonzola: 'cintura', guitarra: 'costas', megafone: 'costas', barril: 'costas', espumante: 'costas', 'sapato-de-sapateado': 'pes', 'globo-de-espelho': 'aura' }
    for (const [id, slot] of Object.entries(slots)) assert.equal(APPEARANCE_SPRITES[id].slot, slot, id)
    assert.deepEqual(getVisibleItems(['guitarra'], TEST_CATALOG, 'tung-tung-sahur'), ['guitarra'])
  })

  test('os efeitos são disparados: veneno, susto, aperto do saca-rolhas, estouro da rolha, poeira da rolada e notas do acorde', () => {
    const seen = (items, setup, input = PRESS_UP, frames = 40) => {
      let run = fightRun(items, { gap: 100 })
      if (setup) run = setup(run)
      const variants = new Set()
      run = updateRun(run, input, STEP)
      for (let i = 0; i < frames; i++) {
        run = updateRun(run, IDLE, STEP)
        for (const flash of run.flashes) variants.add(flash.variant)
      }
      return variants
    }
    assert.ok(seen(['gorgonzola']).has('veneno'))
    assert.ok(seen(['lanterna']).has('susto'))
    assert.ok(seen(['barril']).has('poeira'))
    assert.ok(seen(['saca-rolhas'], (run) => swing(run)).has('aperto'), 'o 2º golpe no mesmo alvo aperta')
    assert.ok(seen(['pandeiro']).has('tilintar'))
    assert.ok(seen(['espumante'], (run) => steps(run, 17)).has('estouro'))
    assert.ok(seen(['ampulheta'], null, IDLE).has('areia') === false, 'sem dano, sem areia')
    assert.ok(onSpecialItemsHurt(fightRun(['ampulheta'])).flashes.some((flash) => flash.variant === 'areia'))
  })
})

describe('Saca-Rolhas', () => {
  test('cada golpe no mesmo alvo faz ele levar +0,35 a mais, até +1,05', () => {
    let run = fightRun(['saca-rolhas'])
    const damages = []
    for (let i = 0; i < 5; i++) {
      const before = lost(run)
      run = swing(run)
      damages.push(Math.round((lost(run) - before) * 100) / 100)
    }
    assert.deepEqual(damages, [3, 3.35, 3.7, 4.05, 4.05])
  })

  test('o contador é de cada alvo, e sem o item não há bônus', () => {
    let run = fightRun(['saca-rolhas'])
    run = swing(run)
    run.targets = [run.targets[0], enemyAt('novo', TUNG.x + 30, TUNG.y - 100)]
    run = swing(run)
    closeTo(lost(run, 'novo'), 3, 'o alvo novo leva o golpe normal')

    let plain = fightRun([])
    plain = swing(swing(plain))
    closeTo(lost(plain), 6)
  })
})

describe('Espumante', () => {
  test('parado por 0,8 s, o golpe solta a rolha: 6 de dano e empurra 80 u', () => {
    let run = fightRun(['espumante'], { gap: 200 }) // longe da parede de cima: o empurrão não é cortado
    run = steps(run, 17) // 0,85 s parado
    run = updateRun(run, PRESS_UP, STEP)
    while (run.player.attack && !run.projectiles.some((shot) => shot.kind === 'rolha')) run = updateRun(run, IDLE, STEP)
    const cork = run.projectiles.find((shot) => shot.kind === 'rolha')
    assert.ok(cork, 'a rolha saiu')
    assert.equal(cork.slot, run.slot)
    assert.ok(cork.vy < 0, 'vai para cima')
    const y0 = run.targets[0].y
    for (let i = 0; i < 40 && run.projectiles.some((shot) => shot.kind === 'rolha'); i++) run = steps(run, 1)
    run = steps(run, 5) // o empurrão leva um instante
    closeTo(lost(run), 6)
    assert.ok(run.targets[0].y < y0 - 40, 'foi empurrado para cima')
  })

  test('sem ficar parado, ou logo depois de uma rolha, não sai outra', () => {
    let run = fightRun(['espumante'], { gap: 250 })
    run = updateRun(run, PRESS_UP, STEP)
    while (run.player.attack) run = updateRun(run, IDLE, STEP)
    assert.equal(run.projectiles.filter((shot) => shot.kind === 'rolha').length, 0, 'recém começou: não ficou parado')

    run = steps(run, 20)
    run = swing(run) // 1º golpe depois de parado: rolha
    assert.ok(run.swing.corkFired)
    run = steps(run, 20)
    run = swing(run)
    assert.ok(!run.swing.corkFired, 'continua parado, mas a rolha já foi gasta')
    assert.ok(createSwing().corkFired === undefined)
  })
})

describe('Barril', () => {
  test('o golpe vira uma rolada de 220 u para a direção da seta e acerta quem está no caminho com 120% do dano, uma vez', () => {
    let run = fightRun(['barril'], { gap: 150 })
    const y0 = run.player.y
    run = swing(run)
    run = steps(run, 10)
    assert.ok(Math.abs((y0 - run.player.y) - 220) < 6, `rolou ${Math.round(y0 - run.player.y)} u`)
    closeTo(lost(run), 3.6)
  })

  test('andando para um lado e batendo para o outro, o Tung vira para o golpe e rola 220 u para esse lado (o andar não enfraquece a rolada)', () => {
    let run = fightRun(['barril'], { gap: 400 })
    run.player = createPlayer({ x: 1000, y: 560 }) // longe da parede da esquerda
    const x0 = run.player.x
    run = updateRun(run, { movement: { x: 1, y: 0 }, attackDirection: 'left' }, STEP) // anda para a direita e bate para a esquerda
    assert.equal(run.player.direction, 'left', 'virou para o lado do golpe')
    assert.equal(run.player.x, x0, 'no quadro em que a rolada começa ele não anda para o lado em que vinha')
    for (let i = 0; i < 6; i++) run = updateRun(run, { movement: { x: 1, y: 0 }, attackDirection: null }, STEP) // a rolada dura 300 ms; ele continua apertando a direita
    assert.ok(Math.abs(x0 - run.player.x - 220) < 6, `rolou ${Math.round(x0 - run.player.x)} u para a esquerda`)
  })

  test('fica invencível enquanto rola, e a caixa do golpe normal não acerta (quem acerta é a rolada)', () => {
    let run = fightRun(['barril'], { gap: 400 })
    run = updateRun(run, PRESS_UP, STEP)
    run = steps(run, 2)
    assert.ok(run.player.invincibleMs > 0, 'invencível na rolada')
    assert.equal(run.swing.roll, true)
    assert.equal(run.swing.hitAny, false)
  })

  test('bug da revisão (2026-12-01): a invencibilidade da rolada não emenda. Só protege uma rolada a cada ROLL_GUARD_MS e acaba com ela', () => {
    // Antes, toda rolada deixava 150 ms de folga: com o golpe de 350 ms (Estalinhos, Macarrão...), o Tung nunca levava dano
    let run = fightRun(['barril', 'macarrao-de-piscina'], { gap: 400 })
    let invincibleFrames = 0
    let frames = 0
    for (; frames < (3 * ROLL_GUARD_MS) / (STEP * 1000); frames++) {
      run = updateRun(run, PRESS_UP, STEP) // a seta segurada: uma rolada atrás da outra
      if (run.player.invincibleMs > 0) invincibleFrames += 1
    }
    const share = invincibleFrames / frames
    assert.ok(share > 0 && share <= 0.3, `invencível em ${Math.round(share * 100)}% do tempo`)
    // e quando a rolada que protege acaba, não sobra folga
    run = fightRun(['barril'], { gap: 400 })
    run = updateRun(run, PRESS_UP, STEP)
    assert.equal(run.effects.roll.guarded, true)
    run = steps(run, 8) // a rolada (300 ms) acabou
    assert.equal(run.effects.roll, null)
    assert.ok(run.player.invincibleMs <= 0, `sobrou ${run.player.invincibleMs} ms`)
  })

  test('soma com o Bambolê (os dois valem juntos) e sem o item o golpe é o normal', () => {
    const flags = (items) => {
      const run = fightRun(items)
      const next = startSwing(run, true, getRunStats(run))
      return [next.swing.spin, Boolean(run.swing.roll)]
    }
    assert.deepEqual(flags(['barril', 'bambole']), [true, false])
    let run = fightRun(['barril', 'bambole'], { gap: 100 })
    run.targets = [run.targets[0], enemyAt('atras', TUNG.x, TUNG.y + 60)]
    run = swing(run)
    assert.ok(lost(run, 'atras') > 0, 'o giro do Bambolê bate atrás')
    assert.ok(lost(run, 'alvo') > 0, 'e a rolada acerta o da frente')
  })
})

describe('Gorgonzola', () => {
  test('o golpe envenena: 1 de dano por segundo durante 3 s', () => {
    let run = fightRun(['gorgonzola'])
    run = swing(run)
    const afterHit = lost(run)
    assert.ok(run.targets[0].poisonMs > 0)
    run = steps(run, 80) // 4 s
    closeTo(lost(run) - afterHit, 3, 'só 3 s de veneno')
    assert.equal(run.targets[0].poisonMs, 0)
  })

  test('quem morre envenenado passa o veneno para quem está a até 100 u (e só para eles)', () => {
    const run = fightRun([])
    const dead = { ...poisonTarget(enemyAt('morto', 500, 500), 3000, 1, 100), health: 0, dead: true }
    const perto = enemyAt('perto', 560, 500)
    const longe = enemyAt('longe', 900, 500)
    const next = spreadPoison({ ...run, targets: [dead, perto, longe] }, [dead])
    const byId = (id) => next.targets.find((target) => target.id === id)
    assert.equal(byId('perto').poisonMs, 3000)
    assert.equal(byId('longe').poisonMs, undefined)
    assert.equal(byId('morto').poisonMs, 0, 'o veneno do morto some: não passa de novo')
  })

  test('sem o item não há veneno', () => {
    const run = swing(fightRun([]))
    assert.equal(run.targets[0].poisonMs, undefined)
  })
})

describe('Ampulheta', () => {
  test('levar dano deixa o tempo do mundo a 30% por 2,5 s, e depois volta', () => {
    const run = fightRun(['ampulheta'])
    assert.equal(getWorldTimeScale(run), 1)
    let hurt = onSpecialItemsHurt(run)
    assert.equal(hurt.effects.hourglassMs, 2500)
    assert.equal(getWorldTimeScale(hurt), 0.3)
    hurt = steps(hurt, 52) // 2,6 s
    assert.equal(hurt.effects.hourglassMs, 0)
    assert.equal(getWorldTimeScale(hurt), 1)
  })

  test('os inimigos andam mais devagar enquanto dura (contra o jogo sem o item)', () => {
    const moved = (items, slow) => {
      let run = fightRun(items, { gap: 300 })
      run.targets = [{ ...createEnemy(TEST_ENEMIES['formaggino-saltellino'], 0, 0), id: 'alvo', x: TUNG.x, y: TUNG.y - 300, waitMs: 0 }]
      if (slow) run = onSpecialItemsHurt(run)
      const y0 = run.targets[0].y
      run = steps(run, 20)
      return Math.abs(run.targets[0].y - y0)
    }
    const normal = moved(['ampulheta'], false)
    const slowed = moved(['ampulheta'], true)
    assert.ok(normal > 0 && slowed < normal * 0.6, `normal ${normal}, lento ${slowed}`)
  })

  test('sem o item, levar dano não muda o tempo', () => {
    assert.equal(getWorldTimeScale(onSpecialItemsHurt(fightRun([]))), 1)
  })
})

describe('Lanterna', () => {
  test('o golpe assusta: o inimigo foge do Tung por 1,5 s, e só se assusta de novo depois de 3 s', () => {
    let run = fightRun(['lanterna'], { gap: 100 })
    run.targets = [{ ...createEnemy(TEST_ENEMIES['formaggino-saltellino'], 0, 0), id: 'alvo', x: TUNG.x, y: TUNG.y - 100, waitMs: 0 }]
    run = swing(run)
    const afterHit = run.targets[0]
    assert.ok(afterHit.fearImmuneMs > 0, 'ficou assustado')
    const gap = TUNG.y - afterHit.y
    run = steps(run, 10)
    assert.ok(TUNG.y - run.targets[0].y > gap + 20, 'fugiu para longe do Tung')
  })

  test('o chefe não foge, e o medo não renova durante a espera', () => {
    const boss = { ...enemyAt('chefe', 500, 500), boss: true }
    assert.equal(scareTarget(boss, 1500, 3000).fearMs, undefined)
    const once = scareTarget(enemyAt('um', 500, 500), 1500, 3000)
    assert.equal(once.fearMs, 1500)
    assert.equal(scareTarget({ ...once, fearMs: 0 }, 1500, 3000).fearMs, 0, 'ainda na espera de 3 s')
  })
})

describe('Megafone', () => {
  test('quem entra numa sala com inimigos já os encontra atordoados por 1,2 s', () => {
    const room = generateFloor(1, 1).rooms.find((one) => one.type === 'comum')
    const run = createRun({ seed: 1, roomId: room.id, characterId: 'x', catalog: TEST_CATALOG, enemyCatalog: TEST_ENEMIES, items: ['megafone'] })
    const enemies = run.targets.filter((target) => target.enemyId)
    if (enemies.length === 0) assert.fail('a sala de teste tem inimigos')
    for (const enemy of enemies) assert.equal(enemy.stunMs, 1200)
  })

  test('sem o item, ninguém é atordoado; e vale para o grupo (um parceiro com o Megafone)', () => {
    const targets = [enemyAt('a', 500, 500), enemyAt('b', 600, 500)]
    const base = { catalog: TEST_CATALOG, items: [], partners: [] }
    assert.deepEqual(stunOnFightStart(base, targets), targets)
    const withPartner = { ...base, partners: [{ items: ['megafone'] }] }
    for (const target of stunOnFightStart(withPartner, targets)) assert.equal(target.stunMs, 1200)
  })
})

describe('Pandeiro', () => {
  test('cada golpe bate duas vezes: o eco chega 200 ms depois com 35% do dano', () => {
    let run = fightRun(['pandeiro'], { gap: 100 })
    run = updateRun(run, PRESS_UP, STEP)
    while (run.player.attack && !run.swing.hitAny) run = updateRun(run, IDLE, STEP)
    closeTo(lost(run), 3, 'o golpe')
    assert.equal(run.projectiles.filter((shot) => shot.kind === 'eco').length, 1)
    run = steps(run, 5) // 250 ms
    closeTo(lost(run), 3 + 3 * 0.35, 'e o eco')
    assert.equal(run.projectiles.filter((shot) => shot.kind === 'eco').length, 0)
  })

  test('o eco é só dano: não envenena, não assusta, e sem o item não há eco', () => {
    let run = fightRun(['pandeiro'], { gap: 100 })
    run = swing(run)
    assert.equal(run.targets[0].poisonMs, undefined)
    let plain = swing(fightRun([], { gap: 100 }))
    plain = steps(plain, 6)
    closeTo(lost(plain), 3)
  })
})

describe('Sapato de Sapateado', () => {
  const WALK_RIGHT = { movement: { x: 1, y: 0 }, attackDirection: null }

  test('andando, deixa pegadas (com dono) que somem depois de 1,5 s', () => {
    let run = fightRun(['sapato-de-sapateado'], { gap: 600 })
    run = steps(run, 12, WALK_RIGHT)
    const prints = run.projectiles.filter((shot) => shot.kind === 'pegada')
    assert.ok(prints.length >= 2, `${prints.length} pegadas`)
    assert.equal(prints[0].slot, run.slot)
    run = steps(run, 40)
    assert.equal(run.projectiles.filter((shot) => shot.kind === 'pegada').length, 0, 'sumiram')
  })

  test('o inimigo que pisa na pegada leva 1 de dano a cada 0,5 s', () => {
    let run = fightRun(['sapato-de-sapateado'], { gap: 600 })
    run = steps(run, 12, WALK_RIGHT)
    const print = run.projectiles.find((shot) => shot.kind === 'pegada')
    run = { ...run, targets: [enemyAt('alvo', print.x, print.y)] }
    run = steps(run, 10) // 0,5 s
    assert.ok(lost(run) >= 1 && lost(run) <= 2, `levou ${lost(run)}`)
  })

  test('parado ou sem o item, não há pegadas', () => {
    assert.equal(steps(fightRun(['sapato-de-sapateado'], { gap: 600 }), 20).projectiles.filter((shot) => shot.kind === 'pegada').length, 0)
    assert.equal(steps(fightRun([], { gap: 600 }), 12, WALK_RIGHT).projectiles.length, 0)
  })
})

describe('Guitarra', () => {
  test('segurar a seta NÃO bate: carrega, e o acorde (×2) sai sozinho quando a barra enche, só no cone', () => {
    let run = fightRun(['guitarra'], { gap: 150 })
    run.targets = [run.targets[0], enemyAt('fora', TUNG.x + 250, TUNG.y - 40)] // fora do cone de 45 graus
    run = steps(run, 19, PRESS_UP) // quase 1 s: ainda carregando
    assert.equal(run.effects.swingCount ?? 0, 0, 'não bateu enquanto carregava')
    assert.equal(lost(run), 0)
    assert.ok(run.effects.charge.ms > 0 && run.effects.charge.maxMs === 1000)
    run = steps(run, 2, PRESS_UP) // a barra enche
    closeTo(lost(run), 6, 'o acorde dá ×2')
    assert.equal(lost(run, 'fora'), 0, 'quem está fora do cone não leva')
    assert.ok(run.flashes.some((flash) => flash.drawn === 'acorde'))
    assert.ok(run.effects.charge === null || run.effects.charge.ms <= 100, 'a carga recomeça do zero (a seta continua apertada)')
  })

  test('a barra enche mais depressa com itens que fazem atacar mais rápido', () => {
    const framesToChord = (items) => {
      let run = fightRun(['guitarra', ...items], { gap: 150 })
      for (let frames = 1; frames <= 60; frames++) {
        run = updateRun(run, PRESS_UP, STEP)
        if (run.flashes.some((flash) => flash.drawn === 'acorde')) return frames
      }
      return Infinity
    }
    const normal = framesToChord([])
    const fast = framesToChord(['macarrao-de-piscina']) // golpe muito mais rápido
    assert.ok(normal >= 20 && normal <= 22, `sem item: ${normal} quadros (1 s)`)
    assert.ok(fast < normal * 0.8, `com o Macarrão de Piscina: ${fast} quadros`)
  })

  test('o acorde SOMA com os outros itens: o dano de ×2 multiplica os bônus, e cada acerto leva o veneno, o medo, a marca e o eco', () => {
    // Um acorde já pronto (effects.chord), disparado direto, para medir o efeito de cada item
    const chordAt = (items, fields = {}, multiplier = 2) => {
      let run = fightRun(['guitarra', ...items], { gap: 120, ...fields })
      run = { ...run, effects: { ...run.effects, chord: { direction: 'up', multiplier } } }
      return fireChord(run, getRunStats(run), [])
    }
    closeTo(lost(chordAt(['dicionario'])), (3 + 1.5) * 2, 'Dicionário: +1,5 de dano e depois ×2')
    // Teto do golpe (DAMAGE_LIMITS.maxSwingMultiplier = 2,5): um acorde de ×3 com o Dicionário daria 13,5; vai a 2,5 x 4,5
    closeTo(lost(chordAt(['dicionario'], {}, 3)), 4.5 * 2.5, 'o golpe não passa de 2,5 vezes o dano dos atributos')
    assert.ok(chordAt(['gorgonzola']).targets[0].poisonMs > 0, 'envenena')
    assert.ok(chordAt(['lanterna']).targets[0].fearImmuneMs > 0, 'assusta')
    assert.ok(chordAt(['colher-de-pau']).targets[0].markMs > 0, 'marca')
    assert.equal(chordAt(['saca-rolhas']).targets[0].corkHits, 1, 'o contador do Saca-Rolhas')
    assert.equal(chordAt(['pandeiro']).projectiles.filter((shot) => shot.kind === 'eco').length, 1, 'o eco do Pandeiro')
    assert.equal(chordAt(['capuz-do-assassino']).effects.hoodRoomKey, `${chordAt([]).floor.number}:${chordAt([]).roomId}`, 'a emboscada do Capuz')
  })

  test('o acorde conta como golpe: sai a pedra do Estilingue no 3º, e o God solta a luz do cetro', () => {
    let run = fightRun(['guitarra', 'estilingue'], { gap: 120 })
    for (let i = 0; i < 3; i++) {
      run = { ...run, effects: { ...run.effects, chord: { direction: 'up', multiplier: 3 } } }
      run = fireChord(run, getRunStats(run), [])
    }
    assert.equal(run.effects.swingCount, 3)
    assert.ok(run.projectiles.some((shot) => shot.kind === 'pedra'), 'a pedra do 3º golpe')

    let god = fightRun(['guitarra'], { gap: 120, fields: { characterId: 'tung-tung-god' } })
    god = { ...god, effects: { ...god.effects, chord: { direction: 'up', multiplier: 3 } } }
    god = fireChord(god, getRunStats(god), [])
    assert.ok(god.targets[0].stunMs > 0 || god.targets[0].stunImmuneMs > 0, 'a luz do God atordoa')
  })

  test('o acorde abre a parede da Adega (3 batidas) e quebra obstáculos, como um golpe normal', () => {
    const floor = generateFloor(1, 1)
    const origin = floor.rooms.find((room) => room.secret)
    const side = origin.secret.side
    let run = createRun({ seed: 1, roomId: origin.id, characterId: 'x', catalog: TEST_CATALOG, items: ['guitarra'] })
    const room = getCurrentRoom(run)
    room.cleared = true
    room.hits = 0
    run.targets = []
    run.player = createPlayer(DOOR_POINTS[side])
    // Segura a seta para a parede: cada vez que a barra enche, sai um acorde (1 s de carga cada)
    for (let frame = 0; frame < 20 * 3.3 && room.hits < 3; frame++) run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: side }, STEP)
    assert.equal(room.hits, 3, 'três acordes abrem a parede')
  })

  test('com o Arpão o acorde vira um raio: chega mais longe e fecha o cone', () => {
    const chordHits = (items, x, y) => {
      let run = fightRun(['guitarra', ...items], { gap: 100 })
      run.targets = [enemyAt('alvo', x, y)]
      run = { ...run, effects: { ...run.effects, chord: { direction: 'up', multiplier: 3 } } }
      return lost(fireChord(run, getRunStats(run), []))
    }
    assert.equal(chordHits([], TUNG.x, TUNG.y - 400), 0, 'sem o Arpão, 400 u é longe demais')
    assert.ok(chordHits(['arpao'], TUNG.x, TUNG.y - 400) > 0, 'com o Arpão chega')
    assert.ok(chordHits([], TUNG.x + 200, TUNG.y - 200) > 0, 'sem o Arpão o cone aberto pega o do lado')
    assert.equal(chordHits(['arpao'], TUNG.x + 200, TUNG.y - 200), 0, 'com o Arpão o cone fecha e esse não leva')
  })

  test('soltar a seta antes de a barra encher cancela: nenhum golpe sai', () => {
    let run = fightRun(['guitarra'], { gap: 100 })
    run = steps(run, 12, PRESS_UP) // 0,6 s
    assert.ok(run.effects.charge.ms > 0)
    run = steps(run, 30) // solta e espera
    assert.equal(run.effects.charge, null)
    assert.equal(lost(run), 0, 'sem dano')
    assert.equal(run.effects.swingCount ?? 0, 0, 'sem golpe')
    assert.equal(run.player.attack, null)
  })

  test('chargeGuitar: sem o item a seta bate normal; segurar acumula até chargeMaxMs e o acorde sai na hora', () => {
    const plain = fightRun([])
    assert.equal(chargeGuitar(plain, 'up', 50).attackDirection, 'up')
    const run = fightRun(['guitarra'])
    let state = chargeGuitar(run, 'up', 600)
    assert.deepEqual([state.attackDirection, state.run.effects.charge.ms, state.run.effects.charge.maxMs], [null, 600, 1000])
    state = chargeGuitar(state.run, 'up', 600)
    assert.equal(state.attackDirection, null)
    assert.equal(state.run.effects.chord.multiplier, 2)
    assert.equal(state.run.effects.charge, null)
  })
})

describe('Globo de Espelho', () => {
  test('com inimigo vivo, 4 raios giram e dão 1 de dano a cada 0,5 s em quem cruzam', () => {
    let run = fightRun(['globo-de-espelho'], { gap: 120 })
    run = steps(run, 30) // 1,5 s: o raio passa pelo alvo
    assert.equal(run.effects.mirrorRays.length, 4)
    assert.ok(lost(run) >= 1 && lost(run) <= 4, `levou ${lost(run)}`)
  })

  test('sem inimigos vivos os raios somem, e sem o item nada acontece', () => {
    let run = fightRun(['globo-de-espelho'], { gap: 120 })
    run = steps(run, 4)
    assert.ok(run.effects.mirrorRays)
    run = { ...run, targets: run.targets.map((target) => ({ ...target, dead: true, health: 0 })) }
    run = steps(run, 2)
    assert.equal(run.effects.mirrorRays, null)
    assert.equal(steps(fightRun([], { gap: 120 }), 30).effects.mirrorRays, undefined)
  })
})

describe('itens da Adega e do Palco no co-op', () => {
  const frames = (run, count, inputs = {}) => {
    for (let index = 0; index < count && !run.finished; index++) run = updateCoopRun(run, inputs, DRIVER_STEP)
    return run
  }

  test('rolha, eco e pegadas guardam o slot do dono e saem junto com ele', () => {
    let run = createCoopScenarioRun({ seed: 1, floorNumber: 1, players: [{ slot: 0, characterId: 'tung-tung-sahur' }, { slot: 1, characterId: 'tung-tung-sahur' }], items: [] })
    const partner = viewAs(run, 1)
    const shots = [
      { kind: 'rolha', slot: 1, x: 900, y: 500, vx: 0, vy: -700, damage: 6, push: 80 },
      { kind: 'eco', slot: 1, box: { x: 900, y: 400, width: 50, height: 50 }, leftMs: 1000, damage: 1 },
      { kind: 'pegada', slot: 1, x: 900, y: 600, ageMs: 0, waits: {} },
    ]
    run = viewAs({ ...partner, items: ['pandeiro', 'espumante', 'sapato-de-sapateado'], projectiles: shots }, 0)
    run = frames(run, 2)
    assert.ok(run.projectiles.some((shot) => shot.kind === 'eco'), 'o eco do parceiro continua')
    run = removePlayer(run, 1)
    assert.equal(run.projectiles.filter((shot) => shot.slot === 1).length, 0)
  })
})
