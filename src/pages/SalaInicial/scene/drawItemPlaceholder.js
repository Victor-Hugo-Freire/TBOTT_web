import { ITEM_PLACEHOLDERS } from '../../../data/itemPlaceholders.js'
import { DESCRIPTION_FONT } from './fonts.js'

// Marcador desenhado por código para o item que ainda não tem arte (itemPlaceholders.js): uma forma colorida com a
// letra inicial do item. Serve ao pedestal, ao item sobre a cabeça, à caixa de descrição, à lista de itens e à pausa.

const BORDER_COLOR = '#140806' // o contorno escuro quente do jogo
const LETTER_COLOR = '#f4ece4'

// Item sem arte? (tem marcador)
export function hasPlaceholder(itemId) {
  return Boolean(ITEM_PLACEHOLDERS[itemId])
}

// Desenha o marcador de `itemId` com o centro em (x, y) e `size` de lado (em u ou em pixels, o ctx decide).
export function drawItemPlaceholder(ctx, itemId, x, y, size) {
  const placeholder = ITEM_PLACEHOLDERS[itemId]
  if (!placeholder) return
  const half = size / 2
  ctx.save()
  ctx.translate(x, y)
  ctx.lineWidth = Math.max(2, size / 12)
  ctx.strokeStyle = BORDER_COLOR
  ctx.fillStyle = placeholder.cor
  ctx.beginPath()
  if (placeholder.forma === 'circulo') {
    ctx.arc(0, 0, half, 0, Math.PI * 2)
  } else if (placeholder.forma === 'losango') {
    ctx.moveTo(0, -half)
    ctx.lineTo(half, 0)
    ctx.lineTo(0, half)
    ctx.lineTo(-half, 0)
    ctx.closePath()
  } else {
    ctx.rect(-half * 0.85, -half * 0.85, half * 1.7, half * 1.7)
  }
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = LETTER_COLOR
  ctx.font = `bold ${Math.round(size * 0.55)}px ${DESCRIPTION_FONT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.fillText(placeholder.letra, 0, size * 0.04)
  ctx.restore()
}

// O ícone do marcador como imagem (data URL), para as telas que mostram <img> (menu de pausa) ou getImage (lista de
// itens, caixa de descrição). Cada item gera o seu uma vez só. Sem navegador (testes), devolve null.
const icons = {}
const ICON_SIZE = 64

export function getPlaceholderIcon(itemId) {
  if (!hasPlaceholder(itemId) || typeof document === 'undefined') return null
  if (!icons[itemId]) {
    const canvas = document.createElement('canvas')
    canvas.width = ICON_SIZE
    canvas.height = ICON_SIZE
    drawItemPlaceholder(canvas.getContext('2d'), itemId, ICON_SIZE / 2, ICON_SIZE / 2, ICON_SIZE - 8)
    icons[itemId] = canvas.toDataURL('image/png')
  }
  return icons[itemId]
}
