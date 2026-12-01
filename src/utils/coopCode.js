// Chave da sala do co-op online: 6 caracteres de um alfabeto sem I, O, 0 e 1 (que se confundem na leitura).
// O mesmo alfabeto da TBOTT_api (src/service/coopRoomService.js). Na tela aparece em dois grupos (K7Q M4P),
// e quem cola pode trazer minúsculas, espaços e hífens.

export const COOP_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const COOP_CODE_LENGTH = 6

// Só as letras e números da chave, em maiúsculas
export function normalizeCoopCode(text) {
  return String(text ?? '').replace(/[\s-]/g, '').toUpperCase()
}

// A chave está inteira e só tem caracteres do alfabeto?
export function isCompleteCoopCode(text) {
  const code = normalizeCoopCode(text)
  return code.length === COOP_CODE_LENGTH && [...code].every((char) => COOP_CODE_ALPHABET.includes(char))
}

// Como mostrar a chave: K7QM4P vira "K7Q M4P"
export function formatCoopCode(text) {
  const code = normalizeCoopCode(text)
  return code.length > 3 ? `${code.slice(0, 3)} ${code.slice(3)}` : code
}

// O que fica no campo de texto enquanto se digita ou cola: no máximo 6 caracteres, já em dois grupos
export function formatCoopCodeInput(text) {
  return formatCoopCode(normalizeCoopCode(text).slice(0, COOP_CODE_LENGTH))
}
