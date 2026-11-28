// Catálogo de sons: junta os arquivos de catalogEntries/ (um por grupo) num só, indexado por id.
// Os campos de cada entrada estão descritos em soundCatalogValidation.js.

import { BOSS_SOUNDS } from './catalogEntries/bossSounds.js'
import { ECONOMY_SOUNDS } from './catalogEntries/economySounds.js'
import { ENEMY_SOUNDS } from './catalogEntries/enemySounds.js'
import { INTERFACE_SOUNDS } from './catalogEntries/interfaceSounds.js'
import { ITEM_EFFECT_SOUNDS } from './catalogEntries/itemEffectSounds.js'
import { PLAYER_SOUNDS } from './catalogEntries/playerSounds.js'
import { WORLD_SOUNDS } from './catalogEntries/worldSounds.js'

// Grupo (o começo do id) → as entradas daquele grupo
export const SOUND_GROUPS = Object.freeze({
  player: PLAYER_SOUNDS,
  enemy: ENEMY_SOUNDS,
  boss: BOSS_SOUNDS,
  world: WORLD_SOUNDS,
  economy: ECONOMY_SOUNDS,
  item: ITEM_EFFECT_SOUNDS,
  ui: INTERFACE_SOUNDS,
})

// { entries: Map id → entrada, idByLegacyName: Map nome antigo → id, duplicateIds, misplacedIds }.
// Ids repetidos ou fora do arquivo do seu grupo não quebram aqui: a validação aponta (soundCatalogValidation.js).
export function createSoundCatalog(groups = SOUND_GROUPS) {
  const entries = new Map()
  const idByLegacyName = new Map()
  const duplicateIds = []
  const misplacedIds = []
  for (const [group, groupEntries] of Object.entries(groups)) {
    for (const [id, entry] of Object.entries(groupEntries)) {
      if (entries.has(id)) duplicateIds.push(id)
      if (id.split('.')[0] !== group) misplacedIds.push(id)
      entries.set(id, entry)
      if (entry?.legado) idByLegacyName.set(entry.legado, id)
    }
  }
  return Object.freeze({ entries, idByLegacyName, duplicateIds, misplacedIds })
}

export const SOUND_CATALOG = createSoundCatalog()
