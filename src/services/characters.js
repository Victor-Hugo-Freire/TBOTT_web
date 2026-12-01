import { apiRequest } from './api.js'
import { isCharacterLocked } from '../utils/unlocks.js'

// Os personagens do jogo na ordem da seleção, com `locked` (o jogador ainda não liberou). Usado na sala do co-op online:
// a escolha só mostra os liberados, e os nomes e fotos dos dois jogadores vêm da lista inteira.
// Mesma regra de SessaoPersonagem.jsx: GET /api/characters (público) + GET /api/unlocks (do jogador). Se a lista de
// liberados falhar, só os que já começam liberados ficam liberados (melhor do que deixar escolher um que ele não tem).
export async function fetchCharacters() {
  const [response, unlockResponse] = await Promise.all([
    apiRequest('/api/characters'),
    apiRequest('/api/unlocks', { credentials: 'include' }).catch(() => null),
  ])

  const list = Array.isArray(response?.characters) ? response.characters : []
  const unlockedIds = Array.isArray(unlockResponse?.unlocks) ? unlockResponse.unlocks.map((unlock) => unlock.characterId) : []

  return [...list]
    .sort((left, right) => Number(left.displayOrder ?? 0) - Number(right.displayOrder ?? 0) || String(left.name ?? '').localeCompare(String(right.name ?? '')))
    .map((character) => ({
      id: character.id,
      name: character.name ?? 'Personagem',
      description: character.description ?? '',
      spritePath: character.spritePath ?? character.sprite_path ?? null,
      locked: isCharacterLocked(character, unlockedIds),
    }))
}
