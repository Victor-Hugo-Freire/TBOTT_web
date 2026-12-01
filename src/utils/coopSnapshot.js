// Snapshot da run para a rede (co-op online): transforma a run em texto e remonta uma run igual do outro lado.
// Funções puras, sem React nem canvas, para testar com node:test (tests/coopSnapshot.test.js).
//
// A run (run.js) é feita só de objetos, listas, textos, números e booleanos, e a simulação não usa relógio nem
// Math.random: por isso o host e o convidado, com o mesmo estado, andam do mesmo jeito. O que o JSON não guarda:
// - Infinity (ex.: player.sinceAttackStart, target.hurtMs), NaN e -0: viram um marcador { $num: '...' };
// - chaves com valor undefined (ex.: drop.appearMs): somem. O código trata "sem a chave" e "undefined" igual.
// Duas partes da run mudam pouco e ficam fora de cada quadro:
// - fixed: o que sai da seed e dos catálogos e a simulação nunca altera (vai uma vez, no começo);
// - floor: o andar (salas visitadas, limpas, drops...), que a simulação altera NO LUGAR. Só vai de novo quando
//   o texto muda (veja encodeRunParts).

const NUMBER_MARK = '$num'
const NUMBER_VALUES = { Infinity, '-Infinity': -Infinity, NaN, '-0': -0 }

// Campos de run que saem da seed e dos catálogos (createRun) e a simulação não altera
// (Os itens dos pedestais não estão aqui: as salas os sorteiam quando o jogador as vê, offerRoomItems em pedestals.js,
// e o que já foi oferecido fica no state, como seenItems.)
export const FIXED_RUN_KEYS = ['seed', 'catalog', 'enemyCatalog', 'bossCatalog', 'bosses']

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function encodeNumber(_key, value) {
  if (typeof value === 'number') {
    if (Number.isNaN(value)) return { [NUMBER_MARK]: 'NaN' }
    if (value === Infinity) return { [NUMBER_MARK]: 'Infinity' }
    if (value === -Infinity) return { [NUMBER_MARK]: '-Infinity' }
    if (Object.is(value, -0)) return { [NUMBER_MARK]: '-0' }
  } else if (isPlainObject(value) && NUMBER_MARK in value) {
    // Um dado com a chave do marcador seria lido como número na volta
    throw new Error(`O estado não pode ter a chave "${NUMBER_MARK}"`)
  }
  return value
}

function decodeNumber(_key, value) {
  if (!isPlainObject(value) || !(NUMBER_MARK in value)) return value
  const mark = value[NUMBER_MARK]
  if (!Object.hasOwn(NUMBER_VALUES, mark)) throw new Error(`Marcador de número desconhecido: ${String(mark)}`)
  return NUMBER_VALUES[mark]
}

// Qualquer valor da run em texto JSON, guardando Infinity, NaN e -0
export function encodeSnapshot(value) {
  return JSON.stringify(value, encodeNumber)
}

// O contrário de encodeSnapshot. Texto inválido lança erro (quem recebe da rede ignora o quadro).
export function decodeSnapshot(text) {
  return JSON.parse(text, decodeNumber)
}

// Separa a run em fixed (catálogos e sorteios da seed), floor (o andar) e state (todo o resto)
export function splitRun(run) {
  const fixed = {}
  const state = {}
  for (const [key, value] of Object.entries(run)) {
    if (key === 'floor') continue
    if (FIXED_RUN_KEYS.includes(key)) fixed[key] = value
    else state[key] = value
  }
  return { fixed, floor: run.floor, state }
}

// O contrário de splitRun
export function joinRun({ fixed, floor, state }) {
  return { ...state, ...fixed, floor }
}

// A run em três textos. previous = os textos do envio anterior ({ fixed, floor }): o que não mudou vai como null,
// e quem recebe continua com o que já tinha. O primeiro envio (sem previous) leva as três partes.
export function encodeRunParts(run, previous = null) {
  const parts = splitRun(run)
  const fixed = encodeSnapshot(parts.fixed)
  const floor = encodeSnapshot(parts.floor)
  return {
    fixed: previous && previous.fixed === fixed ? null : fixed,
    floor: previous && previous.floor === floor ? null : floor,
    state: encodeSnapshot(parts.state),
    // Os textos inteiros, para o próximo envio comparar
    texts: { fixed, floor },
  }
}

// A run tem o mínimo para a simulação rodar? (um snapshot cortado ou adulterado não pode derrubar o jogo)
function assertRunShape(run) {
  const valid = Number.isInteger(run.seed)
    && Array.isArray(run.floor?.rooms)
    && run.floor.rooms.some((room) => room.id === run.roomId)
    && Number.isFinite(run.player?.x)
    && Number.isFinite(run.player?.y)
    && Array.isArray(run.targets)
    && Number.isFinite(run.health)
  if (!valid) throw new Error('Snapshot da run inválido')
}

// Remonta a run a partir dos três textos (os que vieram agora ou os guardados de antes). Lança erro se algo não serve.
export function hydrateRun({ fixed, floor, state }) {
  const run = joinRun({ fixed: decodeSnapshot(fixed), floor: decodeSnapshot(floor), state: decodeSnapshot(state) })
  assertRunShape(run)
  return run
}

// Quem recebe os quadros: guarda a última parte fixa e o último andar já decodificados, porque eles só chegam quando
// mudam (veja encodeRunParts). Cada quadro novo só decodifica o state. Devolve a run, ou lança erro se o quadro não serve
// (o chamador ignora o quadro). fixed e floor null = "continue com o que já tem".
export function createRunDecoder() {
  let fixed = null
  let floor = null

  return {
    decode({ fixed: fixedText, floor: floorText, state }) {
      const nextFixed = fixedText ? decodeSnapshot(fixedText) : fixed
      const nextFloor = floorText ? decodeSnapshot(floorText) : floor
      if (!nextFixed || !nextFloor) throw new Error('Quadro sem a parte fixa ou o andar')
      const run = joinRun({ fixed: nextFixed, floor: nextFloor, state: decodeSnapshot(state) })
      assertRunShape(run)
      fixed = nextFixed
      floor = nextFloor
      return run
    },
  }
}
