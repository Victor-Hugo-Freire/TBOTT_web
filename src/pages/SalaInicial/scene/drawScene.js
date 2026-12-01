import { getVisibleItems } from '../../../utils/appearance.js'
import { applyUnlocking, getRoomDoors, SIDE_VECTORS } from '../../../utils/doors.js'
import { getBodySize } from '../../../utils/itensEspeciais.js'
import { canFly } from '../../../utils/itensGod.js'
import { getRoomPedestals } from '../../../utils/pedestals.js'
import { PUDDLE_FALL_CAUSE, TRALALERO_CAUSE } from '../../../utils/roomInteractions.js'
import { ROOM_SIZE } from '../../../utils/roomMovement.js'
import { getFlyingSortY } from '../../../utils/roomObstacles.js'
import {
  applyStageDoor,
  FLOOR_TRANSITION_MS,
  getCurrentRoom,
  getDrumFall,
  getRoomObstacles,
  getRoomTheme,
  getRunStats,
  getStageCurtain,
  isDrumVisible,
  isSecretMarkVisible,
} from '../../../utils/run.js'
import { drawDoors, drawSecretMark } from './drawDoors.js'
import { drawCollecting, drawDrops, drawNotice } from './drawDrops.js'
import { drawEnemy, drawEnemyFloor, drawEnemyShots, drawEnemyShotsFloor } from './drawEnemies.js'
import { drawDrum, drawDrumDust, drawDrumText } from './drawDrum.js'
import { drawBreakingObstacles, drawFloorObstacles, drawObstacle } from './drawObstacles.js'
import { drawDove, drawFlashes, drawFloorFlashes, drawHaloOrb, drawMirrorRays, drawPlayerAuras, drawProjectiles, drawPuddles, drawShards, drawStinkAura } from './drawItemEffects.js'
import { drawHeldItem, drawPedestal } from './drawPedestals.js'
import { drawPlayer, getLiftedFeet } from './drawPlayer.js'
import { drawRoom } from './drawRoom.js'
import { drawPuddleFall, drawSharkGrab } from './drawShark.js'
import { drawGodStatue, drawRoomScenery, GOD_STATUE_FEET_Y } from './drawSpecialRooms.js'
import { ROOM_VIEW_BOTTOM_EXTRA } from './view.js'
import { ROOM_THEMES } from './themes.js'

// Desenha a run em unidades da sala (o ctx já vem com a escala da tela): a sala atual ou,
// na troca de sala, a sala de origem e a nova deslizando juntas.
// screen = a área da tela em unidades da sala: { left, top, width, height } (left e top ficam <= 0 quando sobra tela).
// partnerSheets (co-op) = { [characterId]: sheets } dos outros jogadores; sem ele, usam as mesmas folhas do jogador principal.
export function drawRunScene(ctx, run, sheets, reduceMotion, screen, partnerSheets = null) {
  // timeMs: um só relógio para as duas salas da transição (as setas da esteira andam com ele)
  // unlocking: a porta trancada que está abrindo agora (só existe na sala atual)
  // death: a morte (a do Tralalero tem o seu próprio desenho); finMs: o relógio da barbatana, o mesmo da lógica
  const options = {
    sheets,
    reduceMotion,
    extraX: -screen.left,
    timeMs: performance.now(),
    unlocking: run.unlocking,
    death: run.death,
    finMs: run.finMs,
    drumDrop: run.drumDrop, // o tambor caindo do céu na sala do chefe (veja getDrumFall)
    pickup: run.pickup, // o item pego agora, sobre a cabeça do Tung
    vanishing: run.vanishing, // itens sumindo da sala de escolha (cada um diz de que sala é)
    // Efeitos dos itens na sala atual (itemEffects.js): poças, efeitos que tocam uma vez e o que acompanha o Tung
    puddles: run.puddles,
    shards: run.shards, // lascas do Parmesão voando
    projectiles: run.projectiles, // pedras do Estilingue voando
    collecting: run.collecting, // grão, garfo e coração que acabaram de ser pegos (animação "coleta")
    notice: run.notice, // aviso curto em cima do Tung ("Faltam grãos"...)
    arcadeSpin: run.arcadeSpin, // o tambor do Fliperama girando numa jogada
    flashes: run.flashes,
    effects: run.effects,
    targets: run.targets, // os inimigos da sala atual (o alvo de treino é desenhado pelo F3)
    enemyFloor: run.enemyFloor, // o gelo do Pinguino e o queijo quente no chão
    enemyShots: run.enemyShots, // caroços, pizzas e anéis de vapor
    stage: run.stage, // a luta das ondas do Palco (a cortina nas portas)
    fullHealth: run.health >= getRunStats(run).maxHealth, // sem a vida cheia, a porta do Palco aparece fechada
    visibleItems: getVisibleItems(run.items, run.catalog, run.characterId), // itens que aparecem no Tung (1 por slot)
    characterId: run.characterId, // as asas do God e o chifre de cada personagem
    flying: canFly(run.characterId, run.items, run.catalog), // voa pela ficha (God) ou por item (Asas)
    size: getBodySize(run.items, run.catalog), // Seringa de Trembolona: o Tung é desenhado maior
    // Co-op: os outros jogadores da run (no solo, run.partners não existe e nada muda)
    partners: (run.partners ?? []).map((other) => ({
      slot: other.slot,
      player: other.player,
      characterId: other.characterId,
      flying: canFly(other.characterId, other.items, run.catalog),
      size: getBodySize(other.items, run.catalog),
      visibleItems: getVisibleItems(other.items, run.catalog, other.characterId),
      effects: other.effects,
      pickup: other.pickup,
      notice: other.notice,
      collecting: other.collecting,
      sheets: partnerSheets?.[other.characterId] ?? sheets,
    })),
  }
  const { transition } = run
  if (transition?.type !== 'room') {
    const room = getCurrentRoom(run)
    const pedestals = getRoomPedestals(run, room)
    drawRoomScene(ctx, run.floor, room, run.obstacles, pedestals, run.player, isSecretMarkVisible(run), options)
    return
  }

  // Durante a troca de sala, run.roomId ainda é a sala de origem
  const fromRoom = getCurrentRoom(run)
  const toRoom = run.floor.rooms.find((room) => room.id === transition.toRoomId)
  const fromPedestals = getRoomPedestals(run, fromRoom)
  const toPedestals = getRoomPedestals(run, toRoom)
  // Co-op: o jogador desta tela pode não ser quem lidera o quadro, então cada um é achado pela vaga (fromPlayers), e não pelo
  // transition.fromPlayer (que é o de quem lidera): com a morte de quem olha, o desenho da morte receberia o jogador errado
  const fromPlayer = transition.fromPlayers?.[run.slot] ?? transition.fromPlayer
  const fromOptions = transition.fromPlayers
    ? { ...options, partners: options.partners.map((other) => ({ ...other, player: transition.fromPlayers[other.slot] ?? other.player })) }
    : options
  const drawFrom = () =>
    drawRoomScene(ctx, run.floor, fromRoom, transition.fromObstacles, fromPedestals, fromPlayer, isSecretMarkVisible(run), fromOptions)
  // A sala nova entra vazia: o jogador aparece nela quando a transição termina
  const drawTo = () =>
    drawRoomScene(ctx, run.floor, toRoom, getRoomObstacles(run.floor, toRoom), toPedestals, null, false, {
      ...options,
      unlocking: null,
      pickup: null,
      puddles: [],
      shards: [],
      projectiles: [],
      flashes: [],
      collecting: [],
      notice: null,
      targets: [], // os inimigos da sala nova só aparecem quando ela termina de entrar
      enemyFloor: [],
      enemyShots: [],
      stage: null,
      partners: [],
    })
  const progress = transition.elapsedMs / transition.durationMs

  // Reduzir movimento: em vez de deslizar, escurece até a metade e clareia já na sala nova
  if (reduceMotion) {
    if (progress < 0.5) drawFrom()
    else drawTo()
    fillScreen(ctx, screen, progress < 0.5 ? progress * 2 : (1 - progress) * 2)
    return
  }

  // A câmera anda na direção da porta: a sala de origem sai pelo lado oposto e a nova entra pela porta.
  // Andar uma tela inteira (pelo menos uma sala, com a faixa de rodapé dela) faz as duas salas nunca se cobrirem.
  const vector = SIDE_VECTORS[transition.side]
  const distanceX = screen.width
  const distanceY = Math.max(ROOM_SIZE.height + ROOM_VIEW_BOTTOM_EXTRA, screen.height)
  const eased = smoothStep(progress)
  drawShifted(ctx, vector.x * -eased * distanceX, vector.y * -eased * distanceY, drawFrom)
  drawShifted(ctx, vector.x * (1 - eased) * distanceX, vector.y * (1 - eased) * distanceY, drawTo)
}

// Na morte a sala só escurece em parte: o personagem caído continua aparecendo atrás do aviso
const DEATH_DIM = 0.6

// Escurecimento da troca de andar: 0 (nada) a 1 (preto). Escurece até 450 ms e clareia até 900 ms.
// Depois do fim da run a tela fica escura, atrás do aviso.
export function getFloorFade(run) {
  if (run.finished) return run.death ? DEATH_DIM : 1
  if (run.transition?.type !== 'floor') return 0
  const half = FLOOR_TRANSITION_MS / 2
  const { elapsedMs } = run.transition
  return elapsedMs < half ? elapsedMs / half : Math.max(0, 1 - (elapsedMs - half) / half)
}

// Uma sala, de baixo para cima: sala, piso, cenário, portas, marca da adega,
// depois obstáculos, tambor, pedestais, inimigos e jogador na ordem dos pés (quem está mais embaixo fica na frente).
// pedestals = getRoomPedestals da sala; player = null desenha a sala sem o jogador.
function drawRoomScene(ctx, floor, room, obstacles, pedestals, player, showSecretMark, options) {
  const { sheets, reduceMotion, extraX, timeMs, unlocking, death, finMs, drumDrop, pickup, vanishing } = options
  const { puddles, shards, projectiles, flashes, effects, visibleItems, characterId, flying, size } = options // efeitos e aparência dos itens
  const { collecting, notice, arcadeSpin } = options // grãos, garfos e corações; aviso; tambor do Fliperama
  const { targets, enemyFloor, enemyShots, stage, fullHealth } = options // os inimigos, os rastros deles no chão, os projéteis e o Palco
  const partners = options.partners ?? [] // co-op: os outros jogadores
  // Morte na poça do Tralalero: puxado por ele ou caído sozinho. Nas duas, a barbatana da volta some
  // (a animação desenha a dela).
  const pulledByShark = death?.cause === TRALALERO_CAUSE
  const fellInPuddle = death?.cause === PUDDLE_FALL_CAUSE
  const theme = getRoomTheme(floor, room)
  drawRoom(ctx, extraX, theme)
  drawFloorObstacles(ctx, obstacles, timeMs, reduceMotion)
  drawPuddles(ctx, puddles) // poças de molho da Concha, no chão
  drawFloorFlashes(ctx, flashes) // mancha de whisky do respingo do Sabor, no chão
  // Meia Fedida: a aura de fedor de cada jogador, no chão (o tamanho vem de effects.stinkRadius)
  if (player && !player.dead && effects?.stinkRadius) drawStinkAura(ctx, player, effects.stinkRadius, timeMs)
  for (const other of partners) {
    if (other.effects?.stinkRadius && !other.player.dead) drawStinkAura(ctx, other.player, other.effects.stinkRadius, timeMs)
  }
  drawEnemyFloor(ctx, enemyFloor) // gelo do Pinguino e queijo quente, no chão
  drawEnemyShotsFloor(ctx, enemyShots) // sombras dos projéteis, marca da pizza e anel de vapor, no chão
  const arcadeSpinMs = arcadeSpin?.roomId === room.id ? arcadeSpin.elapsedMs : null
  drawRoomScenery(ctx, room.type, { finMs, hideFin: pulledByShark || fellInPuddle, arcadeSpinMs })
  drawDrops(ctx, room.drops, timeMs, reduceMotion) // grãos, garfos e corações no chão (embaixo de quem anda)

  let doors = applyStageDoor(applyUnlocking(getRoomDoors(floor, room), unlocking), floor, fullHealth)
  // Palco em luta: a cortina de veludo fecha (ou abre) o vão das portas
  if (room.type === 'palco' && stage) doors = doors.map((door) => ({ ...door, curtain: getStageCurtain(stage) }))
  drawDoors(ctx, doors, ROOM_THEMES[theme])
  const secretDoor = room.secret ? doors.find((door) => door.side === room.secret.side) : null
  if (showSecretMark && secretDoor?.state === 'hidden') drawSecretMark(ctx, secretDoor.side)

  // O tambor só aparece depois de cair do céu (na sala do chefe que ainda vai entrar deslizando, ele ainda não caiu).
  // Com "reduzir movimento", ele já aparece no chão, sem a queda e sem a poeira.
  const drum = isDrumVisible(room) && room.drumDropped ? obstacles.find((obstacle) => obstacle.mechanic === 'tambor') : null
  const drumFall = reduceMotion ? getDrumFall(null) : getDrumFall(drumDrop)
  const sprites = []
  for (const obstacle of obstacles) {
    if (obstacle.blocking && !obstacle.removed) {
      sprites.push({ feetY: getFeetY(obstacle.box), draw: () => drawObstacle(ctx, obstacle, timeMs, reduceMotion) })
    }
  }
  if (drum) sprites.push({ feetY: getFeetY(drum.box), draw: () => drawDrum(ctx, drum.box, drumFall.height) })
  // A estátua do Tung Tung God também entra na ordem dos pés: o jogador passa por trás dela
  if (room.type === 'god') sprites.push({ feetY: GOD_STATUE_FEET_Y, draw: () => drawGodStatue(ctx) })
  for (const pedestal of pedestals) {
    // O item que está sumindo deste pedestal (o que não foi escolhido), se houver
    const leaving = vanishing.find((item) => item.roomId === room.id && item.pedestalId === pedestal.id) ?? null
    sprites.push({ feetY: pedestal.y, draw: () => drawPedestal(ctx, pedestal, { timeMs, reduceMotion, leaving }) })
  }
  for (const target of targets) {
    if (target.enemyId) sprites.push({ feetY: target.y, draw: () => drawEnemy(ctx, target, reduceMotion, timeMs) })
  }
  if (player) {
    const drawTung = () => {
      // Na poça, no lugar do personagem caído: a animação dele sendo puxado ou afundando sozinho
      if (pulledByShark) drawSharkGrab(ctx, sheets, player, death.fin, reduceMotion)
      else if (fellInPuddle) drawPuddleFall(ctx, sheets, player, death.fin, reduceMotion)
      else {
        // Efeitos dos itens que acompanham o Tung, na frente dele: a bolha do escudo, o vapor e o cacau
        drawPlayer(ctx, sheets, player, reduceMotion, visibleItems, characterId, timeMs, flying, size)
        // Quem voa (o God, ou quem tem as Asas) está acima do chão: a bolha e o vapor acompanham o corpo
        if (effects && !player.dead) drawPlayerAuras(ctx, getLiftedFeet(player, characterId, reduceMotion, timeMs, flying), effects, timeMs)
      }
      // Item que ele acabou de pegar, sobre a cabeça (não aparece na morte)
      if (pickup && !player.dead) drawHeldItem(ctx, getLiftedFeet(player, characterId, reduceMotion, timeMs, flying), pickup, size)
    }
    // Quem voa fica por cima do obstáculo que está sobrevoando
    const feetY = flying ? getFlyingSortY(player, obstacles) : player.y
    sprites.push({ feetY, draw: drawTung })
  }
  for (const other of partners) {
    const feetY = other.flying ? getFlyingSortY(other.player, obstacles) : other.player.y
    sprites.push({ feetY, draw: () => drawPartner(ctx, other, reduceMotion, timeMs) })
  }
  // A Pomba da Paz e cada esfera da Auréola entram na ordem dos pés pela posição delas no chão: a pomba, quando voa até o inimigo, fica
  // na frente dele; a esfera que está atrás do Tung passa por trás dele
  if (player && !player.dead) pushItemFollowers(sprites, effects, ctx, timeMs)
  for (const other of partners) {
    if (!other.player.dead) pushItemFollowers(sprites, other.effects, ctx, timeMs)
  }
  sprites.sort((a, b) => a.feetY - b.feetY).forEach((sprite) => sprite.draw())
  drawEnemyShots(ctx, enemyShots) // o caroço e a pizza voando, na frente de todos

  // Cacos do garrafão voando, poeira da batida do tambor no chão e o "TUNG" acima dele:
  // desenhados por último, o jogador não os cobre
  drawBreakingObstacles(ctx, obstacles, reduceMotion)
  if (drum) drawDrumDust(ctx, drum.box, drumFall.landedMs)
  if (drum && drumFall.height === 0) drawDrumText(ctx, drum.box, room.hits)
  // Lascas do Parmesão voando e efeitos dos itens que tocam uma vez (estalo, notas, mordida, faísca...), por cima de tudo
  drawShards(ctx, shards)
  drawProjectiles(ctx, projectiles)
  drawMirrorRays(ctx, effects) // Globo de Espelho: os raios de cada jogador
  for (const other of partners) drawMirrorRays(ctx, other.effects)
  drawFlashes(ctx, flashes)
  drawCollecting(ctx, partners.length > 0 ? [...collecting, ...partners.flatMap((other) => other.collecting)] : collecting)
  if (player && notice && !player.dead) drawNotice(ctx, player, notice)
  for (const other of partners) {
    if (other.notice && !other.player.dead) drawNotice(ctx, other.player, other.notice)
  }
}

// As esferas da Auréola e a Pomba da Paz de um jogador (effects), como sprites da ordem dos pés
function pushItemFollowers(sprites, effects, ctx, timeMs) {
  for (const orb of effects?.haloOrbs ?? []) sprites.push({ feetY: orb.y, draw: () => drawHaloOrb(ctx, orb, timeMs) })
  if (effects?.dove) sprites.push({ feetY: effects.dove.y, draw: () => drawDove(ctx, effects.dove, timeMs) })
}

// Um jogador que não é o da tela (co-op): o personagem, os efeitos dos itens dele e a seta que o marca
function drawPartner(ctx, other, reduceMotion, timeMs) {
  const { player, characterId, flying, size, visibleItems, effects, pickup, sheets } = other
  drawPlayer(ctx, sheets, player, reduceMotion, visibleItems, characterId, timeMs, flying, size)
  if (player.dead) return
  const feet = getLiftedFeet(player, characterId, reduceMotion, timeMs, flying)
  if (effects) drawPlayerAuras(ctx, feet, effects, timeMs)
  if (pickup) drawHeldItem(ctx, feet, pickup, size)
  drawPartnerMarker(ctx, feet, reduceMotion ? 0 : Math.sin(timeMs / 260) * 4)
}

// A seta sobre a cabeça do outro jogador: um triângulo pequeno apontando para baixo, com o contorno escuro do kit
const MARKER_HEIGHT = 172 // u acima dos pés (acima do aviso das moedas, que fica a 150)
function drawPartnerMarker(ctx, feet, bounce) {
  const x = feet.x
  const y = feet.y - MARKER_HEIGHT + bounce
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(x - 14, y - 16)
  ctx.lineTo(x + 14, y - 16)
  ctx.lineTo(x, y + 8)
  ctx.closePath()
  ctx.lineJoin = 'round'
  ctx.lineWidth = 6
  ctx.strokeStyle = '#140806'
  ctx.stroke()
  ctx.fillStyle = '#f4ece4'
  ctx.fill()
  ctx.restore()
}

// Os pés de um obstáculo ficam no meio da borda de baixo da caixa
function getFeetY(box) {
  return box.y + box.height
}

function drawShifted(ctx, x, y, draw) {
  ctx.save()
  ctx.translate(x, y)
  draw()
  ctx.restore()
}

function fillScreen(ctx, screen, alpha) {
  ctx.fillStyle = `rgba(0, 0, 0, ${alpha})`
  ctx.fillRect(screen.left, screen.top, screen.width, screen.height)
}

// Começa e termina devagar (0 -> 0, 1 -> 1)
function smoothStep(value) {
  const clamped = Math.min(1, Math.max(0, value))
  return clamped * clamped * (3 - 2 * clamped)
}
