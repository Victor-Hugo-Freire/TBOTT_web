// Proteção contra picos: o limitador do barramento dos efeitos do jogo e o teto de pico do master.
//
// Duas camadas, cada uma com uma função:
// 1. Limitador do barramento do jogo (DynamicsCompressorNode): segura a SOMA dos efeitos quando muitos tocam
//    juntos. Fica antes do volume das Opções, então enxerga o nível do catálogo, e não o do volume do jogador.
//    Se ele segurar mais de GAME_LIMITER_ALERT_DB numa sala cheia normal, os volumes do catálogo estão altos:
//    baixa-se o catálogo, e não se aperta o limitador.
//    O limiar é 0 dBFS de propósito: o DynamicsCompressorNode aplica sozinho um ganho de compensação calculado
//    pela curva (a cadeia da música tem um de ~4 dB, veja masterizacao.js). Com o limiar em 0 dBFS e joelho 0,
//    esse ganho é exatamente 1, então nada que fica abaixo do limiar muda de nível.
// 2. Teto do master (WaveShaperNode): garante, por conta, que nenhuma amostra do que sai (música, efeitos e
//    interface somados) passa de MASTER_PEAK_CEILING_DBFS. Abaixo de MASTER_CEILING_KNEE_START_DBFS o sinal passa
//    sem nenhuma alteração; entre os dois valores os picos são arredondados.

import { dbToGain } from './decibels.js'

export const GAME_LIMITER_SETTINGS = Object.freeze({
  thresholdDb: 0,
  kneeDb: 0,
  ratio: 20,
  attackSeconds: 0.003,
  releaseSeconds: 0.12,
})

// Redução acima da qual o catálogo de sons está alto demais (regra do Victor, 2026-11-28)
export const GAME_LIMITER_ALERT_DB = 3

export const MASTER_PEAK_CEILING_DBFS = -1
export const MASTER_CEILING_KNEE_START_DBFS = -3
// Número ímpar de pontos: o ponto do meio é a entrada 0, que tem que sair 0
export const MASTER_CEILING_CURVE_POINT_COUNT = 4097

// Curva do WaveShaperNode: o ponto i representa a entrada de -1 a +1. Entradas fora de ±1 usam o último ponto, que
// também respeita o teto.
// - até kneeStartDb: identidade (saída = entrada);
// - acima: kneeStart + (teto - kneeStart) * tanh((|x| - kneeStart) / (teto - kneeStart)). A derivada é 1 no começo
//   do joelho (sem quina) e a saída nunca passa do teto.
export function createPeakCeilingCurve({
  ceilingDb = MASTER_PEAK_CEILING_DBFS,
  kneeStartDb = MASTER_CEILING_KNEE_START_DBFS,
  pointCount = MASTER_CEILING_CURVE_POINT_COUNT,
} = {}) {
  const ceiling = dbToGain(ceilingDb)
  const kneeStart = dbToGain(kneeStartDb)
  const kneeSpan = ceiling - kneeStart
  const curve = new Float32Array(pointCount)
  for (let index = 0; index < pointCount; index++) {
    const input = (index / (pointCount - 1)) * 2 - 1
    const magnitude = Math.abs(input)
    const output = magnitude <= kneeStart
      ? magnitude
      : kneeStart + kneeSpan * Math.tanh((magnitude - kneeStart) / kneeSpan)
    curve[index] = Math.sign(input) * output
  }
  return curve
}

// Navegador sem suporte (ou contexto de teste): devolve null e quem chama liga direto ao próximo nó
export function createGameLimiter(context) {
  if (typeof context?.createDynamicsCompressor !== 'function') return null
  try {
    const limiter = context.createDynamicsCompressor()
    limiter.threshold.value = GAME_LIMITER_SETTINGS.thresholdDb
    limiter.knee.value = GAME_LIMITER_SETTINGS.kneeDb
    limiter.ratio.value = GAME_LIMITER_SETTINGS.ratio
    limiter.attack.value = GAME_LIMITER_SETTINGS.attackSeconds
    limiter.release.value = GAME_LIMITER_SETTINGS.releaseSeconds
    return limiter
  } catch {
    return null
  }
}

export function createMasterCeiling(context) {
  if (typeof context?.createWaveShaper !== 'function') return null
  try {
    const ceiling = context.createWaveShaper()
    ceiling.curve = createPeakCeilingCurve()
    return ceiling
  } catch {
    return null
  }
}

// Quanto o limitador está segurando agora, em dB positivos (0 = não está segurando nada).
// O DynamicsCompressorNode informa a redução em dB negativos; navegadores antigos a expõem como AudioParam.
export function readLimiterGainReductionDb(limiter) {
  const reduction = limiter?.reduction
  const decibels = typeof reduction === 'number' ? reduction : reduction?.value
  return Number.isFinite(decibels) ? Math.max(0, -decibels) : 0
}
