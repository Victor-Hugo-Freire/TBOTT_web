import { EFFECT_SPRITES } from '../../../data/effectSprites.js'
import { ITEM_SPRITES } from '../../../data/itemSprites.js'
import { SHIELD_BREAK_MS } from '../../../utils/itemEffects.js'
import { getTimedFrame, getTotalDuration } from '../../../utils/spriteAnimation.js'
import { PLAYER_SPRITE_SCALE } from './drawSprite.js'
import { getImage, isImageReady } from './images.js'

// Efeitos visuais dos itens (as folhas "variants" de itemSprites.js) e dos inimigos (effectSprites.js), em unidades
// da sala. Os efeitos não têm pés: cada quadro é desenhado com o meio em (x, y), na escala do Tung.

// Um quadro de uma folha de efeito (uma linha só), com o meio em (x, y). scale = tamanho a mais; angle = giro (radianos).
export function drawEffectSpriteFrame(ctx, sprite, frame, x, y, scale = 1, angle = 0) {
  if (!sprite || frame < 0) return
  const image = getImage(sprite.path)
  if (!isImageReady(image)) return
  const { row } = Object.values(sprite.animations)[0]
  const size = sprite.scale * PLAYER_SPRITE_SCALE * scale
  const width = sprite.frameWidth * size
  const height = sprite.frameHeight * size
  ctx.save()
  ctx.translate(x, y)
  ctx.rotate(angle)
  ctx.imageSmoothingEnabled = true
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(image, frame * sprite.frameWidth, row * sprite.frameHeight, sprite.frameWidth, sprite.frameHeight, -width / 2, -height / 2, width, height)
  ctx.restore()
}

// Um quadro do efeito `variant` do item
function drawEffectFrame(ctx, itemId, variant, frame, x, y, scale = 1, angle = 0) {
  drawEffectSpriteFrame(ctx, ITEM_SPRITES[itemId]?.variants?.[variant], frame, x, y, scale, angle)
}

// Quadro de uma folha de efeito que toca uma vez (-1 depois do fim) ou em laço (loop = true)
export function getEffectSpriteFrame(sprite, elapsedMs, loop) {
  if (!sprite) return -1
  const { durations } = Object.values(sprite.animations)[0]
  if (loop) return getTimedFrame(durations, elapsedMs % getTotalDuration(durations))
  return getTimedFrame(durations, elapsedMs)
}

// Quadro do efeito `variant` do item
function getEffectFrame(itemId, variant, elapsedMs, loop) {
  return getEffectSpriteFrame(ITEM_SPRITES[itemId]?.variants?.[variant], elapsedMs, loop)
}

// A folha de um efeito da lista flashes: a de um inimigo (effect) ou a de um item (itemId + variant)
function getFlashSprite(flash) {
  if (flash.effect) return EFFECT_SPRITES[flash.effect]
  return ITEM_SPRITES[flash.itemId]?.variants?.[flash.variant]
}

// Poças de molho da Concha, no chão (embaixo de tudo): crescem uma vez, ficam no último quadro e apagam no fim
const PUDDLE_FADE_MS = 300

export function drawPuddles(ctx, puddles) {
  for (const puddle of puddles) {
    let frame = getEffectFrame('concha-longa', 'poca-de-molho', puddle.ageMs, false)
    if (frame === -1) frame = ITEM_SPRITES['concha-longa'].variants['poca-de-molho'].animations['poca-de-molho'].frames - 1
    ctx.save()
    ctx.globalAlpha = Math.min(1, (puddle.ms - puddle.ageMs) / PUDDLE_FADE_MS)
    drawEffectFrame(ctx, 'concha-longa', 'poca-de-molho', frame, puddle.x, puddle.y)
    ctx.restore()
  }
}

// Efeitos que tocam uma vez (estalo, notas, mordida, fios de queijo, faísca, lascas, impacto) e os dos inimigos
// (explosão, impacto; as estrelas de atordoado repetem, loop), por cima de tudo
// hold: depois de tocar, fica no último quadro e apaga no fim (a fumaça da Vespina, que fica na sala)
const HOLD_FADE_MS = 400

export function drawFlashes(ctx, flashes) {
  for (const flash of flashes) {
    // Os dos personagens (luz do cetro do God, respingo do taco do Sabor) são desenhados por código
    if (flash.drawn === 'luz') {
      drawLightRing(ctx, flash)
      continue
    }
    if (flash.drawn === 'respingo') {
      drawSplash(ctx, flash)
      continue
    }
    if (flash.drawn === 'acorde') {
      drawChord(ctx, flash)
      continue
    }
    if (flash.drawn === 'mancha') continue // a mancha é do chão: drawFloorFlashes a desenha antes de todos
    const sprite = getFlashSprite(flash)
    let frame = getEffectSpriteFrame(sprite, flash.elapsedMs, Boolean(flash.loop))
    ctx.save()
    if (flash.hold && frame === -1) {
      frame = Object.values(sprite.animations)[0].frames - 1
      ctx.globalAlpha = Math.min(1, (flash.durationMs - flash.elapsedMs) / HOLD_FADE_MS)
    }
    // Espelhado em volta do meio dele (a pauta do Tralalero saindo para a esquerda)
    if (flash.mirror) {
      ctx.translate(flash.x * 2, 0)
      ctx.scale(-1, 1)
    }
    drawEffectSpriteFrame(ctx, sprite, frame, flash.x, flash.y, flash.scale, flash.angle)
    ctx.restore()
  }
}

// Luz do cetro do God: um clarão no alvo e um anel dourado (com um fio branco por dentro) que abre até o alcance do
// dano (flash.range) e apaga. Centrado nos pés do alvo, como o alcance. progress = 0 (começo) a 1 (fim).
function drawLightRing(ctx, flash) {
  const progress = flash.elapsedMs / flash.durationMs
  const radius = flash.range * (0.2 + 0.8 * progress)
  ctx.save()
  ctx.globalAlpha = 1 - progress
  const glow = ctx.createRadialGradient(flash.x, flash.y, 0, flash.x, flash.y, flash.range * 0.5)
  glow.addColorStop(0, 'rgba(255, 255, 255, 0.85)')
  glow.addColorStop(1, 'rgba(255, 214, 102, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(flash.x, flash.y, flash.range * 0.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(255, 214, 102, 0.95)'
  ctx.lineWidth = 2 + 5 * (1 - progress)
  ctx.beginPath()
  ctx.arc(flash.x, flash.y, radius, 0, Math.PI * 2)
  ctx.stroke()
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.8)'
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(flash.x, flash.y, radius * 0.82, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}

// Respingo de whisky do Sabor: gotas âmbar (com um brilho claro) que saltam do alvo em arco até o alcance do
// efeito (flash.range) e caem. Centrado no meio do alvo. progress = 0 (começo) a 1 (fim).
const SPLASH_DROPS = 10

function drawSplash(ctx, flash) {
  const progress = flash.elapsedMs / flash.durationMs
  ctx.save()
  ctx.globalAlpha = 1 - progress * progress
  for (let i = 0; i < SPLASH_DROPS; i++) {
    const angle = (i / SPLASH_DROPS) * Math.PI * 2 + 0.3
    const reach = flash.range * progress * (0.55 + 0.45 * ((i % 3) / 2)) // umas gotas vão mais longe que outras
    const arc = 28 * Math.sin(Math.PI * progress) * (0.6 + 0.4 * (i % 2)) // o salto: sobem e caem
    const x = flash.x + Math.cos(angle) * reach
    const y = flash.y + Math.sin(angle) * reach * 0.6 - arc // 0,6: o chão é visto de cima, achatado
    const radius = 7 * (1 - progress * 0.5)
    ctx.fillStyle = 'rgb(214, 132, 34)'
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = 'rgb(255, 224, 160)'
    ctx.beginPath()
    ctx.arc(x - radius * 0.3, y - radius * 0.3, radius * 0.4, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// Efeitos que ficam no chão, embaixo de todos (como as poças da Concha): a mancha de whisky do Sabor
export function drawFloorFlashes(ctx, flashes) {
  for (const flash of flashes) {
    if (flash.drawn === 'mancha') drawWhiskyStain(ctx, flash)
  }
}

// Mancha de whisky: um círculo âmbar do tamanho do alcance do respingo (flash.range), com pingos em volta. Espalha no
// primeiro quarto do tempo e apaga até o fim. Centrada nos pés do alvo, como o alcance.
function drawWhiskyStain(ctx, flash) {
  const progress = flash.elapsedMs / flash.durationMs
  const spread = Math.min(1, progress / 0.25)
  const radius = flash.range * (0.6 + 0.4 * spread)
  ctx.save()
  ctx.globalAlpha = 0.45 * (1 - progress)
  ctx.fillStyle = 'rgb(176, 98, 22)'
  ctx.beginPath()
  ctx.arc(flash.x, flash.y, radius, 0, Math.PI * 2)
  ctx.fill()
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4 + 0.4
    const distance = radius * (1.05 + 0.1 * (i % 2))
    ctx.beginPath()
    ctx.arc(flash.x + Math.cos(angle) * distance, flash.y + Math.sin(angle) * distance, 8 + 4 * (i % 3), 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// Inimigo respingado pelo Sabor (enemy.whiskyMs > 0): quatro gotas âmbar, com contorno escuro (para ler em qualquer
// chão), caindo do corpo dele, cada uma num tempo. Com "reduzir movimento", as gotas ficam paradas no meio do caminho.
const WHISKY_DRIPS = 4

export function drawWhiskyDrips(ctx, enemy, timeMs, reduceMotion) {
  ctx.save()
  ctx.lineWidth = 2
  ctx.strokeStyle = 'rgb(70, 34, 6)'
  for (let i = 0; i < WHISKY_DRIPS; i++) {
    const phase = reduceMotion ? 0.5 : ((timeMs + i * 250) % 1000) / 1000
    const x = enemy.x + (i - 1.5) * enemy.width * 0.22
    const y = enemy.y - enemy.height * 0.7 + phase * enemy.height * 0.7
    ctx.globalAlpha = 1 - phase * 0.6
    ctx.fillStyle = 'rgb(214, 132, 34)'
    ctx.beginPath()
    ctx.arc(x, y, 7, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = 'rgb(255, 224, 160)'
    ctx.beginPath()
    ctx.arc(x - 2, y - 2, 2.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// Lascas do Parmesão voando: uma lasca recortada do quadro 2 da folha "lascas" (a de cima, com a ponta
// para a direita), virada para onde ela voa
const SHARD_CHIP = { x: 137, y: 10, width: 9, height: 8 } // px de parmesao-curado-lascas.png

export function drawShards(ctx, shards) {
  if (shards.length === 0) return
  const sprite = ITEM_SPRITES['parmesao-curado'].variants.lascas
  const image = getImage(sprite.path)
  if (!isImageReady(image)) return
  const size = sprite.scale * PLAYER_SPRITE_SCALE
  const width = SHARD_CHIP.width * size
  const height = SHARD_CHIP.height * size
  for (const shard of shards) {
    ctx.save()
    ctx.translate(shard.x, shard.y)
    ctx.rotate(Math.atan2(shard.vy, shard.vx))
    ctx.imageSmoothingEnabled = true
    ctx.imageSmoothingQuality = 'high'
    ctx.drawImage(image, SHARD_CHIP.x, SHARD_CHIP.y, SHARD_CHIP.width, SHARD_CHIP.height, -width / 2, -height / 2, width, height)
    ctx.restore()
  }
}

// Projéteis dos itens voando (hoje só a pedra do Estilingue): uma pedrinha cinza com contorno preto e um brilho,
// desenhada por código, sem folha de imagem
const STONE_DRAW_RADIUS = 8

export function drawProjectiles(ctx, projectiles) {
  for (const shot of projectiles) {
    if (shot.kind === 'pedra') drawStone(ctx, shot)
    else if (shot.kind === 'banana') drawBanana(ctx, shot)
    else if (shot.kind === 'coco') drawCoconut(ctx, shot)
    else if (shot.kind === 'pena') drawFeather(ctx, shot)
    else if (shot.kind === 'estrela') drawStar(ctx, shot)
    else if (shot.kind === 'refletido') drawReflectedShot(ctx, shot)
    else if (shot.kind === 'rolha') drawCork(ctx, shot)
    else if (shot.kind === 'eco') drawEcho(ctx, shot)
    else if (shot.kind === 'pegada') drawFootprint(ctx, shot)
    else if (shot.kind === 'espinho') drawSpike(ctx, shot)
    else if (shot.kind === 'bomba-item') drawItemBomb(ctx, shot)
  }
}

// Espumante: a rolha de champanhe voando (um cilindro bege com contorno preto), desenhada por código
function drawCork(ctx, shot) {
  ctx.save()
  ctx.translate(shot.x, shot.y)
  ctx.rotate(Math.atan2(shot.vy, shot.vx))
  ctx.lineWidth = 3
  ctx.strokeStyle = '#000'
  ctx.fillStyle = '#e8c88a'
  ctx.beginPath()
  ctx.rect(-12, -8, 24, 16)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#b98a50'
  ctx.fillRect(4, -8, 5, 16)
  ctx.restore()
}

// Pandeiro: o eco que vai bater (a caixa dele aparece fraca e acende perto da hora)
function drawEcho(ctx, shot) {
  const glow = Math.max(0, 1 - shot.leftMs / 200)
  ctx.save()
  ctx.globalAlpha = 0.15 + 0.5 * glow
  ctx.strokeStyle = '#ffe9a8'
  ctx.lineWidth = 3
  ctx.setLineDash([8, 6])
  ctx.strokeRect(shot.box.x, shot.box.y, shot.box.width, shot.box.height)
  ctx.restore()
}

// Sapato de Sapateado: a pegada no chão (dois ovais marrons) que apaga com o tempo
const FOOTPRINT_FADE_MS = 500

function drawFootprint(ctx, shot) {
  const left = shot.ageMs > 1500 - FOOTPRINT_FADE_MS ? Math.max(0, (1500 - shot.ageMs) / FOOTPRINT_FADE_MS) : 1
  ctx.save()
  ctx.globalAlpha = 0.75 * left
  ctx.fillStyle = '#3a2418'
  ctx.strokeStyle = '#140806'
  ctx.lineWidth = 2
  for (const dx of [-9, 9]) {
    ctx.beginPath()
    ctx.ellipse(shot.x + dx, shot.y - 6, 8, 12, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}

// Guitarra: o acorde, um leque de notas dourado que abre na direção do golpe (cone de 90 graus)
function drawChord(ctx, flash) {
  const progress = flash.elapsedMs / flash.durationMs
  ctx.save()
  ctx.translate(flash.x, flash.y)
  ctx.rotate(flash.angle)
  ctx.globalAlpha = 0.6 * (1 - progress)
  ctx.fillStyle = '#ffd84a'
  ctx.beginPath()
  ctx.moveTo(0, 0)
  const half = flash.cone ?? Math.PI / 4 // o cone fecha com o Arpão
  ctx.arc(0, 0, flash.range * Math.min(1, progress * 3), -half, half)
  ctx.closePath()
  ctx.fill()
  ctx.restore()
}

// Globo de Espelho: os raios que giram em volta do Tung (de effects.mirrorRays), por cima do chão
export function drawMirrorRays(ctx, effects) {
  if (!effects?.mirrorRays) return
  ctx.save()
  ctx.lineCap = 'round'
  for (const ray of effects.mirrorRays) {
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)'
    ctx.lineWidth = 9
    ctx.beginPath()
    ctx.moveTo(ray.x0, ray.y0)
    ctx.lineTo(ray.x1, ray.y1)
    ctx.stroke()
    ctx.strokeStyle = 'rgba(190, 230, 255, 0.95)'
    ctx.lineWidth = 3
    ctx.stroke()
  }
  ctx.restore()
}

// Guarda-Chuva: o tiro rebatido, uma bolinha azul-clara com contorno preto e brilho (desenhada por código)
const REFLECT_DRAW_RADIUS = 11

function drawReflectedShot(ctx, shot) {
  ctx.save()
  ctx.translate(shot.x, shot.y)
  ctx.shadowColor = 'rgba(120, 200, 255, 0.95)'
  ctx.shadowBlur = 12
  ctx.lineWidth = 3
  ctx.strokeStyle = '#000'
  ctx.fillStyle = '#9fe0ff'
  ctx.beginPath()
  ctx.arc(0, 0, REFLECT_DRAW_RADIUS, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

// Espinho da Coroa de Espinhos: um espinho claro com contorno preto, apontando para onde voa (desenhado por código)
function drawSpike(ctx, shot) {
  ctx.save()
  ctx.translate(shot.x, shot.y)
  ctx.rotate(Math.atan2(shot.vy, shot.vx))
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#000'
  ctx.fillStyle = '#f2ead8'
  ctx.beginPath()
  ctx.moveTo(14, 0)
  ctx.lineTo(-10, -5)
  ctx.lineTo(-10, 5)
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

// Bomba das Asas do Bombardiro caindo: a sombra no chão cresce e a bomba cai do alto até ela (progress = 0 ao sair e 1 ao cair); um
// anel fraco mostra a área da explosão (shot.range) na segunda metade da queda
const ITEM_BOMB_FALL_HEIGHT = 480
const ITEM_BOMB_RADIUS = 11

function drawItemBomb(ctx, shot) {
  const progress = Math.min(1, shot.ageMs / shot.fallMs)
  const shadow = 8 + 16 * progress
  ctx.save()
  ctx.fillStyle = `rgba(0, 0, 0, ${0.25 + 0.3 * progress})`
  ctx.beginPath()
  ctx.ellipse(shot.x, shot.y, shadow, shadow * 0.4, 0, 0, Math.PI * 2)
  ctx.fill()
  if (progress > 0.5) {
    ctx.strokeStyle = `rgba(255, 150, 40, ${(progress - 0.5) * 0.9})`
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(shot.x, shot.y, shot.range, 0, Math.PI * 2)
    ctx.stroke()
  }
  const y = shot.y - 14 - ITEM_BOMB_FALL_HEIGHT * (1 - progress) ** 2
  ctx.lineWidth = 3
  ctx.strokeStyle = '#000'
  ctx.fillStyle = '#2c2c34'
  ctx.beginPath()
  ctx.arc(shot.x, y, ITEM_BOMB_RADIUS, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#7a7a8a'
  ctx.beginPath()
  ctx.arc(shot.x - 3.5, y - 3.5, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffb53c' // o pavio aceso
  ctx.beginPath()
  ctx.arc(shot.x + 2, y - ITEM_BOMB_RADIUS - 3, 3, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

// Meia Fedida: a aura de fedor no chão, um círculo verde fraco do tamanho do alcance (radius) com bolhas subindo. Desenhada embaixo de todos.
export function drawStinkAura(ctx, player, radius, timeMs) {
  ctx.save()
  const glow = ctx.createRadialGradient(player.x, player.y, 0, player.x, player.y, radius)
  glow.addColorStop(0, 'rgba(140, 200, 70, 0.04)')
  glow.addColorStop(0.8, 'rgba(120, 190, 60, 0.16)')
  glow.addColorStop(1, 'rgba(120, 190, 60, 0.28)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(player.x, player.y, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = 'rgba(160, 220, 90, 0.45)'
  ctx.lineWidth = 2
  ctx.setLineDash([10, 8])
  ctx.lineDashOffset = -timeMs / 60
  ctx.beginPath()
  ctx.arc(player.x, player.y, radius - 1, 0, Math.PI * 2)
  ctx.stroke()
  ctx.setLineDash([])
  for (let i = 0; i < 6; i++) { // bolhas de fedor subindo
    const phase = ((timeMs / 1400 + i / 6) % 1)
    const angle = i * 2.1 + 0.7
    const x = player.x + Math.cos(angle) * radius * 0.6 * (0.4 + 0.6 * ((i % 3) / 2))
    const y = player.y + Math.sin(angle) * radius * 0.5 - phase * 46
    ctx.fillStyle = `rgba(150, 210, 80, ${0.5 * (1 - phase)})`
    ctx.beginPath()
    ctx.arc(x, y, 4 + 3 * phase, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// Estrela-Guia: uma estrela dourada de cinco pontas girando, com brilho e contorno preto (desenhada por código)
const STAR_DRAW_RADIUS = 17

function drawStar(ctx, shot) {
  ctx.save()
  ctx.translate(shot.x, shot.y)
  ctx.rotate(shot.ageMs / 120)
  ctx.shadowColor = 'rgba(255, 224, 120, 0.95)'
  ctx.shadowBlur = 16
  ctx.lineWidth = 3
  ctx.lineJoin = 'round'
  ctx.strokeStyle = '#000'
  ctx.fillStyle = '#ffd84a'
  ctx.beginPath()
  for (let i = 0; i < 10; i++) {
    const radius = i % 2 === 0 ? STAR_DRAW_RADIUS : STAR_DRAW_RADIUS * 0.45
    const angle = (i * Math.PI) / 5 - Math.PI / 2
    ctx.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius)
  }
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

// Auréola: uma esfera de luz em órbita em volta dos pés do Tung (orb = a posição dela no chão, de effects.haloOrbs): uma sombra no
// chão e a esfera um pouco acima dela. Cada esfera é desenhada na ordem dos pés (drawScene.js), pela posição dela no chão: a que
// está atrás do Tung passa por trás dele, e a da frente passa na frente.
const HALO_LIFT = 40
const HALO_DRAW_RADIUS = 14

export function drawHaloOrb(ctx, orb, timeMs) {
  ctx.save()
  ctx.fillStyle = 'rgba(0, 0, 0, 0.25)'
  ctx.beginPath()
  ctx.ellipse(orb.x, orb.y, 14, 6, 0, 0, Math.PI * 2)
  ctx.fill()
  const y = orb.y - HALO_LIFT + 3 * Math.sin(timeMs / 200 + orb.x)
  const glow = ctx.createRadialGradient(orb.x, y, 0, orb.x, y, HALO_DRAW_RADIUS * 2)
  glow.addColorStop(0, 'rgba(255, 250, 220, 0.9)')
  glow.addColorStop(1, 'rgba(255, 214, 102, 0)')
  ctx.fillStyle = glow
  ctx.beginPath()
  ctx.arc(orb.x, y, HALO_DRAW_RADIUS * 2, 0, Math.PI * 2)
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#000'
  ctx.fillStyle = '#fffbe6'
  ctx.beginPath()
  ctx.arc(orb.x, y, HALO_DRAW_RADIUS, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

// Pomba da Paz: uma pombinha branca batendo as asas (dove = { x, y no chão, lift = a altura do corpo, facing = 1 olhando para a
// direita ou -1 para a esquerda, peckAgeMs = ms desde a última bicada }). Na bicada ela mergulha de bico no inimigo.
// É desenhada na ordem dos pés (drawScene.js), pela posição dela no chão: assim fica na frente do inimigo que bica.
const DOVE_PECK_DIVE_MS = 260

export function drawDove(ctx, dove, timeMs) {
  const bob = 4 * Math.sin(timeMs / 260)
  const flap = Math.sin(timeMs / 70) * 0.7
  const dive = dove.peckAgeMs < DOVE_PECK_DIVE_MS ? Math.sin((Math.PI * dove.peckAgeMs) / DOVE_PECK_DIVE_MS) : 0
  ctx.save()
  ctx.fillStyle = 'rgba(0, 0, 0, 0.2)' // a sombra no chão
  ctx.beginPath()
  ctx.ellipse(dove.x, dove.y, 14, 5, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.translate(dove.x, dove.y - dove.lift + bob)
  ctx.scale(dove.facing, 1)
  ctx.translate(8 * dive, 6 * dive)
  ctx.rotate(0.7 * dive)
  ctx.lineWidth = 3
  ctx.strokeStyle = '#000'
  ctx.fillStyle = '#ffffff'
  ctx.beginPath() // a asa de trás
  ctx.ellipse(-4, -6, 8, 15, -0.5 - flap, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath() // o corpo
  ctx.ellipse(0, 0, 17, 11, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath() // a cabeça
  ctx.arc(14, -8, 8, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#f2a33a' // o bico
  ctx.beginPath()
  ctx.moveTo(20, -9)
  ctx.lineTo(28, -6)
  ctx.lineTo(20, -5)
  ctx.closePath()
  ctx.fill()
  ctx.fillStyle = '#000' // o olho
  ctx.beginPath()
  ctx.arc(16, -10, 1.8, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#ffffff'
  ctx.lineWidth = 3
  ctx.beginPath() // a asa da frente
  ctx.ellipse(-2, -3, 8, 15, 0.5 + flap, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.restore()
}

// Pena de luz das Asas de Querubim: uma pena branca com brilho dourado, apontando para onde voa (desenhada por código)
const FEATHER_LENGTH = 34
const FEATHER_WIDTH = 11

function drawFeather(ctx, shot) {
  ctx.save()
  ctx.translate(shot.x, shot.y)
  ctx.rotate(Math.atan2(shot.vy, shot.vx))
  ctx.shadowColor = 'rgba(255, 214, 102, 0.9)'
  ctx.shadowBlur = 14
  ctx.lineWidth = 3
  ctx.strokeStyle = '#000'
  ctx.fillStyle = '#fffaf0'
  ctx.beginPath()
  ctx.ellipse(0, 0, FEATHER_LENGTH / 2, FEATHER_WIDTH / 2, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.shadowBlur = 0
  ctx.lineWidth = 2
  ctx.strokeStyle = '#e0b84a' // a haste da pena
  ctx.beginPath()
  ctx.moveTo(-FEATHER_LENGTH / 2 - 4, 0)
  ctx.lineTo(FEATHER_LENGTH / 2 - 4, 0)
  ctx.stroke()
  ctx.restore()
}

function drawStone(ctx, shot) {
  ctx.save()
  ctx.lineWidth = 3
  ctx.strokeStyle = '#000'
  ctx.fillStyle = '#9a9aa4'
  ctx.beginPath()
  ctx.arc(shot.x, shot.y, STONE_DRAW_RADIUS, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#dcdce4'
  ctx.beginPath()
  ctx.arc(shot.x - 2.5, shot.y - 2.5, 2.5, 0, Math.PI * 2)
  ctx.fill()
  ctx.restore()
}

// Bumerangue de Banana: a banana girando (shot.angle), um arco amarelo com as pontas marrons e contorno preto
const BANANA_DRAW_RADIUS = 18
const BANANA_ARC = { from: Math.PI * 0.15, to: Math.PI * 0.85 }

function drawBanana(ctx, shot) {
  ctx.save()
  ctx.translate(shot.x, shot.y)
  ctx.rotate(shot.angle)
  ctx.lineCap = 'round'
  const strokeArc = (radius, width, color) => {
    ctx.beginPath()
    ctx.arc(0, 0, radius, BANANA_ARC.from, BANANA_ARC.to)
    ctx.lineWidth = width
    ctx.strokeStyle = color
    ctx.stroke()
  }
  strokeArc(BANANA_DRAW_RADIUS, 15, '#000')
  strokeArc(BANANA_DRAW_RADIUS, 9, '#f4d03f')
  strokeArc(BANANA_DRAW_RADIUS - 2, 3, '#fff09a')
  ctx.fillStyle = '#6e4622'
  for (const angle of [BANANA_ARC.from, BANANA_ARC.to]) {
    ctx.beginPath()
    ctx.arc(Math.cos(angle) * BANANA_DRAW_RADIUS, Math.sin(angle) * BANANA_DRAW_RADIUS, 4.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// Coco do Patapim: a sombra no chão cresce e o coco cai do alto até ela (progress = 0 ao soltar e 1 ao cair); um anel fraco mostra
// a área do dano (shot.range) na segunda metade da queda
const COCONUT_FALL_HEIGHT = 520
const COCONUT_DRAW_RADIUS = 15

function drawCoconut(ctx, shot) {
  const progress = Math.min(1, shot.ageMs / shot.delayMs)
  const shadow = 10 + 26 * progress
  ctx.save()
  ctx.fillStyle = `rgba(0, 0, 0, ${0.25 + 0.3 * progress})`
  ctx.beginPath()
  ctx.ellipse(shot.x, shot.y, shadow, shadow * 0.4, 0, 0, Math.PI * 2)
  ctx.fill()
  if (progress > 0.5) {
    ctx.strokeStyle = `rgba(255, 255, 255, ${(progress - 0.5) * 0.7})`
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(shot.x, shot.y, shot.range, 0, Math.PI * 2)
    ctx.stroke()
  }
  const y = shot.y - 20 - COCONUT_FALL_HEIGHT * (1 - progress) ** 2
  ctx.lineWidth = 3
  ctx.strokeStyle = '#000'
  ctx.fillStyle = '#7c5030'
  ctx.beginPath()
  ctx.arc(shot.x, y, COCONUT_DRAW_RADIUS, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#28180e'
  for (const [dx, dy] of [[-4.5, -3], [3.5, -3], [-0.5, 3.5]]) {
    ctx.beginPath()
    ctx.arc(shot.x + dx, y + dy, 2.2, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}

// Efeitos que acompanham o Tung enquanto duram (em laço), desenhados na frente dele. timeMs = relógio da animação.
export function drawPlayerAuras(ctx, player, effects, timeMs) {
  // Caldo da Mamãe: bolha de caldo enquanto o escudo da sala está pronto (pulsa de leve);
  // ao anular um dano, ela estoura: cresce, apaga e solta gotas
  if (effects.shieldHits > 0) drawShieldBubble(ctx, player, 1 + 0.03 * Math.sin(timeMs / 250), 1)
  if (effects.shieldBreakMs > 0) {
    const progress = 1 - effects.shieldBreakMs / SHIELD_BREAK_MS
    drawShieldBubble(ctx, player, 1 + 0.35 * progress, 1 - progress)
    drawShieldDrops(ctx, player, progress)
  }
  // Café Duplo: vapor saindo dos pés durante a corrida
  if (effects.coffeeBoostMs > 0) {
    drawEffectFrame(ctx, 'cafe-duplo', 'vapor-de-cafe', getEffectFrame('cafe-duplo', 'vapor-de-cafe', timeMs, true), player.x, player.y - 20)
  }
  // Achocolatado: pó de cacau caindo em volta dos pés enquanto o golpe está mais rápido
  if (effects.sugarMs > 0) {
    drawEffectFrame(ctx, 'achocolatado', 'po-de-cacau', getEffectFrame('achocolatado', 'po-de-cacau', timeMs, true), player.x, player.y - 25)
  }
  // Qualquer item que carrega o golpe segurando a seta (hoje a Guitarra) mostra a barra de carga em círculo em volta do Tung
  if (effects.charge) drawChargeBar(ctx, player, effects.charge)
  // A Auréola (cada esfera) e a Pomba da Paz saem da ordem dos pés (veja drawHaloOrb e drawDove)
}

// Barra de carga em círculo, pequena, ao lado da cabeça do Tung: um relógio que enche no sentido horário a partir do topo. O disco inteiro
// e o anel de fora ficam sempre desenhados (o círculo nunca parece quebrado) e a fatia colorida mostra quanto já carregou.
// charge = { ms, maxMs } (effects.charge): a fatia é cinza enquanto carrega e fica dourada perto do fim; quando enche, o golpe sai.
const CHARGE_BAR = { up: 100, side: 62, radius: 10, border: 3 }

export function drawChargeBar(ctx, player, charge) {
  const progress = Math.min(1, charge.ms / charge.maxMs)
  const centerX = player.x + CHARGE_BAR.side
  const centerY = player.y - CHARGE_BAR.up
  const { radius, border } = CHARGE_BAR
  const start = -Math.PI / 2
  const ready = progress >= 0.75
  const full = progress >= 1
  ctx.save()
  // O disco inteiro, escuro, com o contorno
  ctx.beginPath()
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(20, 8, 6, 0.9)'
  ctx.fill()
  // A fatia carregada (do centro até a borda)
  if (progress > 0) {
    ctx.beginPath()
    ctx.moveTo(centerX, centerY)
    ctx.arc(centerX, centerY, radius - 1, start, start + Math.PI * 2 * progress)
    ctx.closePath()
    ctx.fillStyle = full ? (Math.floor(charge.ms / 90) % 2 === 0 ? '#ffffff' : '#ffe27a') : ready ? '#ffcf3a' : '#b8b8c4'
    if (ready) {
      ctx.shadowColor = 'rgba(255, 214, 90, 0.9)'
      ctx.shadowBlur = full ? 8 : 4
    }
    ctx.fill()
  }
  // O anel de fora, inteiro, claro quando já vale o acorde
  ctx.shadowBlur = 0
  ctx.beginPath()
  ctx.arc(centerX, centerY, radius, 0, Math.PI * 2)
  ctx.lineWidth = border
  ctx.strokeStyle = ready ? '#fff3c4' : '#d8d2cc'
  ctx.stroke()
  ctx.restore()
}

// Escudo do Caldo: uma bolha dourada e meio transparente em volta do Tung, desenhada por código (como o arco
// do golpe). É dourada e lisa de propósito, para não parecer o vapor do Café.
const SHIELD = { up: 52, radiusX: 64, radiusY: 70 } // u: o meio da bolha fica `up` acima dos pés
const SHIELD_COLOR = '255, 196, 92' // dourado de caldo (r, g, b)

// scale = tamanho (1 = normal); alpha = 1 (inteira) a 0 (sumiu)
function drawShieldBubble(ctx, player, scale, alpha) {
  const centerY = player.y - SHIELD.up
  const radiusX = SHIELD.radiusX * scale
  const radiusY = SHIELD.radiusY * scale
  ctx.save()
  ctx.globalAlpha = alpha
  ctx.beginPath()
  ctx.ellipse(player.x, centerY, radiusX, radiusY, 0, 0, Math.PI * 2)
  ctx.fillStyle = `rgba(${SHIELD_COLOR}, 0.16)`
  ctx.fill()
  ctx.lineWidth = 3
  ctx.strokeStyle = `rgba(${SHIELD_COLOR}, 0.85)`
  ctx.stroke()
  // brilho no alto à esquerda, como numa bolha
  ctx.beginPath()
  ctx.ellipse(player.x - radiusX * 0.45, centerY - radiusY * 0.55, 11 * scale, 5 * scale, -0.6, 0, Math.PI * 2)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.6)'
  ctx.fill()
  ctx.restore()
}

// Gotas de caldo voando para fora quando a bolha estoura. progress = 0 (começo) a 1 (fim)
function drawShieldDrops(ctx, player, progress) {
  const centerY = player.y - SHIELD.up
  const spread = 1 + 0.7 * progress
  ctx.save()
  ctx.fillStyle = `rgba(${SHIELD_COLOR}, ${1 - progress})`
  for (let i = 0; i < 8; i++) {
    const angle = (i * Math.PI) / 4
    ctx.beginPath()
    ctx.arc(player.x + Math.cos(angle) * SHIELD.radiusX * spread, centerY + Math.sin(angle) * SHIELD.radiusY * spread, 5 * (1 - progress) + 1, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.restore()
}
