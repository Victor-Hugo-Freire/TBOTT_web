import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { dbToGain, gainToDb } from '../src/audio/decibels.js'
import {
  createGameLimiter,
  createMasterCeiling,
  createPeakCeilingCurve,
  GAME_LIMITER_SETTINGS,
  MASTER_CEILING_CURVE_POINT_COUNT,
  MASTER_CEILING_KNEE_START_DBFS,
  MASTER_PEAK_CEILING_DBFS,
  readLimiterGainReductionDb,
} from '../src/audio/peakProtection.js'

const FLOAT32_TOLERANCE = 1e-6

function inputAt(index, pointCount) {
  return (index / (pointCount - 1)) * 2 - 1
}

describe('conversão de decibéis', () => {
  test('0 dB é ganho 1 e -6 dB é aproximadamente a metade', () => {
    assert.equal(dbToGain(0), 1)
    assert.ok(Math.abs(dbToGain(-6) - 0.5012) < 1e-4)
    assert.ok(Math.abs(gainToDb(dbToGain(-13.5)) - -13.5) < 1e-9)
  })
})

describe('teto de pico do master (curva do WaveShaper)', () => {
  const curve = createPeakCeilingCurve()
  const ceilingGain = dbToGain(MASTER_PEAK_CEILING_DBFS)
  const kneeStartGain = dbToGain(MASTER_CEILING_KNEE_START_DBFS)

  test('tem número ímpar de pontos e a entrada 0 sai 0', () => {
    assert.equal(curve.length, MASTER_CEILING_CURVE_POINT_COUNT)
    assert.equal(curve.length % 2, 1)
    assert.equal(curve[(curve.length - 1) / 2], 0)
  })

  test('nenhum ponto passa do teto de -1 dBFS, e as pontas (entrada ±1) também respeitam', () => {
    for (const value of curve) assert.ok(Math.abs(value) <= ceilingGain + FLOAT32_TOLERANCE, `ponto ${value} passa do teto`)
    assert.ok(curve[curve.length - 1] <= ceilingGain + FLOAT32_TOLERANCE)
    assert.ok(curve[0] >= -ceilingGain - FLOAT32_TOLERANCE)
  })

  test('abaixo do início do joelho o sinal passa sem nenhuma alteração', () => {
    let checkedPoints = 0
    for (let index = 0; index < curve.length; index++) {
      const input = inputAt(index, curve.length)
      if (Math.abs(input) > kneeStartGain) continue
      assert.ok(Math.abs(curve[index] - input) <= FLOAT32_TOLERANCE, `entrada ${input} saiu ${curve[index]}`)
      checkedPoints++
    }
    assert.ok(checkedPoints > curve.length * 0.6, 'deveria haver muitos pontos na parte reta')
  })

  test('é simétrica e nunca decresce', () => {
    for (let index = 0; index < curve.length; index++) {
      // === e não assert.equal: no ponto central a saída é 0 e o espelho dela é -0, que são o mesmo sinal
      assert.ok(curve[index] === -curve[curve.length - 1 - index], `ponto ${index} não é o espelho do ${curve.length - 1 - index}`)
      if (index > 0) assert.ok(curve[index] >= curve[index - 1])
    }
  })

  test('acima do joelho os picos são arredondados, e não cortados de uma vez', () => {
    const justAboveKnee = curve.findIndex((value, index) => index > curve.length / 2 && inputAt(index, curve.length) > kneeStartGain + 0.02)
    const inputJustAboveKnee = inputAt(justAboveKnee, curve.length)
    assert.ok(curve[justAboveKnee] < inputJustAboveKnee, 'o arredondamento deveria começar logo depois do joelho')
    assert.ok(curve[justAboveKnee] > kneeStartGain, 'e a saída ainda deveria crescer')
  })

  test('aceita outro teto e outra quantidade de pontos', () => {
    const lowerCeiling = createPeakCeilingCurve({ ceilingDb: -6, kneeStartDb: -9, pointCount: 257 })
    assert.equal(lowerCeiling.length, 257)
    for (const value of lowerCeiling) assert.ok(Math.abs(value) <= dbToGain(-6) + FLOAT32_TOLERANCE)
  })
})

describe('criação dos nós de proteção de pico', () => {
  const createParam = () => ({ value: 0 })

  test('o teto recebe a curva; sem WaveShaper no navegador, devolve null', () => {
    const ceilingNode = { curve: null }
    assert.equal(createMasterCeiling({ createWaveShaper: () => ceilingNode }), ceilingNode)
    assert.ok(ceilingNode.curve instanceof Float32Array)
    assert.equal(createMasterCeiling({}), null)
    assert.equal(createMasterCeiling({ createWaveShaper() { throw new Error('sem suporte') } }), null)
  })

  test('o limitador usa limiar em 0 dBFS, o único em que o ganho de compensação do compressor é 1', () => {
    const limiter = {
      threshold: createParam(), knee: createParam(), ratio: createParam(), attack: createParam(), release: createParam(),
    }
    assert.equal(createGameLimiter({ createDynamicsCompressor: () => limiter }), limiter)
    assert.equal(limiter.threshold.value, GAME_LIMITER_SETTINGS.thresholdDb)
    assert.equal(limiter.threshold.value, 0)
    assert.equal(limiter.knee.value, 0)
    assert.equal(limiter.ratio.value, GAME_LIMITER_SETTINGS.ratio)
    assert.equal(limiter.attack.value, GAME_LIMITER_SETTINGS.attackSeconds)
    assert.equal(limiter.release.value, GAME_LIMITER_SETTINGS.releaseSeconds)
    assert.equal(createGameLimiter({}), null)
  })
})

describe('leitura do quanto o limitador está segurando', () => {
  test('converte a redução negativa do navegador em dB positivos', () => {
    assert.equal(readLimiterGainReductionDb({ reduction: -4.2 }), 4.2)
    assert.equal(readLimiterGainReductionDb({ reduction: { value: -3 } }), 3)
  })

  test('devolve 0 quando não segura nada ou quando não há limitador', () => {
    assert.equal(readLimiterGainReductionDb({ reduction: 0 }), 0)
    assert.equal(readLimiterGainReductionDb({ reduction: 1.5 }), 0)
    assert.equal(readLimiterGainReductionDb({ reduction: Number.NaN }), 0)
    assert.equal(readLimiterGainReductionDb({}), 0)
    assert.equal(readLimiterGainReductionDb(null), 0)
  })
})
