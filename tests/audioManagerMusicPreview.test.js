import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { AudioManager } from '../src/audio/AudioManager.js'

const SECONDS_TOLERANCE = 1e-9

function createParam(value = 0) {
  return {
    value,
    events: [],
    cancelScheduledValues(time) { this.events.push({ type: 'cancel', time }) },
    setValueAtTime(newValue, time) { this.events.push({ type: 'set', value: newValue, time }); this.value = newValue },
    linearRampToValueAtTime(newValue, time) { this.events.push({ type: 'ramp', value: newValue, time }); this.value = newValue },
  }
}

// Contexto falso com a cadeia do master inteira (filtros, compressor e a reverb de sala), que guarda cada nó
function createMusicContext() {
  const nodes = []
  const createNode = (kind, extra = {}) => {
    const node = {
      kind,
      connections: [],
      connect(target) { this.connections.push(target); return target },
      disconnect() { this.connections = [] },
      ...extra,
    }
    nodes.push(node)
    return node
  }
  return {
    state: 'running',
    currentTime: 2,
    sampleRate: 8000,
    nodes,
    destination: createNode('destination'),
    createGain: () => createNode('gain', { gain: createParam(1) }),
    createBiquadFilter: () => createNode('filter', { type: '', frequency: createParam(), Q: createParam() }),
    createDynamicsCompressor: () => createNode('compressor', {
      threshold: createParam(), knee: createParam(), ratio: createParam(), attack: createParam(), release: createParam(), reduction: 0,
    }),
    createConvolver: () => createNode('reverb', { buffer: null, normalize: true }),
    createBuffer(channelCount, length, sampleRate) {
      const channels = Array.from({ length: channelCount }, () => new Float32Array(length))
      return { length, sampleRate, numberOfChannels: channelCount, getChannelData: (index) => channels[index] }
    },
    createBufferSource() {
      const source = createSource()
      nodes.push(source)
      return source
    },
    async resume() {},
    async close() { this.state = 'closed' },
  }
}

function createSource() {
  return {
    kind: 'source',
    buffer: null,
    connections: [],
    onended: null,
    startCalls: [],
    stopTimes: [],
    connect(target) { this.connections.push(target); return target },
    disconnect() { this.connections = [] },
    start(...args) { this.startCalls.push(args) },
    stop(time) { this.stopTimes.push(time) },
  }
}

const PREVIEW_REQUEST = Object.freeze({
  offsetSeconds: 43.636,
  durationMs: 1200,
  fadeInMs: 100,
  fadeOutMs: 250,
  trackGain: 0.65,
  reverbSend: 0.18,
})

// Manager com a "A Vila Espera" (qualquer música da tela) tocando
function createManagerWithScreenMusic() {
  const context = createMusicContext()
  const manager = new AudioManager({ createContext: () => context, fallbackOptions: { effectsVolume: 80, musicVolume: 70 } })
  const screenMusic = createSource()
  manager.registerMusic('vila', () => screenMusic, { reverb: 0.2 })
  manager.playMusic('vila')
  const screenMusicGain = manager._musicGainNode
  return { manager, context, screenMusic, screenMusicGain }
}

const previewBuffer = { name: 'trecho' }
const requestWithBuffer = (overrides = {}) => ({ ...PREVIEW_REQUEST, getBuffer: () => previewBuffer, ...overrides })
const lastSource = (context) => context.nodes.filter((node) => node.kind === 'source').at(-1)
const nearly = (actual, expected) => Math.abs(actual - expected) < SECONDS_TOLERANCE

describe('trecho de música da prévia do volume', () => {
  test('toca o pedaço pedido, pelo barramento da música e com o envio de reverb da faixa', () => {
    const { manager, context } = createManagerWithScreenMusic()

    const result = manager.playMusicPreview(requestWithBuffer())

    assert.deepEqual(result, { played: true, reason: 'playing' })
    const source = context.nodes.find((node) => node.kind === 'source' && node.buffer === previewBuffer)
    assert.ok(source)
    const [startSeconds, offsetSeconds, durationSeconds] = source.startCalls[0]
    assert.equal(startSeconds, 2)
    assert.equal(offsetSeconds, PREVIEW_REQUEST.offsetSeconds)
    assert.ok(nearly(durationSeconds, 1.2))

    const previewGain = source.connections[0]
    assert.equal(previewGain.connections[0], manager._musicBus)
    const send = previewGain.connections[1]
    assert.equal(send.gain.value, PREVIEW_REQUEST.reverbSend)
    assert.equal(send.connections[0], manager._reverb)
    assert.equal(manager.musicPreviewPlaying, true)
  })

  test('o trecho entra e sai com fade, no nível da faixa', () => {
    const { manager, context } = createManagerWithScreenMusic()
    manager.playMusicPreview(requestWithBuffer())

    const previewGain = lastSource(context).connections[0]
    const ramps = previewGain.gain.events.filter((event) => event.type !== 'cancel')
    assert.deepEqual(ramps.map(({ type, value }) => [type, value]), [['set', 0], ['ramp', 0.65], ['set', 0.65], ['ramp', 0]])
    assert.ok(nearly(ramps[1].time, 2 + 0.1)) // fim do fade de entrada
    assert.ok(nearly(ramps[2].time, 2 + 1.2 - 0.25)) // começo do fade de saída
    assert.ok(nearly(ramps[3].time, 2 + 1.2)) // silêncio no fim do trecho
  })

  test('a música da tela some enquanto o trecho toca e volta sem reiniciar', () => {
    const { manager, screenMusic, screenMusicGain } = createManagerWithScreenMusic()
    manager.playMusicPreview(requestWithBuffer())

    const ramps = screenMusicGain.gain.events.filter((event) => event.type !== 'cancel')
    assert.deepEqual(ramps.map(({ type, value }) => [type, value]), [['set', 1], ['ramp', 0], ['set', 0], ['ramp', 1]])
    assert.ok(nearly(ramps[3].time, 2 + 1.2 + 0.4))
    // A fonte da música da tela nunca parou nem começou de novo
    assert.equal(screenMusic.startCalls.length, 1)
    assert.deepEqual(screenMusic.stopTimes, [])
  })

  test('um trecho novo corta o anterior com um fade curto', () => {
    const { manager, context } = createManagerWithScreenMusic()
    manager.playMusicPreview(requestWithBuffer())
    const first = lastSource(context)
    const firstGain = first.connections[0]

    manager.playMusicPreview(requestWithBuffer())

    assert.notEqual(lastSource(context), first)
    assert.equal(first.stopTimes.length, 1)
    assert.ok(nearly(first.stopTimes[0], 2 + 0.015))
    assert.deepEqual(firstGain.gain.events.at(-1), { type: 'ramp', value: 0, time: first.stopTimes[0] })
  })

  test('sair da tela corta o trecho na hora e devolve a música da tela', () => {
    const { manager, context, screenMusicGain } = createManagerWithScreenMusic()
    manager.playMusicPreview(requestWithBuffer())
    const preview = lastSource(context)

    manager.stopMusicPreview()

    assert.equal(manager.musicPreviewPlaying, false)
    assert.equal(preview.stopTimes.length, 1)
    assert.deepEqual(screenMusicGain.gain.events.at(-1), { type: 'ramp', value: 1, time: 2 + 0.4 })
  })

  test('sem trecho tocando, parar não mexe na música da tela', () => {
    const { manager, screenMusicGain } = createManagerWithScreenMusic()
    manager.stopMusicPreview()
    assert.deepEqual(screenMusicGain.gain.events, [])
  })

  test('faixa ainda não pronta: não toca e não abaixa a música da tela', () => {
    const { manager, screenMusicGain } = createManagerWithScreenMusic()
    const result = manager.playMusicPreview(requestWithBuffer({ getBuffer: () => null }))
    assert.deepEqual(result, { played: false, reason: 'preview-not-ready' })
    assert.deepEqual(screenMusicGain.gain.events, [])
    assert.equal(manager.musicPreviewPlaying, false)
  })

  test('destruir o AudioManager corta o trecho', () => {
    const { manager, context } = createManagerWithScreenMusic()
    manager.playMusicPreview(requestWithBuffer())
    const preview = lastSource(context)
    manager.destroy()
    assert.equal(preview.stopTimes.length, 1)
    assert.equal(manager.musicPreviewPlaying, false)
  })
})

describe('toques da prévia de efeitos no AudioManager', () => {
  function createEffectsManager() {
    const context = createMusicContext()
    let nowMs = 1000 // o AudioManager lê 0 como "nunca tocou"
    const manager = new AudioManager({ createContext: () => context, now: () => nowMs, fallbackOptions: { effectsVolume: 80, musicVolume: 70 } })
    manager.registerEffect('golpe', (context) => context.createBufferSource(), { cooldownMs: 100, maxVoices: 3 })
    return { manager, context, advance: (ms) => { nowMs += ms } }
  }

  test('ignoreCooldown toca sem esperar o intervalo mínimo; sem ele, o intervalo vale', () => {
    const { manager, advance } = createEffectsManager()
    assert.equal(manager.playEffect('golpe').played, true)
    advance(10)
    assert.equal(manager.playEffect('golpe').reason, 'cooldown')
    assert.equal(manager.playEffect('golpe', { ignoreCooldown: true }).played, true)
  })

  test('stopEffect com fade tira as vozes com a rampa curta, sem parar seco', () => {
    const { manager, context } = createEffectsManager()
    manager.playEffect('golpe')
    const source = lastSource(context)
    const voiceGain = source.connections[0]

    manager.stopEffect('golpe', { fade: true })

    assert.equal(source.stopTimes.length, 1)
    assert.ok(nearly(source.stopTimes[0], 2 + 0.008))
    assert.deepEqual(voiceGain.gain.events.at(-1), { type: 'ramp', value: 0, time: source.stopTimes[0] })
    // A voz já saiu da contagem: o próximo toque não espera a rampa terminar
    assert.equal(manager._activeVoices.size, 0)
  })
})
