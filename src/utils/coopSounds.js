import { captureCharacterAudioState, getCharacterInteractionSounds } from '../audio/AudioEffects/Characters/characterInteractionEffects.js'
import { viewAs } from './coopRun.js'

// Os sons de passos, golpe, dano e morte do OUTRO jogador, para a tela ouvir o parceiro (o resto dos sons do mundo já vem da
// comparação de estado de cada tela). A visão dele vai sem os efeitos e eventos de item: eles são do mundo (run.flashes e
// run.itemAudioEvents) e tocariam em dobro, uma vez pela visão de cada jogador.

// O estado de som do jogador `partnerSlot` na run, ou null se ele não está nela
export function capturePartnerSounds(run, partnerSlot) {
  if (partnerSlot === undefined || (run.slot !== partnerSlot && !run.partners?.some((other) => other.slot === partnerSlot))) return null
  return captureCharacterAudioState({ ...viewAs(run, partnerSlot), flashes: [], itemAudioEvents: [] })
}

// Os sons do parceiro entre o estado de antes (capturePartnerSounds) e a run de agora
export function getPartnerSounds(before, run, partnerSlot) {
  if (!before) return []
  const after = capturePartnerSounds(run, partnerSlot)
  return after ? getCharacterInteractionSounds(before, after) : []
}
