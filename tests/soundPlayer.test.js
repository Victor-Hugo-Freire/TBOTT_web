import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { AudioManager, EFFECT_BUS } from '../src/audio/AudioManager.js'
import { dbToGain } from '../src/audio/decibels.js'
import { createSoundBufferCache } from '../src/audio/soundEffects/soundBufferCache.js'
import { createSoundCatalog, SOUND_CATALOG } from '../src/audio/soundEffects/soundCatalog.js'
import { createSoundPlayer } from '../src/audio/soundEffects/soundPlayer.js'
import { ROOM_FLOOR } from '../src/utils/roomMovement.js'

const NUMBER_TOLERANCE = 1e-12

const BASE_ENTRY = Object.freeze({
  legado: 'room-door-open', intencao: 'teste', categoria: 'jogo', camadaDaMixagem: 'mundo', prioridade: 40,
  variacao: Object.freeze({ pitch: 0.04, volume: 0.1 }), intervaloMs: 100, vozes: 3, pan: 0.5, volumeDb: -12,
})

const TEST_CATALOG = createSoundCatalog({
  world: { 'world.door.open': BASE_ENTRY },
  boss: { 'boss.test.death': { ...BASE_ENTRY, legado: 'boss-nonna-lasagnona-morte', camadaDaMixagem: 'momento', duck: 'strong', prioridade: 92 } },
  ui: { 'ui.confirm': { ...BASE_ENTRY, legado: 'room-pickup', categoria: 'interface', camadaDaMixagem: 'interface', pan: 0 } },
})

// AudioManager falso: guarda o que o tocador pediu
function createRecordingAudioManager({ playResult = { played: true, reason: 'playing' }, context = null } = {}) {
  return {
    registered: new Map(),
    unregistered: [],
    plays: [],
    ducks: [],
    registerEffect(name, createSource, options) { this.registered.set(name, { createSource, options }) },
    unregisterEffect(name) { this.unregistered.push(name) },
    playEffect(name, options) { this.plays.push({ name, options }); return playResult },
    duckMusic(level) { this.ducks.push(level) },
    getAudioContext: () => context,
  }
}

function createPlayer({ audioManager = createRecordingAudioManager(), random = () => 0.5, bufferCache } = {}) {
  const cache = bufferCache ?? { getBuffer: () => ({ fakeBuffer: true }), warm: () => Promise.resolve(0) }
  return { player: createSoundPlayer({ audioManager, catalog: TEST_CATALOG, bufferCache: cache, random }), audioManager }
}

describe('tocador de sons do catálogo', () => {
  test('registra cada id com as vozes, o intervalo, a prioridade e o barramento do catálogo', () => {
    const { player, audioManager } = createPlayer()
    player.register()

    assert.deepEqual(audioManager.registered.get('world.door.open').options, { maxVoices: 3, cooldownMs: 100, priority: 40, bus: EFFECT_BUS.GAME })
    assert.equal(audioManager.registered.get('ui.confirm').options.bus, EFFECT_BUS.INTERFACE)

    player.unregister()
    assert.deepEqual(audioManager.unregistered.sort(), ['boss.test.death', 'ui.confirm', 'world.door.open'])
  })

  test('a fonte registrada reaproveita o buffer do cache', () => {
    const buffer = { fakeBuffer: true }
    const { player, audioManager } = createPlayer({ bufferCache: { getBuffer: () => buffer, warm: () => Promise.resolve(0) } })
    player.register()
    const source = audioManager.registered.get('world.door.open').createSource({ createBufferSource: () => ({ buffer: null }) })
    assert.equal(source.buffer, buffer)
  })

  test('sem sorteio (meio da variação), o volume é o volumeDb da entrada e o pitch é 1', () => {
    const { player, audioManager } = createPlayer({ random: () => 0.5 })
    player.play('world.door.open')

    const [{ options }] = audioManager.plays
    assert.ok(Math.abs(options.volume - dbToGain(-12)) < NUMBER_TOLERANCE)
    assert.equal(options.pitch, 1)
    assert.equal(options.pan, 0)
  })

  test('a variação sorteada fica dentro de ±variacao, e o volume e o pitch do toque multiplicam', () => {
    const highest = createPlayer({ random: () => 1 })
    highest.player.play('world.door.open', { volume: 0.5, pitch: 2 })
    const lowest = createPlayer({ random: () => 0 })
    lowest.player.play('world.door.open')

    assert.ok(Math.abs(highest.audioManager.plays[0].options.volume - dbToGain(-12) * 1.1 * 0.5) < NUMBER_TOLERANCE)
    assert.ok(Math.abs(highest.audioManager.plays[0].options.pitch - 2 * 1.04) < NUMBER_TOLERANCE)
    assert.ok(Math.abs(lowest.audioManager.plays[0].options.volume - dbToGain(-12) * 0.9) < NUMBER_TOLERANCE)
    assert.ok(Math.abs(lowest.audioManager.plays[0].options.pitch - 0.96) < NUMBER_TOLERANCE)
  })

  test('o pan é a posição na sala vezes o pan da entrada', () => {
    const { player, audioManager } = createPlayer()
    player.play('world.door.open', { x: ROOM_FLOOR.right })
    player.play('ui.confirm', { x: ROOM_FLOOR.right })

    assert.equal(audioManager.plays[0].options.pan, 0.5)
    assert.equal(audioManager.plays[1].options.pan, 0)
  })

  test('uma entrada com duck abaixa a música quando toca, e só quando toca', () => {
    const playing = createPlayer()
    playing.player.play('boss.test.death')
    playing.player.play('world.door.open')
    assert.deepEqual(playing.audioManager.ducks, ['strong'])

    const refused = createPlayer({ audioManager: createRecordingAudioManager({ playResult: { played: false, reason: 'cooldown' } }) })
    refused.player.play('boss.test.death')
    assert.deepEqual(refused.audioManager.ducks, [])
  })

  test('id desconhecido não chega ao AudioManager', () => {
    const { player, audioManager } = createPlayer()
    assert.deepEqual(player.play('world.porta.nova'), { played: false, reason: 'unknown-sound' })
    assert.equal(audioManager.plays.length, 0)
  })

  test('toca pelo nome antigo, traduzido para o id do catálogo', () => {
    const { player, audioManager } = createPlayer()
    player.playLegacy('room-door-open')
    assert.equal(audioManager.plays[0].name, 'world.door.open')
    assert.deepEqual(player.playLegacy('room-nao-existe'), { played: false, reason: 'unknown-legacy-sound' })
  })

  test('o aquecimento só acontece com o áudio destravado, e com todos os ids por padrão', async () => {
    const warmed = []
    const bufferCache = { getBuffer: () => null, warm: (context, ids) => { warmed.push({ context, ids }); return Promise.resolve(ids.length) } }

    const locked = createPlayer({ bufferCache })
    assert.equal(await locked.player.warm(), 0)
    assert.equal(warmed.length, 0)

    const context = { name: 'contexto' }
    const unlocked = createPlayer({ bufferCache, audioManager: createRecordingAudioManager({ context }) })
    assert.equal(await unlocked.player.warm(), 3)
    assert.equal(warmed[0].context, context)
    assert.deepEqual(warmed[0].ids.sort(), ['boss.test.death', 'ui.confirm', 'world.door.open'])
  })
})

describe('de ponta a ponta: catálogo de verdade no AudioManager de verdade', () => {
  function createWorkingContext() {
    const createParam = (value) => ({ value, cancelScheduledValues() {}, setValueAtTime() {}, linearRampToValueAtTime() {} })
    return {
      state: 'running',
      currentTime: 0,
      sampleRate: 48000,
      destination: { connect() {} },
      createGain: () => ({ gain: createParam(1), connect() {}, disconnect() {} }),
      createBuffer(channelCount, length, sampleRate) {
        const channels = Array.from({ length: channelCount }, () => new Float32Array(length))
        return { length, sampleRate, numberOfChannels: channelCount, getChannelData: (index) => channels[index] }
      },
      createBufferSource: () => ({ buffer: null, onended: null, connect(target) { this.connectedTo = target }, disconnect() {}, start() {}, stop() {} }),
      async resume() {},
      async close() {},
    }
  }

  test('um nome antigo da comparação de estado toca o id certo, no volume do catálogo', () => {
    const context = createWorkingContext()
    const audioManager = new AudioManager({ createContext: () => context, fallbackOptions: { effectsVolume: 80, musicVolume: 70 } })
    const player = createSoundPlayer({
      audioManager,
      catalog: SOUND_CATALOG,
      bufferCache: createSoundBufferCache({ catalog: SOUND_CATALOG }),
      random: () => 0.5,
    })
    player.register()

    const result = player.playLegacy('character-tung-tung-sahur-acerto')

    assert.deepEqual(result, { played: true, reason: 'playing' })
    const voice = [...audioManager._activeVoices][0]
    assert.equal(voice.name, 'player.bat.hit')
    assert.ok(Math.abs(voice.gain.gain.value - dbToGain(SOUND_CATALOG.entries.get('player.bat.hit').volumeDb)) < 1e-9)
    assert.ok(voice.source.buffer.length > 0)
    audioManager.destroy()
  })
})
