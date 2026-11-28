// O mudo (tecla M) é lembrado entre visitas, neste navegador, em uma chave própria do localStorage.
// Fica separado das Opções (tbott.options) de propósito: o mudo não é um volume e as Opções gravam o objeto inteiro.
// O navegador pode bloquear o localStorage (janela privada, bloqueio de dados do site): nesse caso o mudo funciona
// só durante a visita e a leitura devolve "não mudo".

export const MUTED_PREFERENCE_STORAGE_KEY = 'tbott.audioMuted'

const MUTED_STORED_VALUE = 'true'
const NOT_MUTED_STORED_VALUE = 'false'

function getBrowserStorage() {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null
  }
}

export function readMutedPreference(storage = getBrowserStorage()) {
  try {
    return storage?.getItem(MUTED_PREFERENCE_STORAGE_KEY) === MUTED_STORED_VALUE
  } catch {
    return false
  }
}

// Devolve true se gravou
export function writeMutedPreference(muted, storage = getBrowserStorage()) {
  try {
    storage.setItem(MUTED_PREFERENCE_STORAGE_KEY, muted ? MUTED_STORED_VALUE : NOT_MUTED_STORED_VALUE)
    return true
  } catch {
    return false
  }
}
