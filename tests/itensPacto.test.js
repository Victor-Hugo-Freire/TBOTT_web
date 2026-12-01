import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { describe, test } from 'node:test'
import { APPEARANCE_SPRITES } from '../src/data/appearanceSprites.js'
import { getAppearanceLayers, getVisibleItems } from '../src/utils/appearance.js'
import { generateFloor } from '../src/utils/floorGenerator.js'
import { canFly } from '../src/utils/itensGod.js'
import {
  dropEntryBombs,
  getEmptyHeartDamage,
  getExtraLives,
  onPactItemsHurt,
  onPactKills,
  reviveWithCat,
  startPactSwing,
  updatePactShots,
  updateStink,
} from '../src/utils/itensPacto.js'
import { createPlayer, getAttackArc, getAttackHitbox } from '../src/utils/player.js'
import { normalizeProgressPayload } from '../src/utils/progress.js'
import { PUDDLE, PUDDLE_FALL_CAUSE } from '../src/utils/roomInteractions.js'
import { getRoomPedestals } from '../src/utils/pedestals.js'
import { createRun, createRunSnapshot, getCurrentRoom, getRunStats, updateRun } from '../src/utils/run.js'
import { createTrainingTarget } from '../src/utils/targets.js'
import { TEST_CATALOG } from './helpers/testCatalog.js'

// Os 10 itens novos da Sala do Pacto (leva D): Bastão Cravado, Olho do Tralalero, Agulha e Linha, Taco de Vidro, Asas do Bombardiro,
// Vela Preta, Coroa de Espinhos, Meia Fedida, Gato Preto e Arpão. Mesmo padrão dos testes de itensGod.test.js.

const SAHUR = 'tung-tung-sahur'
const GOD = 'tung-tung-god'
const STEP = 1 / 20
const IDLE = { movement: { x: 0, y: 0 }, attackDirection: null }
const PACT_ITEMS = [
  'bastao-cravado', 'olho-do-tralalero', 'agulha-e-linha', 'taco-de-vidro', 'asas-do-bombardiro',
  'vela-preta', 'coroa-de-espinhos', 'meia-fedida', 'gato-preto', 'arpao',
]

function steps(run, count, input = IDLE) {
  for (let i = 0; i < count; i++) run = updateRun(run, input, STEP)
  return run
}

function runWith(items, fields = {}) {
  return createRun({ seed: 1, characterId: SAHUR, catalog: TEST_CATALOG, items, ...fields })
}

// Um alvo de treino com outro id, em (x, y) (os pés)
function target(id, x, y, fields = {}) {
  return { ...createTrainingTarget({ x, y }), id, ...fields }
}

function dead(id, x, y) {
  return target(id, x, y, { dead: true, health: 0 })
}

// Um caroço em cima do Tung, para ele levar dano
function seedShot(x, y) {
  return { kind: 'caroco', x, y, vx: 0, vy: 0, damage: 1, cause: 'teste', ageMs: 0 }
}

describe('os 10 itens do Pacto no catálogo', () => {
  test('todos são da Sala do Pacto e custam 1 coração de vida máxima', () => {
    for (const id of PACT_ITEMS) {
      assert.deepEqual(TEST_CATALOG[id].roomTypes, ['pacto'], id)
      assert.equal(TEST_CATALOG[id].effect.maxHealthCost, 2, id)
    }
  })

  test('com o custo, cada item tira 1 coração da vida máxima', () => {
    const base = getRunStats(runWith([])).maxHealth
    for (const id of PACT_ITEMS) assert.equal(getRunStats(runWith([id])).maxHealth, base - 2, id)
  })
})

describe('Bastão Cravado, Arpão e Agulha e Linha: dano a mais', () => {
  test('somam +2, +0,5 e +0,5 no dano', () => {
    const base = getRunStats(runWith([])).damage
    assert.equal(getRunStats(runWith(['bastao-cravado'])).damage, base + 2)
    assert.equal(getRunStats(runWith(['arpao'])).damage, base + 0.5)
    assert.equal(getRunStats(runWith(['agulha-e-linha'])).damage, base + 0.5)
  })
})

describe('Olho do Tralalero', () => {
  // vida máxima 8 (4 corações): Sahur 6, -2 do custo, +2 da Marmita e +2 da Muçarela
  const eyeRun = (health) => runWith(['olho-do-tralalero', 'marmita', 'mucarela'], { health })

  test('+1 de dano por coração vazio, até +3', () => {
    const base = getRunStats(runWith(['marmita', 'mucarela'])).damage
    for (const [health, bonus] of [[8, 0], [6, 1], [4, 2], [2, 3], [1, 3]]) {
      assert.equal(getRunStats(eyeRun(health)).damage, base + bonus, `vida ${health}`)
    }
  })

  test('sem o item, a vida não muda o dano', () => {
    assert.equal(getEmptyHeartDamage(runWith([], { health: 1 }), 6), 0)
  })
})

describe('Taco de Vidro', () => {
  test('dobra o dano e quebra quando o Tung perde vida; no andar seguinte volta', () => {
    let run = runWith(['taco-de-vidro'])
    const whole = getRunStats(run).damage
    assert.equal(whole, 6, 'dano 3 vezes 2')
    run.enemyShots = [seedShot(run.player.x, run.player.y)]
    run = updateRun(run, IDLE, STEP)
    assert.equal(getRunStats(run).damage, 3, 'quebrou')
    assert.equal(run.effects.glassBrokenFloor, 1)
    assert.equal(getRunStats({ ...run, floor: { ...run.floor, number: 2 } }).damage, 6, 'no andar 2 o taco volta')
  })

  test('a quebra vai no save: continuar no mesmo andar não conserta o taco', () => {
    const broken = runWith(['taco-de-vidro'], { glassBrokenFloor: 1 })
    assert.equal(getRunStats(broken).damage, 3)
    assert.equal(createRunSnapshot(broken, 0).glassBrokenFloor, 1)
    assert.equal(normalizeProgressPayload({}).glassBrokenFloor, 0, 'save antigo')
  })
})

describe('Asas do Bombardiro', () => {
  const bomberRun = (targets) => ({ ...runWith(['asas-do-bombardiro']), targets })

  test('voa, anda 10% mais rápido', () => {
    assert.equal(canFly(SAHUR, ['asas-do-bombardiro'], TEST_CATALOG), true)
    assert.equal(getRunStats(runWith(['asas-do-bombardiro'])).moveSpeed, 1.1)
  })

  test('ao entrar na sala cai uma bomba em cada um dos 3 inimigos mais perto (com o dono)', () => {
    const run = dropEntryBombs(bomberRun([target('a', 900, 500), target('b', 700, 400), target('c', 1100, 300), target('d', 1300, 300)]))
    assert.equal(run.projectiles.length, 3)
    assert.deepEqual(run.projectiles.map((bomb) => [bomb.x, bomb.y]), [[900, 500], [700, 400], [1100, 300]])
    assert.ok(run.projectiles.every((bomb) => bomb.kind === 'bomba-item' && bomb.slot === run.slot))
  })

  test('com 1 inimigo cai 1 bomba; sem inimigo, nenhuma', () => {
    assert.equal(dropEntryBombs(bomberRun([target('a', 900, 500)])).projectiles.length, 1)
    assert.equal(dropEntryBombs(bomberRun([])).projectiles.length, 0)
    assert.equal(dropEntryBombs(bomberRun([dead('morto', 900, 500)])).projectiles.length, 0)
  })

  test('a bomba cai em 0,7 s e dá 4 de dano em todos a até 70 u dela', () => {
    let run = dropEntryBombs(bomberRun([target('perto', 900, 500), target('colado', 950, 500), target('longe', 1300, 500)]))
    run = { ...run, projectiles: run.projectiles.slice(0, 1) } // só a bomba do 'perto'
    assert.equal(updatePactShots(run, 0.5).targets[0].health, 30, 'ainda caindo')
    run = updatePactShots(updatePactShots(run, 0.5), 0.3)
    assert.equal(run.targets[0].health, 26)
    assert.equal(run.targets[1].health, 26, 'a 50 u: leva também')
    assert.equal(run.targets[2].health, 30, 'longe: não')
    assert.deepEqual(run.projectiles, [])
    assert.ok(run.flashes.some((flash) => flash.itemId === 'asas-do-bombardiro'), 'a explosão aparece')
  })

  test('co-op: a bomba é do dono; a passada de outro jogador não a move', () => {
    const bomb = { kind: 'bomba-item', slot: 0, x: 900, y: 500, ageMs: 0, fallMs: 700, damage: 4, range: 70 }
    const other = { ...bomberRun([target('a', 900, 500)]), slot: 1, projectiles: [bomb] }
    assert.deepEqual(updatePactShots(other, 1).projectiles, [bomb])
  })

  test('o God com as Asas do Bombardiro continua voando (só ganha as bombas e o passo)', () => {
    assert.equal(getRunStats(runWith(['asas-do-bombardiro'], { characterId: GOD })).flying, true)
  })
})

describe('Vela Preta', () => {
  test('quem morre explode (3 de dano em 90 u) e a explosão que mata explode também, em cadeia', () => {
    const killed = dead('morto', 800, 500)
    const near = target('perto', 860, 500, { health: 3 }) // a 60 u: morre da explosão
    const second = target('segundo', 920, 500, { health: 3 }) // a 120 u do morto (fora), a 60 u do 'perto' (dentro)
    const far = target('longe', 1400, 500)
    const run = { ...runWith(['vela-preta']), targets: [killed, near, second, far] }
    const next = onPactKills(run, [killed], 6)
    assert.equal(next.targets[1].dead, true)
    assert.equal(next.targets[2].dead, true, 'a cadeia chegou no segundo')
    assert.equal(next.targets[3].health, 30, 'o de longe não')
    assert.ok(next.flashes.filter((flash) => flash.itemId === 'vela-preta').length >= 3, 'uma explosão para cada morto')
  })

  test('sem o item, ninguém explode', () => {
    const killed = dead('morto', 800, 500)
    const run = { ...runWith([]), targets: [killed, target('perto', 860, 500)] }
    assert.equal(onPactKills(run, [killed], 6).targets[1].health, 30)
  })
})

describe('Agulha e Linha: cura a cada 6 abates', () => {
  test('6 abates curam meio coração; a conta sobra para os próximos', () => {
    const killedN = (count) => Array.from({ length: count }, (_, i) => dead(`m${i}`, 100 * i, 500))
    let run = { ...runWith(['agulha-e-linha'], { health: 2 }), targets: [] }
    run = onPactKills(run, killedN(4), 4)
    assert.equal(run.health, 2)
    assert.equal(run.effects.needleKills, 4)
    run = onPactKills(run, killedN(4), 4) // 8 no total: 1 cura e sobram 2
    assert.equal(run.health, 3)
    assert.equal(run.effects.needleKills, 2)
  })

  test('não passa da vida máxima', () => {
    const run = { ...runWith(['agulha-e-linha'], { health: 4 }), targets: [] }
    assert.equal(onPactKills(run, Array.from({ length: 6 }, (_, i) => dead(`m${i}`, 100 * i, 500)), 4).health, 4)
  })
})

describe('Coroa de Espinhos', () => {
  test('ao levar dano solta 8 espinhos em círculo, cada um com o dono', () => {
    const run = onPactItemsHurt(runWith(['coroa-de-espinhos']))
    const spikes = run.projectiles.filter((shot) => shot.kind === 'espinho')
    assert.equal(spikes.length, 8)
    assert.ok(spikes.every((spike) => spike.slot === run.slot && spike.damage === 3))
    assert.equal(new Set(spikes.map((spike) => Math.round(Math.atan2(spike.vy, spike.vx) * 100))).size, 8, '8 direções diferentes')
  })

  test('o espinho dá 3 de dano no primeiro inimigo que toca e some; o que não acerta some no alcance', () => {
    let run = onPactItemsHurt({ ...runWith(['coroa-de-espinhos']), targets: [target('alvo', 900, 560)] }) // a 100 u à direita do Tung
    run.player = createPlayer({ x: 800, y: 560 })
    run.projectiles = run.projectiles.map((spike) => ({ ...spike, x: 800, y: 560 }))
    for (let i = 0; i < 20 && run.projectiles.length > 0; i++) run = updatePactShots(run, STEP)
    const lost = 30 - run.targets[0].health
    assert.ok(lost >= 3 && lost % 3 === 0, `levou 3 de dano por espinho (perdeu ${lost})`) // o alvo é alto: mais de um espinho pode tocá-lo
    assert.deepEqual(run.projectiles, [], 'todos sumiram (no alvo ou no alcance)')
  })

  test('integração: um caroço no Tung solta os espinhos', () => {
    let run = runWith(['coroa-de-espinhos'])
    run.enemyShots = [seedShot(run.player.x, run.player.y)]
    run = updateRun(run, IDLE, STEP)
    assert.equal(run.projectiles.filter((shot) => shot.kind === 'espinho').length, 8)
  })

  test('co-op: o espinho é do dono; a passada de outro jogador não o move', () => {
    const spike = { kind: 'espinho', slot: 0, x: 800, y: 560, vx: 520, vy: 0, travelled: 0, damage: 3 }
    const other = { ...runWith(['coroa-de-espinhos']), slot: 1, projectiles: [spike] }
    assert.deepEqual(updatePactShots(other, STEP).projectiles, [spike])
  })
})

describe('Meia Fedida', () => {
  test('quem está a até 100 u leva 1 de dano a cada 0,75 s; quem está longe não', () => {
    let run = { ...runWith(['meia-fedida']), player: createPlayer({ x: 800, y: 560 }) }
    run.targets = [target('perto', 880, 560), target('longe', 1200, 560)]
    run = updateStink(run, 50)
    assert.equal(run.targets[0].health, 29)
    assert.equal(run.targets[1].health, 30)
    assert.equal(run.effects.stinkRadius, 100, 'o desenho lê o tamanho da aura')
    run = updateStink(run, 700)
    assert.equal(run.targets[0].health, 29, 'ainda esperando')
    run = updateStink(run, 100)
    assert.equal(run.targets[0].health, 28, 'passou de 750 ms')
  })

  test('sem ninguém perto o primeiro que chegar já leva o dano (a espera fica em zero)', () => {
    let run = { ...runWith(['meia-fedida']), player: createPlayer({ x: 800, y: 560 }), targets: [target('longe', 1200, 560)] }
    run = updateStink(run, 50)
    assert.equal(run.effects.stinkWaitMs, 0)
    run.targets = [target('chegou', 850, 560)]
    assert.equal(updateStink(run, 50).targets[0].health, 29)
  })
})

describe('Gato Preto', () => {
  test('na primeira morte o Tung volta no lugar com 1 coração e invencível; na segunda, não', () => {
    const run = runWith(['gato-preto'])
    const player = { ...createPlayer({ x: 700, y: 500 }), direction: 'left' }
    const back = reviveWithCat(run, player, { cause: 'teste' }, run.effects)
    assert.equal(back.health, 2)
    assert.deepEqual([back.player.x, back.player.y, back.player.direction], [700, 500, 'left'])
    assert.ok(back.player.invincibleMs > 0)
    assert.equal(back.effects.catUsed, 1)
    assert.equal(reviveWithCat(run, player, { cause: 'teste' }, back.effects), null, 'o gato só vale uma vez')
    assert.equal(reviveWithCat(runWith([]), player, { cause: 'teste' }, run.effects), null, 'sem o item')
    assert.equal(reviveWithCat(run, player, null, run.effects), null, 'sem morte')
  })

  test('na poça do Tralalero ele volta na porta por onde entrou, e a segunda queda mata', () => {
    let seed = 1
    let room = null
    for (; !room; seed++) room = generateFloor(seed, 2).rooms.find((one) => one.type === 'pacto' || one.type === 'god')
    const base = runWith(['gato-preto'], { seed: seed - 1, floorNumber: 2, roomId: room.id, pactRoomType: 'pacto' })
    const entry = base.entry
    assert.ok(entry, 'a run guarda por onde entrou na sala')
    let run = { ...base, player: createPlayer({ x: PUDDLE.x, y: PUDDLE.y }) }
    run = steps(run, 2)
    assert.equal(run.death, null, 'o gato salvou')
    assert.equal(run.health, 2)
    assert.deepEqual([run.player.x, run.player.y], [entry.x, entry.y], 'voltou para a porta')
    assert.equal(run.effects.catUsed, 1)
    run = steps({ ...run, player: { ...createPlayer({ x: PUDDLE.x, y: PUDDLE.y }), invincibleMs: 0 } }, 2)
    assert.equal(run.death?.cause, PUDDLE_FALL_CAUSE, 'sem o gato, a poça mata')
  })

  test('integração: o golpe de um inimigo que mataria o Tung também é salvo pelo gato (e o segundo mata)', () => {
    let run = runWith(['gato-preto'], { health: 1 })
    run.enemyShots = [seedShot(run.player.x, run.player.y)]
    run = steps(run, 2)
    assert.equal(run.death, null, 'o gato salvou')
    assert.equal(run.health, 2)
    assert.equal(run.effects.catUsed, 1)
    run = steps(run, 60) // acaba a invencibilidade da volta
    run.enemyShots = [{ ...seedShot(run.player.x, run.player.y), damage: 2 }]
    run = steps(run, 2)
    assert.ok(run.death, 'sem o gato, morre')
  })

  test('o HUD mostra 1 vida extra enquanto o gato não foi usado', () => {
    assert.equal(getExtraLives(runWith(['gato-preto'])), 1)
    assert.equal(getExtraLives(runWith(['gato-preto'], { catUsed: 1 })), 0, 'depois de usado')
    assert.equal(getExtraLives(runWith([])), 0, 'sem o item')
  })

  test('sem vida máxima sobrando, com o gato dá para pegar o item do Pacto: o gato é gasto e o Tung volta com 1 coração', () => {
    const pactRun = (items, fields = {}) => {
      let seed = 1
      let room = null
      for (; !room; seed++) room = generateFloor(seed, 2).rooms.find((one) => one.type === 'pacto' || one.type === 'god')
      return runWith(items, { seed: seed - 1, floorNumber: 2, roomId: room.id, pactRoomType: 'pacto', ...fields })
    }
    const touch = (run) => {
      const pedestal = getRoomPedestals(run, getCurrentRoom(run)).find((one) => one.itemId)
      return steps({ ...run, player: createPlayer({ x: pedestal.x, y: pedestal.y + 40 }) }, 40, { movement: { x: 0, y: -1 }, attackDirection: null })
    }
    // 3 corações menos 2 itens do Pacto já pagos = 1 coração (o mínimo): pagar mais 1 coração não cabe
    const withCat = touch(pactRun(['gato-preto', 'meia-fedida']))
    const withoutCat = touch(pactRun(['meia-fedida', 'vela-preta']))
    assert.equal(withoutCat.items.length, 3, 'sem o gato, pega do mesmo jeito')
    assert.equal(withoutCat.death.cause, 'custo-do-pacto', '...e morre ao pegar')
    assert.equal(withCat.items.length, 3, 'com o gato, pega')
    assert.equal(withCat.death, null, '...e o gato o traz de volta')
    assert.equal(withCat.effects.catUsed, 1)
    assert.equal(withCat.health, 2)
  })

  test('o gato usado vai no save e a run continua sem ele', () => {
    const used = runWith(['gato-preto'], { catUsed: 1 })
    assert.equal(createRunSnapshot(used, 0).catUsed, 1)
    assert.equal(reviveWithCat(used, used.player, { cause: 'teste' }, used.effects), null)
    assert.equal(normalizeProgressPayload({ catUsed: 1 }).catUsed, 1)
    assert.equal(normalizeProgressPayload({ catUsed: 'x' }).catUsed, 0)
    assert.equal(normalizeProgressPayload({}).catUsed, 0, 'save antigo')
  })
})

describe('Arpão: o desenho', () => {
  test('o arco do golpe avisa que é estocada (o desenho mostra o arpão), e o golpe normal não', () => {
    const player = createPlayer({ x: 800, y: 600 })
    const attack = { direction: 'up', elapsed: 250, area: 1 }
    assert.equal(getAttackArc({ ...player, attack: { ...attack, thrust: { reach: 2.2, width: 0.5 } } }).thrust, true)
    assert.equal(getAttackArc({ ...player, attack }).thrust, undefined)
  })
})

describe('Arpão', () => {
  const hitboxOf = (thrust) => {
    const player = { ...createPlayer({ x: 800, y: 600 }), attack: { direction: 'up', elapsed: 250, area: 1, ...(thrust ? { thrust } : {}) } }
    return getAttackHitbox(player)
  }

  test('a estocada tem 2,2 vezes o alcance e metade da largura, no mesmo lado e no meio', () => {
    const normal = hitboxOf(null)
    const thrust = hitboxOf({ reach: 2.2, width: 0.5 })
    assert.ok(Math.abs(thrust.height - normal.height * 2.2) < 1e-9)
    assert.ok(Math.abs(thrust.width - normal.width * 0.5) < 1e-9)
    assert.ok(Math.abs(thrust.y + thrust.height - (normal.y + normal.height)) < 1e-9, 'a borda de perto do Tung fica parada')
    assert.ok(Math.abs(thrust.x + thrust.width / 2 - (normal.x + normal.width / 2)) < 1e-9, 'continua no meio')
  })

  test('o golpe com o Arpão marca a estocada com os números do catálogo', () => {
    let run = runWith(['arpao'])
    run = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
    assert.deepEqual(run.player.attack.thrust, { reach: 2.2, width: 0.5 })
    assert.equal(startPactSwing(runWith([])).player.attack, null, 'sem o item, nada muda')
  })

  test('acerta quem está no fundo da estocada, longe demais para o golpe normal, e não quem está ao lado', () => {
    const farTarget = (items) => {
      const run = runWith(items)
      run.player = createPlayer({ x: 800, y: 700 })
      const reach = { ...run.player, attack: { direction: 'up', elapsed: 250, area: 1, thrust: { reach: 2.2, width: 0.5 } } }
      const end = getAttackHitbox(reach)
      run.targets = [target('fundo', 800, end.y + 20), target('ao-lado', 800 + end.width, end.y + 80)]
      let swinging = updateRun(run, { movement: { x: 0, y: 0 }, attackDirection: 'up' }, STEP)
      while (swinging.player.attack) swinging = updateRun(swinging, IDLE, STEP)
      return swinging.targets
    }
    const withHarpoon = farTarget(['arpao'])
    assert.ok(withHarpoon[0].health < 30, 'o do fundo levou')
    assert.equal(withHarpoon[1].health, 30, 'o do lado não')
    assert.equal(farTarget([])[0].health, 30, 'sem o Arpão o golpe não chega lá')
  })
})

describe('aparência da leva do Pacto', () => {
  test('as Asas do Bombardiro ganham o slot das costas, batem as asas e o God não as mostra', () => {
    assert.deepEqual(getVisibleItems(['elixir-eletrico', 'asas-do-bombardiro'], TEST_CATALOG, SAHUR), ['asas-do-bombardiro'])
    assert.deepEqual(getVisibleItems(['asas-do-bombardiro'], TEST_CATALOG, GOD), [])
    const pose = { sheet: 'walk', direction: 'down', frame: 0, legs: { direction: 'down', frame: 12 } }
    const base = '/sprites/characters/tung-tung-sahur/aparencia/asas-do-bombardiro-baixo'
    assert.equal(getAppearanceLayers(['asas-do-bombardiro'], pose, SAHUR, 0)[0].path, `${base}.png`)
    assert.equal(getAppearanceLayers(['asas-do-bombardiro'], pose, SAHUR, 100)[0].path, `${base}-f1.png`)
  })

  test('todos os arquivos das camadas existem (o Bastão Cravado, o Taco de Vidro, a Coroa e os quadros das asas)', () => {
    for (const id of ['asas-do-bombardiro', 'bastao-cravado', 'taco-de-vidro', 'coroa-de-espinhos']) {
      for (const direction of ['down', 'left', 'right', 'up']) {
        const layer = APPEARANCE_SPRITES[id].layers[direction]
        for (const path of layer.frames ?? [layer.path]) assert.ok(existsSync(`public${path}`), path)
      }
    }
    for (const folder of ['tung-tung-god', 'tung-tung-sabor']) assert.ok(existsSync(`public/sprites/characters/${folder}/aparencia/coroa-de-espinhos-baixo.png`), folder)
  })

  test('a Coroa de Espinhos tem imagem por personagem', () => {
    const pose = { sheet: 'walk', direction: 'down', frame: 0, legs: { direction: 'down', frame: 12 } }
    for (const [characterId, folder] of [[SAHUR, 'tung-tung-sahur'], ['tung-tung-sabor', 'tung-tung-sabor'], [GOD, 'tung-tung-god']]) {
      assert.equal(getAppearanceLayers(['coroa-de-espinhos'], pose, characterId)[0].path, `/sprites/characters/${folder}/aparencia/coroa-de-espinhos-baixo.png`)
    }
  })
})
