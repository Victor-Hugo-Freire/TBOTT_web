// Posição x na sala → pan estéreo de -1 (esquerda) a 1 (direita). O meio da sala é o centro; as bordas do piso, os
// extremos. Quanto de pan cada som usa de fato fica no catálogo (campo pan, de 0 a 1), e não aqui.

import { ROOM_FLOOR, ROOM_SIZE } from '../../utils/roomMovement.js'

export const ROOM_CENTER_X = ROOM_SIZE.width / 2
const HALF_FLOOR_WIDTH = (ROOM_FLOOR.right - ROOM_FLOOR.left) / 2

// Sem posição (som sem lugar na sala, como os da tela), o som fica no centro
export function stereoPanFromRoomX(x) {
  if (typeof x !== 'number' || !Number.isFinite(x)) return 0
  return Math.min(1, Math.max(-1, (x - ROOM_CENTER_X) / HALF_FLOOR_WIDTH))
}
