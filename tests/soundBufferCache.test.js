import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { dbToGain } from '../src/audio/decibels.js'
import {
  createSoundBufferCache,
  LEGACY_RENDER_SAMPLE_RATE_HZ,
  normalizePeak,
  renderSoundEntry,
  renderZzfxLayers,
  SOUND_PEAK_TARGET_DBFS,
} from '../src/audio/soundEffects/soundBufferCache.js'
import { createSoundCatalog } from '../src/audio/soundEffects/soundCatalog.js'
import { generateZzfxSamples, ZZFX_SAMPLE_RATE_HZ } from '../src/audio/zzfxGenerator.js'

const PEAK_TOLERANCE = 1e-6

function createRenderContext(sampleRate = 44100) {
  const created = { buffers: 0 }
  return {
    sampleRate,
    created,
    createBuffer(channelCount, length, bufferSampleRate) {
      created.buffers += 1
      const channels = Array.from({ length: channelCount }, () => new Float32Array(length))
      return { length, sampleRate: bufferSampleRate, numberOfChannels: channelCount, getChannelData: (index) => channels[index] }
    },
    createBufferSource() { return { buffer: null } },
  }
}

function peakOf(samples) {
  let peak = 0
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
  return peak
}

const ZZFX_ENTRY = Object.freeze({
  volumeDb: -10,
  camadas: [{ zzfx: [1, 0.5, 330, 0, 0.01, 0.05] }, { zzfx: [0.5, 0, 900, 0, 0, 0.03], em: 0.01 }],
  intencao: 'teste', categoria: 'jogo', camadaDaMixagem: 'mundo', prioridade: 50,
  variacao: { pitch: 0, volume: 0 }, intervaloMs: 0, vozes: 2, pan: 0,
})
const LEGACY_ENTRY = Object.freeze({ ...ZZFX_ENTRY, camadas: undefined, legado: 'room-door-open' })

describe('geração dos sons do catálogo', () => {
  test('as camadas ZzFX são somadas, cada uma no seu deslocamento, a 44,1 kHz', () => {
    const mixed = renderZzfxLayers(ZZFX_ENTRY.camadas)
    const first = generateZzfxSamples([1, 0, 330, 0, 0.01, 0.05])
    const second = generateZzfxSamples([0.5, 0, 900, 0, 0, 0.03])
    const offset = Math.round(0.01 * ZZFX_SAMPLE_RATE_HZ)

    assert.equal(mixed.length, Math.max(first.length, offset + second.length))
    assert.equal(mixed[5], first[5]) // antes da segunda camada começar
    assert.ok(Math.abs(mixed[offset + 3] - (first[offset + 3] + second[3])) < 1e-6)
  })

  test('a aleatoriedade de frequência do ZzFX não entra na geração: o mesmo som sai sempre igual', () => {
    const first = renderZzfxLayers(ZZFX_ENTRY.camadas)
    const second = renderZzfxLayers(ZZFX_ENTRY.camadas)
    assert.equal(Buffer.compare(Buffer.from(first.buffer), Buffer.from(second.buffer)), 0)
  })

  test('o som antigo sai igual em toda geração e sempre a 48 kHz, qualquer que seja a placa', () => {
    const at44 = renderSoundEntry(LEGACY_ENTRY, createRenderContext(44100))
    const at48 = renderSoundEntry(LEGACY_ENTRY, createRenderContext(48000))
    const again = renderSoundEntry(LEGACY_ENTRY, createRenderContext(44100))

    assert.equal(at44.sampleRate, LEGACY_RENDER_SAMPLE_RATE_HZ)
    assert.equal(Buffer.compare(Buffer.from(at44.samples.buffer), Buffer.from(at48.samples.buffer)), 0)
    assert.equal(Buffer.compare(Buffer.from(at44.samples.buffer), Buffer.from(again.samples.buffer)), 0)
  })

  test('a geração do som antigo devolve o Math.random do jeito que estava', () => {
    const originalRandom = Math.random
    renderSoundEntry(LEGACY_ENTRY, createRenderContext())
    assert.equal(Math.random, originalRandom)
  })

  test('som antigo que não existe dá erro claro', () => {
    assert.throws(() => renderSoundEntry({ ...LEGACY_ENTRY, legado: 'room-nao-existe' }, createRenderContext()), /room-nao-existe/)
  })

  test('a normalização põe o pico em -1 dBFS, sem mexer na entrada, e o silêncio continua silêncio', () => {
    const samples = new Float32Array([0, 0.25, -0.5, 0.1])
    const normalized = normalizePeak(samples)

    assert.ok(Math.abs(peakOf(normalized) - dbToGain(SOUND_PEAK_TARGET_DBFS)) < PEAK_TOLERANCE)
    assert.equal(samples[2], -0.5)
    assert.deepEqual([...normalizePeak(new Float32Array(3))], [0, 0, 0])
  })
})

describe('cache de buffers por contexto', () => {
  const catalog = createSoundCatalog({ world: { 'world.door.open': LEGACY_ENTRY, 'world.zzfx-test': ZZFX_ENTRY } })

  test('gera cada som uma vez por contexto e devolve sempre o mesmo buffer, com pico em -1 dBFS', () => {
    const cache = createSoundBufferCache({ catalog })
    const context = createRenderContext()

    const first = cache.getBuffer(context, 'world.door.open')
    const second = cache.getBuffer(context, 'world.door.open')

    assert.equal(first, second)
    assert.equal(context.created.buffers, 2) // o do som antigo (dentro da receita) e o normalizado, só uma vez
    assert.ok(Math.abs(peakOf(first.getChannelData(0)) - dbToGain(SOUND_PEAK_TARGET_DBFS)) < PEAK_TOLERANCE)
  })

  test('outro contexto (o áudio recriado) gera de novo', () => {
    const cache = createSoundBufferCache({ catalog })
    const firstContext = createRenderContext()
    const secondContext = createRenderContext()
    assert.notEqual(cache.getBuffer(firstContext, 'world.zzfx-test'), cache.getBuffer(secondContext, 'world.zzfx-test'))
  })

  test('o buffer do ZzFX é declarado a 44,1 kHz, e não na taxa do contexto', () => {
    const cache = createSoundBufferCache({ catalog })
    assert.equal(cache.getBuffer(createRenderContext(48000), 'world.zzfx-test').sampleRate, ZZFX_SAMPLE_RATE_HZ)
  })

  test('id fora do catálogo devolve null', () => {
    const cache = createSoundBufferCache({ catalog })
    assert.equal(cache.getBuffer(createRenderContext(), 'world.nao-existe'), null)
  })

  test('o aquecimento gera um som por vez de tempo ocioso e pula o que já existe', async () => {
    const idleTasks = []
    const cache = createSoundBufferCache({ catalog, scheduleIdle: (task) => idleTasks.push(task) })
    const context = createRenderContext()
    cache.getBuffer(context, 'world.door.open')

    const warming = cache.warm(context, ['world.door.open', 'world.zzfx-test', 'world.nao-existe'])
    assert.equal(cache.hasBuffer(context, 'world.zzfx-test'), false, 'nada é gerado antes do tempo ocioso')
    while (idleTasks.length > 0) idleTasks.shift()()

    assert.equal(await warming, 1)
    assert.equal(cache.hasBuffer(context, 'world.zzfx-test'), true)
  })

  test('um som com defeito não para o aquecimento dos outros', async () => {
    const brokenCatalog = createSoundCatalog({
      world: { 'world.broken': { ...LEGACY_ENTRY, legado: 'room-nao-existe' }, 'world.zzfx-test': ZZFX_ENTRY },
    })
    const cache = createSoundBufferCache({ catalog: brokenCatalog, scheduleIdle: (task) => task() })
    const context = createRenderContext()

    assert.equal(await cache.warm(context, ['world.broken', 'world.zzfx-test']), 1)
    assert.equal(cache.hasBuffer(context, 'world.zzfx-test'), true)
  })
})
