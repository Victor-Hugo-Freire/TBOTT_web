import { useAudio } from './useAudio.js'

// Os efeitos sonoros do catálogo (src/audio/soundEffects/), tocados por id:
//   const soundEffects = useSoundEffects()
//   soundEffects.play('player.bat.hit', { x })
// O objeto é o mesmo durante toda a vida do AudioProvider: pode ir na lista de dependências de um efeito.
export function useSoundEffects() {
  return useAudio().soundEffects
}
