import { useEffect, useRef } from 'react'
import { useAudio } from '../../context/useAudio.js'
import { CACHE_DAS_FAIXAS } from '../../audio/music/cacheDeFaixas.js'
import {
  createVolumePreviewController,
  EFFECTS_PREVIEW_SOUND_ID,
  MUSIC_PREVIEW_TRACK_ID,
  playVolumePreview,
  stopVolumePreview,
  VOLUME_PREVIEW_CONTROL,
  VOLUME_PREVIEW_THROTTLE_MS,
} from '../../audio/volumeControlPreview.js'

const ALL_CONTROLS = Object.values(VOLUME_PREVIEW_CONTROL)

// Liga os controles de volume das Opções à prévia (volumeControlPreview.js).
// - musicEnabled: o controle de música toca o trecho de referência. Na pausa não: lá ele usa a música real do andar.
// - active: false corta tudo na hora (o jogador saiu da lista de opções ou da tela).
// Os handlers vão no <input type="range"> de cada controle ('music' ou 'effects'): o ponteiro apertado ou a tecla
// segurada contam como arrastar; soltar (ponteiro, tecla ou foco) toca o valor final.
export function useVolumeControlPreview({ musicEnabled, active }) {
  const audio = useAudio()
  const { soundEffects } = audio
  const audioRef = useRef(audio)
  const gesturesRef = useRef(Object.fromEntries(ALL_CONTROLS.map((control) => [control, { pointerDown: false, keyHeld: false }])))

  const controllersRef = useRef(null)

  const isEnabled = (control) => control === VOLUME_PREVIEW_CONTROL.EFFECTS || (control === VOLUME_PREVIEW_CONTROL.MUSIC && musicEnabled)
  const controllerOf = (control) => controllersRef.current?.get(control) ?? null

  useEffect(() => {
    audioRef.current = audio
  }, [audio])

  // Um controlador por controle, com a vida da tela: sair dela corta o que estiver tocando
  useEffect(() => {
    const controllers = new Map(ALL_CONTROLS.map((control) => [control, createVolumePreviewController({
      throttleMs: VOLUME_PREVIEW_THROTTLE_MS[control],
      play: () => playVolumePreview(control, audioRef.current),
      stop: () => stopVolumePreview(control, audioRef.current),
      isMuted: () => audioRef.current.muted,
    })]))
    controllersRef.current = controllers
    return () => {
      for (const controller of controllers.values()) controller.dispose()
      if (controllersRef.current === controllers) controllersRef.current = null
    }
  }, [])

  // Deixa o golpe e o trecho de música prontos antes do primeiro toque
  useEffect(() => {
    if (musicEnabled) void CACHE_DAS_FAIXAS.preparar(MUSIC_PREVIEW_TRACK_ID).catch(() => {})
    void soundEffects?.warm([EFFECTS_PREVIEW_SOUND_ID])
  }, [musicEnabled, soundEffects])

  // O ponteiro pode soltar fora do controle: o fim do arrasto vem da janela
  useEffect(() => {
    function releasePointer() {
      for (const control of ALL_CONTROLS) {
        const gesture = gesturesRef.current[control]
        if (!gesture.pointerDown) continue
        gesture.pointerDown = false
        controllerOf(control)?.handleRelease()
      }
    }
    window.addEventListener('pointerup', releasePointer)
    window.addEventListener('pointercancel', releasePointer)
    return () => {
      window.removeEventListener('pointerup', releasePointer)
      window.removeEventListener('pointercancel', releasePointer)
    }
  }, [])

  // Sair da lista de opções (para Controls) também corta
  useEffect(() => {
    if (!active) return undefined
    return () => {
      for (const controller of controllersRef.current?.values() ?? []) controller.dispose()
    }
  }, [active])

  function handleChange(control, value) {
    if (!isEnabled(control)) return
    const gesture = gesturesRef.current[control]
    controllerOf(control)?.handleValueChange(value, { continuous: gesture.pointerDown || gesture.keyHeld })
  }

  function handlePointerDown(control) {
    gesturesRef.current[control].pointerDown = true
  }

  // A tecla segurada repete o keydown (event.repeat): conta como arrastar. O keydown vem antes da mudança do valor.
  function handleKeyDown(control, event) {
    gesturesRef.current[control].keyHeld = event.repeat
  }

  function handleRelease(control) {
    const gesture = gesturesRef.current[control]
    gesture.keyHeld = false
    gesture.pointerDown = false
    if (isEnabled(control)) controllerOf(control)?.handleRelease()
  }

  return { handleChange, handlePointerDown, handleKeyDown, handleRelease }
}
