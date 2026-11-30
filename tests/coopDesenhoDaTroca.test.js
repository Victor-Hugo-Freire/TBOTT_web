import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { getCharacterSheets } from '../src/data/characterSprites.js'
import { getRoomDoors, SIDE_VECTORS } from '../src/utils/doors.js'
import { killPlayer } from '../src/utils/player.js'
import { ROOM_PLAYER_BOUNDS } from '../src/utils/roomMovement.js'
import { TRALALERO_CAUSE } from '../src/utils/roomInteractions.js'
import { getCurrentRoom } from '../src/utils/run.js'
import { updateCoopRun, viewAs } from '../src/utils/coopRun.js'
import { drawRunScene } from '../src/pages/SalaInicial/scene/drawScene.js'
import { createCoopScenarioRun, DRIVER_STEP } from './helpers/runDriver.js'

// A troca de sala desenhada na tela de um jogador que NÃO lidera o quadro. Quem lidera é o primeiro jogador vivo; se o outro
// morreu, a tela dele é a do jogador morto. O desenho da sala de origem tem de usar o jogador DELE (e não o de quem lidera),
// senão a morte pela poça do Tralalero recebe um jogador vivo e o desenho estoura, o que parava o laço da tela inteira.

globalThis.Image ??= class {} // os desenhos pedem imagens; no node basta um objeto (sem imagem carregada, nada é desenhado)

// Um ctx de desenho falso: aceita qualquer chamada
const ctx = new Proxy({}, {
  get(target, name) {
    return target[name] ?? (() => ctx)
  },
  set(target, name, value) {
    target[name] = value
    return true
  },
})

const sheetsOf = (characterId) => Object.fromEntries(Object.entries(getCharacterSheets(characterId)).map(([name, sprite]) => [name, { sprite, image: {} }]))
const SCREEN = { left: 0, top: 0, width: 1600, height: 853 }

// O jogador `slot` morre na poça do Tralalero e o outro (vivo) empurra uma porta: começa uma troca de sala.
// A run volta na visão do jogador morto (é a tela dele que vamos desenhar).
function deadInPoolThenOtherLeaves(deadSlot) {
  let run = createCoopScenarioRun({ seed: 1, floorNumber: 1, players: [{ slot: 0, characterId: 'tung-tung-sahur' }, { slot: 1, characterId: 'tung-tung-sahur' }] })
  const view = viewAs(run, deadSlot)
  const dead = { ...view, death: { cause: TRALALERO_CAUSE, fin: { x: 800, y: 500 } }, player: killPlayer({ ...view.player, x: 700, y: 560 }), health: 0 }
  run = viewAs(dead, 0)

  const aliveSlot = 1 - deadSlot
  const door = getRoomDoors(run.floor, getCurrentRoom(run)).find((one) => one.state === 'open')
  const edge = { up: { x: 800, y: ROOM_PLAYER_BOUNDS.minY }, down: { x: 800, y: ROOM_PLAYER_BOUNDS.maxY }, left: { x: ROOM_PLAYER_BOUNDS.minX, y: 536 }, right: { x: ROOM_PLAYER_BOUNDS.maxX, y: 536 } }[door.side]
  const alive = viewAs(run, aliveSlot)
  run = viewAs({ ...alive, player: { ...alive.player, ...edge } }, 0)

  run = updateCoopRun(run, { [aliveSlot]: { movement: SIDE_VECTORS[door.side], attackDirection: null } }, DRIVER_STEP)
  assert.equal(run.transition?.type, 'room', 'o jogador vivo começou a troca de sala')
  return viewAs(run, deadSlot)
}

describe('a troca de sala desenhada na tela de quem morreu (co-op)', () => {
  for (const deadSlot of [0, 1]) {
    test(`morreu o jogador ${deadSlot} na poça: a tela dele desenha a troca de sala sem estourar`, () => {
      const view = deadInPoolThenOtherLeaves(deadSlot)
      const sheets = { ...sheetsOf('tung-tung-sahur') }

      assert.ok(view.death, 'quem olha a tela morreu')
      assert.doesNotThrow(() => drawRunScene(ctx, view, sheets, false, SCREEN, { 'tung-tung-sahur': sheets }))
      assert.doesNotThrow(() => drawRunScene(ctx, view, sheets, true, SCREEN, { 'tung-tung-sahur': sheets }), 'também com "reduzir movimento"')
    })
  }

  test('na troca, cada jogador é achado pela vaga: o morto é o da tela dele, e o vivo é o parceiro', () => {
    const view = deadInPoolThenOtherLeaves(0)
    const { fromPlayers } = view.transition

    assert.ok(fromPlayers[view.slot].dead, 'a vaga de quem olha (o morto) aponta para o jogador morto')
    assert.equal(fromPlayers[view.partners[0].slot].dead ?? null, null, 'a vaga do parceiro aponta para o jogador vivo')
  })
})
