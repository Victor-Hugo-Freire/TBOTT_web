import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { AudioManager, EFFECT_BUS, ganhoDoVolume, INTERFACE_BUS_GAIN_SHARE } from '../src/audio/AudioManager.js'
import { dbToGain } from '../src/audio/decibels.js'
import { MUSIC_DUCK_MEDIUM_DB } from '../src/audio/musicDucking.js'
import { MAX_GAME_VOICES } from '../src/audio/voicePriority.js'

const DEFAULT_EFFECTS_VOLUME = 80
const DEFAULT_MUSIC_VOLUME = 70
const FADE_SECONDS_TOLERANCE = 1e-9

function createParam(value = 0) {
  return {
    value,
    events: [],
    cancelScheduledValues(time) { this.events.push({ type: 'cancel', time }) },
    setValueAtTime(newValue, time) { this.events.push({ type: 'set', value: newValue, time }); this.value = newValue },
    linearRampToValueAtTime(newValue, time) { this.events.push({ type: 'ramp', value: newValue, time }); this.value = newValue },
  }
}

// Contexto de áudio falso que guarda cada nó criado e para onde ele se liga
function createGraphContext({ withLimiter = true, withCeiling = true, withPanner = true } = {}) {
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
  const context = {
    state: 'running',
    currentTime: 0,
    sampleRate: 8000,
    nodes,
    destination: createNode('destination'),
    createGain: () => createNode('gain', { gain: createParam(1) }),
    async resume() {},
    async close() { this.state = 'closed' },
  }
  if (withLimiter) {
    context.createDynamicsCompressor = () => createNode('limiter', {
      threshold: createParam(), knee: createParam(), ratio: createParam(), attack: createParam(), release: createParam(),
      reduction: 0,
    })
  }
  if (withCeiling) context.createWaveShaper = () => createNode('ceiling', { curve: null })
  if (withPanner) context.createStereoPanner = () => createNode('panner', { pan: createParam(0) })
  return context
}

function createSource() {
  return {
    connections: [],
    playbackRate: { value: 1 },
    onended: null,
    startCalls: 0,
    stopCalls: 0,
    stopTimes: [],
    connect(target) { this.connections.push(target) },
    disconnect() {},
    start() { this.startCalls += 1 },
    // stop(tempo) agenda a parada (a fonte termina depois, com o fade); stop() para na hora
    stop(time) {
      this.stopCalls += 1
      this.stopTimes.push(time)
      if (time === undefined) this.onended?.()
    },
  }
}

function createManager({ contextOptions, managerOptions } = {}) {
  const context = createGraphContext(contextOptions)
  let tick = 0
  const manager = new AudioManager({
    createContext: () => context,
    now: () => { tick += 1; return tick },
    fallbackOptions: { effectsVolume: DEFAULT_EFFECTS_VOLUME, musicVolume: DEFAULT_MUSIC_VOLUME },
    ...managerOptions,
  })
  return { manager, context }
}

// Segue as ligações a partir de um nó (sempre a primeira de cada nó) até a saída
function followToOutput(startNode) {
  const path = [startNode]
  while (path.at(-1).connections.length > 0 && path.length < 20) path.push(path.at(-1).connections[0])
  return path
}

const kindsOf = (path) => path.map((node) => node.kind)

function playAndTrace(manager, name, source, playOptions) {
  const result = manager.playEffect(name, playOptions)
  assert.equal(result.played, true, `${name} deveria tocar (${result.reason})`)
  return followToOutput(source.connections[0]) // a primeira ligação da fonte é o ganho da voz
}

describe('barramentos de efeitos do AudioManager', () => {
  test('efeito do jogo: voz → limitador → volume de efeitos → mudo → teto de pico → saída', () => {
    const { manager, context } = createManager()
    const source = createSource()
    manager.registerEffect('golpe', () => source)

    const path = playAndTrace(manager, 'golpe', source)

    assert.deepEqual(kindsOf(path), ['gain', 'limiter', 'gain', 'gain', 'ceiling', 'destination'])
    assert.equal(path.at(-1), context.destination)
    assert.equal(path[2].gain.value, ganhoDoVolume(DEFAULT_EFFECTS_VOLUME))
    assert.equal(path[3].gain.value, 1) // mudo desligado
    assert.ok(path[4].curve instanceof Float32Array)
  })

  test('efeito de tela: voz → volume de efeitos × 0,8 → mudo, sem passar pelo limitador', () => {
    const { manager } = createManager()
    const source = createSource()
    manager.registerEffect('confirmar', () => source, { bus: EFFECT_BUS.INTERFACE })

    const path = playAndTrace(manager, 'confirmar', source)

    assert.deepEqual(kindsOf(path), ['gain', 'gain', 'gain', 'ceiling', 'destination'])
    assert.equal(INTERFACE_BUS_GAIN_SHARE, 0.8)
    assert.ok(Math.abs(path[1].gain.value - ganhoDoVolume(DEFAULT_EFFECTS_VOLUME) * INTERFACE_BUS_GAIN_SHARE) < 1e-12)
  })

  test('o volume de efeitos das Opções move os dois barramentos, mantendo o da tela a 80% do do jogo', () => {
    const { manager } = createManager()
    const gameSource = createSource()
    const interfaceSource = createSource()
    manager.registerEffect('golpe', () => gameSource)
    manager.registerEffect('confirmar', () => interfaceSource, { bus: EFFECT_BUS.INTERFACE })
    const gamePath = playAndTrace(manager, 'golpe', gameSource)
    const interfacePath = playAndTrace(manager, 'confirmar', interfaceSource)

    manager.setEffectsVolume(50)

    assert.equal(gamePath[2].gain.value, ganhoDoVolume(50))
    assert.ok(Math.abs(interfacePath[1].gain.value - ganhoDoVolume(50) * INTERFACE_BUS_GAIN_SHARE) < 1e-12)
  })

  test('sem limitador nem teto no navegador, a cadeia continua ligada até a saída', () => {
    const { manager, context } = createManager({ contextOptions: { withLimiter: false, withCeiling: false } })
    const source = createSource()
    manager.registerEffect('golpe', () => source)

    const path = playAndTrace(manager, 'golpe', source)

    assert.deepEqual(kindsOf(path), ['gain', 'gain', 'gain', 'destination'])
    assert.equal(path.at(-1), context.destination)
    assert.equal(manager.getLimiterGainReductionDb(), 0)
  })

  test('o mudo inicial (preferência salva) já nasce silenciando o master', () => {
    const { manager } = createManager({ managerOptions: { initialMuted: true } })
    const source = createSource()
    manager.registerEffect('golpe', () => source)

    const path = playAndTrace(manager, 'golpe', source)

    assert.equal(manager.muted, true)
    assert.equal(path[3].gain.value, 0)
  })

  test('getAudioContext nunca cria o contexto: antes do primeiro som e depois de destruído, devolve null', () => {
    const { manager, context } = createManager()
    assert.equal(manager.getAudioContext(), null)
    assert.equal(manager.state, 'idle', 'pedir o contexto não pode criá-lo antes do gesto do jogador')

    const source = createSource()
    manager.registerEffect('golpe', () => source)
    manager.playEffect('golpe')
    assert.equal(manager.getAudioContext(), context)

    manager.destroy()
    assert.equal(manager.getAudioContext(), null)
  })

  test('o limitador informa em dB positivos quanto está segurando', () => {
    const { manager } = createManager()
    const source = createSource()
    manager.registerEffect('golpe', () => source)
    const path = playAndTrace(manager, 'golpe', source)
    const limiter = path[1]

    assert.equal(manager.getLimiterGainReductionDb(), 0)
    limiter.reduction = -4.5
    assert.equal(manager.getLimiterGainReductionDb(), 4.5)
  })
})

describe('opções de cada toque (volume, pitch e pan)', () => {
  test('o volume do toque vai para o ganho da voz e o pitch para a velocidade da fonte', () => {
    const { manager } = createManager()
    const source = createSource()
    manager.registerEffect('golpe', () => source)

    const path = playAndTrace(manager, 'golpe', source, { volume: 0.5, pitch: 1.25 })

    assert.equal(path[0].gain.value, 0.5)
    assert.equal(source.playbackRate.value, 1.25)
  })

  test('o pan cria um StereoPanner entre a voz e o barramento', () => {
    const { manager } = createManager()
    const source = createSource()
    manager.registerEffect('golpe', () => source)

    const path = playAndTrace(manager, 'golpe', source, { pan: -0.7 })

    assert.deepEqual(kindsOf(path).slice(0, 3), ['gain', 'panner', 'limiter'])
    assert.equal(path[1].pan.value, -0.7)
  })

  test('sem pedir pan, não cria StereoPanner; sem suporte no navegador, o pan é ignorado', () => {
    const centered = createManager()
    const centeredSource = createSource()
    centered.manager.registerEffect('golpe', () => centeredSource)
    assert.ok(!kindsOf(playAndTrace(centered.manager, 'golpe', centeredSource)).includes('panner'))

    const withoutPanner = createManager({ contextOptions: { withPanner: false } })
    const source = createSource()
    withoutPanner.manager.registerEffect('golpe', () => source)
    assert.ok(!kindsOf(playAndTrace(withoutPanner.manager, 'golpe', source, { pan: 0.9 })).includes('panner'))
  })

  test('valores fora do limite são corrigidos e valores inválidos viram o padrão', () => {
    const { manager } = createManager()
    const extreme = createSource()
    const invalid = createSource()
    manager.registerEffect('extremo', () => extreme)
    manager.registerEffect('invalido', () => invalid)

    const extremePath = playAndTrace(manager, 'extremo', extreme, { volume: 99, pitch: 100, pan: 3 })
    const invalidPath = playAndTrace(manager, 'invalido', invalid, { volume: Number.NaN, pitch: 'alto', pan: null })

    assert.equal(extremePath[0].gain.value, 2)
    assert.equal(extreme.playbackRate.value, 4)
    assert.equal(extremePath[1].pan.value, 1)
    assert.equal(invalidPath[0].gain.value, 1)
    assert.equal(invalid.playbackRate.value, 1)
    assert.ok(!kindsOf(invalidPath).includes('panner'))
  })

  test('fonte sem playbackRate (contexto de teste) não quebra com pitch', () => {
    const { manager } = createManager()
    const source = createSource()
    delete source.playbackRate
    manager.registerEffect('golpe', () => source)

    assert.equal(manager.playEffect('golpe', { pitch: 2 }).played, true)
  })
})

describe('prioridade e limite de vozes do barramento do jogo', () => {
  function registerGameEffects(manager) {
    manager.registerEffect('baixa', () => sources.next(), { maxVoices: 100, priority: 20 })
    manager.registerEffect('media', () => sources.next(), { maxVoices: 100, priority: 50 })
    manager.registerEffect('protegida', () => sources.next(), { maxVoices: 100, priority: 95 })
  }
  const sources = {
    list: [],
    next() { const source = createSource(); this.list.push(source); return source },
    reset() { this.list = [] },
  }

  test('lotado, uma voz mais importante entra cortando a mais antiga de menor prioridade, com fade', () => {
    sources.reset()
    const { manager } = createManager()
    registerGameEffects(manager)
    for (let voice = 0; voice < MAX_GAME_VOICES; voice++) assert.equal(manager.playEffect('baixa').played, true)

    const result = manager.playEffect('media')

    assert.equal(result.played, true)
    const [oldest, ...others] = sources.list.slice(0, MAX_GAME_VOICES)
    assert.equal(oldest.stopCalls, 1, 'a mais antiga deveria ter sido cortada')
    assert.equal(typeof oldest.stopTimes[0], 'number', 'o corte é agendado depois do fade, e não seco')
    assert.ok(others.every((source) => source.stopCalls === 0))
    assert.equal(sources.list.at(-1).startCalls, 1)

    const cutVoiceGain = oldest.connections[0].gain
    const fadeRamp = cutVoiceGain.events.find((event) => event.type === 'ramp')
    assert.equal(fadeRamp.value, 0)
    assert.ok(Math.abs(fadeRamp.time - 0.008) < FADE_SECONDS_TOLERANCE)
  })

  test('a voz cortada sai da contagem na hora: o barramento continua com o limite, e não acima dele', () => {
    sources.reset()
    const { manager } = createManager()
    registerGameEffects(manager)
    for (let voice = 0; voice < MAX_GAME_VOICES; voice++) manager.playEffect('baixa')
    manager.playEffect('media')

    assert.equal(manager._activeVoices.size, MAX_GAME_VOICES)
  })

  test('lotado de vozes protegidas, ninguém entra, nem outra protegida', () => {
    sources.reset()
    const { manager } = createManager()
    registerGameEffects(manager)
    for (let voice = 0; voice < MAX_GAME_VOICES; voice++) manager.playEffect('protegida')

    assert.deepEqual(manager.playEffect('protegida'), { played: false, reason: 'voice-limit' })
    assert.deepEqual(manager.playEffect('baixa'), { played: false, reason: 'voice-limit' })
    assert.ok(sources.list.slice(0, MAX_GAME_VOICES).every((source) => source.stopCalls === 0))
  })

  test('uma voz menos importante que todas as existentes é recusada; uma mais importante corta a menor', () => {
    sources.reset()
    const { manager } = createManager()
    registerGameEffects(manager)
    for (let voice = 0; voice < MAX_GAME_VOICES - 1; voice++) manager.playEffect('protegida')
    manager.playEffect('media') // a única voz cortável

    assert.deepEqual(manager.playEffect('baixa'), { played: false, reason: 'voice-limit' })
    assert.equal(manager.playEffect('protegida').played, true)
    assert.equal(sources.list[MAX_GAME_VOICES - 1].stopCalls, 1, 'a voz de prioridade média foi a cortada')
  })

  test('os sons de tela não contam no limite do jogo e não são cortados por ele', () => {
    sources.reset()
    const { manager } = createManager()
    registerGameEffects(manager)
    manager.registerEffect('confirmar', () => sources.next(), { priority: 10, bus: EFFECT_BUS.INTERFACE })
    manager.playEffect('confirmar')
    for (let voice = 0; voice < MAX_GAME_VOICES; voice++) manager.playEffect('baixa')

    assert.equal(manager.playEffect('media').played, true)
    assert.equal(sources.list[0].stopCalls, 0, 'o som de tela continua tocando')

    // e a tela toca mesmo com o barramento do jogo lotado de vozes protegidas
    const crowded = createManager()
    registerGameEffects(crowded.manager)
    crowded.manager.registerEffect('confirmar', () => sources.next(), { bus: EFFECT_BUS.INTERFACE })
    for (let voice = 0; voice < MAX_GAME_VOICES; voice++) crowded.manager.playEffect('protegida')
    assert.equal(crowded.manager.playEffect('confirmar').played, true)
  })

  test('uma fonte que falha ao iniciar não fica contando no limite', () => {
    sources.reset()
    const { manager } = createManager()
    const broken = createSource()
    broken.start = () => { throw new Error('falha ao iniciar') }
    manager.registerEffect('quebrado', () => broken, { maxVoices: 1 })

    assert.deepEqual(manager.playEffect('quebrado'), { played: false, reason: 'source-error' })
    assert.equal(manager._activeVoices.size, 0)
    assert.equal(manager._effectVoices.size, 0)
  })

  test('o limite por nome e o intervalo mínimo continuam valendo junto com a prioridade', () => {
    sources.reset()
    const { manager } = createManager()
    manager.registerEffect('passo', () => sources.next(), { maxVoices: 1, priority: 10 })

    assert.equal(manager.playEffect('passo').played, true)
    assert.deepEqual(manager.playEffect('passo'), { played: false, reason: 'voice-limit' })
  })
})

describe('ducking da música pelo AudioManager', () => {
  function findDuckGain(context) {
    const ducked = context.nodes.filter((node) => node.kind === 'gain'
      && node.gain.events.some((event) => event.type === 'ramp' && Math.abs(event.value - dbToGain(-MUSIC_DUCK_MEDIUM_DB)) < 1e-9))
    assert.equal(ducked.length, 1, 'deveria haver um único ganho de ducking')
    return ducked[0]
  }

  test('duckMusic abaixa só o ganho do ducking, em uma rampa curta', () => {
    const { manager, context } = createManager()
    assert.deepEqual(manager.duckMusic('medium'), { ducked: true, reason: 'ducking' })

    const duckGain = findDuckGain(context)
    assert.ok(Math.abs(duckGain.gain.value - dbToGain(-MUSIC_DUCK_MEDIUM_DB)) < 1e-9)
    manager.destroy()
  })

  test('nível desconhecido é recusado sem criar nada; sem áudio, devolve o motivo', () => {
    const { manager } = createManager()
    assert.deepEqual(manager.duckMusic('enorme'), { ducked: false, reason: 'unknown-duck-level' })
    assert.equal(manager.state, 'idle', 'um pedido inválido não deve nem criar o contexto de áudio')

    manager.destroy()
    assert.deepEqual(manager.duckMusic('light'), { ducked: false, reason: 'audio-unavailable' })
  })

  test('destruir o gerenciador cancela o temporizador do ducking', async () => {
    const { manager } = createManager()
    manager.duckMusic('medium')
    manager.destroy()
    // Se o temporizador continuasse vivo, ele tentaria mexer num ganho já destruído; o teste só espera que nada quebre
    await new Promise((resolve) => setTimeout(resolve, 20))
    assert.equal(manager.state, 'destroyed')
  })
})
