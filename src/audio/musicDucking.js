// Ducking da música: abaixa a música por um instante para um evento grande (3º golpe do tambor, morte de chefe,
// pegar item) aparecer sem precisar de volume extra. Mexe só em um ganho do AudioManager, depois da cadeia do
// master e antes do volume das Opções; as composições e a mesa do jogo não sabem que ele existe.
//
// Cada duck tem uma profundidade (dB) e um tempo de permanência (ms). A música desce em MUSIC_DUCK_ATTACK_MS, fica
// no fundo enquanto algum duck vale e sobe em MUSIC_DUCK_RELEASE_MS quando o último acaba.
// Se dois coincidirem, vale o mais fundo; quando o mais fundo acaba, vale o próximo que ainda não acabou.

import { dbToGain } from './decibels.js'

export const MUSIC_DUCK_LIGHT_DB = 3
export const MUSIC_DUCK_LIGHT_HOLD_MS = 250
export const MUSIC_DUCK_MEDIUM_DB = 6
export const MUSIC_DUCK_MEDIUM_HOLD_MS = 1200
export const MUSIC_DUCK_STRONG_DB = 8
export const MUSIC_DUCK_STRONG_HOLD_MS = 400

export const MUSIC_DUCK_ATTACK_MS = 20
export const MUSIC_DUCK_RELEASE_MS = 300

export const MUSIC_DUCK_LEVELS = Object.freeze({
  light: Object.freeze({ depthDb: MUSIC_DUCK_LIGHT_DB, holdMs: MUSIC_DUCK_LIGHT_HOLD_MS }),
  medium: Object.freeze({ depthDb: MUSIC_DUCK_MEDIUM_DB, holdMs: MUSIC_DUCK_MEDIUM_HOLD_MS }),
  strong: Object.freeze({ depthDb: MUSIC_DUCK_STRONG_DB, holdMs: MUSIC_DUCK_STRONG_HOLD_MS }),
})

// getGainParam: devolve o AudioParam de ganho do duck (ou null se o áudio não existe mais).
// getCurrentTimeSeconds: o relógio do AudioContext. now: relógio em ms usado para saber quando cada duck acaba.
export function createMusicDucker({
  getGainParam,
  getCurrentTimeSeconds,
  now,
  setTimer = setTimeout,
  clearTimer = clearTimeout,
}) {
  let activeDucks = [] // { depthDb, endsAtMs }
  let timerId = null
  let appliedDepthDb = 0

  function rampGainTo(depthDb) {
    const gainParam = getGainParam()
    if (!gainParam) return
    const startSeconds = getCurrentTimeSeconds()
    const rampMs = depthDb > appliedDepthDb ? MUSIC_DUCK_ATTACK_MS : MUSIC_DUCK_RELEASE_MS
    const targetGain = dbToGain(-depthDb)
    if (typeof gainParam.cancelScheduledValues === 'function' && typeof gainParam.linearRampToValueAtTime === 'function') {
      gainParam.cancelScheduledValues(startSeconds)
      gainParam.setValueAtTime(gainParam.value, startSeconds)
      gainParam.linearRampToValueAtTime(targetGain, startSeconds + rampMs / 1000)
    } else {
      gainParam.value = targetGain
    }
    appliedDepthDb = depthDb
  }

  // Tira os ducks que já acabaram, aplica a profundidade do mais fundo que sobrou e agenda a próxima conferência
  function refresh() {
    clearTimer(timerId)
    timerId = null
    const nowMs = now()
    activeDucks = activeDucks.filter((duck) => duck.endsAtMs > nowMs)
    const deepestDb = activeDucks.reduce((deepest, duck) => Math.max(deepest, duck.depthDb), 0)
    if (deepestDb !== appliedDepthDb) rampGainTo(deepestDb)
    if (activeDucks.length > 0) {
      const nextEndMs = Math.min(...activeDucks.map((duck) => duck.endsAtMs))
      timerId = setTimer(refresh, nextEndMs - nowMs)
    }
  }

  return {
    // levelName: 'light', 'medium' ou 'strong'. Devolve false se o nome não existe.
    duck(levelName) {
      const level = MUSIC_DUCK_LEVELS[levelName]
      if (!level) return false
      activeDucks.push({ depthDb: level.depthDb, endsAtMs: now() + level.holdMs })
      refresh()
      return true
    },
    // Para tudo sem mexer no ganho (o áudio está sendo destruído)
    cancel() {
      clearTimer(timerId)
      timerId = null
      activeDucks = []
    },
    getDepthDb() {
      return appliedDepthDb
    },
  }
}
