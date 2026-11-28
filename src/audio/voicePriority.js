// Prioridade das vozes dos efeitos do jogo: quando o barramento lota, quem sai para dar lugar a quem entra.

// Vozes simultâneas no barramento do jogo (a interface não conta: toca pouco e é curta)
export const MAX_GAME_VOICES = 24

// Prioridade de 0 a 100. Dano no Tung e aviso de chefe ficam de 90 para cima e nunca são cortados.
export const PROTECTED_VOICE_PRIORITY = 90
export const DEFAULT_EFFECT_PRIORITY = 50
export const MAX_EFFECT_PRIORITY = 100

// Qual voz sai para dar lugar a uma nova com `incomingPriority`?
// voices: [{ priority, order }], onde order cresce a cada voz criada (menor = mais antiga).
// Sai a de menor prioridade e, entre as de mesma prioridade, a mais antiga. Vozes protegidas nunca saem.
// Devolve null quando não há como abrir lugar: todas são protegidas, ou todas valem mais que a nova.
export function chooseVoiceToCut(voices, incomingPriority) {
  let candidate = null
  for (const voice of voices) {
    if (voice.priority >= PROTECTED_VOICE_PRIORITY) continue
    const isLessImportant = !candidate || voice.priority < candidate.priority
    const isOlderWithSamePriority = candidate && voice.priority === candidate.priority && voice.order < candidate.order
    if (isLessImportant || isOlderWithSamePriority) candidate = voice
  }
  if (!candidate || candidate.priority > incomingPriority) return null
  return candidate
}
