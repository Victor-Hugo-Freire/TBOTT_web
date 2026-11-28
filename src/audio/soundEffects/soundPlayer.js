// Toca os sons do catálogo por id, pelo AudioManager. É o único caminho dos efeitos sonoros: nada do jogo chama o
// ZzFX nem o AudioManager com nomes soltos.
//
// Em cada toque, a partir da entrada do catálogo:
// - volume: volumeDb da entrada × uma variação sorteada de até ±variacao.volume × o volume pedido pelo toque;
// - pitch (velocidade): o pitch pedido × uma variação de até ±variacao.pitch;
// - pan: a posição x na sala (stereoPanFromRoomX) × o pan da entrada;
// - duck: se a entrada tem duck e o som tocou, a música abaixa (musicDucking.js).
// Sem variação (useVariation: false), o volume e o pitch ficam no centro da entrada: é assim que a prévia do volume
// nas Opções toca, para o jogador comparar um toque com o outro.
// A prioridade, o limite de vozes, o intervalo mínimo e o barramento vão no registro de cada id no AudioManager.

import { EFFECT_BUS } from '../AudioManager.js'
import { dbToGain } from '../decibels.js'
import { stereoPanFromRoomX } from './stereoPanFromRoomX.js'

const BUS_BY_CATEGORY = Object.freeze({ jogo: EFFECT_BUS.GAME, interface: EFFECT_BUS.INTERFACE })

export function createSoundPlayer({ audioManager, catalog, bufferCache, random = Math.random }) {
  const varied = (amount) => 1 + (random() * 2 - 1) * amount

  function createSourceFor(id) {
    return (context) => {
      const buffer = bufferCache.getBuffer(context, id)
      if (!buffer) return null
      const source = context.createBufferSource()
      source.buffer = buffer
      return source
    }
  }

  function register() {
    for (const [id, entry] of catalog.entries) {
      audioManager.registerEffect(id, createSourceFor(id), {
        maxVoices: entry.vozes,
        cooldownMs: entry.intervaloMs,
        priority: entry.prioridade,
        bus: BUS_BY_CATEGORY[entry.categoria],
      })
    }
  }

  function unregister() {
    for (const id of catalog.entries.keys()) audioManager.unregisterEffect(id)
  }

  // x: posição na sala (sem ela, o som fica no centro). volume e pitch multiplicam os do catálogo.
  // useVariation: false toca sem sorteio; ignoreCooldown: true não espera o intervalo mínimo da entrada.
  function play(id, { x, volume = 1, pitch = 1, useVariation = true, ignoreCooldown = false } = {}) {
    const entry = catalog.entries.get(id)
    if (!entry) return { played: false, reason: 'unknown-sound' }
    const variation = (amount) => (useVariation ? varied(amount) : 1)
    const result = audioManager.playEffect(id, {
      volume: dbToGain(entry.volumeDb) * variation(entry.variacao.volume) * volume,
      pitch: pitch * variation(entry.variacao.pitch),
      pan: stereoPanFromRoomX(x) * entry.pan,
      ...(ignoreCooldown ? { ignoreCooldown: true } : {}),
    })
    if (result.played && entry.duck) audioManager.duckMusic(entry.duck)
    return result
  }

  // Toca pelo nome antigo (AudioEffects/), para o que ainda vem da comparação de estado do jogo
  function playLegacy(legacyName, options) {
    const id = catalog.idByLegacyName.get(legacyName)
    if (!id) return { played: false, reason: 'unknown-legacy-sound' }
    return play(id, options)
  }

  // Corta na hora todas as vozes do id (a prévia do volume: o toque novo corta o anterior, e sair da tela corta tudo)
  function stop(id) {
    if (!catalog.entries.has(id)) return
    audioManager.stopEffect(id, { fade: true })
  }

  // Gera os buffers no tempo ocioso (todos, se não disser quais). Sem áudio destravado ainda, não faz nada.
  function warm(ids = [...catalog.entries.keys()]) {
    const context = audioManager.getAudioContext()
    if (!context) return Promise.resolve(0)
    return bufferCache.warm(context, ids)
  }

  return { register, unregister, play, playLegacy, stop, warm }
}
