import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { ROOM_CENTER_X, stereoPanFromRoomX } from '../src/audio/soundEffects/stereoPanFromRoomX.js'
import { ROOM_FLOOR } from '../src/utils/roomMovement.js'

describe('pan estéreo pela posição na sala', () => {
  test('o meio da sala é o centro e as bordas do piso são os extremos', () => {
    assert.equal(ROOM_CENTER_X, 800)
    assert.equal(stereoPanFromRoomX(ROOM_CENTER_X), 0)
    assert.equal(stereoPanFromRoomX(ROOM_FLOOR.left), -1)
    assert.equal(stereoPanFromRoomX(ROOM_FLOOR.right), 1)
    assert.ok(Math.abs(stereoPanFromRoomX((ROOM_CENTER_X + ROOM_FLOOR.right) / 2) - 0.5) < 1e-12)
  })

  test('fora do piso (no vão da porta) não passa dos extremos', () => {
    assert.equal(stereoPanFromRoomX(-50), -1)
    assert.equal(stereoPanFromRoomX(5000), 1)
  })

  test('sem posição, o som fica no centro', () => {
    for (const x of [undefined, null, Number.NaN, 'meio']) assert.equal(stereoPanFromRoomX(x), 0)
  })
})
