// Prévia do volume nas Opções: ao mexer num controle de volume, o jogador ouve um som curto na altura real do jogo.
// Nada visual: o retorno é o próprio som.
// - Efeitos: o golpe do Tung acertando (EFFECTS_PREVIEW_SOUND_ID) pelo mesmo caminho do jogo (entrada do catálogo,
//   barramento do jogo, limitador, volume da entrada), sem a variação sorteada: um toque igual ao outro.
// - Música: MUSIC_PREVIEW_DURATION_MS da música do andar 1, com fade de entrada e de saída, pelo mesmo caminho da mesa do
//   jogo (nível da faixa, NIVEL_DO_JOGO, reverb da faixa e cadeia do master). A música da tela (A Vila Espera) some
//   enquanto o trecho toca e volta do ponto em que estaria, sem reiniciar (AudioManager.playMusicPreview).
// Arrastando (ponteiro apertado ou tecla segurada), no máximo um toque a cada *_THROTTLE_MS; ao soltar, ou numa mudança
// avulsa pelo teclado, um toque no valor final. O toque novo corta o anterior. Volume 0 ou mudo: nada toca.
// Sair da tela corta o que estiver tocando.

import { FAIXAS, ganhoDoNivel } from './music/faixas.js'
import { CACHE_DAS_FAIXAS } from './music/cacheDeFaixas.js'
import { NIVEL_DO_JOGO } from './music/mesaDoJogo.js'
import { FAIXA_INICIAL } from './music/trackSelection.js'

export const EFFECTS_PREVIEW_SOUND_ID = 'player.bat.hit'
export const EFFECTS_PREVIEW_THROTTLE_MS = 150

export const MUSIC_PREVIEW_TRACK_ID = FAIXA_INICIAL
// Trecho escolhido pela medição (npm run efeitos:medir): 1,2 s da Cantina com o RMS igual ao da faixa inteira
// (começa no tempo 64 da faixa, a 88 BPM). Se a composição da Cantina mudar, medir de novo.
export const MUSIC_PREVIEW_START_MS = 43636
export const MUSIC_PREVIEW_DURATION_MS = 1200
export const MUSIC_PREVIEW_FADE_IN_MS = 100
export const MUSIC_PREVIEW_FADE_OUT_MS = 250
export const MUSIC_PREVIEW_THROTTLE_MS = 600

export const VOLUME_PREVIEW_CONTROL = Object.freeze({ EFFECTS: 'effects', MUSIC: 'music' })

// O que o trecho de música pede ao AudioManager: o mesmo nível e o mesmo envio de reverb que a faixa tem na mesa do jogo
export function createMusicPreviewRequest(trackCache = CACHE_DAS_FAIXAS) {
  return {
    getBuffer: (context) => trackCache.obterBuffer(MUSIC_PREVIEW_TRACK_ID, context),
    offsetSeconds: MUSIC_PREVIEW_START_MS / 1000,
    durationMs: MUSIC_PREVIEW_DURATION_MS,
    fadeInMs: MUSIC_PREVIEW_FADE_IN_MS,
    fadeOutMs: MUSIC_PREVIEW_FADE_OUT_MS,
    trackGain: ganhoDoNivel(MUSIC_PREVIEW_TRACK_ID) * NIVEL_DO_JOGO,
    reverbSend: FAIXAS[MUSIC_PREVIEW_TRACK_ID]?.reverb ?? 0,
  }
}

// Toca a prévia de um controle. audio: { soundEffects, playMusicPreview } (o que o AudioProvider expõe).
// O toque novo corta o anterior: o golpe para antes de tocar de novo; o trecho de música corta o anterior sozinho.
export function playVolumePreview(control, audio, trackCache = CACHE_DAS_FAIXAS) {
  if (control === VOLUME_PREVIEW_CONTROL.EFFECTS) {
    audio.soundEffects.stop(EFFECTS_PREVIEW_SOUND_ID)
    return audio.soundEffects.play(EFFECTS_PREVIEW_SOUND_ID, { useVariation: false, ignoreCooldown: true })
  }
  if (control === VOLUME_PREVIEW_CONTROL.MUSIC) return audio.playMusicPreview(createMusicPreviewRequest(trackCache))
  return { played: false, reason: 'unknown-control' }
}

// Corta na hora a prévia de um controle. audio: { soundEffects, stopMusicPreview }
export function stopVolumePreview(control, audio) {
  if (control === VOLUME_PREVIEW_CONTROL.EFFECTS) audio.soundEffects.stop(EFFECTS_PREVIEW_SOUND_ID)
  if (control === VOLUME_PREVIEW_CONTROL.MUSIC) audio.stopMusicPreview()
}

export const VOLUME_PREVIEW_THROTTLE_MS = Object.freeze({
  [VOLUME_PREVIEW_CONTROL.EFFECTS]: EFFECTS_PREVIEW_THROTTLE_MS,
  [VOLUME_PREVIEW_CONTROL.MUSIC]: MUSIC_PREVIEW_THROTTLE_MS,
})

// Quando a prévia de um controle toca. play(value) toca (e corta a anterior); stop() corta o que estiver tocando.
// - handleValueChange(value, { continuous }): continuous = o jogador está arrastando ou segurando a tecla; aí toca no
//   máximo uma vez a cada throttleMs. Uma mudança avulsa (um toque na seta, um clique no trilho) toca na hora.
// - handleRelease(): o jogador soltou o controle; toca o valor final se ele ainda não tocou.
// - dispose(): saiu da tela; corta na hora e esquece o que faltava tocar.
// Volume 0 ou mudo (isMuted) não toca nada.
export function createVolumePreviewController({ throttleMs, play, stop, isMuted = () => false, now = () => performance.now() }) {
  let lastPlayedAtMs = -Infinity
  let pendingValue = null // o último valor mudado que ainda não tocou

  function playValue(value) {
    pendingValue = null
    if (!(value > 0) || isMuted()) return false
    play(value)
    lastPlayedAtMs = now()
    return true
  }

  function handleValueChange(value, { continuous = false } = {}) {
    if (continuous && now() - lastPlayedAtMs < throttleMs) {
      pendingValue = value
      return false
    }
    return playValue(value)
  }

  function handleRelease() {
    if (pendingValue === null) return false
    return playValue(pendingValue)
  }

  function dispose() {
    pendingValue = null
    stop()
  }

  return { handleValueChange, handleRelease, dispose }
}
