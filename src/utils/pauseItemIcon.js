// Ícone de item do menu de pausa (do jogo sozinho e do online): recorta as bordas transparentes e centraliza em 128 x 128,
// para todos os ícones aparecerem do mesmo tamanho.
export function normalizePauseItemIcon(image) {
  if (!image?.complete || image.dataset.normalized === 'true') return

  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight

  const context = canvas.getContext('2d', { willReadFrequently: true })
  if (!context) return

  context.drawImage(image, 0, 0)

  let pixels
  try {
    pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
  } catch {
    return
  }

  let left = canvas.width
  let top = canvas.height
  let right = 0
  let bottom = 0

  for (let y = 0; y < canvas.height; y += 1) {
    for (let x = 0; x < canvas.width; x += 1) {
      if (pixels[(y * canvas.width + x) * 4 + 3] > 8) {
        left = Math.min(left, x)
        top = Math.min(top, y)
        right = Math.max(right, x + 1)
        bottom = Math.max(bottom, y + 1)
      }
    }
  }

  if (right <= left || bottom <= top) return

  const visibleWidth = right - left
  const visibleHeight = bottom - top
  const scale = 128 / Math.max(visibleWidth, visibleHeight)
  const renderedWidth = Math.round(visibleWidth * scale)
  const renderedHeight = Math.round(visibleHeight * scale)
  const cropped = document.createElement('canvas')
  cropped.width = 128
  cropped.height = 128
  cropped.getContext('2d')?.drawImage(
    canvas,
    left,
    top,
    visibleWidth,
    visibleHeight,
    Math.round((128 - renderedWidth) / 2),
    Math.round((128 - renderedHeight) / 2),
    renderedWidth,
    renderedHeight,
  )

  image.dataset.normalized = 'true'
  image.src = cropped.toDataURL('image/png')
}
