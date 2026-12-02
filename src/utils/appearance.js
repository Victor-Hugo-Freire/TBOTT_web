import { APPEARANCE_ANCHORS, APPEARANCE_SPRITES, getAppearancePath, getLayerList } from '../data/appearanceSprites.js'
import { FLAP_FRAME_MS } from './player.js'
import { WALK_FRAME_COUNT } from './spriteAnimation.js'

// Uma batida de asas inteira: os 12 quadros do tronco do God, FLAP_FRAME_MS cada (0,6 s parado)
const FLAP_CYCLE_MS = FLAP_FRAME_MS * WALK_FRAME_COUNT

// Aparência dos itens no Tung Tung (as regras estão no topo de appearanceSprites.js).
// Só decide o que aparece e onde; quem desenha é drawPlayer.js.

// Raridades da menor para a maior: o índice decide quem aparece quando 2 itens querem o mesmo slot
const RARITY_ORDER = ['comum', 'incomum', 'especial', 'raro']

// Itens que aparecem no Tung, no máximo 1 por slot.
// items = ids na ordem em que ele pegou (o último é o mais recente); catalog = itens da API, por id.
// Ganha o de maior raridade; empatando, o mais recente (por isso o >=). O efeito do item escondido continua valendo.
// characterId = o personagem: um item com hiddenFor não aparece nele (o God já tem as asas dele, então as Asas de Querubim não se desenham).
export function getVisibleItems(items, catalog, characterId) {
  const bySlot = {}
  for (const id of items) {
    const appearance = APPEARANCE_SPRITES[id]
    if (!appearance || appearance.hiddenFor?.includes(characterId)) continue // item sem desenho no Tung
    const current = bySlot[appearance.slot]
    if (!current || getRarityRank(id, catalog) >= getRarityRank(current, catalog)) {
      bySlot[appearance.slot] = id
    }
  }
  return Object.values(bySlot)
}

// Posição da raridade em RARITY_ORDER (-1 = sem raridade, perde de todas).
// Item de voo (effect.flying, as Asas) ganha de todos: quem voa tem de mostrar as asas.
function getRarityRank(id, catalog) {
  if (catalog[id]?.effect?.flying) return RARITY_ORDER.length
  return RARITY_ORDER.indexOf(catalog[id]?.rarity)
}

// Camadas a desenhar agora. pose = getPlayerPose (player.js); visibleItems = getVisibleItems; characterId = o personagem
// (só o chifre tem imagem própria por personagem).
// Cada camada: { itemId, path, position ('aura', 'atras' ou 'frente'), offset [dx, dy] em px da célula,
// rotation em graus e pivot [x, y] (o ponto em volta do qual gira, só no bastão) }.
// - Dano e morte: nenhuma camada (o Tung fica branco ou vermelho e a camada destoaria).
// - Golpe: o bastão gira em volta do ombro; nos quadros em que a ponta fica atrás da cabeça ou do corpo, ele some.
// flyMs = o relógio do voo do jogador (player.flyMs; 0 com "reduzir movimento"): a camada com `frames` (o bater de asas) escolhe o
// quadro dele, FLAP_CYCLE_MS por volta, o mesmo ritmo das asas do God.
export function getAppearanceLayers(visibleItems, pose, characterId, flyMs = 0) {
  if (pose.sheet !== 'walk' && pose.sheet !== 'attack') return []
  const anchors = APPEARANCE_ANCHORS[pose.direction]
  const layers = []
  for (const id of visibleItems) {
    const item = APPEARANCE_SPRITES[id]
    // Lista vazia: não aparece nessa direção (o Elixir de frente fica escondido pela cabeça). O Bambolê e o Tênis têm duas camadas.
    for (const layer of getLayerList(item, pose.direction)) {
      const move = getLayerMove(item.slot, anchors, pose, layer)
      if (!move) continue // escondida neste quadro
      const shift = layer.shift ?? [0, 0] // lugar da camada, somado ao deslocamento do quadro
      const offset = [move.offset[0] + shift[0], move.offset[1] + shift[1]]
      const path = layer.frames ? layer.frames[Math.floor(flyMs / (FLAP_CYCLE_MS / layer.frames.length)) % layer.frames.length] : layer.path
      layers.push({ itemId: id, path: getAppearancePath({ ...layer, path }, item, characterId), position: layer.position, ...move, offset })
    }
  }
  return layers
}

// Quanto a camada anda em relação ao quadro 0 do andar (a imagem já vem desenhada no lugar desse quadro).
// null = a camada não aparece neste quadro.
function getLayerMove(slot, anchors, pose, layer) {
  // A aura fica parada no chão: os pés não se mexem
  if (slot === 'aura') return { offset: [0, 0], rotation: 0, pivot: null }
  // Os tênis: cada um anda com o pé dele, no quadro das PERNAS (que no golpe também segue o andar). Os pés só andam para os lados.
  if (slot === 'pes') {
    const dx = anchors.feet[pose.legs?.frame]?.[layer.foot === 'left' ? 0 : 1] ?? 0
    return { offset: [dx, 0], rotation: 0, pivot: null }
  }
  // No golpe, o bastão gira em volta do ombro (a ponta vai junto)
  if (slot === 'bastao' && pose.sheet === 'attack') {
    const bat = anchors.attackBat[pose.frame]
    if (!bat) return null
    return { offset: [bat[0], bat[1]], rotation: bat[2], pivot: anchors.shoulder }
  }
  // Andando, o bastão balança: o anel muda de lugar e o ângulo muda (giro em volta do anel do quadro 0)
  if (slot === 'bastao') {
    const first = anchors.walk[0]
    const now = anchors.walk[pose.frame]
    return {
      offset: [now.batRing[0] - first.batRing[0], now.batRing[1] - first.batRing[1]],
      rotation: now.batAngle - first.batAngle,
      pivot: first.batRing,
    }
  }
  // As costas e a cintura andam com o corpo, que não balança para os lados como a cabeça (no golpe, valem os quadros da cabeça)
  if ((slot === 'costas' || slot === 'cintura') && pose.sheet === 'walk') return { offset: anchors.walkBody[pose.frame], rotation: 0, pivot: null }
  // A cabeça e o rosto andam com a cabeça (no golpe, a cabeça do golpe)
  const head = pose.sheet === 'attack' ? anchors.attackHead[pose.frame] : anchors.walk[pose.frame].head
  return { offset: head ?? [0, 0], rotation: 0, pivot: null }
}
