import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { removePlayer, updateCoopRun, viewAs } from '../src/utils/coopRun.js'
import { createEnemy } from '../src/utils/enemies.js'
import { getCurrentRoom } from '../src/utils/run.js'
import { createCoopScenarioRun, DRIVER_STEP } from './helpers/runDriver.js'
import { TEST_ENEMIES } from './helpers/testCatalog.js'

// Os itens que soltam coisas no ar (banana, pedra, coco) ou desenham algo que segue o jogador (o aro do Bambolê) têm DONO:
// com dois jogadores, cada um anda com os seus, a partir dele e com os atributos dele. O solo não muda (slot indefinido nos dois lados).

const STEP = DRIVER_STEP
const PRESS_RIGHT = { movement: { x: 0, y: 0 }, attackDirection: 'right' }
const IDLE = { movement: { x: 0, y: 0 }, attackDirection: null }
const at = (x, y) => ({ x, y })

const frames = (run, count, inputs = {}) => {
  for (let index = 0; index < count && !run.finished; index++) run = updateCoopRun(run, inputs, STEP)
  return run
}

// Dois Sahur na sala inicial (limpa e sem inimigos), o líder (slot 0) à esquerda e o parceiro (slot 1) à direita
function setup({ leadItems = [], partnerItems = [], lead = at(400, 600), partner = at(1100, 600) } = {}) {
  let run = createCoopScenarioRun({ seed: 1, floorNumber: 1, players: [{ slot: 0, characterId: 'tung-tung-sahur' }, { slot: 1, characterId: 'tung-tung-sahur' }], items: leadItems })
  const view = viewAs(run, 1)
  run = viewAs({ ...view, items: partnerItems }, 0)
  return place(place(run, 0, lead), 1, partner)
}

function place(run, slot, position) {
  const view = viewAs(run, slot)
  return viewAs({ ...view, player: { ...view.player, ...position } }, run.slot)
}

// Um inimigo parado (waitMs enorme) e com muita vida, para medir o dano sem ele fugir nem morrer
function withDummy(run, position, overrides = {}) {
  const enemy = { ...createEnemy(TEST_ENEMIES['formaggino-saltellino'], 6, 3), ...position, health: 1000, maxHealth: 1000, waitMs: 1e9, ...overrides }
  getCurrentRoom(run).cleared = false
  return { ...run, targets: [...run.targets, enemy] }
}

const bananas = (run) => run.projectiles.filter((shot) => shot.kind === 'banana')

describe('itens com dono no co-op (projéteis e aro)', () => {
  test('a banana do PARCEIRO volta para o parceiro, e não para quem lidera o quadro', () => {
    let run = setup({ partnerItems: ['bumerangue-de-banana'] }) // líder em x=400, parceiro em x=1100
    let minX = Infinity
    let launched = false
    for (let tick = 0; tick < 150; tick++) {
      run = updateCoopRun(run, { 1: tick < 6 ? PRESS_RIGHT : IDLE }, STEP)
      for (const shot of bananas(run)) {
        launched = true
        minX = Math.min(minX, shot.x)
      }
    }
    assert.ok(launched, 'o parceiro lançou a banana')
    assert.ok(minX > 950, `a banana ficou perto do parceiro (menor x = ${Math.round(minX)}); se for menor que isso, ela voou para o líder`)
    assert.equal(bananas(run).length, 0, 'o parceiro pegou a banana de volta')
  })

  test('a banana de um jogador não trava o golpe do outro', () => {
    let run = setup({ leadItems: ['bumerangue-de-banana'] }) // só o líder tem o bumerangue
    run = frames(run, 6, { 0: PRESS_RIGHT })
    assert.equal(bananas(run).length, 1, 'o líder lançou a banana (ela ainda voa)')

    run = frames(run, 4, { 1: PRESS_RIGHT })
    assert.ok(viewAs(run, 1).player.attack, 'o parceiro consegue bater enquanto a banana do líder voa')
  })

  test('o aro do Bambolê do parceiro anda com o parceiro', () => {
    let run = setup({ partnerItems: ['bambole'] })
    run = frames(run, 8, { 1: PRESS_RIGHT }) // o aro nasce no quadro do acerto (o 6º), depois do preparo do golpe
    const rings = run.flashes.filter((flash) => flash.followPlayer)
    assert.equal(rings.length, 1, 'o aro foi criado')
    assert.ok(Math.abs(rings[0].x - 1100) < 8, `o aro tem de estar em volta do parceiro (x = 1100), e não do líder (x = 400); está em x = ${Math.round(rings[0].x)}`)
  })

  test('quem sai da partida leva embora os projéteis e o aro dele', () => {
    let run = setup({ partnerItems: ['bumerangue-de-banana', 'bambole'] })
    run = frames(run, 8, { 1: PRESS_RIGHT })
    assert.ok(run.projectiles.length > 0 && run.flashes.some((flash) => flash.followPlayer), 'o parceiro tem banana e aro no ar')

    const alone = removePlayer(run, 1)
    assert.equal(alone.projectiles.length, 0, 'a banana dele some')
    assert.equal(alone.flashes.some((flash) => flash.followPlayer), false, 'o aro dele some')
  })

  test('Retrovisor do parceiro: o golpe também bate no inimigo que está atrás dele', () => {
    let run = setup({ partnerItems: ['retrovisor'] })
    run = withDummy(run, at(1010, 600)) // à ESQUERDA do parceiro (1100), e o parceiro bate para a direita
    const before = run.targets.at(-1).health
    run = frames(run, 30, { 1: PRESS_RIGHT })
    assert.ok(run.targets.at(-1).health < before, 'o inimigo de trás levou dano')
  })

  test('Capuz do Assassino é de cada jogador: cada um leva o 1º golpe da sala com o bônus', () => {
    let run = setup({ leadItems: ['capuz-do-assassino'], partnerItems: ['capuz-do-assassino'] })
    run = withDummy(run, at(500, 600), { id: 'alvo-do-lider' })
    run = withDummy(run, at(1200, 600), { id: 'alvo-do-parceiro' })
    run = frames(run, 30, { 0: PRESS_RIGHT, 1: PRESS_RIGHT })

    const damageTaken = (id) => 1000 - run.targets.find((target) => target.id === id).health
    assert.ok(damageTaken('alvo-do-lider') > 0 && damageTaken('alvo-do-parceiro') > 0, 'os dois acertaram')
    assert.equal(damageTaken('alvo-do-lider'), damageTaken('alvo-do-parceiro'), 'os dois golpes valeram o mesmo (os dois com o bônus do Capuz)')
    assert.ok(viewAs(run, 0).effects.hoodRoomKey && viewAs(run, 1).effects.hoodRoomKey, 'cada um gastou o seu Capuz nesta sala')
  })
})
