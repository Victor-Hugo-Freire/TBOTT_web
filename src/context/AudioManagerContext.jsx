import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createAudioManager } from '../audio/AudioManager.js'
import { readOptions } from '../utils/options.js'
import { AudioManagerContext } from './useAudio.js'
import { installAudioUnlock } from './audioUnlock.js'
import { installMuteShortcut } from './muteShortcut.js'
import { createAudioLifecycleCleanup } from './audioLifecycle.js'
import { readMutedPreference, writeMutedPreference } from '../audio/mutedPreference.js'
import { createVilaEsperaAudioSource, VILA_ESPERA_MUSIC_NAME, VILA_ESPERA_MUSIC_OPTIONS } from '../data/vilaEsperaMusic.js'
import { createSoundBufferCache } from '../audio/soundEffects/soundBufferCache.js'
import { SOUND_CATALOG } from '../audio/soundEffects/soundCatalog.js'
import { createSoundPlayer } from '../audio/soundEffects/soundPlayer.js'

export function AudioProvider({ children }) {
  const [initialOptions] = useState(readOptions)
  const [initialMuted] = useState(readMutedPreference)
  const [manager] = useState(() => createAudioManager({ fallbackOptions: initialOptions.options, initialMuted }))
  // Os efeitos sonoros do catálogo (src/audio/soundEffects/), tocados por id pelo useSoundEffects()
  const [soundEffects] = useState(() => createSoundPlayer({
    audioManager: manager,
    catalog: SOUND_CATALOG,
    bufferCache: createSoundBufferCache({ catalog: SOUND_CATALOG }),
  }))
  const [state, setState] = useState('idle')
  const [muted, setMutedState] = useState(initialMuted)
  const [activeMusicName, setActiveMusicName] = useState(null)
  const [musicVolume, setMusicVolumeState] = useState(initialOptions.options.musicVolume)
  const [effectsVolume, setEffectsVolumeState] = useState(initialOptions.options.effectsVolume)
  const mountedRef = useRef(true)
  const [lifecycle] = useState(() => createAudioLifecycleCleanup(() => {
    manager.destroy()
  }))

  // Destravado o áudio, os sons do catálogo são gerados no tempo ocioso: na hora de tocar, o buffer já existe
  const unlock = useCallback(async () => {
    const result = await manager.unlock()
    if (mountedRef.current) setState(manager.state)
    if (result.unlocked) void soundEffects.warm()
    return result
  }, [manager, soundEffects])

  // O mudo vale para a visita seguinte: cada mudança é gravada no navegador
  const setMuted = useCallback((mutedValue) => {
    manager.setMuted(mutedValue)
    setMutedState(manager.muted)
    writeMutedPreference(manager.muted)
  }, [manager])

  const toggleMute = useCallback(() => {
    const isMuted = manager.toggleMute()
    setMutedState(isMuted)
    writeMutedPreference(isMuted)
    return isMuted
  }, [manager])

  useEffect(() => {
    mountedRef.current = true
    lifecycle.activate()
    const cleanupUnlock = installAudioUnlock(window, unlock)
    const cleanupMuteShortcut = installMuteShortcut(window, toggleMute)

    manager.registerMusic(VILA_ESPERA_MUSIC_NAME, createVilaEsperaAudioSource, VILA_ESPERA_MUSIC_OPTIONS)
    soundEffects.register()

    return () => {
      mountedRef.current = false
      cleanupUnlock()
      cleanupMuteShortcut()
      manager.unregisterMusic(VILA_ESPERA_MUSIC_NAME)
      soundEffects.unregister()
      lifecycle.deactivate()
    }
  }, [unlock, toggleMute, lifecycle, manager, soundEffects])

  const setEffectsVolume = useCallback((value) => {
    manager.setEffectsVolume(value)
    setEffectsVolumeState(manager.effectsVolume)
  }, [manager])

  const setMusicVolume = useCallback((value) => {
    manager.setMusicVolume(value)
    setMusicVolumeState(manager.musicVolume)
  }, [manager])

  const registerEffect = useCallback((...args) => manager.registerEffect(...args), [manager])
  const registerMusic = useCallback((...args) => manager.registerMusic(...args), [manager])
  const unregisterEffect = useCallback((...args) => manager.unregisterEffect(...args), [manager])
  const unregisterMusic = useCallback((...args) => manager.unregisterMusic(...args), [manager])

  const playMusic = useCallback((name, options) => {
    const result = manager.playMusic(name, options)
    setActiveMusicName(manager.activeMusicName)
    return result
  }, [manager])

  const stopMusic = useCallback((options) => {
    manager.stopMusic(options)
    setActiveMusicName(null)
  }, [manager])

  const playEffect = useCallback((...args) => manager.playEffect(...args), [manager])
  const stopEffect = useCallback((...args) => manager.stopEffect(...args), [manager])
  const stopAllEffects = useCallback((...args) => manager.stopAllEffects(...args), [manager])
  const duckMusic = useCallback((...args) => manager.duckMusic(...args), [manager])
  // Trecho de música de referência da prévia do volume nas Opções (volumeControlPreview.js)
  const playMusicPreview = useCallback((request) => manager.playMusicPreview(request), [manager])
  const stopMusicPreview = useCallback(() => manager.stopMusicPreview(), [manager])

  const value = useMemo(() => ({
    state,
    muted,
    activeMusicName,
    musicVolume,
    effectsVolume,
    unlock,
    registerEffect,
    registerMusic,
    unregisterEffect,
    unregisterMusic,
    playEffect,
    stopEffect,
    stopAllEffects,
    duckMusic,
    playMusicPreview,
    stopMusicPreview,
    playMusic,
    stopMusic,
    setEffectsVolume,
    setMusicVolume,
    setMuted,
    toggleMute,
    soundEffects,
  }), [state, muted, activeMusicName, musicVolume, effectsVolume, unlock, registerEffect, registerMusic, unregisterEffect, unregisterMusic, playEffect, stopEffect, stopAllEffects, duckMusic, playMusicPreview, stopMusicPreview, playMusic, stopMusic, setEffectsVolume, setMusicVolume, setMuted, toggleMute, soundEffects])

  return <AudioManagerContext.Provider value={value}>{children}</AudioManagerContext.Provider>
}
