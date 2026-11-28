// Regras que toda entrada do catálogo cumpre. tests/soundCatalog.test.js roda a validação no catálogo inteiro:
// uma entrada errada (campo a mais, faixa fora do limite, nome antigo repetido) quebra o teste, e não o jogo.
//
// Campos de uma entrada (em português, como em faixas.js):
// - intencao: uma linha que diz o que o som comunica ao jogador
// - categoria: 'jogo' (barramento do jogo, com limitador) ou 'interface' (telas e pausa)
// - camadaDaMixagem: a faixa de nível dele (mixLayers.js)
// - volumeDb: nível depois da normalização do pico em -1 dBFS (0 ou negativo); calibrado com npm run efeitos:medir
// - prioridade: 0 a 100 (de 90 para cima o som nunca é cortado quando o barramento lota)
// - variacao: { pitch, volume }, a variação sorteada em cada toque, em fração (0,05 = ±5%)
// - intervaloMs: intervalo mínimo entre dois toques do mesmo id; vozes: quantos tocam juntos no máximo
// - pan: quanto da posição na sala vira pan (0 = sempre no centro, 1 = pan inteiro)
// - duck (opcional): 'light', 'medium' ou 'strong'; a música abaixa quando ele toca
// - camadas: [{ zzfx: [até 21 números], em: segundos }] para os sons em ZzFX, OU legado: o nome do som antigo

import { MUSIC_DUCK_LEVELS } from '../musicDucking.js'
import { MAX_EFFECT_PRIORITY } from '../voicePriority.js'
import { MIX_LAYERS, MIX_LAYERS_REQUIRING_DUCK } from './mixLayers.js'

// <grupo>.<quem>.<evento>, em minúsculas, com hífen dentro dos nomes; o "quem" pode faltar quando o som é do grupo
export const SOUND_ID_PATTERN = /^(player|enemy|boss|world|economy|item|ui)(\.[a-z0-9]+(?:-[a-z0-9]+)*)+$/
export const SOUND_CATEGORIES = Object.freeze(['jogo', 'interface'])

const KNOWN_FIELDS = new Set([
  'intencao', 'categoria', 'camadaDaMixagem', 'volumeDb', 'prioridade', 'variacao', 'intervaloMs', 'vozes', 'pan',
  'duck', 'camadas', 'legado',
])
const MAX_INTENT_LENGTH = 160
const MAX_VARIATION_SHARE = 0.25
const MIN_VOLUME_DB = -60
const MAX_VOICES_PER_SOUND = 16
const ZZFX_PARAMETER_COUNT = 21

const isFiniteNumber = (value) => typeof value === 'number' && Number.isFinite(value)
const isBetween = (value, min, max) => isFiniteNumber(value) && value >= min && value <= max

function validateLayers(layers) {
  if (!Array.isArray(layers) || layers.length === 0) return ['camadas precisa ter ao menos uma camada']
  const problems = []
  layers.forEach((layer, index) => {
    const parameters = layer?.zzfx
    if (!Array.isArray(parameters) || parameters.length > ZZFX_PARAMETER_COUNT) {
      problems.push(`camada ${index}: zzfx precisa ser uma lista de até ${ZZFX_PARAMETER_COUNT} números`)
    } else if (![...parameters].every((value) => value === undefined || isFiniteNumber(value))) {
      problems.push(`camada ${index}: zzfx só aceita números (ou posições vazias, como o designer gera)`)
    }
    if (layer?.em !== undefined && !isBetween(layer.em, 0, Infinity)) problems.push(`camada ${index}: em precisa ser 0 ou mais`)
  })
  return problems
}

// Problemas de uma entrada (lista vazia = entrada válida)
export function validateSoundEntry(id, entry, { legacyNames = [] } = {}) {
  const problems = []
  if (!SOUND_ID_PATTERN.test(id)) problems.push('id fora do formato <grupo>.<quem>.<evento>')
  if (!entry || typeof entry !== 'object') return [...problems, 'a entrada precisa ser um objeto']

  for (const field of Object.keys(entry)) if (!KNOWN_FIELDS.has(field)) problems.push(`campo desconhecido: ${field}`)

  if (typeof entry.intencao !== 'string' || !entry.intencao.trim()) problems.push('intencao vazia')
  else if (entry.intencao.includes('\n') || entry.intencao.length > MAX_INTENT_LENGTH) problems.push(`intencao precisa caber numa linha de até ${MAX_INTENT_LENGTH} caracteres`)

  if (!SOUND_CATEGORIES.includes(entry.categoria)) problems.push(`categoria precisa ser ${SOUND_CATEGORIES.join(' ou ')}`)
  const isInterfaceId = id.startsWith('ui.')
  if (isInterfaceId !== (entry.categoria === 'interface')) problems.push('só os ids ui.* têm categoria interface')

  if (!Object.hasOwn(MIX_LAYERS, entry.camadaDaMixagem)) problems.push(`camadaDaMixagem desconhecida: ${entry.camadaDaMixagem}`)
  if ((entry.categoria === 'interface') !== (entry.camadaDaMixagem === 'interface')) problems.push('a categoria interface anda junto com a camada interface')

  if (!isBetween(entry.volumeDb, MIN_VOLUME_DB, 0)) problems.push(`volumeDb precisa estar entre ${MIN_VOLUME_DB} e 0`)
  if (!Number.isInteger(entry.prioridade) || !isBetween(entry.prioridade, 0, MAX_EFFECT_PRIORITY)) problems.push(`prioridade precisa ser inteira de 0 a ${MAX_EFFECT_PRIORITY}`)
  if (!isBetween(entry.variacao?.pitch, 0, MAX_VARIATION_SHARE) || !isBetween(entry.variacao?.volume, 0, MAX_VARIATION_SHARE)) {
    problems.push(`variacao.pitch e variacao.volume precisam estar entre 0 e ${MAX_VARIATION_SHARE}`)
  }
  if (!isBetween(entry.intervaloMs, 0, Infinity)) problems.push('intervaloMs precisa ser 0 ou mais')
  if (!Number.isInteger(entry.vozes) || !isBetween(entry.vozes, 1, MAX_VOICES_PER_SOUND)) problems.push(`vozes precisa ser inteira de 1 a ${MAX_VOICES_PER_SOUND}`)
  if (!isBetween(entry.pan, 0, 1)) problems.push('pan precisa estar entre 0 e 1')

  if (entry.duck !== undefined && !Object.hasOwn(MUSIC_DUCK_LEVELS, entry.duck)) problems.push(`duck desconhecido: ${entry.duck}`)
  if (MIX_LAYERS_REQUIRING_DUCK.includes(entry.camadaDaMixagem) && entry.duck === undefined) {
    problems.push(`a camada ${entry.camadaDaMixagem} só vale com duck na música`)
  }

  const hasLayers = entry.camadas !== undefined
  const hasLegacy = entry.legado !== undefined
  if (hasLayers === hasLegacy) problems.push('a entrada precisa de camadas (ZzFX) ou de legado, e só de um dos dois')
  if (hasLayers) problems.push(...validateLayers(entry.camadas))
  if (hasLegacy && !legacyNames.includes(entry.legado)) problems.push(`som antigo desconhecido: ${entry.legado}`)

  return problems.map((problem) => `${id}: ${problem}`)
}

// Problemas do catálogo inteiro: cada entrada, ids repetidos ou no grupo errado e nomes antigos usados duas vezes
export function validateSoundCatalog(catalog, { legacyNames = [] } = {}) {
  const problems = []
  for (const id of catalog.duplicateIds) problems.push(`${id}: id repetido em dois grupos`)
  for (const id of catalog.misplacedIds) problems.push(`${id}: está no arquivo de outro grupo`)

  const entriesByLegacyName = new Map()
  for (const [id, entry] of catalog.entries) {
    problems.push(...validateSoundEntry(id, entry, { legacyNames }))
    if (entry?.legado) entriesByLegacyName.set(entry.legado, [...(entriesByLegacyName.get(entry.legado) ?? []), id])
  }
  for (const [legacyName, ids] of entriesByLegacyName) {
    if (ids.length > 1) problems.push(`${legacyName}: som antigo usado por ${ids.join(' e ')}`)
  }
  return problems
}

// Sons antigos que ainda não têm entrada (enquanto a comparação de estado emitir esses nomes, eles ficariam mudos)
export function findLegacySoundsWithoutEntry(catalog, legacyNames) {
  return legacyNames.filter((legacyName) => !catalog.idByLegacyName.has(legacyName))
}
