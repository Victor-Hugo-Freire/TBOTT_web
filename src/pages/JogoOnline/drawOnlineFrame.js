import { CONSUMABLE_INFO } from '../../data/economy.js'
import { CONSUMABLE_SPRITES } from '../../data/itemSprites.js'
import { findNearbyPedestal, getRoomPedestals } from '../../utils/pedestals.js'
import { formatRunTime } from '../../utils/formatDuration.js'
import { getHeartStates } from '../../utils/health.js'
import { getDiceRoll } from '../../utils/itensFliperama.js'
import { getExtraLives } from '../../utils/itensPacto.js'
import { getCurrentRoom, getEnterFade, getRunStats } from '../../utils/run.js'
import { drawBossBar, getBossBar } from '../SalaInicial/scene/drawBossBar.js'
import { drawDebug, drawDebugPanel } from '../SalaInicial/scene/drawDebug.js'
import { drawFloorBanner } from '../SalaInicial/scene/drawFloorBanner.js'
import { drawHearts, getHeartsHeight } from '../SalaInicial/scene/drawHearts.js'
import { drawHud, getHudBottom } from '../SalaInicial/scene/drawHud.js'
import { drawItemInfo } from '../SalaInicial/scene/drawItemInfo.js'
import { drawItemList } from '../SalaInicial/scene/drawItemList.js'
import { drawMinimap } from '../SalaInicial/scene/drawMinimap.js'
import { drawRunScene, getFloorFade } from '../SalaInicial/scene/drawScene.js'
import { drawTimer } from '../SalaInicial/scene/drawTimer.js'
import { getHudTop } from '../SalaInicial/scene/view.js'
import { ROOM_FLOOR, ROOM_SIZE } from '../../utils/roomMovement.js'

// Um quadro da partida online, no canvas. É o desenho do solo (SalaInicial.jsx, função draw) para a run vista por UM jogador
// (viewAs): os mesmos HUD, minimapa, barra do chefe, faixa do andar e escurecimentos. Fica separado para não mexer no solo.
// frame = { canvas, view, pixelRatio, run, sheets, partnerSheets, hudImages, reduceMotion, elapsedMs, enterMs, showMinimap }
export function drawOnlineFrame(ctx, frame) {
  const { canvas, view, pixelRatio, run, sheets, partnerSheets, hudImages, reduceMotion, elapsedMs, enterMs, showMinimap, showDebug } = frame

  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.clearRect(0, 0, canvas.width, canvas.height)
  if (!run) {
    ctx.fillStyle = '#000'
    ctx.fillRect(0, 0, canvas.width, canvas.height)
    return
  }

  // A partir daqui, tudo é desenhado em unidades da sala
  const scale = view.scale * pixelRatio
  ctx.setTransform(scale, 0, 0, scale, view.offsetX * pixelRatio, view.offsetY * pixelRatio)
  const screen = {
    left: -view.offsetX / view.scale,
    top: -view.offsetY / view.scale,
    width: canvas.clientWidth / view.scale,
    height: canvas.clientHeight / view.scale,
  }
  drawRunScene(ctx, run, sheets, reduceMotion, screen, partnerSheets)
  // F3 (só em desenvolvimento ou no build de teste): o mesmo desenho de depuração do solo (caixas, alvos, portas)
  if (showDebug) drawDebug(ctx, run)

  // Faixa, HUD e contador são desenhados em pixels da tela (sem a escala da sala), para ficarem nítidos
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  const toScreenX = (x) => Math.round((view.offsetX + x * view.scale) * pixelRatio)
  const toScreenY = (y) => Math.round((view.offsetY + y * view.scale) * pixelRatio)
  const pixelSize = Math.max(2, Math.round(4 * scale))
  const visibleTop = Math.max(0, screen.top)
  const visibleHeight = Math.min(ROOM_SIZE.height, screen.top + screen.height) - visibleTop
  const hudTop = toScreenY(getHudTop(visibleTop))

  drawHud(ctx, hudImages, {
    health: run.health,
    maxHealth: getRunStats(run).maxHealth,
    extraLives: getExtraLives(run),
    diceRoll: getDiceRoll(run),
    grains: run.grains,
    forks: run.forks,
    left: toScreenX(screen.left + 20),
    top: hudTop,
    pixelSize,
  })
  drawTimer(ctx, formatRunTime(elapsedMs), Math.round((canvas.clientWidth / 2) * pixelRatio), hudTop, pixelSize)

  // Os corações do outro jogador (co-op): uma linha menor, logo abaixo dos contadores, uma linha por jogador
  const partnerHeartSize = Math.max(1, Math.floor(pixelSize / 2))
  const partnerRowHeight = getHeartsHeight(partnerHeartSize) + partnerHeartSize * 2
  let partnerRowsBottom = getHudBottom(hudTop, pixelSize, getDiceRoll(run) !== null)
  for (const other of run.partners ?? []) {
    const maxHealth = getRunStats({ ...run, characterId: other.characterId, items: other.items }).maxHealth
    drawHearts(ctx, getHeartStates(other.health, maxHealth), toScreenX(screen.left + 20), partnerRowsBottom + partnerHeartSize * 2, partnerHeartSize)
    partnerRowsBottom += partnerRowHeight
  }

  const room = getCurrentRoom(run)
  const itemBannerOn = Boolean(run.banner?.subtitle)
  const pedestals = run.transition || run.death || itemBannerOn ? [] : getRoomPedestals(run, room)
  const nearby = findNearbyPedestal(pedestals, run.player)
  if (nearby) {
    drawItemInfo(ctx, {
      item: getPedestalInfo(run, nearby),
      left: toScreenX(screen.left + 20),
      top: partnerRowsBottom + pixelSize * 4,
      maxWidth: Math.round(Math.min(canvas.width * 0.34, 460 * pixelRatio)),
      fontSize: Math.round(Math.max(13, 17 * view.scale) * pixelRatio),
    })
  }

  const minimapRight = canvas.width - Math.round(18 * pixelRatio)
  const minimapBottom = drawMinimap(ctx, run.floor, room, {
    right: minimapRight,
    top: Math.round(18 * pixelRatio),
    scale: pixelRatio * (showMinimap ? 2 : 0.9),
    expanded: showMinimap,
    maxWidth: canvas.width * 0.5,
    maxHeight: canvas.height * 0.75,
  })
  if (!showMinimap) {
    drawItemList(ctx, run.items, { right: minimapRight, top: minimapBottom + Math.round(8 * pixelRatio), size: Math.round(26 * pixelRatio) })
  }

  const bossBar = run.transition ? null : getBossBar(run.targets)
  if (bossBar) {
    drawBossBar(ctx, bossBar, {
      centerX: Math.round((canvas.clientWidth / 2) * pixelRatio),
      bottom: toScreenY(visibleTop + visibleHeight) - pixelSize * 4,
      pixelSize,
      timeMs: performance.now(),
      reduceMotion,
    })
  }

  // Entrada na partida e troca de andar: a tela escurece por cima da sala e do HUD
  const fade = Math.max(getFloorFade(run), getEnterFade(enterMs))
  if (fade > 0) {
    ctx.fillStyle = `rgba(0, 0, 0, ${fade})`
    ctx.fillRect(0, 0, canvas.width, canvas.height)
  }

  // F3: o painel de depuração do solo (no canto de cima à direita)
  if (showDebug) {
    drawDebugPanel(ctx, run, { right: canvas.width - Math.round(12 * pixelRatio), top: Math.round(12 * pixelRatio), fontSize: Math.round(13 * pixelRatio) })
  }

  if (run.banner && !run.finished) {
    drawFloorBanner(ctx, {
      text: run.banner.text,
      subtitle: run.banner.subtitle,
      elapsedMs: run.banner.elapsedMs,
      reduceMotion,
      left: toScreenX(ROOM_FLOOR.left),
      right: toScreenX(ROOM_FLOOR.right),
      centerY: toScreenY(visibleTop + visibleHeight * (run.banner.subtitle ? 0.3 : 0.18)),
      pixelSize: Math.max(3, Math.round(6 * scale)),
    })
  }
}

// O que a caixa de descrição mostra: o item (do catálogo) ou o garfo e o coração da Loja
function getPedestalInfo(run, pedestal) {
  if (pedestal.itemId) return run.catalog[pedestal.itemId]
  return { ...CONSUMABLE_INFO[pedestal.consumable], icon: CONSUMABLE_SPRITES[pedestal.consumable]?.icon }
}
