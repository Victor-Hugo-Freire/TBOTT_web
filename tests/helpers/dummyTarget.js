import { armRoomShield } from '../../src/utils/itemEffects.js'
import { armRoomDice } from '../../src/utils/itensFliperama.js'
import { findFreeCell, getCellRect } from '../../src/utils/roomLayout.js'
import { getCurrentRoom } from '../../src/utils/run.js'
import { createTarget } from '../../src/utils/targets.js'

// Boneco dos testes: um alvo parado, com vida 30 (10 golpes de 3), para medir golpes e efeitos de item sem os inimigos
// andarem nem atacarem. Só existe nos testes.
export const DUMMY_HEALTH = 30
const DUMMY_SIZE = { width: 56, height: 120 } // caixa que o golpe acerta
const CENTER_CELL = { col: 6, row: 3 } // casa do meio da sala (a grade tem 13 x 7)

export function createDummyTarget(position) {
  return createTarget({ id: 'boneco', x: position.x, y: position.y, ...DUMMY_SIZE, health: DUMMY_HEALTH })
}

// Põe o boneco numa casa livre perto do meio da sala atual. A base fica a 3/4 da altura da casa, para a caixa da base
// caber dentro dela. Com um alvo na sala, o escudo do Caldo e o Dado armam, como ao entrar numa sala com inimigos.
export function placeDummyTarget(run) {
  const cell = findFreeCell(getCurrentRoom(run).layoutId, CENTER_CELL.col, CENTER_CELL.row)
  if (!cell) return run
  const rect = getCellRect(cell.col, cell.row)
  const target = createDummyTarget({ x: rect.x + rect.width / 2, y: rect.y + rect.height * 0.75 })
  return armRoomDice(armRoomShield({ ...run, targets: [...run.targets, target] }))
}
