import { CADEIA_DO_MASTER, criarRespostaDeSala } from './masterizacao.js'
import { createMusicDucker, MUSIC_DUCK_LEVELS } from './musicDucking.js'
import { createGameLimiter, createMasterCeiling, readLimiterGainReductionDb } from './peakProtection.js'
import {
  chooseVoiceToCut,
  DEFAULT_EFFECT_PRIORITY,
  MAX_EFFECT_PRIORITY,
  MAX_GAME_VOICES,
} from './voicePriority.js'

// Grafo de áudio (da fonte à saída):
//
//   efeito do jogo:  voz (volume do toque) → [pan] → limitador do jogo → volume de efeitos (Opções) ─┐
//   efeito de tela:  voz (volume do toque) → [pan] ───────────────────→ volume de efeitos × 0,8 ─────┼→ mudo (M)
//   música:          cadeia do master → ducking → volume de música (Opções) ────────────────────────┘      │
//                                                                                                           ↓
//                                                                                          teto de −1 dBFS → saída
//
// O limitador do jogo e o teto do master estão em peakProtection.js; o ducking, em musicDucking.js.
// Sem suporte do navegador a um desses nós (ou num contexto de teste), o nó é pulado e o resto funciona igual.

const DEFAULT_EFFECT_VOLUME = 80
const DEFAULT_MUSIC_VOLUME = 70
const DEFAULT_FADE_MS = 180
const DEFAULT_MAX_VOICES_PER_EFFECT = 8

// Os dois barramentos de efeitos: o do jogo (golpes, passos, inimigos, chefes) e o das telas (menus e pausa).
// Só o do jogo tem limitador, limite global de vozes e para na pausa.
export const EFFECT_BUS = Object.freeze({ GAME: 'game', INTERFACE: 'interface' })

// Os sons das telas tocam a esta parte do ganho dos efeitos do jogo (regra do Victor: volume de efeitos × 0,8)
export const INTERFACE_BUS_GAIN_SHARE = 0.8

// Limites do que um toque pode pedir (volume, altura e posição no estéreo)
const MAX_PLAY_VOLUME = 2
const MIN_PLAY_PITCH = 0.25
const MAX_PLAY_PITCH = 4

// Voz cortada para dar lugar a outra sai com um fade curto, para não estalar
const VOICE_CUT_FADE_MS = 8

// Trecho de música de referência (prévia do volume nas Opções): enquanto ele toca, a música da tela desce até o
// silêncio em ACTIVE_MUSIC_LOWER_FOR_PREVIEW_MS e volta em ACTIVE_MUSIC_RETURN_AFTER_PREVIEW_MS quando ele acaba.
// A música da tela continua andando por baixo (não reinicia): volta no ponto em que estaria.
const ACTIVE_MUSIC_LOWER_FOR_PREVIEW_MS = 120
const ACTIVE_MUSIC_RETURN_AFTER_PREVIEW_MS = 400
// Trecho cortado (outro começou, ou o jogador saiu da tela) sai com um fade curto, para não estalar
const MUSIC_PREVIEW_CUT_FADE_MS = 15

// Volume das Opções (0 a 100) → ganho. A escala é perceptiva (ganho = volume²): o ouvido percebe
// o volume em proporção, não em linha reta. Com a escala linear, 1% ainda ficava só 40 dB abaixo
// do máximo e era bem audível; com esta, 1% fica 80 dB abaixo (mudo na prática), 10% fica 40 dB
// abaixo, 50% fica 12 dB abaixo e 100% é o ganho cheio.
export function ganhoDoVolume(volume) {
  const fracao = Math.min(100, Math.max(0, Number(volume) || 0)) / 100
  return fracao * fracao
}

function normalizeVolume(value, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(100, Math.max(0, value))
}

function clampNumber(value, min, max, fallback) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

// Opções de registro de um efeito: maxVoices e cooldownMs (por nome), priority (0 a 100: quem sai quando o
// barramento do jogo lota) e bus (EFFECT_BUS.GAME ou EFFECT_BUS.INTERFACE)
function normalizeEffectOptions(options) {
  const source = options && typeof options === 'object' ? options : {}
  return {
    maxVoices: Number.isInteger(source.maxVoices) && source.maxVoices > 0
      ? source.maxVoices
      : DEFAULT_MAX_VOICES_PER_EFFECT,
    cooldownMs: typeof source.cooldownMs === 'number' && Number.isFinite(source.cooldownMs)
      ? Math.max(0, source.cooldownMs)
      : 0,
    priority: clampNumber(source.priority, 0, MAX_EFFECT_PRIORITY, DEFAULT_EFFECT_PRIORITY),
    bus: source.bus === EFFECT_BUS.INTERFACE ? EFFECT_BUS.INTERFACE : EFFECT_BUS.GAME,
  }
}

// O que cada toque pode pedir: volume (multiplica o do catálogo), pitch (velocidade de reprodução: 1 = normal),
// pan (posição no estéreo, de -1 a 1) e ignoreCooldown (a prévia do volume corta o toque anterior e toca na hora,
// sem esperar o intervalo mínimo do efeito)
function normalizePlayOptions(options) {
  const source = options && typeof options === 'object' ? options : {}
  return {
    volume: clampNumber(source.volume, 0, MAX_PLAY_VOLUME, 1),
    pitch: clampNumber(source.pitch, MIN_PLAY_PITCH, MAX_PLAY_PITCH, 1),
    pan: clampNumber(source.pan, -1, 1, 0),
    ignoreCooldown: source.ignoreCooldown === true,
  }
}

// Rampa de um AudioParam sem quebrar onde não há automação (contexto de teste, navegador antigo)
function rampParam(param, fromSeconds, steps) {
  if (!param) return
  if (typeof param.cancelScheduledValues !== 'function' || typeof param.linearRampToValueAtTime !== 'function') {
    param.value = steps.at(-1).value
    return
  }
  param.cancelScheduledValues(fromSeconds)
  param.setValueAtTime(param.value, fromSeconds)
  for (const { value, atSeconds, hold } of steps) {
    if (hold) param.setValueAtTime(value, atSeconds)
    else param.linearRampToValueAtTime(value, atSeconds)
  }
}

export class AudioManager {
  constructor({ createContext, now = () => performance.now(), fallbackOptions, initialMuted = false } = {}) {
    this._createContext = createContext || (() => {
      const AudioContextConstructor = globalThis.AudioContext || globalThis.webkitAudioContext
      if (!AudioContextConstructor) throw new Error('Este navegador não suporta Web Audio API.')
      return new AudioContextConstructor()
    })
    this._now = now
    this._context = null
    this._masterGain = null
    this._masterCeiling = null
    this._gameLimiter = null
    this._gameVolumeGain = null
    this._interfaceVolumeGain = null
    this._musicGain = null
    this._musicDuckGain = null
    this._musicDucker = null
    this._musicBus = null
    this._reverb = null
    this._state = 'idle'
    this._unlockPromise = null
    this._effects = new Map()
    this._music = new Map()
    this._effectVoices = new Map() // por nome do efeito, para o limite de vozes de cada um
    this._activeVoices = new Set() // todas as vozes tocando, para o limite e a prioridade do barramento do jogo
    this._voiceSequence = 0
    this._effectCooldowns = new Map()
    this._activeMusicName = null
    this._musicSource = null
    this._musicGainNode = null
    this._musicSendNode = null
    this._musicPreview = null // trecho de referência tocando: { source, gain, send }
    this._fadeTimers = new Set()
    this._muted = Boolean(initialMuted)
    this._destroyed = false

    const options = fallbackOptions || {}
    this._effectsVolume = normalizeVolume(options.effectsVolume, DEFAULT_EFFECT_VOLUME)
    this._musicVolume = normalizeVolume(options.musicVolume, DEFAULT_MUSIC_VOLUME)
  }

  get state() {
    return this._state
  }

  get muted() {
    return this._muted
  }

  get activeMusicName() {
    return this._activeMusicName
  }

  get musicVolume() {
    return this._musicVolume === undefined ? DEFAULT_MUSIC_VOLUME : this._musicVolume
  }

  get effectsVolume() {
    return this._effectsVolume
  }

  registerEffect(name, createSource, options = {}) {
    if (typeof name !== 'string' || !name.trim()) throw new TypeError('O nome do efeito é obrigatório.')
    if (typeof createSource !== 'function') throw new TypeError('O efeito deve informar uma função criadora.')
    this._effects.set(name, { createSource, ...normalizeEffectOptions(options) })
  }

  // reverb: quanto da faixa vai para a sala do master (0 a 1)
  registerMusic(name, createSource, { reverb = CADEIA_DO_MASTER.reverbPadrao } = {}) {
    if (typeof name !== 'string' || !name.trim()) throw new TypeError('O nome da música é obrigatório.')
    if (typeof createSource !== 'function') throw new TypeError('A música deve informar uma função criadora.')
    const mix = typeof reverb === 'number' && Number.isFinite(reverb) ? Math.min(1, Math.max(0, reverb)) : CADEIA_DO_MASTER.reverbPadrao
    this._music.set(name, { createSource, reverb: mix })
  }

  unregisterEffect(name) {
    this.stopEffect(name)
    this._effects.delete(name)
  }

  unregisterMusic(name) {
    if (this._activeMusicName === name) this.stopMusic()
    this._music.delete(name)
  }

  _ensureContext() {
    if (this._destroyed) return null
    if (this._context && this._context.state !== 'closed') return this._context

    try {
      this._context = this._createContext()
      if (!this._context) throw new Error('Não foi possível criar o contexto de áudio.')

      // A ordem de criação importa para tests/volume.test.js, que lê os ganhos como [mudo, efeitos do jogo, música]
      this._masterGain = this._context.createGain()
      this._gameVolumeGain = this._context.createGain()
      this._musicGain = this._context.createGain()
      this._interfaceVolumeGain = this._context.createGain()
      this._musicDuckGain = this._context.createGain()
      this._masterGain.gain.value = this._muted ? 0 : 1
      this._applyEffectsVolume()
      this._musicGain.gain.value = ganhoDoVolume(this._musicVolume)
      this._musicDuckGain.gain.value = 1

      this._gameVolumeGain.connect(this._masterGain)
      this._interfaceVolumeGain.connect(this._masterGain)
      this._musicDuckGain.connect(this._musicGain)
      this._musicGain.connect(this._masterGain)

      // Saída: mudo → teto de pico → alto-falante (sem o teto, o mudo liga direto na saída)
      this._masterCeiling = createMasterCeiling(this._context)
      if (this._masterCeiling) {
        this._masterGain.connect(this._masterCeiling)
        this._masterCeiling.connect(this._context.destination)
      } else {
        this._masterGain.connect(this._context.destination)
      }

      // Os efeitos do jogo passam pelo limitador antes do volume das Opções
      this._gameLimiter = createGameLimiter(this._context)
      this._gameLimiter?.connect(this._gameVolumeGain)

      this._createMusicChain(this._context)
      this._musicDucker = createMusicDucker({
        getGainParam: () => this._musicDuckGain?.gain ?? null,
        getCurrentTimeSeconds: () => this._context?.currentTime ?? 0,
        now: this._now,
        // unref: um duck pendente não deve segurar o processo de teste aberto
        setTimer: (callback, delayMs) => {
          const timerId = setTimeout(callback, delayMs)
          timerId?.unref?.()
          return timerId
        },
      })
      this._state = 'ready'
      return this._context
    } catch {
      this._context = null
      this._masterGain = null
      this._masterCeiling = null
      this._gameLimiter = null
      this._gameVolumeGain = null
      this._interfaceVolumeGain = null
      this._musicGain = null
      this._musicDuckGain = null
      this._musicDucker = null
      this._state = 'failed'
      return null
    }
  }

  // O volume de efeitos das Opções vale para os dois barramentos: o das telas toca a INTERFACE_BUS_GAIN_SHARE dele
  _applyEffectsVolume() {
    const gameGain = ganhoDoVolume(this._effectsVolume)
    if (this._gameVolumeGain) this._gameVolumeGain.gain.value = gameGain
    if (this._interfaceVolumeGain) this._interfaceVolumeGain.gain.value = gameGain * INTERFACE_BUS_GAIN_SHARE
  }

  // Onde a voz de um efeito se liga: o limitador (jogo) ou direto no volume dele (telas)
  _getEffectBusInput(bus) {
    if (bus === EFFECT_BUS.INTERFACE) return this._interfaceVolumeGain
    return this._gameLimiter ?? this._gameVolumeGain
  }

  // Cadeia do master da música, montada uma vez e usada por todas as faixas:
  // entrada → passa-alta → passa-baixa → compressor → ganho de saída → ducking → volume de música.
  // Cada faixa também manda um pouco de si para a reverb de sala, que volta na entrada.
  // Sem suporte a algum desses nós (navegador antigo, testes), a entrada vai direto ao ducking.
  _createMusicChain(context) {
    const input = context.createGain()
    this._musicBus = input
    this._reverb = null

    const supported = ['createBiquadFilter', 'createDynamicsCompressor', 'createConvolver', 'createBuffer']
      .every((method) => typeof context[method] === 'function')
    if (!supported) {
      input.connect(this._musicDuckGain)
      return
    }

    try {
      const highpass = context.createBiquadFilter()
      highpass.type = 'highpass'
      highpass.frequency.value = CADEIA_DO_MASTER.passaAltaHz
      const lowpass = context.createBiquadFilter()
      lowpass.type = 'lowpass'
      lowpass.frequency.value = CADEIA_DO_MASTER.passaBaixaHz

      const compressor = context.createDynamicsCompressor()
      for (const [parameter, value] of Object.entries(CADEIA_DO_MASTER.compressor)) {
        compressor[parameter].value = value
      }
      const output = context.createGain()
      output.gain.value = CADEIA_DO_MASTER.ganhoDeSaida

      const sampleRate = context.sampleRate || 44100
      const impulse = criarRespostaDeSala(sampleRate)
      const buffer = context.createBuffer(2, impulse[0].length, sampleRate)
      buffer.getChannelData(0).set(impulse[0])
      buffer.getChannelData(1).set(impulse[1])
      const reverb = context.createConvolver()
      reverb.normalize = false
      reverb.buffer = buffer

      input.connect(highpass)
      highpass.connect(lowpass)
      lowpass.connect(compressor)
      compressor.connect(output)
      output.connect(this._musicDuckGain)
      reverb.connect(input)
      this._reverb = reverb
    } catch {
      try { input.disconnect() } catch { /* ainda sem ligações */ }
      input.connect(this._musicDuckGain)
      this._reverb = null
    }
  }

  async unlock() {
    if (this._destroyed) return { unlocked: false, reason: 'destroyed' }
    if (this._unlockPromise) return this._unlockPromise

    this._unlockPromise = (async () => {
      const context = this._ensureContext()
      if (!context) return { unlocked: false, reason: 'unsupported' }

      if (context.state === 'running') {
        this._state = 'ready'
        return { unlocked: true, reason: 'running' }
      }

      this._state = 'initializing'
      try {
        if (typeof context.resume === 'function') await context.resume()
        const unlocked = context.state === 'running'
        this._state = unlocked ? 'ready' : 'blocked'
        return { unlocked, reason: unlocked ? 'resumed' : 'blocked' }
      } catch {
        this._state = 'blocked'
        return { unlocked: false, reason: 'blocked' }
      }
    })()

    const result = await this._unlockPromise
    this._unlockPromise = null
    return result
  }

  setEffectsVolume(value) {
    this._effectsVolume = normalizeVolume(value, this._effectsVolume)
    this._applyEffectsVolume()
  }

  setMusicVolume(value) {
    this._musicVolume = normalizeVolume(value, this._musicVolume)
    if (this._musicGain) this._musicGain.gain.value = ganhoDoVolume(this._musicVolume)
  }

  setMuted(muted) {
    this._muted = Boolean(muted)
    if (this._masterGain) this._masterGain.gain.value = this._muted ? 0 : 1
  }

  toggleMute() {
    this.setMuted(!this._muted)
    return this._muted
  }

  // playOptions (todas opcionais): volume (multiplica o do efeito; 1 = normal), pitch (1 = normal) e pan (-1 a 1)
  playEffect(name, playOptions) {
    const registration = this._effects.get(name)
    if (!registration) return { played: false, reason: 'unknown-effect' }

    const context = this._ensureContext()
    if (!context || context.state === 'closed') return { played: false, reason: 'audio-unavailable' }

    const now = this._now()
    const lastPlayed = this._effectCooldowns.get(name) || -Infinity
    const ignoreCooldown = playOptions?.ignoreCooldown === true
    if (!ignoreCooldown && now - lastPlayed < registration.cooldownMs) return { played: false, reason: 'cooldown' }

    const voices = this._effectVoices.get(name) || new Set()
    if (voices.size >= registration.maxVoices) return { played: false, reason: 'voice-limit' }

    // Barramento do jogo lotado: abre lugar cortando a voz menos importante, ou recusa a nova (veja voicePriority.js)
    let voiceToCut = null
    if (registration.bus === EFFECT_BUS.GAME) {
      const gameVoices = [...this._activeVoices].filter((activeVoice) => activeVoice.bus === EFFECT_BUS.GAME)
      if (gameVoices.length >= MAX_GAME_VOICES) {
        voiceToCut = chooseVoiceToCut(gameVoices, registration.priority)
        if (!voiceToCut) return { played: false, reason: 'voice-limit' }
      }
    }

    let voice = null
    try {
      const source = registration.createSource(context)
      if (!source) return { played: false, reason: 'source-unavailable' }
      const { volume, pitch, pan } = normalizePlayOptions(playOptions)

      const voiceGain = context.createGain()
      voiceGain.gain.value = volume
      source.connect(voiceGain)
      let voiceOutput = voiceGain
      let panner = null
      if (pan !== 0 && typeof context.createStereoPanner === 'function') {
        panner = context.createStereoPanner()
        panner.pan.value = pan
        voiceGain.connect(panner)
        voiceOutput = panner
      }
      voiceOutput.connect(this._getEffectBusInput(registration.bus))
      if (pitch !== 1 && typeof source.playbackRate?.value === 'number') source.playbackRate.value = pitch

      // forget: a voz sai da contagem (limite por nome e do barramento). cleanup: forget e desconecta os nós.
      // Uma voz cortada para dar lugar a outra só faz forget na hora e desconecta quando o fade termina.
      const forget = () => {
        voices.delete(voice)
        if (voices.size === 0) this._effectVoices.delete(name)
        this._activeVoices.delete(voice)
      }
      let cleaned = false
      const cleanup = () => {
        if (cleaned) return
        cleaned = true
        forget()
        try { voiceGain.disconnect() } catch { /* node já desconectado */ }
        try { panner?.disconnect() } catch { /* node já desconectado */ }
      }

      this._voiceSequence += 1
      voice = {
        name,
        bus: registration.bus,
        priority: registration.priority,
        order: this._voiceSequence,
        source,
        gain: voiceGain,
        forget,
        cleanup,
      }
      voices.add(voice)
      this._effectVoices.set(name, voices)
      this._activeVoices.add(voice)
      this._effectCooldowns.set(name, now)

      if (typeof source.addEventListener === 'function') {
        source.addEventListener('ended', cleanup, { once: true })
      } else if ('onended' in source) {
        const previous = source.onended
        source.onended = (event) => {
          if (typeof previous === 'function') previous.call(source, event)
          cleanup()
        }
      }

      if (voiceToCut) this._cutVoice(voiceToCut)
      source.start()
      return { played: true, reason: 'playing' }
    } catch {
      voice?.cleanup() // uma voz que não chegou a tocar não pode ficar contando no limite
      return { played: false, reason: 'source-error' }
    }
  }

  // Corta uma voz com um fade curto. Ela sai da contagem na hora; os nós são desconectados quando a fonte termina.
  _cutVoice(voice) {
    voice.forget()
    const gainParam = voice.gain?.gain
    const startSeconds = this._context?.currentTime ?? 0
    const endSeconds = startSeconds + VOICE_CUT_FADE_MS / 1000
    try {
      if (gainParam && typeof gainParam.cancelScheduledValues === 'function' && typeof gainParam.linearRampToValueAtTime === 'function') {
        gainParam.cancelScheduledValues(startSeconds)
        gainParam.setValueAtTime(gainParam.value, startSeconds)
        gainParam.linearRampToValueAtTime(0, endSeconds)
        voice.source.stop(endSeconds)
      } else {
        voice.source.stop()
      }
    } catch { /* já interrompida */ }
  }

  // Abaixa a música por um instante (veja musicDucking.js). level: 'light', 'medium' ou 'strong'.
  duckMusic(level) {
    if (!MUSIC_DUCK_LEVELS[level]) return { ducked: false, reason: 'unknown-duck-level' }
    const context = this._ensureContext()
    if (!context || !this._musicDucker) return { ducked: false, reason: 'audio-unavailable' }
    this._musicDucker.duck(level)
    return { ducked: true, reason: 'ducking' }
  }

  // Quanto o limitador do jogo está segurando agora, em dB (0 = nada). É a medida para saber se o catálogo está alto.
  getLimiterGainReductionDb() {
    return readLimiterGainReductionDb(this._gameLimiter)
  }

  // Trecho curto de uma música, pelo mesmo caminho da música do jogo (barramento com a cadeia do master, reverb de
  // sala, ducking e o volume de música das Opções), para o jogador ouvir a altura real ao mexer no volume.
  // - getBuffer(context): o AudioBuffer da faixa (null se ainda não está pronto: o trecho não toca);
  // - offsetSeconds e durationMs: o pedaço da faixa; fadeInMs e fadeOutMs: as rampas de entrada e de saída;
  // - trackGain e reverbSend: o nível e o envio de reverb que a faixa tem no jogo (os da mesa do jogo).
  // Um trecho novo corta o anterior. Enquanto ele toca, a música ativa (a da tela) desce até o silêncio e volta depois.
  playMusicPreview({ getBuffer, offsetSeconds = 0, durationMs, fadeInMs = 0, fadeOutMs = 0, trackGain = 1, reverbSend = 0 }) {
    const context = this._ensureContext()
    if (!context || context.state === 'closed') return { played: false, reason: 'audio-unavailable' }
    const buffer = getBuffer(context)
    if (!buffer) return { played: false, reason: 'preview-not-ready' }

    this._cutMusicPreview()
    try {
      const startSeconds = context.currentTime || 0
      const durationSeconds = Math.max(0, durationMs) / 1000
      const endSeconds = startSeconds + durationSeconds
      const fadeInSeconds = Math.min(durationSeconds / 2, Math.max(0, fadeInMs) / 1000)
      const fadeOutSeconds = Math.min(durationSeconds / 2, Math.max(0, fadeOutMs) / 1000)

      const source = context.createBufferSource()
      source.buffer = buffer
      const gain = context.createGain()
      gain.gain.value = 0
      rampParam(gain.gain, startSeconds, [
        { value: trackGain, atSeconds: startSeconds + fadeInSeconds },
        { value: trackGain, atSeconds: endSeconds - fadeOutSeconds, hold: true },
        { value: 0, atSeconds: endSeconds },
      ])
      source.connect(gain)
      gain.connect(this._musicBus || this._musicDuckGain)

      let send = null
      if (this._reverb && reverbSend > 0) {
        send = context.createGain()
        send.gain.value = reverbSend
        gain.connect(send)
        send.connect(this._reverb)
      }

      const preview = { source, gain, send }
      this._musicPreview = preview
      source.onended = () => {
        if (this._musicPreview === preview) this._musicPreview = null
        try { gain.disconnect() } catch { /* já desconectado */ }
        try { send?.disconnect() } catch { /* já desconectado */ }
      }
      source.start(startSeconds, Math.max(0, offsetSeconds), durationSeconds)

      // A música da tela some enquanto o trecho toca e volta quando ele acaba
      rampParam(this._musicGainNode?.gain, startSeconds, [
        { value: 0, atSeconds: startSeconds + ACTIVE_MUSIC_LOWER_FOR_PREVIEW_MS / 1000 },
        { value: 0, atSeconds: endSeconds, hold: true },
        { value: 1, atSeconds: endSeconds + ACTIVE_MUSIC_RETURN_AFTER_PREVIEW_MS / 1000 },
      ])
      return { played: true, reason: 'playing' }
    } catch {
      return { played: false, reason: 'source-error' }
    }
  }

  // Corta o trecho de referência na hora (o jogador saiu da tela) e devolve a música da tela
  stopMusicPreview() {
    if (!this._musicPreview) return
    this._cutMusicPreview()
    const nowSeconds = this._context?.currentTime ?? 0
    rampParam(this._musicGainNode?.gain, nowSeconds, [
      { value: 1, atSeconds: nowSeconds + ACTIVE_MUSIC_RETURN_AFTER_PREVIEW_MS / 1000 },
    ])
  }

  get musicPreviewPlaying() {
    return Boolean(this._musicPreview)
  }

  // Tira o trecho que toca com um fade curto, sem mexer na música da tela (quem chama decide se ela volta)
  _cutMusicPreview() {
    const preview = this._musicPreview
    if (!preview) return
    this._musicPreview = null
    const nowSeconds = this._context?.currentTime ?? 0
    const endSeconds = nowSeconds + MUSIC_PREVIEW_CUT_FADE_MS / 1000
    rampParam(preview.gain.gain, nowSeconds, [{ value: 0, atSeconds: endSeconds }])
    try { preview.source.stop(endSeconds) } catch { /* já parado */ }
  }

  // O AudioContext atual, sem criar um (antes do gesto do jogador, ou depois de destruído, devolve null).
  // Serve para gerar buffers no tempo ocioso (soundBufferCache.js); tocar continua sendo só pelo playEffect.
  getAudioContext() {
    if (this._destroyed || !this._context || this._context.state === 'closed') return null
    return this._context
  }

  // fade: true tira as vozes com o fade curto do corte de voz (sem estalo); sem ele, param na hora
  stopEffect(name, { fade = false } = {}) {
    const voices = this._effectVoices.get(name)
    if (!voices) return
    for (const voice of [...voices]) {
      if (fade) {
        this._cutVoice(voice)
        continue
      }
      try { voice.source.stop() } catch { /* já interrompido */ }
      voice.cleanup()
    }
  }

  stopAllEffects() {
    for (const voices of this._effectVoices.values()) {
      for (const voice of [...voices]) {
        try { voice.source.stop() } catch { /* já interrompido */ }
        voice.cleanup()
      }
    }
  }

  // fadeMs: fade de saída da música anterior. fadeInMs: fade de entrada desta (0 = entra cheia).
  playMusic(name, { fadeMs = DEFAULT_FADE_MS, fadeInMs = 0 } = {}) {
    if (this._activeMusicName === name && this._musicSource) {
      return { played: false, reason: 'already-playing' }
    }

    const registration = this._music.get(name)
    if (!registration) return { played: false, reason: 'unknown-music' }

    const context = this._ensureContext()
    if (!context || context.state === 'closed') return { played: false, reason: 'audio-unavailable' }

    try {
      const previousSource = this._musicSource
      const previousGain = this._musicGainNode
      const previousSend = this._musicSendNode
      if (previousSource) this._stopMusicSource(previousSource, previousGain, fadeMs, previousSend)

      const source = registration.createSource(context)
      if (!source) return { played: false, reason: 'source-unavailable' }

      const sourceGain = context.createGain()
      sourceGain.gain.value = 1
      const fadeIn = typeof fadeInMs === 'number' && Number.isFinite(fadeInMs) ? Math.max(0, fadeInMs) : 0
      if (fadeIn > 0 && typeof sourceGain.gain.setValueAtTime === 'function' && typeof sourceGain.gain.linearRampToValueAtTime === 'function') {
        const now = context.currentTime || 0
        sourceGain.gain.value = 0
        sourceGain.gain.setValueAtTime(0, now)
        sourceGain.gain.linearRampToValueAtTime(1, now + fadeIn / 1000)
      }
      source.connect(sourceGain)
      sourceGain.connect(this._musicBus || this._musicGain)

      // Envio para a sala: sai depois do ganho da faixa, então o fade leva a reverb junto
      let send = null
      if (this._reverb && registration.reverb > 0) {
        send = context.createGain()
        send.gain.value = registration.reverb
        sourceGain.connect(send)
        send.connect(this._reverb)
      }

      this._activeMusicName = name
      this._musicSource = source
      this._musicGainNode = sourceGain
      this._musicSendNode = send

      source.onended = () => {
        if (this._musicSource === source) {
          this._musicSource = null
          this._musicGainNode = null
          this._musicSendNode = null
          this._activeMusicName = null
        }
        try { sourceGain.disconnect() } catch { /* node já desconectado */ }
        try { send?.disconnect() } catch { /* node já desconectado */ }
      }

      source.start()
      return { played: true, reason: 'playing' }
    } catch {
      return { played: false, reason: 'source-error' }
    }
  }

  _stopMusicSource(source, sourceGain, fadeMs, send = null) {
    if (!source) return

    if (sourceGain && typeof sourceGain.gain.cancelScheduledValues === 'function') {
      const now = this._context.currentTime
      const duration = Math.max(0, fadeMs) / 1000
      sourceGain.gain.cancelScheduledValues(now)
      sourceGain.gain.setValueAtTime(sourceGain.gain.value, now)
      if (duration > 0) {
        sourceGain.gain.linearRampToValueAtTime(0, now + duration)
      } else {
        sourceGain.gain.value = 0
      }
      const timer = this._context ? setTimeout(() => {
        this._fadeTimers.delete(timer)
        try { source.stop() } catch { /* já interrompido */ }
        try { sourceGain.disconnect() } catch { /* já desconectado */ }
        try { send?.disconnect() } catch { /* já desconectado */ }
      }, Math.max(0, fadeMs)) : null
      if (timer) this._fadeTimers.add(timer)
      return
    }

    try { source.stop() } catch { /* já interrompido */ }
    try { send?.disconnect() } catch { /* já desconectado */ }
  }

  // name: só para se a música atual for essa (outra música pode já ter entrado no lugar dela)
  stopMusic({ fadeMs = DEFAULT_FADE_MS, name } = {}) {
    if (name !== undefined && this._activeMusicName !== name) return
    if (!this._musicSource) {
      this._activeMusicName = null
      this._musicGainNode = null
      return
    }

    const source = this._musicSource
    const sourceGain = this._musicGainNode
    const send = this._musicSendNode
    this._musicSource = null
    this._musicGainNode = null
    this._musicSendNode = null
    this._activeMusicName = null
    this._stopMusicSource(source, sourceGain, fadeMs, send)
  }

  destroy() {
    if (this._destroyed) return
    this._destroyed = true
    this.stopAllEffects()

    for (const timer of this._fadeTimers) clearTimeout(timer)
    this._fadeTimers.clear()
    this._musicDucker?.cancel()
    this._cutMusicPreview()

    if (this._musicSource) {
      try { this._musicSource.stop() } catch { /* já interrompido */ }
    }

    this._musicSource = null
    this._musicGainNode = null
    this._musicSendNode = null
    this._activeMusicName = null

    try { this._musicBus?.disconnect() } catch { /* já desconectado */ }
    try { this._reverb?.disconnect() } catch { /* já desconectado */ }
    try { this._masterGain?.disconnect() } catch { /* já desconectado */ }
    try { this._masterCeiling?.disconnect() } catch { /* já desconectado */ }
    try { this._gameLimiter?.disconnect() } catch { /* já desconectado */ }
    try { this._gameVolumeGain?.disconnect() } catch { /* já desconectado */ }
    try { this._interfaceVolumeGain?.disconnect() } catch { /* já desconectado */ }
    try { this._musicDuckGain?.disconnect() } catch { /* já desconectado */ }
    try { this._musicGain?.disconnect() } catch { /* já desconectado */ }

    if (this._context && this._context.state !== 'closed') {
      try {
        const closing = this._context.close()
        if (closing?.catch) closing.catch(() => {})
      } catch { /* contexto já fechado */ }
    }

    this._context = null
    this._masterGain = null
    this._masterCeiling = null
    this._gameLimiter = null
    this._gameVolumeGain = null
    this._interfaceVolumeGain = null
    this._musicGain = null
    this._musicDuckGain = null
    this._musicDucker = null
    this._musicBus = null
    this._reverb = null
    this._state = 'destroyed'
  }
}

export function createAudioManager(options) {
  return new AudioManager(options)
}
