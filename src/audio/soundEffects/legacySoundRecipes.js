// Os 157 sons antigos (src/audio/AudioEffects/), achados pelo nome antigo. O catálogo aponta para eles no campo
// `legado` enquanto não são refeitos em ZzFX. Quando o último sair do catálogo, este arquivo e a pasta
// AudioEffects/ são apagados (depois de 2/12).

import { BOSS_EFFECTS } from '../AudioEffects/Boses/index.js'
import { CHARACTER_EFFECTS } from '../AudioEffects/Characters/index.js'
import { MOB_EFFECTS } from '../AudioEffects/mobs/index.js'
import { ROOM_INTERACTION_EFFECTS } from '../AudioEffects/rooms/index.js'

const LEGACY_SOUNDS_BY_NAME = new Map(
  [...CHARACTER_EFFECTS, ...ROOM_INTERACTION_EFFECTS, ...MOB_EFFECTS, ...BOSS_EFFECTS]
    .map((legacyEffect) => [legacyEffect.name, legacyEffect]),
)

export const LEGACY_SOUND_NAMES = Object.freeze([...LEGACY_SOUNDS_BY_NAME.keys()])

// A função que gera o som antigo: createSource(context) → AudioBufferSourceNode com o buffer pronto. null se não existe.
export function findLegacySoundRecipe(legacyName) {
  return LEGACY_SOUNDS_BY_NAME.get(legacyName)?.createSource ?? null
}
