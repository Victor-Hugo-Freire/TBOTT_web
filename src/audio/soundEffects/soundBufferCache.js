// Gera cada som do catálogo uma vez por AudioContext e guarda o AudioBuffer. Tocar de novo só cria uma fonte que
// reaproveita o buffer: a síntese sai do quadro do jogo (os sons antigos levavam de 2 a 22 ms por toque).
//
// Todo som é normalizado com o pico em SOUND_PEAK_TARGET_DBFS antes de guardar: o nível na mixagem é decidido só
// pelo volumeDb do catálogo, e nenhum som isolado passa de -1 dBFS (o volumeDb nunca é positivo).
// - Entrada com camadas ZzFX: as camadas são somadas (cada uma no seu deslocamento `em`) a 44,1 kHz, sem a
//   aleatoriedade de frequência do ZzFX (a variação entra em cada toque, como no ZZFXSound da lib).
// - Entrada legada: o som antigo é gerado uma vez, sempre a LEGACY_RENDER_SAMPLE_RATE_HZ e com um sorteio fixo (veja
//   abaixo). Gerado na taxa da placa, o mesmo som saía até 2,7 dB diferente entre 44,1 e 48 kHz; o navegador converte
//   a taxa na reprodução, como faz com a música.

import { dbToGain } from '../decibels.js'
import { generateZzfxSamples, ZZFX_SAMPLE_RATE_HZ } from '../zzfxGenerator.js'
import { findLegacySoundRecipe } from './legacySoundRecipes.js'

export const SOUND_PEAK_TARGET_DBFS = -1
export const LEGACY_RENDER_SAMPLE_RATE_HZ = 48000

const ZZFX_RANDOMNESS_PARAMETER_INDEX = 1

// Os sons antigos sorteiam a fase de cada parcial e o ruído (Math.random) a cada geração, e o RMS chegava a mudar
// 4 dB de uma geração para outra: o nível calibrado no catálogo não valeria. Por isso cada um é gerado com um sorteio
// fixo, derivado do nome dele: o mesmo som em toda sessão e na medição (npm run efeitos:medir).
// A troca do Math.random dura só a geração, que é síncrona: nenhum outro código roda nesse meio-tempo.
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

// Hash FNV-1a de 32 bits: o mesmo texto dá sempre a mesma semente
const FNV_OFFSET_BASIS = 0x811c9dc5
const FNV_PRIME = 0x01000193
function seedFromText(text) {
  let hash = FNV_OFFSET_BASIS
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), FNV_PRIME)
  return hash >>> 0
}

function renderWithFixedRandom(seedText, render) {
  const originalRandom = Math.random
  Math.random = createSeededRandom(seedFromText(seedText))
  try {
    return render()
  } finally {
    Math.random = originalRandom
  }
}

// Soma as camadas ZzFX de uma entrada num só som (mono, 44,1 kHz)
export function renderZzfxLayers(layers) {
  const renderedLayers = layers.map(({ zzfx, em = 0 }) => {
    const parameters = [...zzfx]
    parameters[ZZFX_RANDOMNESS_PARAMETER_INDEX] = 0
    return { offset: Math.round(em * ZZFX_SAMPLE_RATE_HZ), samples: generateZzfxSamples(parameters) }
  })
  const length = Math.max(0, ...renderedLayers.map(({ offset, samples }) => offset + samples.length))
  const mixed = new Float32Array(length)
  for (const { offset, samples } of renderedLayers) {
    for (let index = 0; index < samples.length; index++) mixed[offset + index] += samples[index]
  }
  return mixed
}

// As amostras de uma entrada do catálogo e a taxa delas: { samples, sampleRate }
export function renderSoundEntry(entry, context, { findLegacyRecipe = findLegacySoundRecipe } = {}) {
  if (entry.camadas) return { samples: renderZzfxLayers(entry.camadas), sampleRate: ZZFX_SAMPLE_RATE_HZ }
  const createLegacySource = findLegacyRecipe(entry.legado)
  if (!createLegacySource) throw new Error(`Som antigo não encontrado: ${entry.legado}`)
  // O som antigo lê a taxa do contexto que recebe: este contexto empresta os nós do verdadeiro, mas diz 48 kHz
  const contextAtLegacyRate = {
    sampleRate: LEGACY_RENDER_SAMPLE_RATE_HZ,
    createBuffer: (channelCount, length, sampleRate) => context.createBuffer(channelCount, length, sampleRate),
    createBufferSource: () => context.createBufferSource(),
  }
  const { buffer } = renderWithFixedRandom(entry.legado, () => createLegacySource(contextAtLegacyRate))
  return { samples: Float32Array.from(buffer.getChannelData(0)), sampleRate: LEGACY_RENDER_SAMPLE_RATE_HZ }
}

// Cópia das amostras com o pico em peakDbfs (som mudo volta como está)
export function normalizePeak(samples, peakDbfs = SOUND_PEAK_TARGET_DBFS) {
  let peak = 0
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
  if (peak === 0) return Float32Array.from(samples)
  const gain = dbToGain(peakDbfs) / peak
  return samples.map((sample) => sample * gain)
}

// Tempo ocioso do navegador (ou o próximo ciclo, onde não existe): a geração no aquecimento não disputa o quadro
function scheduleIdleTask(task) {
  if (typeof globalThis.requestIdleCallback === 'function') globalThis.requestIdleCallback(task)
  else setTimeout(task, 0)
}

// catalog: o de soundCatalog.js (catalog.entries é um Map de id → entrada)
export function createSoundBufferCache({ catalog, findLegacyRecipe = findLegacySoundRecipe, scheduleIdle = scheduleIdleTask }) {
  const buffersByContext = new WeakMap()

  function getContextBuffers(context) {
    let buffers = buffersByContext.get(context)
    if (!buffers) {
      buffers = new Map()
      buffersByContext.set(context, buffers)
    }
    return buffers
  }

  function buildBuffer(context, id) {
    const entry = catalog.entries.get(id)
    if (!entry) return null
    const { samples, sampleRate } = renderSoundEntry(entry, context, { findLegacyRecipe })
    const normalized = normalizePeak(samples)
    const buffer = context.createBuffer(1, normalized.length, sampleRate)
    buffer.getChannelData(0).set(normalized)
    return buffer
  }

  // O buffer do som, gerado agora se o aquecimento ainda não chegou nele (uma vez só por contexto)
  function getBuffer(context, id) {
    const buffers = getContextBuffers(context)
    if (!buffers.has(id)) buffers.set(id, buildBuffer(context, id))
    return buffers.get(id)
  }

  // Gera os sons pedidos aos poucos, um por vez de tempo ocioso. Resolve com quantos foram gerados agora.
  // Um som com defeito não para o aquecimento: ele tenta de novo no primeiro toque.
  function warm(context, ids) {
    const buffers = getContextBuffers(context)
    const pending = ids.filter((id) => catalog.entries.has(id) && !buffers.has(id))
    return new Promise((resolve) => {
      let builtCount = 0
      const buildNext = () => {
        const id = pending.shift()
        if (id === undefined) {
          resolve(builtCount)
          return
        }
        if (!buffers.has(id)) {
          try {
            buffers.set(id, buildBuffer(context, id))
            builtCount++
          } catch { /* fica para o primeiro toque */ }
        }
        scheduleIdle(buildNext)
      }
      scheduleIdle(buildNext)
    })
  }

  return {
    getBuffer,
    hasBuffer: (context, id) => getContextBuffers(context).has(id),
    warm,
  }
}
