import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { dbToGain } from '../src/audio/decibels.js'
import { FAIXAS, ganhoDoNivel } from '../src/audio/music/faixas.js'
import { NIVEL_DO_JOGO } from '../src/audio/music/mesaDoJogo.js'
import { getFloorTrack } from '../src/audio/music/trackSelection.js'
import { MIX_LAYERS } from '../src/audio/soundEffects/mixLayers.js'
import { SOUND_CATALOG } from '../src/audio/soundEffects/soundCatalog.js'
import { createSoundPlayer } from '../src/audio/soundEffects/soundPlayer.js'
import {
  createMusicPreviewRequest,
  createVolumePreviewController,
  EFFECTS_PREVIEW_SOUND_ID,
  EFFECTS_PREVIEW_THROTTLE_MS,
  MUSIC_PREVIEW_DURATION_MS,
  MUSIC_PREVIEW_START_MS,
  MUSIC_PREVIEW_THROTTLE_MS,
  MUSIC_PREVIEW_TRACK_ID,
  playVolumePreview,
  stopVolumePreview,
  VOLUME_PREVIEW_CONTROL,
  VOLUME_PREVIEW_THROTTLE_MS,
} from '../src/audio/volumeControlPreview.js'

const NUMBER_TOLERANCE = 1e-12

// Controlador com relógio na mão: guarda cada toque (o valor) e cada corte
function createController({ throttleMs = 150, muted = false } = {}) {
  const clock = { nowMs: 1000 }
  const played = []
  let stops = 0
  const state = { muted }
  const controller = createVolumePreviewController({
    throttleMs,
    play: (value) => played.push(value),
    stop: () => { stops += 1 },
    isMuted: () => state.muted,
    now: () => clock.nowMs,
  })
  return { controller, clock, played, state, stopCount: () => stops }
}

describe('quando a prévia do volume toca', () => {
  test('os intervalos são 150 ms nos efeitos e 600 ms na música', () => {
    assert.equal(EFFECTS_PREVIEW_THROTTLE_MS, 150)
    assert.equal(MUSIC_PREVIEW_THROTTLE_MS, 600)
    assert.equal(VOLUME_PREVIEW_THROTTLE_MS[VOLUME_PREVIEW_CONTROL.EFFECTS], EFFECTS_PREVIEW_THROTTLE_MS)
    assert.equal(VOLUME_PREVIEW_THROTTLE_MS[VOLUME_PREVIEW_CONTROL.MUSIC], MUSIC_PREVIEW_THROTTLE_MS)
  })

  test('arrastando, toca no máximo uma vez a cada intervalo', () => {
    const { controller, clock, played } = createController({ throttleMs: 150 })

    // Uma mudança a cada 30 ms, por 600 ms
    for (let step = 0; step <= 20; step++) {
      controller.handleValueChange(80 - step, { continuous: true })
      clock.nowMs += 30
    }

    // Toca em 0, 150, 300, 450 e 600 ms (os passos 0, 5, 10, 15 e 20)
    assert.deepEqual(played, [80, 75, 70, 65, 60])
  })

  test('ao soltar, toca uma vez o valor final que ainda não tinha tocado', () => {
    const { controller, clock, played } = createController({ throttleMs: 600 })
    controller.handleValueChange(70, { continuous: true })
    clock.nowMs += 100
    controller.handleValueChange(55, { continuous: true })
    clock.nowMs += 100
    controller.handleValueChange(40, { continuous: true })
    assert.deepEqual(played, [70])

    assert.equal(controller.handleRelease(), true)
    assert.equal(controller.handleRelease(), false) // soltar de novo não repete
    assert.deepEqual(played, [70, 40])
  })

  test('soltar sem nada novo não toca: um clique no trilho toca uma vez só', () => {
    const { controller, clock, played } = createController({ throttleMs: 150 })
    controller.handleValueChange(30, { continuous: true }) // o ponteiro aperta no trilho e o valor pula
    clock.nowMs += 400 // um toque demorado
    controller.handleRelease()
    assert.deepEqual(played, [30])
  })

  test('uma mudança avulsa pelo teclado toca na hora, mesmo logo depois de outra', () => {
    const { controller, clock, played } = createController({ throttleMs: 600 })
    controller.handleValueChange(71)
    clock.nowMs += 50
    controller.handleValueChange(72)
    assert.deepEqual(played, [71, 72])
  })

  test('com volume 0 não toca nada, nem ao soltar', () => {
    const { controller, clock, played } = createController({ throttleMs: 150 })
    controller.handleValueChange(0)
    controller.handleValueChange(0, { continuous: true })
    clock.nowMs += 50
    controller.handleValueChange(0, { continuous: true })
    controller.handleRelease()
    assert.deepEqual(played, [])

    // Arrastando até o 0: o 0 final também fica mudo
    controller.handleValueChange(10, { continuous: true })
    clock.nowMs += 50
    controller.handleValueChange(0, { continuous: true })
    controller.handleRelease()
    assert.deepEqual(played, [10])
  })

  test('no mudo não toca nada; tirando o mudo, volta a tocar', () => {
    const { controller, played, state } = createController({ muted: true })
    controller.handleValueChange(60)
    controller.handleValueChange(61, { continuous: true })
    controller.handleRelease()
    assert.deepEqual(played, [])

    state.muted = false
    controller.handleValueChange(62)
    assert.deepEqual(played, [62])
  })

  test('sair da tela corta na hora e esquece o que faltava tocar', () => {
    const { controller, clock, played, stopCount } = createController({ throttleMs: 600 })
    controller.handleValueChange(50, { continuous: true })
    clock.nowMs += 100
    controller.handleValueChange(45, { continuous: true }) // fica esperando o fim do intervalo

    controller.dispose()
    assert.equal(stopCount(), 1)
    assert.equal(controller.handleRelease(), false)
    assert.deepEqual(played, [50])
  })
})

// AudioManager falso para o tocador de verdade: guarda cada toque e cada corte
function createRecordingAudioManager() {
  const calls = []
  return {
    calls,
    registerEffect() {},
    unregisterEffect() {},
    playEffect(name, options) { calls.push({ type: 'play', name, options }); return { played: true, reason: 'playing' } },
    stopEffect(name, options) { calls.push({ type: 'stop', name, options }) },
    duckMusic() {},
    getAudioContext: () => null,
  }
}

describe('o som de cada controle', () => {
  test('efeitos: o golpe do Tung do catálogo, sem variação, cortando o anterior e sem esperar o intervalo da entrada', () => {
    const audioManager = createRecordingAudioManager()
    // Sorteio no extremo: se a variação entrasse, o volume e o pitch sairiam do centro
    const soundEffects = createSoundPlayer({ audioManager, catalog: SOUND_CATALOG, bufferCache: { getBuffer: () => null }, random: () => 1 })

    const result = playVolumePreview(VOLUME_PREVIEW_CONTROL.EFFECTS, { soundEffects })

    assert.deepEqual(result, { played: true, reason: 'playing' })
    const [stop, play] = audioManager.calls
    assert.deepEqual(stop, { type: 'stop', name: EFFECTS_PREVIEW_SOUND_ID, options: { fade: true } })
    assert.equal(play.name, EFFECTS_PREVIEW_SOUND_ID)
    assert.ok(Math.abs(play.options.volume - dbToGain(SOUND_CATALOG.entries.get(EFFECTS_PREVIEW_SOUND_ID).volumeDb)) < NUMBER_TOLERANCE)
    assert.equal(play.options.pitch, 1)
    assert.equal(play.options.pan, 0)
    assert.equal(play.options.ignoreCooldown, true)
  })

  test('na partida, o mesmo golpe continua com a variação sorteada', () => {
    const audioManager = createRecordingAudioManager()
    const soundEffects = createSoundPlayer({ audioManager, catalog: SOUND_CATALOG, bufferCache: { getBuffer: () => null }, random: () => 1 })
    soundEffects.play(EFFECTS_PREVIEW_SOUND_ID)
    const [{ options }] = audioManager.calls
    assert.notEqual(options.pitch, 1)
    assert.equal(options.ignoreCooldown, undefined)
  })

  test('o golpe da prévia é um som da ação do Tung (de -6 a -3 dB da música)', () => {
    const entry = SOUND_CATALOG.entries.get(EFFECTS_PREVIEW_SOUND_ID)
    assert.equal(entry.categoria, 'jogo')
    assert.equal(entry.camadaDaMixagem, 'acaoDoTung')
    assert.deepEqual([MIX_LAYERS.acaoDoTung.minDb, MIX_LAYERS.acaoDoTung.maxDb], [-6, -3])
  })

  test('música: o trecho da faixa do andar 1, com o nível e a reverb que ela tem na mesa do jogo', () => {
    assert.equal(MUSIC_PREVIEW_TRACK_ID, getFloorTrack(1))
    const buffer = { trecho: true }
    const asked = []
    const trackCache = { obterBuffer: (id, context) => { asked.push({ id, context }); return buffer } }
    const requests = []

    playVolumePreview(VOLUME_PREVIEW_CONTROL.MUSIC, { playMusicPreview: (request) => { requests.push(request); return { played: true } } }, trackCache)

    const [request] = requests
    assert.equal(request.offsetSeconds, MUSIC_PREVIEW_START_MS / 1000)
    assert.equal(request.durationMs, MUSIC_PREVIEW_DURATION_MS)
    assert.equal(MUSIC_PREVIEW_DURATION_MS, 1200)
    assert.ok(request.fadeInMs > 0 && request.fadeOutMs > 0)
    assert.ok(Math.abs(request.trackGain - ganhoDoNivel(MUSIC_PREVIEW_TRACK_ID) * NIVEL_DO_JOGO) < NUMBER_TOLERANCE)
    assert.equal(request.reverbSend, FAIXAS[MUSIC_PREVIEW_TRACK_ID].reverb)
    const context = { name: 'contexto' }
    assert.equal(request.getBuffer(context), buffer)
    assert.deepEqual(asked, [{ id: MUSIC_PREVIEW_TRACK_ID, context }])
    assert.deepEqual(Object.keys(createMusicPreviewRequest(trackCache)).sort(), Object.keys(request).sort())
  })

  test('cortar: o golpe sai com o fade curto e o trecho de música para', () => {
    const audioManager = createRecordingAudioManager()
    const soundEffects = createSoundPlayer({ audioManager, catalog: SOUND_CATALOG, bufferCache: { getBuffer: () => null } })
    let musicStops = 0
    const audio = { soundEffects, stopMusicPreview: () => { musicStops += 1 } }

    stopVolumePreview(VOLUME_PREVIEW_CONTROL.EFFECTS, audio)
    stopVolumePreview(VOLUME_PREVIEW_CONTROL.MUSIC, audio)

    assert.deepEqual(audioManager.calls, [{ type: 'stop', name: EFFECTS_PREVIEW_SOUND_ID, options: { fade: true } }])
    assert.equal(musicStops, 1)
  })
})
