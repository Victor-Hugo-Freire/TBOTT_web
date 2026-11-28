import assert from 'node:assert/strict'
import { before, describe, test } from 'node:test'
import {
  createZzfxAudioSource,
  generateZzfxSamples,
  validateZzfxSamples,
  ZZFX_SAMPLE_RATE_HZ,
} from '../src/audio/zzfxGenerator.js'
import { createZzfxmAudioSource, generateZzfxMusicSamples } from '../src/audio/zzfxmGenerator.js'
import { FAIXAS_COMPOSTAS } from '../src/audio/music/faixas.js'
import { obterFaixa } from '../src/audio/music/musicas.js'
import {
  ZZFX_ATTACK,
  ZZFX_COLLECT,
  ZZFX_DAMAGE,
  ZZFX_INTERFACE,
  ZZFXM_EXPERIMENTAL_SONG,
} from '../src/data/zzfxExperimentalPresets.js'

// Compara o gerador do projeto (src/audio/zzfxGenerator.js) com o buildSamples do pacote zzfx@1.4.0,
// byte a byte. O pacote cria um AudioContext ao ser carregado, então o teste põe um falso só durante o import.

// A única aleatoriedade do ZzFX é a variação da frequência (parâmetro "randomness"): com o sorteio fixo, as duas
// implementações recebem o mesmo número e o resultado tem que ser idêntico.
const FIXED_RANDOM_VALUE = 0.73
const FUZZ_CASE_COUNT = 150
const FUZZ_SEED = 20261128
const SAMPLE_RATE_OF_A_48_KHZ_SOUND_CARD = 48000
// A trilha tem 44 instrumentos diferentes (323 usos); abaixo deste piso o teste não está olhando a trilha de verdade
const MINIMUM_DISTINCT_INSTRUMENTS_IN_TRACKS = 30

// Ordem dos 21 parâmetros do ZzFX 1.4.0 (a mesma da lib e do designer em killedbyapixel.github.io/ZzFX)
const PARAMETER_INDEX = {
  volume: 0, randomness: 1, frequency: 2, attack: 3, sustain: 4, release: 5, shape: 6, shapeCurve: 7,
  slide: 8, deltaSlide: 9, pitchJump: 10, pitchJumpTime: 11, repeatTime: 12, noise: 13, modulation: 14,
  bitCrush: 15, delay: 16, sustainVolume: 17, decay: 18, tremolo: 19, filter: 20,
}

const NEUTRAL_PARAMETERS = [1, 0, 220, 0.01, 0.04, 0.08, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0]

function parametersWith(overrides) {
  const parameters = [...NEUTRAL_PARAMETERS]
  for (const [name, value] of Object.entries(overrides)) parameters[PARAMETER_INDEX[name]] = value
  return parameters
}

const FEATURE_CASES = [
  ...[0, 1, 2, 3, 4, 5].map((shape) => ({ name: `forma de onda ${shape}`, parameters: parametersWith({ shape, randomness: 0.1 }) })),
  { name: 'curva da forma 0,4', parameters: parametersWith({ shape: 0, shapeCurve: 0.4 }) },
  { name: 'onda quadrada com ciclo de 30%', parameters: parametersWith({ shape: 5, shapeCurve: 0.6 }) },
  { name: 'slide e slide acelerado', parameters: parametersWith({ slide: 2.5, deltaSlide: -1.2 }) },
  { name: 'salto de altura', parameters: parametersWith({ pitchJump: 180, pitchJumpTime: 0.05 }) },
  { name: 'repetição com salto de altura', parameters: parametersWith({ repeatTime: 0.04, pitchJump: 120, pitchJumpTime: 0.01, slide: 1 }) },
  { name: 'repetição com tremolo', parameters: parametersWith({ repeatTime: 0.03, tremolo: 0.6 }) },
  { name: 'ruído', parameters: parametersWith({ noise: 0.7 }) },
  { name: 'modulação', parameters: parametersWith({ modulation: 12 }) },
  { name: 'bitcrush', parameters: parametersWith({ bitCrush: 0.3 }) },
  { name: 'eco com volume 1', parameters: parametersWith({ delay: 0.03, volume: 1 }) },
  { name: 'eco com volume menor que 1', parameters: parametersWith({ delay: 0.03, volume: 0.5 }) },
  { name: 'eco com volume maior que 1', parameters: parametersWith({ delay: 0.02, volume: 1.6 }) },
  { name: 'decay com volume de sustentação', parameters: parametersWith({ decay: 0.04, sustainVolume: 0.4 }) },
  { name: 'filtro passa-baixa', parameters: parametersWith({ filter: -900, noise: 0.5 }) },
  { name: 'filtro passa-alta', parameters: parametersWith({ filter: 900, shape: 2 }) },
  {
    name: 'todos os recursos juntos',
    parameters: parametersWith({
      volume: 0.8, randomness: 0.15, shape: 1, shapeCurve: 1.4, slide: -1, deltaSlide: 0.5, pitchJump: 90,
      pitchJumpTime: 0.02, repeatTime: 0.05, noise: 0.2, modulation: 6, bitCrush: 0.1, delay: 0.015,
      sustainVolume: 0.7, decay: 0.02, tremolo: 0.3, filter: -1500,
    }),
  },
  { name: 'array vazio (tudo no padrão)', parameters: [] },
  { name: 'array esparso, como o designer gera', parameters: [, , , , 0.1, , , , 9] }, // eslint-disable-line no-sparse-arrays
  { name: 'preset de ataque', parameters: ZZFX_ATTACK },
  { name: 'preset de dano', parameters: ZZFX_DAMAGE },
  { name: 'preset de coleta', parameters: ZZFX_COLLECT },
  { name: 'preset de interface', parameters: ZZFX_INTERFACE },
]

// Gerador pseudoaleatório com semente (mulberry32): os mesmos casos em toda execução
function createSeededRandom(seed) {
  let state = seed >>> 0
  return () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = state
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
}

// Sons curtos (até ~0,25 s) com todos os parâmetros sorteados em faixas que o designer usa
function createFuzzCases() {
  const random = createSeededRandom(FUZZ_SEED)
  const between = (min, max) => min + random() * (max - min)
  const sometimes = (probability, value) => (random() < probability ? value : 0)
  return Array.from({ length: FUZZ_CASE_COUNT }, (_, index) => ({
    name: `sorteio ${index + 1}`,
    parameters: parametersWith({
      volume: between(0.1, 1.5),
      randomness: between(0, 0.2),
      frequency: between(40, 2500),
      attack: sometimes(0.7, between(0, 0.03)),
      decay: sometimes(0.5, between(0, 0.05)),
      sustain: between(0, 0.08),
      release: between(0.01, 0.1),
      shape: Math.floor(between(0, 6)),
      shapeCurve: between(0.3, 3),
      slide: sometimes(0.5, between(-3, 3)),
      deltaSlide: sometimes(0.3, between(-2, 2)),
      pitchJump: sometimes(0.4, between(-300, 300)),
      pitchJumpTime: sometimes(0.4, between(0, 0.1)),
      repeatTime: sometimes(0.4, between(0.01, 0.1)),
      noise: sometimes(0.5, between(0, 1)),
      modulation: sometimes(0.3, between(0, 30)),
      bitCrush: sometimes(0.3, between(0, 0.5)),
      delay: sometimes(0.4, between(0.005, 0.04)),
      sustainVolume: between(0, 1),
      tremolo: sometimes(0.4, between(0, 1)),
      filter: sometimes(0.5, between(-2000, 2000)),
    }),
  }))
}

function withFixedRandom(run) {
  const originalRandom = Math.random
  Math.random = () => FIXED_RANDOM_VALUE
  try {
    return run()
  } finally {
    Math.random = originalRandom
  }
}

function findFirstDifferentIndex(samplesA, samplesB) {
  const length = Math.min(samplesA.length, samplesB.length)
  for (let index = 0; index < length; index++) {
    if (!Object.is(samplesA[index], samplesB[index])) return index
  }
  return samplesA.length === samplesB.length ? -1 : length
}

describe('o gerador ZzFX do projeto é idêntico ao do pacote zzfx@1.4.0', () => {
  let buildSamplesWithLibrary

  before(async () => {
    const originalAudioContext = globalThis.AudioContext
    globalThis.AudioContext = class FakeAudioContext {}
    try {
      const { ZZFX } = await import('zzfx/ZzFX.js')
      buildSamplesWithLibrary = (parameters) => ZZFX.buildSamples(...parameters)
    } finally {
      if (originalAudioContext === undefined) delete globalThis.AudioContext
      else globalThis.AudioContext = originalAudioContext
    }
  })

  function assertSameAsLibrary(parameters, description) {
    const fromProject = withFixedRandom(() => generateZzfxSamples(parameters))
    const fromLibrary = withFixedRandom(() => buildSamplesWithLibrary(parameters))
    const firstDifference = findFirstDifferentIndex(fromProject, fromLibrary)
    assert.equal(
      firstDifference,
      -1,
      `${description}: primeira amostra diferente no índice ${firstDifference} `
      + `(projeto ${fromProject[firstDifference]}, pacote ${fromLibrary[firstDifference]}; `
      + `tamanhos ${fromProject.length} e ${fromLibrary.length})`,
    )
  }

  for (const { name, parameters } of FEATURE_CASES) {
    test(`recurso: ${name}`, () => assertSameAsLibrary(parameters, name))
  }

  test(`${FUZZ_CASE_COUNT} combinações sorteadas de parâmetros`, () => {
    for (const { name, parameters } of createFuzzCases()) assertSameAsLibrary(parameters, name)
  })

  test('todos os instrumentos da trilha, na altura base e uma oitava acima', () => {
    const instrumentsByKey = new Map()
    for (const id of FAIXAS_COMPOSTAS) {
      const { corpo, intro } = obterFaixa(id)
      for (const song of [corpo, intro]) {
        for (const instrument of song?.[0] ?? []) {
          if (Array.isArray(instrument)) instrumentsByKey.set(JSON.stringify(instrument), instrument)
        }
      }
    }
    assert.ok(
      instrumentsByKey.size >= MINIMUM_DISTINCT_INSTRUMENTS_IN_TRACKS,
      `a trilha tinha 44 instrumentos diferentes e agora tem ${instrumentsByKey.size}: o teste deixou de percorrer a trilha inteira?`,
    )

    for (const instrument of instrumentsByKey.values()) {
      for (const octaveMultiplier of [1, 2]) {
        const parameters = [...instrument]
        parameters[PARAMETER_INDEX.frequency] = (parameters[PARAMETER_INDEX.frequency] || 220) * octaveMultiplier
        assertSameAsLibrary(parameters, `instrumento ${JSON.stringify(instrument)} ×${octaveMultiplier}`)
      }
    }
  })

  test('volume 0 dá silêncio (o pacote divide o eco por zero e devolve NaN; aqui não)', () => {
    const samples = generateZzfxSamples(parametersWith({ volume: 0, delay: 0.02 }))
    assert.equal(validateZzfxSamples(samples), true)
    assert.ok(samples.every((sample) => sample === 0))
  })
})

describe('taxa de amostragem dos buffers', () => {
  function createContextWithSampleRate(sampleRate) {
    return {
      sampleRate,
      createBuffer(channelCount, length, bufferSampleRate) {
        const channels = Array.from({ length: channelCount }, () => new Float32Array(length))
        return { length, sampleRate: bufferSampleRate, numberOfChannels: channelCount, getChannelData: (index) => channels[index] }
      },
      createBufferSource() { return { buffer: null } },
    }
  }

  test('o efeito ZzFX é declarado a 44,1 kHz mesmo numa placa de 48 kHz', () => {
    const context = createContextWithSampleRate(SAMPLE_RATE_OF_A_48_KHZ_SOUND_CARD)
    const { buffer } = createZzfxAudioSource(context, ZZFX_ATTACK)
    assert.equal(buffer.sampleRate, ZZFX_SAMPLE_RATE_HZ)
  })

  test('a música ZzFXM é gerada e declarada a 44,1 kHz mesmo numa placa de 48 kHz', () => {
    const context = createContextWithSampleRate(SAMPLE_RATE_OF_A_48_KHZ_SOUND_CARD)
    const { buffer } = createZzfxmAudioSource(context, ZZFXM_EXPERIMENTAL_SONG)
    const expectedLength = generateZzfxMusicSamples(ZZFXM_EXPERIMENTAL_SONG, ZZFX_SAMPLE_RATE_HZ)[0].length
    assert.equal(buffer.sampleRate, ZZFX_SAMPLE_RATE_HZ)
    assert.equal(buffer.length, expectedLength)
  })
})
