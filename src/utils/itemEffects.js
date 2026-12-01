import { ITEM_SPRITES } from '../data/itemSprites.js'
import { isLineBlocked, overlaps } from './collision.js'
import { mixSeed, createRandom } from './random.js'
import { FLY_HOVER, getAttackBoxToward, OPPOSITE_DIRECTION } from './player.js'
import { ROOM_FLOOR } from './roomMovement.js'
import { getBaseStats } from './stats.js'
import { damageTarget, findSwingHits, findTargetsNear, getTargetBox, isTargetable, pushTarget, slowTarget, stunAllEnemiesInRoom, stunTarget } from './targets.js'

// Efeitos dos itens. Funções puras (sem React, sem canvas), para testar com node:test.
// Os números de cada efeito vêm do campo effect do catálogo da API (getEffect): nada do seed é copiado para cá.
// Se faltar uma chave no catálogo, aquele pedaço do efeito simplesmente não acontece.
// Tudo o que os efeitos acertam é um alvo (targets.js): hoje o alvo de treino, depois os inimigos.
// Os números daqui embaixo não estão no catálogo: são só do jeito de mostrar ou de limitar o efeito. Ajuste aqui.

const SHARD_SPEED = 900 // Parmesão: velocidade das lascas (u/s); elas voam até acertar um alvo ou chegar na parede
const SHARD_SPREAD = 0.35 // Parmesão: ângulo entre uma lasca e a do lado, em radianos (cerca de 20°)
export const MAX_PUDDLES = 3 // Concha: no máximo 3 poças ao mesmo tempo (a mais velha some)
const PUDDLE_RADIUS = { x: 45, y: 20 } // Concha: tamanho da poça (o desenho tem cerca de 90 x 40 u)
const PUDDLE_SLOW_MS = 100 // Concha: a lentidão dura isso depois de sair da poça
const DEFAULT_FLASH_MS = 400 // duração de um efeito visual sem folha (não deve acontecer: todo item tem a dele)
export const SHIELD_BREAK_MS = 450 // Caldo: duração da animação do escudo estourando ao anular um dano
const SPARK_SCALE = 1.6 // Elixir: tamanho da faísca no alvo atingido (1 = o tamanho da folha)
const CHAIN_SPARK_SCALE = 1 // Elixir: tamanho da faísca nos alvos em que o raio salta
const LUCKY_FLASH_LIFT = 12 // Chifre: o brilho fica um pouco acima do ponto do grão no chão (no meio do desenho dele)
const LIGHT_FLASH_MS = 350 // God: duração do anel de luz do cetro
const SPLASH_FLASH_MS = 450 // Sabor: duração das gotas do respingo
const STAIN_FLASH_MS = 500 // Sabor: duração da mancha de whisky no chão (do tamanho do alcance)
// Bambolê: tamanho do aro do giro com a área do golpe em 1. A borda de fora do aro tem raio 35 px na folha: 35 x 3 x 0,47 x 2,2 = 109 u,
// que cabe no alcance (spinRange, 110 u). Com a área maior (Concha Longa), o alcance e o aro crescem juntos (veja showSpinRing).
const SPIN_RING_SCALE = 2.2
const SPIN_CENTER_LIFT = 54 // Bambolê: o centro do aro fica no meio do corpo do Tung (ele tem de 105 a 115 u de altura), e não nos pés
const STONE_SPEED = 700 // Estilingue: velocidade da pedra (u/s)
const STONE_RADIUS = 7 // Estilingue: raio da pedra (a caixa que acerta os alvos e bate nas paredes)
const SPRING_BOING_MS = 400 // Tênis de Mola: tempo mínimo entre um "boing" e o próximo
const CRIT_SEED = 9500 // separa o sorteio do crítico da Lupa dos outros sorteios da run
const BANANA_RADIUS = 24 // Bumerangue: a caixa da banana (acerta quem ela toca)
const BANANA_CATCH_DISTANCE = 40 // Bumerangue: o Tung pega a banana de volta quando ela chega a esta distância dele
const BANANA_CATCH_LIFT = 40 // Bumerangue: a banana volta para o meio do corpo do Tung, e não para os pés
const BANANA_SPIN = 18 // Bumerangue: giros da banana, em radianos por segundo (só desenho)
const FEATHER_RADIUS = 14 // Asas de Querubim: a caixa da pena (acerta quem ela toca)
const FEATHER_LIFT = 40 // Asas de Querubim: a pena sai do meio do corpo, e não dos pés
const STAR_RADIUS = 12 // Estrela-Guia: a caixa da estrela (acerta o primeiro alvo que ela toca)
const STAR_LIFT = 40 // Estrela-Guia: a estrela sai do meio do corpo
const OWNED_KINDS = ['pena', 'estrela'] // os projéteis com dono, que cada jogador anda na passada dele (updateOwnedProjectiles)
const BELL_FLASH_MS = 600 // Sino: duração das ondas do toque (só desenho)
const BELL_FLASH_RANGE = 260 // Sino: até onde as ondas do toque abrem (só desenho: o atordoamento pega a sala toda)
const BELL_FLASH_LIFT = 50 // Sino: as ondas saem do meio do corpo
const BELL_DING_LIFT = 150 // Sino: o sininho aparece acima da cabeça

const DIRECTION_VECTORS = { up: { x: 0, y: -1 }, down: { x: 0, y: 1 }, left: { x: -1, y: 0 }, right: { x: 1, y: 0 } }

// Estado dos efeitos que dura a run (não vai para o save, menos os usos por andar do Caldo e do Pão Bento)
export function createItemEffects(floorHealsUsed = 0, bossHealsUsed = 0) {
  return {
    coffeeBoostMs: 0, // Café Duplo: corrida depois do dano
    sugarMs: 0, // Achocolatado: golpe rápido depois de um golpe que acertou
    frenzyStacks: 0, // Dente de Tubarão: cargas do frenesi
    frenzyMs: 0, // Dente de Tubarão: tempo que falta do frenesi (renova a cada abate)
    swingCount: 0, // Estalinhos: golpes dados (o 4º, o 8º... são rápidos)
    rhythmCombo: 0, // Batuta do Maestro: golpes seguidos no ritmo
    sinceSwingEndMs: Infinity, // Batuta do Maestro: tempo desde que o golpe anterior acabou
    hitStreak: 0, // Elixir Elétrico: golpes seguidos que acertaram
    shieldHits: 0, // Caldo da Mamãe: danos que o escudo ainda anula nesta sala
    shieldBreakMs: 0, // Caldo da Mamãe: tempo que falta da animação do escudo estourando (depois de anular um dano)
    springMs: 0, // Tênis de Mola: tempo até poder mostrar o "boing" de novo
    hoodRoomKey: null, // Capuz do Assassino: a sala ('andar:sala') em que o 1º golpe já acertou (o bônus vale uma vez por sala)
    floorHealsUsed, // Caldo da Mamãe: curas já usadas neste andar
    bossHealsUsed, // Pão Bento: curas da entrada da Sala do Chefe já usadas neste andar
    halo: null, // Auréola: o orbe em órbita ({ angle, dx, dy, hits }, veja itemAuras.js)
    dove: null, // Pomba da Paz: a pomba ({ x, y, targetId, cooldownMs, facing }, veja itemAuras.js)
  }
}

// Como cada golpe começa: o que acertou e quais efeitos valem nele (veja startSwing)
export function createSwing() {
  return {
    hitIds: [],
    hitAny: false,
    fast: false,
    inRhythm: false,
    elixirReady: false,
    elixirFired: false,
    shardsFired: false,
    spin: false, // Bambolê: este golpe é um giro
    spinShown: false, // Bambolê: o aro do giro já apareceu neste golpe
    crit: false, // Lupa: este golpe é crítico
    stoneReady: false, // Estilingue: este golpe solta uma pedra
    stoneFired: false, // Estilingue: a pedra deste golpe já saiu
    rear: false, // Retrovisor: este golpe também bate para trás
    boomerang: false, // Bumerangue de Banana: este golpe é um arremesso
    boomerangThrown: false, // Bumerangue de Banana: a banana deste golpe já saiu
    banana: false, // os acertos da banana (e não de um golpe de verdade): só o acerto marca isso (veja updateBananas)
    rearShardsFired: false, // Retrovisor + Parmesão: as lascas de trás deste golpe já saíram
    rearStoneFired: false, // Retrovisor + Estilingue: a pedra de trás deste golpe já saiu
    ambush: false, // Capuz do Assassino: este golpe é o 1º da sala e leva o dano a mais (só gasta o bônus se acertar)
  }
}

// Números do efeito de um item que o jogador TEM, ou null se ele não tem o item
export function getEffect(run, itemId) {
  if (!run.items.includes(itemId)) return null
  return run.catalog[itemId]?.effect ?? null
}

// Voo por item: o jogador tem algum item com effect.flying? (Asas de Querubim; as Asas do Bombardiro da leva do Pacto
// só precisam de "flying": true no seed.) getRunStats (run.js) usa isto para ligar stats.flying.
export function hasFlyingItem(run) {
  for (const id of run.items) {
    if (run.catalog[id]?.effect?.flying) return true
  }
  return false
}

export function appendItemAudioEvent(run, itemId, cue) {
  const sequence = (run.itemAudioEventSequence ?? 0) + 1
  return {
    ...run,
    itemAudioEvents: [...(run.itemAudioEvents ?? []), { itemId, cue, sequence }],
    itemAudioEventSequence: sequence,
  }
}

// Bônus dos itens nos atributos (stats.js): os de sempre e os que valem por um tempo
export function getItemBonuses(run) {
  const bonuses = []
  // Vida máxima: o item com maxHealthCost tira essa vida para sempre (Pacto); o com maxHealthBonus dá (Muçarela e Marmita)
  for (const id of run.items) {
    const itemEffect = run.catalog[id]?.effect
    if (itemEffect?.maxHealthCost) bonuses.push({ stat: 'maxHealth', add: -itemEffect.maxHealthCost })
    if (itemEffect?.maxHealthBonus) bonuses.push({ stat: 'maxHealth', add: itemEffect.maxHealthBonus })
  }
  const effects = run.effects
  // Efeitos secundários, sempre ativos: Batuta +invencibilidade, Elixir passo e golpe mais rápidos e Concha golpe maior
  const baton = getEffect(run, 'batuta-do-maestro')
  if (baton?.invincibilityBonusMs) bonuses.push({ stat: 'invincibilityMs', add: baton.invincibilityBonusMs })
  const elixir = getEffect(run, 'elixir-eletrico')
  if (elixir?.speedMultiplier) bonuses.push({ stat: 'moveSpeed', multiply: elixir.speedMultiplier })
  if (elixir?.attackSpeedBonus) bonuses.push({ stat: 'attackSpeed', add: elixir.attackSpeedBonus })
  const ladle = getEffect(run, 'concha-longa')
  if (ladle?.attackAreaMultiplier) bonuses.push({ stat: 'attackArea', multiply: ladle.attackAreaMultiplier })
  // Atributos dos itens da leva do Tesouro (os que só mudam números, sempre ativos)
  const spring = getEffect(run, 'tenis-de-mola')
  if (spring?.speedMultiplier) bonuses.push({ stat: 'moveSpeed', multiply: spring.speedMultiplier })
  const noodle = getEffect(run, 'macarrao-de-piscina')
  if (noodle?.attackSpeedBonus) bonuses.push({ stat: 'attackSpeed', add: noodle.attackSpeedBonus })
  if (noodle?.damageMultiplier) bonuses.push({ stat: 'damage', multiply: noodle.damageMultiplier })
  const book = getEffect(run, 'dicionario')
  if (book?.damageBonus) bonuses.push({ stat: 'damage', add: book.damageBonus })
  if (book?.attackSpeedBonus) bonuses.push({ stat: 'attackSpeed', add: book.attackSpeedBonus })
  const hoop = getEffect(run, 'bambole')
  if (hoop?.attackSpeedBonus) bonuses.push({ stat: 'attackSpeed', add: hoop.attackSpeedBonus })
  // Atributos dos itens da leva do Chefe: o passo dos dois que andam mais rápido
  const mirror = getEffect(run, 'retrovisor')
  if (mirror?.speedMultiplier) bonuses.push({ stat: 'moveSpeed', multiply: mirror.speedMultiplier })
  const pointe = getEffect(run, 'sapatilha-de-ponta')
  if (pointe?.speedMultiplier) bonuses.push({ stat: 'moveSpeed', multiply: pointe.speedMultiplier })
  // Atributos dos itens da leva do God: o passo do Vitral
  const glass = getEffect(run, 'vitral')
  if (glass?.speedMultiplier) bonuses.push({ stat: 'moveSpeed', multiply: glass.speedMultiplier })
  // Café Duplo: sempre um pouco mais rápido; depois de levar dano, bem mais rápido por um tempo
  const coffee = getEffect(run, 'cafe-duplo')
  if (coffee?.speedMultiplier) bonuses.push({ stat: 'moveSpeed', multiply: coffee.speedMultiplier })
  if (coffee?.boostSpeedMultiplier && effects.coffeeBoostMs > 0) bonuses.push({ stat: 'moveSpeed', multiply: coffee.boostSpeedMultiplier })
  // Achocolatado: depois de um golpe que acertou, golpe e passo mais rápidos (o açúcar)
  const sugar = getEffect(run, 'achocolatado')
  if (sugar && effects.sugarMs > 0) {
    if (sugar.attackSpeedBonus) bonuses.push({ stat: 'attackSpeed', add: sugar.attackSpeedBonus })
    if (sugar.moveSpeedMultiplier) bonuses.push({ stat: 'moveSpeed', multiply: sugar.moveSpeedMultiplier })
  }
  // Estalinhos: o 4º golpe é mais rápido (só enquanto ele acontece)
  const sticks = getEffect(run, 'estalinhos')
  if (sticks?.attackSpeedBonus && run.swing.fast && run.player.attack) {
    bonuses.push({ stat: 'attackSpeed', add: sticks.attackSpeedBonus })
  }
  // Dente de Tubarão: cada carga do frenesi deixa o golpe mais rápido, até o teto maxAttackSpeedBonus
  // (+0,15 por carga e teto 0,3: a 2ª carga já chega no teto; golpe de 630 ms fica em ~485 ms, não em ~435)
  const tooth = getEffect(run, 'dente-de-tubarao')
  if (tooth?.attackSpeedBonus && effects.frenzyStacks > 0) {
    const frenzy = Math.min(tooth.attackSpeedBonus * effects.frenzyStacks, tooth.maxAttackSpeedBonus ?? Infinity)
    bonuses.push({ stat: 'attackSpeed', add: frenzy })
  }
  return bonuses
}

// Os tempos dos efeitos andam
export function updateEffectTimers(effects, stepMs) {
  const next = {
    ...effects,
    coffeeBoostMs: Math.max(0, effects.coffeeBoostMs - stepMs),
    sugarMs: Math.max(0, effects.sugarMs - stepMs),
    frenzyMs: Math.max(0, effects.frenzyMs - stepMs),
    shieldBreakMs: Math.max(0, effects.shieldBreakMs - stepMs),
    springMs: Math.max(0, effects.springMs - stepMs),
    sinceSwingEndMs: effects.sinceSwingEndMs + stepMs,
  }
  if (next.frenzyMs === 0) next.frenzyStacks = 0
  return next
}

// Efeito visual de um item (variants de itemSprites.js) que toca uma vez num ponto da sala.
// scale = tamanho a mais (1 = o normal); angle = giro em radianos (0 = a folha como foi desenhada).
export function createFlash(itemId, variant, x, y, scale = 1, angle = 0) {
  const sprite = ITEM_SPRITES[itemId]?.variants?.[variant]
  let durationMs = DEFAULT_FLASH_MS
  if (sprite) {
    durationMs = 0
    for (const ms of Object.values(sprite.animations)[0].durations) durationMs += ms
  }
  return { itemId, variant, x, y, scale, angle, elapsedMs: 0, durationMs }
}

// Efeito visual desenhado por código, sem folha de imagem (o desenho está em drawItemEffects.js):
// drawn = 'luz' (o anel do cetro do God) ou 'respingo' (as gotas do taco do Sabor); range = até onde ele vai, em u
export function createDrawnFlash(drawn, x, y, range, durationMs) {
  return { drawn, x, y, range, scale: 1, angle: 0, elapsedMs: 0, durationMs }
}

// Efeito visual em cima de um alvo: guarda o id dele para ir junto quando ele é empurrado (veja updateFlashes)
function createTargetFlash(itemId, variant, target, scale = 1) {
  const center = getTargetCenter(target)
  return { ...createFlash(itemId, variant, center.x, center.y, scale), targetId: target.id }
}

// Efeitos visuais que acabaram saem da lista. O efeito de um alvo (targetId) acompanha o meio dele:
// o Rolo empurra o alvo e os fios da Muçarela, a mordida e a faísca vão junto. O de followPlayer acompanha o Tung, followLift u acima dos pés.
// slot = o jogador de `player`: no co-op o aro é de quem bateu (flash.slot) e só segue o dono. No solo os dois são undefined.
export function updateFlashes(flashes, stepMs, targets = [], player = null, slot = undefined) {
  const next = []
  for (const flash of flashes) {
    const elapsedMs = flash.elapsedMs + stepMs
    if (elapsedMs >= flash.durationMs) continue
    const target = flash.targetId ? targets.find((one) => one.id === flash.targetId) : null
    let center = target ? getTargetCenter(target) : flash
    if (flash.followPlayer && player && flash.slot === slot) center = { x: player.x, y: player.y - flash.followLift } // o aro do Bambolê anda com o Tung
    next.push({ ...flash, elapsedMs, x: center.x, y: center.y })
  }
  return next
}

// Meio do alvo (para os efeitos visuais em cima dele)
export function getTargetCenter(target) {
  return { x: target.x, y: target.y - target.height / 2 }
}

// ---------- piso ----------

// Tênis de Mola: o piso (grudento, esteira, líquido escorregadio) não o afeta. Chapa quente e cacos continuam machucando.
export function hasFloorImmunity(run) {
  return Boolean(getEffect(run, 'tenis-de-mola')?.ignoresFloor)
}

// Tênis de Mola: ao pisar num piso que o afetaria, um "boing" nos pés (no máximo um a cada SPRING_BOING_MS).
// badFloor = o efeito do piso que ele teria sem o tênis (getFloorEffect).
export function showSpringBoing(run, badFloor, x, y) {
  if (!hasFloorImmunity(run) || run.effects.springMs > 0) return run
  const affected = badFloor.slippery || badFloor.speedMultiplier < 1 || badFloor.push.x !== 0 || badFloor.push.y !== 0
  if (!affected) return run
  return { ...run, flashes: [...run.flashes, createFlash('tenis-de-mola', 'mola', x, y - 10)], effects: { ...run.effects, springMs: SPRING_BOING_MS } }
}

// ---------- dano no jogador ----------

// Café Duplo: levar dano liga a corrida. Elixir Elétrico: levar dano zera a sequência de acertos.
export function onPlayerHurt(run, effects) {
  const next = { ...effects, hitStreak: 0 }
  const coffee = getEffect(run, 'cafe-duplo')
  if (coffee?.boostDurationMs) next.coffeeBoostMs = coffee.boostDurationMs
  return next
}

// Caldo da Mamãe, escudo: o escudo desta sala anula o dano? (gasta um uso)
export function spendShield(effects) {
  if (effects.shieldHits <= 0) return null
  return { ...effects, shieldHits: effects.shieldHits - 1, shieldBreakMs: SHIELD_BREAK_MS }
}

// Caldo da Mamãe, colo de mãe: com a vida em healAtHealth ou menos (e viva), cura healAmount, healsPerFloor
// vezes por andar. Devolve { health, effects }.
export function applyMotherHeal(run, health, maxHealth, effects) {
  const broth = getEffect(run, 'caldo-da-mamae')
  if (!broth?.healAtHealth || !broth.healAmount || health <= 0 || health > broth.healAtHealth) return { health, effects }
  if (effects.floorHealsUsed >= (broth.healsPerFloor ?? 0)) return { health, effects }
  return { health: Math.min(maxHealth, health + broth.healAmount), effects: { ...effects, floorHealsUsed: effects.floorHealsUsed + 1 } }
}

// Caldo da Mamãe, escudo: numa sala com alvo vivo, o escudo anula os próximos blockedHitsPerRoom danos.
// Hoje vale ao pôr o alvo de treino; com os inimigos, ao entrar numa sala com inimigos.
export function armRoomShield(run) {
  const broth = getEffect(run, 'caldo-da-mamae')
  let anyAlive = false
  for (const target of run.targets) {
    if (!target.dead) anyAlive = true
  }
  if (!broth?.blockedHitsPerRoom || !anyAlive) return run
  return { ...run, effects: { ...run.effects, shieldHits: broth.blockedHitsPerRoom } }
}

// Pão Bento: entrar na Sala do Chefe cura bossRoomHeal, bossHealsPerFloor vezes por andar. Só cura se faltar vida (com a
// vida cheia a vez não é gasta) e se ele estiver vivo. maxHealth = a vida máxima dele. Devolve { health, effects } ou null.
export function applyBossRoomHeal(run, maxHealth) {
  const bread = getEffect(run, 'pao-bento')
  if (!bread?.bossRoomHeal || run.health <= 0 || run.health >= maxHealth) return null
  if (run.effects.bossHealsUsed >= (bread.bossHealsPerFloor ?? 0)) return null
  return {
    health: Math.min(maxHealth, run.health + bread.bossRoomHeal),
    effects: { ...run.effects, bossHealsUsed: run.effects.bossHealsUsed + 1 },
  }
}

// Sino: o jogador desta passada acabou de perder vida. Atordoa todos os inimigos da sala por stunMs (veja
// stunAllEnemiesInRoom) e mostra as ondas do toque. No co-op os inimigos são do grupo: o sino vale para os dois.
export function ringBell(run) {
  const bell = getEffect(run, 'sino')
  if (!bell?.stunMs) return run
  const { player } = run
  const waves = createDrawnFlash('sino', player.x, player.y - BELL_FLASH_LIFT, BELL_FLASH_RANGE, BELL_FLASH_MS)
  const ding = createFlash('sino', 'toque', player.x, player.y - BELL_DING_LIFT) // o sininho tocando em cima da cabeça
  return { ...run, targets: stunAllEnemiesInRoom(run.targets, bell.stunMs), flashes: [...run.flashes, waves, ding] }
}

// Vitral: a escala do tempo dos projéteis dos inimigos (1 = normal; 0,6 = 40% mais lentos). No co-op vale para o grupo:
// basta um jogador vivo com o Vitral, e com dois vale o mais forte (não se somam). run.js passa o número em world.
export function getEnemyShotTimeScale(run) {
  const players = [run]
  for (const other of run.partners ?? []) {
    if (!other.death) players.push({ items: other.items, catalog: run.catalog })
  }
  let scale = 1
  for (const player of players) {
    const glass = getEffect(player, 'vitral')
    if (glass?.enemyShotSpeedMultiplier) scale = Math.min(scale, glass.enemyShotSpeedMultiplier)
  }
  return scale
}

// ---------- golpe ----------

// O golpe acabou. Elixir Elétrico: golpe que acertou soma na sequência; golpe que errou, que já soltou o raio
// ou que foi cortado por dano recomeça a contagem. Batuta do Maestro: o tempo do ritmo conta a partir daqui.
export function endSwing(run) {
  let hitStreak = 0
  if (run.swing.hitAny && !run.swing.elixirFired && !run.player.hurt) hitStreak = run.effects.hitStreak + 1
  return { ...run, effects: { ...run.effects, hitStreak, sinceSwingEndMs: 0 } }
}

// Um golpe novo começou. freshPress = a seta foi apertada agora (e não só segurada desde antes).
// stats = os atributos (dano da onda da Batuta).
export function startSwing(run, freshPress, stats) {
  const effects = { ...run.effects, swingCount: run.effects.swingCount + 1 }
  const swing = createSwing()
  let targets = [...run.targets]
  const flashes = [...run.flashes]
  const { player } = run

  // Estalinhos: o 4º golpe sai mais rápido e solta um estalo que empurra quem está perto
  const sticks = getEffect(run, 'estalinhos')
  if (sticks && effects.swingCount % 4 === 0) {
    swing.fast = true
    flashes.push(createFlash('estalinhos', 'estalo', player.x, player.y - 50))
    if (sticks.pushRange) {
      for (const index of findTargetsNear(targets, player.x, player.y, sticks.pushRange)) {
        const target = targets[index]
        const distance = Math.hypot(target.x - player.x, target.y - player.y) || 1
        targets[index] = pushTarget(target, (target.x - player.x) / distance, (target.y - player.y) / distance, sticks.pushRange)
      }
    }
  }

  // Batuta do Maestro: golpe começado até rhythmWindowMs depois do fim do anterior está no ritmo (nota);
  // comboHits golpes seguidos no ritmo soltam uma onda que acerta todos a até waveRange
  const baton = getEffect(run, 'batuta-do-maestro')
  if (baton?.rhythmWindowMs) {
    swing.inRhythm = freshPress && effects.sinceSwingEndMs <= baton.rhythmWindowMs
    effects.rhythmCombo = swing.inRhythm ? effects.rhythmCombo + 1 : 0
    if (swing.inRhythm) flashes.push(createFlash('batuta-do-maestro', 'notas-no-ritmo', player.x, player.y - 150))
    if (baton.comboHits && effects.rhythmCombo >= baton.comboHits) {
      effects.rhythmCombo = 0
      flashes.push(createFlash('batuta-do-maestro', 'notas-no-ritmo', player.x, player.y - 60, 2.5))
      if (baton.waveRange) {
        for (const index of findTargetsNear(targets, player.x, player.y, baton.waveRange)) {
          targets[index] = damageTarget(targets[index], stats.damage)
        }
      }
    }
  }

  // Elixir Elétrico: depois de 2 golpes seguidos que acertaram, este é o 3º (o raio sai no primeiro acerto dele)
  const elixir = getEffect(run, 'elixir-eletrico')
  if (elixir && effects.hitStreak >= 2) swing.elixirReady = true

  // Bambolê: o golpe vira um giro (o aro aparece no primeiro quadro de acerto; veja showSpinRing). Bumerangue de Banana: o golpe
  // solta uma banana na direção dele (veja throwBanana). Os dois valem juntos: o giro bate em volta e a banana voa para a frente.
  if (getEffect(run, 'bambole')?.spinRange) swing.spin = true
  if (getEffect(run, 'bumerangue-de-banana')?.throwRange) swing.boomerang = true
  // Retrovisor: este golpe também bate para trás (veja hitWithSwing)
  if (getEffect(run, 'retrovisor')?.rearDamageMultiplier) swing.rear = true
  // Capuz do Assassino: ainda não acertou nenhum golpe nesta sala? Este é a emboscada (errar não gasta: o próximo tenta de novo)
  const hood = getEffect(run, 'capuz-do-assassino')
  if (hood?.firstHitMultiplier && effects.hoodRoomKey !== getRoomKey(run)) swing.ambush = true
  // Estilingue: o 3º golpe (6º, 9º...) solta uma pedra no primeiro quadro de acerto (veja fireStone)
  const sling = getEffect(run, 'estilingue')
  if (sling?.everySwings && effects.swingCount % sling.everySwings === 0) swing.stoneReady = true
  // Lupa: este golpe é crítico? Sorteio da seed e do número do golpe: o mesmo golpe dá sempre o mesmo resultado
  const lens = getEffect(run, 'lupa')
  if (lens?.critChance) swing.crit = createRandom(mixSeed(mixSeed(run.seed ?? 0, CRIT_SEED), effects.swingCount))() < lens.critChance

  // Sapatilha de Ponta: a pirueta deixa o Tung invencível nos primeiros spinInvincibleMs do golpe (nada o machuca)
  let nextPlayer = player
  const pointe = getEffect(run, 'sapatilha-de-ponta')
  if (pointe?.spinInvincibleMs) {
    nextPlayer = { ...player, invincibleMs: Math.max(player.invincibleMs, pointe.spinInvincibleMs) }
    flashes.push(createFlash('sapatilha-de-ponta', 'pirueta', player.x, player.y - 30))
  }
  // Coco do Patapim: a cada everySwings golpes, um coco cai no inimigo mais perto (veja updateCoconuts)
  let projectiles = run.projectiles
  const coconut = getEffect(run, 'coco-do-patapim')
  if (coconut?.everySwings && effects.swingCount % coconut.everySwings === 0) {
    const index = findNearestTarget(targets, player)
    if (index !== -1) projectiles = [...projectiles, createCoconut(targets[index], coconut, run.slot)]
  }
  // Asas de Querubim: o 4º golpe (8º, 12º...) solta uma pena de luz na direção do golpe (veja updateOwnedProjectiles)
  const wings = getEffect(run, 'asas-de-querubim')
  if (wings?.everySwings && effects.swingCount % wings.everySwings === 0) projectiles = [...projectiles, createFeather(run, wings)]
  // Estrela-Guia: o 3º golpe (6º, 9º...) solta uma estrela que persegue o inimigo mais perto (veja moveStar); sem
  // inimigo vivo, não sai
  const guide = getEffect(run, 'estrela-guia')
  if (guide?.everySwings && effects.swingCount % guide.everySwings === 0) {
    const index = findNearestTarget(targets, player)
    if (index !== -1) projectiles = [...projectiles, createStar(run, guide, targets[index])]
  }

  return { ...run, player: nextPlayer, effects, swing, targets, flashes, projectiles }
}

// A sala de agora, no formato 'andar:sala' (o mesmo id de sala se repete de um andar para o outro)
function getRoomKey(run) {
  return `${run.floor.number}:${run.roomId}`
}

// O alvo vivo mais perto do ponto (dos pés do Tung), ou -1 se não há nenhum
export function findNearestTarget(targets, point) {
  let best = -1
  let bestDistance = Infinity
  for (let index = 0; index < targets.length; index++) {
    if (!isTargetable(targets[index])) continue
    const distance = Math.hypot(targets[index].x - point.x, targets[index].y - point.y)
    if (distance < bestDistance) {
      best = index
      bestDistance = distance
    }
  }
  return best
}

// Parmesão Curado: todo golpe, acertando ou não, solta as lascas em leque para a frente, uma vez por golpe,
// no primeiro quadro em que a caixa do golpe aparece (saem do meio dela). Retrovisor: o leque de trás (rearMultiplier = quanto do
// dano ele dá, 0,6) sai da caixa de trás, na mesma hora.
function fireShards(run, hitbox, direction, rearMultiplier = null) {
  const cheese = getEffect(run, 'parmesao-curado')
  const flag = rearMultiplier ? 'rearShardsFired' : 'shardsFired'
  if (!cheese?.shards || run.swing[flag]) return run
  const origin = { x: hitbox.x + hitbox.width / 2, y: hitbox.y + hitbox.height / 2 }
  const shards = [...run.shards, ...createShards(origin, direction, cheese.shards, rearMultiplier ?? 1)]
  const next = { ...run, shards, swing: { ...run.swing, [flag]: true } }
  return rearMultiplier ? next : appendItemAudioEvent(next, 'parmesao-curado', 'lancamento') // um som por golpe
}

// Centro do giro do Bambolê: o meio do corpo do Tung (quem voa, o God, fica FLY_HOVER u mais alto). O aro e o dano têm o mesmo centro
function getSpinCenter(player, stats) {
  return { x: player.x, y: player.y - SPIN_CENTER_LIFT - (stats.flying ? FLY_HOVER : 0) }
}

// Bambolê: no primeiro quadro de acerto do giro, o aro colorido aparece em volta do corpo do Tung, com ele no meio, e anda com ele,
// com o tamanho do alcance (spinRange vezes a área do golpe): quem está dentro do aro leva o dano (uma vez por golpe)
function showSpinRing(run, stats) {
  const hoop = getEffect(run, 'bambole')
  if (!hoop?.spinRange || !run.swing.spin || run.swing.spinShown) return run
  const center = getSpinCenter(run.player, stats)
  const ring = { ...createFlash('bambole', 'giro', center.x, center.y, SPIN_RING_SCALE * stats.attackArea), followPlayer: true, followLift: run.player.y - center.y, slot: run.slot }
  return { ...run, flashes: [...run.flashes, ring], swing: { ...run.swing, spinShown: true } }
}

// Estilingue: o 3º golpe solta uma pedra para a frente, uma vez por golpe, do meio da caixa do golpe. Retrovisor: outra pedra sai
// para trás, da caixa de trás, com rearMultiplier (0,6) do dano.
function fireStone(run, hitbox, direction, rearMultiplier = null) {
  const sling = getEffect(run, 'estilingue')
  const flag = rearMultiplier ? 'rearStoneFired' : 'stoneFired'
  if (!sling || !run.swing.stoneReady || run.swing[flag]) return run
  const vector = DIRECTION_VECTORS[direction]
  const stone = {
    kind: 'pedra',
    slot: run.slot, // o dono (co-op): só a passada dele anda com ela
    x: hitbox.x + hitbox.width / 2,
    y: hitbox.y + hitbox.height / 2,
    vx: vector.x * STONE_SPEED,
    vy: vector.y * STONE_SPEED,
    damage: (sling.stoneDamage ?? 0) * (rearMultiplier ?? 1),
    bounces: sling.stoneBounces ?? 0,
  }
  return { ...run, projectiles: [...run.projectiles, stone], swing: { ...run.swing, [flag]: true } }
}

// Bumerangue de Banana: no primeiro quadro de acerto do golpe, a banana sai do meio da caixa do golpe, para a frente
// (uma vez por golpe, e só uma banana por vez: com ela voando, o golpe seguinte do Bambolê não solta outra). Ela acerta voando
// (veja updateBananas). Sem o Bambolê, o golpe em si não acerta ninguém na frente (o arremesso é o golpe).
// Retrovisor: com ele, sai também uma banana para trás (rear = { box, direction, multiplier }), com `multiplier` do dano.
function throwBanana(run, hitbox, direction, rear = null) {
  const boomerang = getEffect(run, 'bumerangue-de-banana')
  if (!boomerang || !run.swing.boomerang || run.swing.boomerangThrown || hasBananaInFlight(run)) return run
  const create = (box, throwDirection, damageMultiplier, isRear) => ({
    kind: 'banana',
    slot: run.slot,
    x: box.x + box.width / 2,
    y: box.y + box.height / 2,
    direction: throwDirection,
    leg: 'ida', // 'ida' até throwRange (ou a parede) e 'volta' até o Tung
    travelled: 0,
    range: boomerang.throwRange,
    speed: boomerang.throwSpeed ?? 650,
    hitIds: [], // quem a banana já acertou NESTE trecho (na ida e na volta cada um leva uma vez)
    crit: run.swing.crit,
    ambush: run.swing.ambush, // Capuz: o dano a mais vale na ida (o mesmo golpe), e não na volta
    damageMultiplier,
    rear: isRear,
    angle: 0,
  })
  const bananas = [create(hitbox, direction, 1, false)]
  if (rear) bananas.push(create(rear.box, rear.direction, rear.multiplier, true))
  return { ...run, projectiles: [...run.projectiles, ...bananas], swing: { ...run.swing, boomerangThrown: true } }
}

// Coco do Patapim: um coco que vai cair no alvo (acompanha o alvo até cair, coconutDelayMs depois)
function createCoconut(target, coconut, slot) {
  return {
    kind: 'coco',
    slot,
    targetId: target.id,
    x: target.x,
    y: target.y,
    ageMs: 0,
    delayMs: coconut.coconutDelayMs,
    damage: coconut.coconutDamage,
    range: coconut.coconutRange,
  }
}

// Asas de Querubim: a pena sai do meio do corpo, na direção do golpe. slot = o dono (co-op): só ele anda a pena.
function createFeather(run, wings) {
  const { player } = run
  const vector = DIRECTION_VECTORS[player.attack?.direction ?? player.direction]
  return {
    kind: 'pena',
    slot: run.slot,
    x: player.x,
    y: player.y - FEATHER_LIFT,
    vx: vector.x * wings.featherSpeed,
    vy: vector.y * wings.featherSpeed,
    damage: wings.featherDamage,
    hitIds: [], // quem a pena já acertou (cada um leva uma vez)
  }
}

// Estrela-Guia: a estrela sai do meio do corpo atrás do alvo `target`. slot = o dono (co-op), como a pena.
function createStar(run, guide, target) {
  const { player } = run
  return {
    kind: 'estrela',
    slot: run.slot,
    x: player.x,
    y: player.y - STAR_LIFT,
    vx: 0,
    vy: 0,
    targetId: target.id,
    speed: guide.starSpeed,
    damage: guide.starDamage,
    ageMs: 0,
    lifeMs: guide.starLifeMs,
  }
}

// Tem uma banana voando? Sem o Bambolê, o Tung não dá outro golpe enquanto ela voa (o arremesso é o golpe dele): veja updateRun
export function hasBananaInFlight(run) {
  return run.projectiles.some((shot) => shot.kind === 'banana' && shot.slot === run.slot) // só as suas (no co-op, slot é o do jogador da visão)
}

// Distância de um ponto (x, y) até a caixa do corpo de um alvo (a mesma que o golpe normal acerta): 0 se o ponto está dentro dela.
// Assim quem aparece dentro do aro, mesmo com os pés fora dele (o corpo é alto e sobe do chão), e um chefe grande encostado
// no Tung contam como perto: o giro vale até a BORDA do alvo, como o golpe normal
function getDistanceToBody(point, target) {
  const box = getTargetBox(target)
  const dx = Math.max(box.x - point.x, 0, point.x - (box.x + box.width))
  const dy = Math.max(box.y - point.y, 0, point.y - (box.y + box.height))
  return Math.hypot(dx, dy)
}

// Bambolê: os alvos que o giro acerta: todos vivos com a borda do corpo a até `range` do centro do aro (e que ainda não
// levaram dano deste golpe), menos os atrás de obstáculo (como no golpe normal)
function findSpinHits(run, range, center, solids) {
  const indexes = []
  for (let index = 0; index < run.targets.length; index++) {
    const target = run.targets[index]
    if (!isTargetable(target) || run.swing.hitIds.includes(target.id)) continue
    if (getDistanceToBody(center, target) > range) continue
    if (!target.flying && isLineBlocked(run.player, target, solids)) continue
    indexes.push(index)
  }
  return indexes
}

// Para onde o golpe empurra um alvo: na direção do golpe; no giro do Bambolê, para longe do Tung
function getPushVector(run, target, direction) {
  if (!run.swing.spin) return DIRECTION_VECTORS[direction]
  const dx = target.x - run.player.x
  const dy = target.y - run.player.y
  const distance = Math.hypot(dx, dy)
  return distance === 0 ? DIRECTION_VECTORS[direction] : { x: dx / distance, y: dy / distance }
}

// Dano do golpe num alvo: o dano dos atributos, mais o do ritmo (Batuta) e o do raio (Elixir), vezes o do giro
// (Bambolê) e o do crítico (Lupa), e vezes o do Dente de Tubarão se o alvo estiver com metade da vida ou menos
function getSwingDamage(run, target, stats, withElixir) {
  let damage = stats.damage
  const baton = getEffect(run, 'batuta-do-maestro')
  if (run.swing.inRhythm && baton?.extraDamage) damage += baton.extraDamage
  const elixir = getEffect(run, 'elixir-eletrico')
  if (withElixir && elixir?.extraDamage) damage += elixir.extraDamage
  // Colher de Pau: o alvo marcado leva o dano a mais (e a marca sai: veja applyHits)
  const spoon = getEffect(run, 'colher-de-pau')
  if (spoon?.markedExtraDamage && target.markMs > 0) damage += spoon.markedExtraDamage
  const hoop = getEffect(run, 'bambole')
  if (run.swing.spin && hoop?.spinDamageMultiplier) damage *= hoop.spinDamageMultiplier
  const lens = getEffect(run, 'lupa')
  if (run.swing.crit && lens?.critMultiplier) damage *= lens.critMultiplier
  // Capuz do Assassino: o primeiro golpe da sala que acerta dá o dano a mais, em todos os alvos dele
  const hood = getEffect(run, 'capuz-do-assassino')
  if (hood?.firstHitMultiplier && run.swing.ambush) damage *= hood.firstHitMultiplier
  const tooth = getEffect(run, 'dente-de-tubarao')
  if (tooth?.lowHealthDamageMultiplier && target.health <= target.maxHealth / 2) damage *= tooth.lowHealthDamageMultiplier
  return damage
}

// A caixa do golpe (hitbox) acertou os alvos que ela toca agora (cada um uma vez por golpe), com os efeitos
// dos itens que valem em cada acerto. solids = os obstáculos e os pedestais da sala: o golpe não os atravessa.
// direction = a direção do golpe que gerou a caixa: o golpe pode ter acabado neste mesmo quadro (run.player.attack já é null)
export function hitWithSwing(run, hitbox, direction, stats, solids = []) {
  // Retrovisor: a direção, a caixa e o dano de trás (null sem o item). Os tiros (lascas, pedra e banana) também saem por ali.
  const mirror = getEffect(run, 'retrovisor')
  let rear = null
  if (mirror?.rearDamageMultiplier && run.swing.rear) {
    const behind = OPPOSITE_DIRECTION[direction]
    rear = { direction: behind, box: getAttackBoxToward(run.player, behind, stats.attackArea), multiplier: mirror.rearDamageMultiplier }
  }
  run = fireShards(run, hitbox, direction)
  run = fireStone(run, hitbox, direction)
  if (rear) {
    run = fireShards(run, rear.box, rear.direction, rear.multiplier)
    run = fireStone(run, rear.box, rear.direction, rear.multiplier)
  }
  run = showSpinRing(run, stats)
  run = throwBanana(run, hitbox, direction, rear)
  const spin = run.swing.spin ? getEffect(run, 'bambole') : null
  // Quem o golpe acerta: o giro (em volta do centro do aro; o alcance cresce com a área do golpe, como a caixa do golpe normal),
  // ninguém (o arremesso do Bumerangue acerta voando) ou quem a caixa do golpe toca
  let indexes = []
  if (spin) indexes = findSpinHits(run, spin.spinRange * stats.attackArea, getSpinCenter(run.player, stats), solids)
  else if (!run.swing.boomerang) indexes = findSwingHits(run.targets, hitbox, run.swing.hitIds, run.player, solids)
  const hits = indexes.map((index) => ({ index, direction, damageMultiplier: 1, rear: false }))
  // Retrovisor: o golpe também acerta quem está atrás, com parte do dano (quem já levou o golpe pela frente, ou o giro, não conta
  // de novo). Vale em qualquer golpe: normal, giro do Bambolê ou arremesso da banana.
  if (rear) {
    const done = [...run.swing.hitIds, ...indexes.map((index) => run.targets[index].id)]
    for (const index of findSwingHits(run.targets, rear.box, done, run.player, solids)) {
      hits.push({ index, direction: rear.direction, damageMultiplier: rear.multiplier, rear: true })
    }
  }
  if (hits.length === 0) return run
  return applyHits(run, hits, stats)
}

// Os acertos de um golpe (ou da banana do Bumerangue): o dano e os efeitos dos itens e do personagem em cada alvo.
// hits = [{ index, direction, damageMultiplier, rear }]: direction = para onde empurra; damageMultiplier = quanto do dano o alvo
// leva (o Retrovisor bate atrás com 0,6); rear = o acerto veio do golpe para trás.
function applyHits(run, hits, stats) {
  const indexes = hits.map((hit) => hit.index)
  const targets = [...run.targets]
  let flashes = [...run.flashes]
  let puddles = run.puddles
  const swing = { ...run.swing, hitIds: [...run.swing.hitIds], hitAny: true }
  const noodle = getEffect(run, 'macarrao-de-piscina')
  const book = getEffect(run, 'dicionario')
  const spoon = getEffect(run, 'colher-de-pau')
  const hood = getEffect(run, 'capuz-do-assassino')
  const itemAudioCues = []

  for (const { index, direction, damageMultiplier, rear } of hits) {
    let target = targets[index]
    const vector = getPushVector(run, target, direction)
    const withElixir = swing.elixirReady && !swing.elixirFired

    // Dente de Tubarão: a mordida aparece no alvo ferido
    const tooth = getEffect(run, 'dente-de-tubarao')
    if (tooth?.lowHealthDamageMultiplier && target.health <= target.maxHealth / 2) {
      flashes.push(createTargetFlash('dente-de-tubarao', 'mordida', target))
    }
    target = damageTarget(target, getSwingDamage(run, target, stats, withElixir) * damageMultiplier)

    // Muçarela: fios de queijo prendem o alvo (os fios vão junto se o Rolo empurrar). O mesmo alvo só é preso de
    // novo depois de restunDelayMs; até lá, o golpe não prende e os fios não aparecem.
    const cheese = getEffect(run, 'mucarela')
    if (cheese?.stunDurationMs) {
      const stunned = stunTarget(target, cheese.stunDurationMs, cheese.restunDelayMs ?? 0)
      if (stunned !== target) flashes.push(createTargetFlash('mucarela', 'fios-de-queijo', stunned))
      target = stunned
    }
    // Concha Longa: a poça de molho nasce nos pés do alvo e fica ali (empurrado, ele sai dela); no máximo MAX_PUDDLES
    const ladle = getEffect(run, 'concha-longa')
    if (ladle?.puddleDurationMs) {
      puddles = [...puddles, { x: target.x, y: target.y, ms: ladle.puddleDurationMs, ageMs: 0 }]
      if (puddles.length > MAX_PUDDLES) puddles = puddles.slice(puddles.length - MAX_PUDDLES)
      itemAudioCues.push({ itemId: 'concha-longa', cue: 'poca' })
    }
    // Rolo de Bronze: empurra o alvo na direção do golpe; batendo em parede ou obstáculo, leva dano a mais
    const roller = getEffect(run, 'rolo-de-bronze')
    if (roller?.pushDistance) target = pushTarget(target, vector.x, vector.y, roller.pushDistance, roller.wallExtraDamage ?? 0)
    // Dicionário: um empurrão curto (se o Rolo também empurra, vale o do Rolo: ele é o mais forte e vem antes)
    if (book?.pushDistance && !roller?.pushDistance) target = pushTarget(target, vector.x, vector.y, book.pushDistance)
    // Efeitos visuais do acerto: a estrela do crítico (Lupa), a espuma (Macarrão) e as folhas (Dicionário)
    if (run.swing.crit) flashes.push(createTargetFlash('lupa', 'critico', target))
    if (noodle) flashes.push(createTargetFlash('macarrao-de-piscina', 'espuma', target))
    if (book) flashes.push(createTargetFlash('dicionario', 'folhas', target))
    if (rear) flashes.push(createTargetFlash('retrovisor', 'reflexo', target))
    if (run.swing.banana) flashes.push(createTargetFlash('bumerangue-de-banana', 'cascas', target))
    // Colher de Pau: o 1º golpe marca o alvo (por markMs); o golpe seguinte nele já levou o dano a mais (getSwingDamage) e tira a marca.
    // A marca é um efeito que acompanha o alvo; morto, ela some junto.
    if (spoon?.markMs) {
      const marked = target.markMs > 0
      target = { ...target, markMs: marked || target.dead ? 0 : spoon.markMs }
      if (marked || target.dead) flashes = flashes.filter((flash) => !(flash.targetId === target.id && flash.variant === 'marca'))
      else flashes.push(createTargetFlash('colher-de-pau', 'marca', target))
    }
    // Capuz do Assassino: este golpe é a emboscada da sala (o dano a mais está em getSwingDamage)
    if (hood?.firstHitMultiplier && swing.ambush) flashes.push(createTargetFlash('capuz-do-assassino', 'emboscada', target))

    targets[index] = target
    swing.hitIds.push(target.id)

    // Elixir Elétrico: o raio salta deste alvo para os mais perto dele
    if (withElixir) {
      swing.elixirFired = true
      flashes.push(createTargetFlash('elixir-eletrico', 'faisca', target, SPARK_SCALE))
      const elixir = getEffect(run, 'elixir-eletrico')
      for (const chained of findChainTargets(targets, index, elixir.chainTargets ?? 0, elixir.chainRange ?? 0)) {
        targets[chained] = damageTarget(targets[chained], elixir.chainDamage ?? 0)
        flashes.push(createTargetFlash('elixir-eletrico', 'faisca', targets[chained], CHAIN_SPARK_SCALE))
      }
    }
  }

  // Personagens: cada alvo acertado solta um efeito nele e nos vizinhos que o golpe NÃO acertou (swing.hitIds tem todos
  // os acertados deste golpe). God: a luz do cetro dá dano e atordoa o alvo e os vizinhos (stunTarget: o chefe fica
  // pouco tempo e o mesmo inimigo só é atordoado de novo depois de restunDelayMs). Sabor: o respingo de whisky deixa lento
  // o alvo e os vizinhos (slowTarget mantém a lentidão mais forte, então não soma com a poça da Concha).
  const light = stats.lightBurst
  const splash = stats.splash
  if (light || splash) {
    for (const index of indexes) {
      const source = targets[index]
      const range = light ? light.range : splash.range
      if (light) targets[index] = lightHit(source, light)
      // whiskyMs: o inimigo respingado fica tingido e pingando enquanto está lento (só desenho)
      if (splash && isTargetable(source)) {
        targets[index] = { ...slowTarget(source, splash.speedMultiplier, splash.ms), whiskyMs: splash.ms }
      }
      for (const near of findTargetsNear(targets, source.x, source.y, range)) {
        if (swing.hitIds.includes(targets[near].id)) continue
        if (light) targets[near] = lightHit(targets[near], light)
        else targets[near] = { ...slowTarget(targets[near], splash.speedMultiplier, splash.ms), whiskyMs: splash.ms }
      }
      if (light) {
        flashes.push(createDrawnFlash('luz', source.x, source.y, range, LIGHT_FLASH_MS))
      } else {
        flashes.push(createDrawnFlash('mancha', source.x, source.y, range, STAIN_FLASH_MS)) // no chão, do tamanho do alcance
        flashes.push(createDrawnFlash('respingo', source.x, source.y - source.height / 2, range, SPLASH_FLASH_MS))
      }
    }
  }

  // Achocolatado: acertou, o golpe fica mais rápido por bonusDurationMs (cada acerto renova o tempo)
  let effects = run.effects
  const sugar = getEffect(run, 'achocolatado')
  const sugarActivated = Boolean(sugar?.bonusDurationMs && effects.sugarMs <= 0)
  if (sugar?.bonusDurationMs) effects = { ...effects, sugarMs: sugar.bonusDurationMs }
  // Capuz do Assassino: acertou, o bônus desta sala foi gasto
  if (hood?.firstHitMultiplier && swing.ambush) effects = { ...effects, hoodRoomKey: getRoomKey(run) }

  let next = { ...run, targets, flashes, puddles, swing, effects }
  for (const { itemId, cue } of itemAudioCues) next = appendItemAudioEvent(next, itemId, cue)
  if (sugarActivated) next = appendItemAudioEvent(next, 'achocolatado', 'ativacao')
  return next
}

// Luz do cetro do God em um alvo: dá `damage` de dano e, se ele sobreviveu, o atordoa por `stunMs`
// (só atordoa de novo depois de `restunDelayMs`, como a Muçarela, senão um golpe atrás do outro o prenderia para sempre)
function lightHit(target, light) {
  return stunTarget(damageTarget(target, light.damage), light.stunMs, light.restunDelayMs)
}

// Elixir Elétrico: os `count` alvos vivos mais perto do alvo `fromIndex`, a até `range` dele (sem ele mesmo)
function findChainTargets(targets, fromIndex, count, range) {
  const from = targets[fromIndex]
  const chosen = []
  for (let round = 0; round < count; round++) {
    let best = -1
    let bestDistance = range
    for (let index = 0; index < targets.length; index++) {
      const target = targets[index]
      if (index === fromIndex || !isTargetable(target) || chosen.includes(index)) continue
      const distance = Math.hypot(target.x - from.x, target.y - from.y)
      if (distance <= bestDistance) {
        best = index
        bestDistance = distance
      }
    }
    if (best === -1) break
    chosen.push(best)
  }
  return chosen
}

// ---------- lascas do Parmesão ----------

// As lascas saem do ponto do golpe em leque, na direção dele, a SHARD_SPEED
function createShards(origin, direction, count, damageMultiplier = 1) {
  const vector = DIRECTION_VECTORS[direction]
  const baseAngle = Math.atan2(vector.y, vector.x)
  const shards = []
  for (let i = 0; i < count; i++) {
    const angle = baseAngle + (i - (count - 1) / 2) * SHARD_SPREAD
    shards.push({ x: origin.x, y: origin.y, vx: Math.cos(angle) * SHARD_SPEED, vy: Math.sin(angle) * SHARD_SPEED, damageMultiplier })
  }
  return shards
}

// A lasca (ou a pena, ou a estrela) chegou na parede? (saiu do piso da sala)
function isOutOfRoom(shard) {
  return shard.x < ROOM_FLOOR.left || shard.x > ROOM_FLOOR.right || shard.y < ROOM_FLOOR.top || shard.y > ROOM_FLOOR.bottom
}

// As lascas voam até acertar um alvo vivo (dá shardDamage nele e some), um obstáculo sólido (some) ou a parede (some).
// solids = paredes, obstáculos que bloqueiam e pedestais (getRoomSolids). As lascas não contam para o Elixir.
export function updateShards(run, deltaSeconds, solids = []) {
  if (run.shards.length === 0) return run
  const effect = getEffect(run, 'parmesao-curado')
  const targets = [...run.targets]
  const shards = []
  let hitTarget = false
  for (const shard of run.shards) {
    const next = { ...shard, x: shard.x + shard.vx * deltaSeconds, y: shard.y + shard.vy * deltaSeconds }
    const box = { x: next.x - 4, y: next.y - 4, width: 8, height: 8 }
    let hit = false
    for (let index = 0; index < targets.length && !hit; index++) {
      const target = targets[index]
      if (!isTargetable(target) || !overlaps(box, getTargetBox(target))) continue
      targets[index] = damageTarget(target, (effect?.shardDamage ?? 0) * (shard.damageMultiplier ?? 1))
      hit = true
      hitTarget = hitTarget || Boolean(effect)
    }
    const blocked = solids.some((solid) => overlaps(box, solid))
    if (!hit && !blocked && !isOutOfRoom(next)) shards.push(next)
  }
  const next = { ...run, targets, shards }
  return hitTarget ? appendItemAudioEvent(next, 'parmesao-curado', 'impacto') : next
}

// ---------- pedras do Estilingue ----------

// As pedras voam e quicam nas paredes e nos obstáculos (stoneBounces vezes; na batida seguinte a pedra some) e acertam o
// primeiro alvo vivo (dão o dano dela e somem). solids = paredes, obstáculos e pedestais (getRoomSolids): as paredes nunca
// são tocadas, porque a pedra quica antes, nos limites do piso.
export function updateProjectiles(run, deltaSeconds, solids = [], stats = null) {
  if (run.projectiles.length === 0) return run
  run = updateStones(run, deltaSeconds, solids)
  run = updateBananas(run, deltaSeconds, stats)
  return updateCoconuts(run, deltaSeconds)
}

function updateStones(run, deltaSeconds, solids) {
  const targets = [...run.targets]
  const flashes = [...run.flashes]
  const projectiles = []
  const bounds = {
    minX: ROOM_FLOOR.left + STONE_RADIUS,
    maxX: ROOM_FLOOR.right - STONE_RADIUS,
    minY: ROOM_FLOOR.top + STONE_RADIUS + 8, // as paredes de cima passam 8 u do piso (veja ROOM_WALLS)
    maxY: ROOM_FLOOR.bottom - STONE_RADIUS,
  }
  for (const shot of run.projectiles) {
    if (shot.kind !== 'pedra' || shot.slot !== run.slot) {
      projectiles.push(shot) // a banana e o coco andam em updateBananas e updateCoconuts; os de outro jogador, na passada dele
      continue
    }
    let { x, y, vx, vy, bounces } = shot
    x += vx * deltaSeconds
    y += vy * deltaSeconds

    // As paredes: quica (a velocidade desse eixo vira ao contrário) ou some, se não sobrou quicada
    let bounced = false
    if (x < bounds.minX || x > bounds.maxX) {
      vx = -vx
      x = Math.min(bounds.maxX, Math.max(bounds.minX, x))
      bounced = true
    }
    if (y < bounds.minY || y > bounds.maxY) {
      vy = -vy
      y = Math.min(bounds.maxY, Math.max(bounds.minY, y))
      bounced = true
    }
    if (bounced && bounces === 0) continue
    if (bounced) bounces -= 1

    // Acerta o primeiro alvo vivo: dano e impacto, e a pedra some
    const box = { x: x - STONE_RADIUS, y: y - STONE_RADIUS, width: 2 * STONE_RADIUS, height: 2 * STONE_RADIUS }
    const hitIndex = targets.findIndex((target) => isTargetable(target) && overlaps(box, getTargetBox(target)))
    if (hitIndex !== -1) {
      targets[hitIndex] = damageTarget(targets[hitIndex], shot.damage)
      flashes.push(createFlash('estilingue', 'pedrada', x, y))
      continue
    }
    // Um obstáculo: quica como na parede, mas só no eixo em que bateu (a pedra volta para onde estava nesse eixo). Para saber o
    // eixo: com o x de antes e o y de agora ainda bate? Então o que bateu foi o movimento em y; com o y de antes e o x de agora,
    // o movimento em x. Se nenhum dos dois (quina) ou os dois (já nascia dentro), quica nos dois.
    const solid = solids.find((one) => overlaps(box, one))
    if (solid) {
      if (bounces === 0) continue
      const hitMovingY = overlaps({ ...box, x: shot.x - STONE_RADIUS }, solid)
      const hitMovingX = overlaps({ ...box, y: shot.y - STONE_RADIUS }, solid)
      if (hitMovingY || !hitMovingX) {
        vy = -vy
        y = shot.y
      }
      if (hitMovingX || !hitMovingY) {
        vx = -vx
        x = shot.x
      }
      bounces -= 1
    }
    projectiles.push({ ...shot, x, y, vx, vy, bounces })
  }
  return { ...run, targets, flashes, projectiles }
}

// ---------- banana do Bumerangue ----------

// A banana anda um quadro: na ida segue para a frente até throwRange (ou a parede) e então vira; na volta vai atrás do Tung
// e some quando chega perto dele (null). Voa por cima dos obstáculos. Cada trecho começa com a lista de acertados vazia.
function moveBanana(shot, player, deltaSeconds) {
  const step = shot.speed * deltaSeconds
  const angle = shot.angle + BANANA_SPIN * deltaSeconds
  if (shot.leg === 'ida') {
    const vector = DIRECTION_VECTORS[shot.direction]
    const x = shot.x + vector.x * step
    const y = shot.y + vector.y * step
    const travelled = shot.travelled + step
    const outOfRoom = x < ROOM_FLOOR.left || x > ROOM_FLOOR.right || y < ROOM_FLOOR.top || y > ROOM_FLOOR.bottom
    if (travelled >= shot.range || outOfRoom) return { ...shot, x, y, travelled, angle, leg: 'volta', hitIds: [] }
    return { ...shot, x, y, travelled, angle }
  }
  const dx = player.x - shot.x
  const dy = player.y - BANANA_CATCH_LIFT - shot.y
  const distance = Math.hypot(dx, dy)
  if (distance <= BANANA_CATCH_DISTANCE + step) return null
  return { ...shot, x: shot.x + (dx / distance) * step, y: shot.y + (dy / distance) * step, angle }
}

// As bananas voam e acertam quem a caixa delas toca: na ida e na volta cada alvo leva UM acerto (com os mesmos efeitos de um
// golpe: dano, itens e a luz do God ou o respingo do Sabor). O golpe do jogador não muda.
function updateBananas(run, deltaSeconds, stats) {
  if (!stats || !hasBananaInFlight(run)) return run
  let next = run
  const kept = []
  for (const shot of run.projectiles) {
    if (shot.kind !== 'banana' || shot.slot !== run.slot) {
      kept.push(shot)
      continue
    }
    let banana = moveBanana(shot, run.player, deltaSeconds)
    if (!banana) continue // o Tung pegou a banana de volta
    const box = { x: banana.x - BANANA_RADIUS, y: banana.y - BANANA_RADIUS, width: 2 * BANANA_RADIUS, height: 2 * BANANA_RADIUS }
    const hits = []
    next.targets.forEach((target, index) => {
      if (!isTargetable(target) || banana.hitIds.includes(target.id) || !overlaps(box, getTargetBox(target))) return
      // empurra para onde a banana vai: na ida, para a frente; na volta, para o Tung
      const direction = banana.leg === 'ida' ? banana.direction : OPPOSITE_DIRECTION[banana.direction]
      hits.push({ index, direction, damageMultiplier: banana.damageMultiplier ?? 1, rear: Boolean(banana.rear) })
    })
    if (hits.length > 0) {
      const ambush = banana.ambush && banana.leg === 'ida' && next.effects.hoodRoomKey !== getRoomKey(next)
      const standIn = { ...next, swing: { ...createSwing(), hitIds: banana.hitIds, crit: banana.crit, banana: true, ambush } }
      const result = applyHits(standIn, hits, stats)
      banana = { ...banana, hitIds: result.swing.hitIds }
      next = { ...result, swing: next.swing } // o golpe do jogador continua sendo o dele
    }
    kept.push(banana)
  }
  return { ...next, projectiles: kept }
}

// ---------- cocos do Patapim ----------

// Os cocos acompanham o alvo até caírem (delayMs depois de soltos): ao cair, dão `damage` em todos a até `range`
// (só dano: não soltam a luz do God nem o respingo do Sabor) e quebram no chão
function updateCoconuts(run, deltaSeconds) {
  if (!run.projectiles.some((shot) => shot.kind === 'coco' && shot.slot === run.slot)) return run
  const stepMs = deltaSeconds * 1000
  const targets = [...run.targets]
  const flashes = [...run.flashes]
  const kept = []
  for (const shot of run.projectiles) {
    if (shot.kind !== 'coco' || shot.slot !== run.slot) {
      kept.push(shot)
      continue
    }
    const followed = targets.find((target) => target.id === shot.targetId)
    const x = followed ? followed.x : shot.x
    const y = followed ? followed.y : shot.y
    const ageMs = shot.ageMs + stepMs
    if (ageMs < shot.delayMs) {
      kept.push({ ...shot, x, y, ageMs })
      continue
    }
    for (const index of findTargetsNear(targets, x, y, shot.range)) targets[index] = damageTarget(targets[index], shot.damage)
    flashes.push(createFlash('coco-do-patapim', 'impacto', x, y - 10))
  }
  return { ...run, targets, flashes, projectiles: kept }
}

// ---------- projéteis com dono (leva C) ----------

// Co-op: o projétil guarda o slot de quem o soltou e anda só na passada desse jogador (com os itens e a posição dele).
// No solo, slot é undefined dos dois lados e tudo anda. Na passada de quem lidera (mainPass), andam também os de quem
// morreu ou saiu da partida, senão ficariam parados no ar.
function movesInThisPass(run, shot, mainPass) {
  if (shot.slot === run.slot) return true
  if (!mainPass) return false
  for (const other of run.partners ?? []) {
    if (other.slot === shot.slot && !other.death) return false
  }
  return true
}

// Os projéteis com dono (a pena das Asas de Querubim e a estrela da Estrela-Guia) andam um quadro. run.js chama nas duas
// passadas do co-op.
export function updateOwnedProjectiles(run, deltaSeconds, mainPass) {
  if (!run.projectiles.some((shot) => OWNED_KINDS.includes(shot.kind))) return run
  const targets = [...run.targets]
  const projectiles = []
  for (const shot of run.projectiles) {
    if (!OWNED_KINDS.includes(shot.kind) || !movesInThisPass(run, shot, mainPass)) {
      projectiles.push(shot)
      continue
    }
    const moved = shot.kind === 'pena' ? moveFeather(shot, targets, deltaSeconds) : moveStar(shot, targets, deltaSeconds)
    if (moved) projectiles.push(moved)
  }
  return { ...run, targets, projectiles }
}

// A pena voa reto, por cima dos obstáculos, até a parede (some), e acerta cada alvo uma vez com o dano dela.
// É só dano: não solta a luz do God nem o respingo do Sabor (como a pedra e as lascas). targets muda no lugar.
// A parede vale pelo ponto do chão embaixo dela (FEATHER_LIFT abaixo): colado na parede de cima, a pena nasce acima do piso.
function moveFeather(shot, targets, deltaSeconds) {
  const moved = { ...shot, x: shot.x + shot.vx * deltaSeconds, y: shot.y + shot.vy * deltaSeconds, hitIds: [...shot.hitIds] }
  if (isOutOfRoom({ x: moved.x, y: moved.y + FEATHER_LIFT })) return null
  const box = { x: moved.x - FEATHER_RADIUS, y: moved.y - FEATHER_RADIUS, width: 2 * FEATHER_RADIUS, height: 2 * FEATHER_RADIUS }
  for (let index = 0; index < targets.length; index++) {
    const target = targets[index]
    if (!isTargetable(target) || moved.hitIds.includes(target.id) || !overlaps(box, getTargetBox(target))) continue
    targets[index] = damageTarget(target, shot.damage)
    moved.hitIds.push(target.id)
  }
  return moved
}

// A estrela voa até o meio da caixa que o golpe acerta no alvo dela (getTargetBox: num alvo alto, como o Tralalero, o meio
// do desenho fica fora dessa caixa); se ele morreu (ou se escondeu), vai atrás do alvo vivo mais perto. Acerta o primeiro
// alvo que tocar (starDamage, só dano, como a pena) e some. Atrás de um alvo, só lifeMs a limita (perto da parede de cima o
// meio do alvo fica acima do piso); sem nenhum alvo, ela segue reto e some também na parede. targets muda no lugar.
function moveStar(shot, targets, deltaSeconds) {
  const ageMs = shot.ageMs + deltaSeconds * 1000
  if (ageMs >= shot.lifeMs) return null
  let index = targets.findIndex((target) => target.id === shot.targetId && isTargetable(target))
  if (index === -1) index = findNearestTarget(targets, shot)
  let { vx, vy, targetId } = shot
  if (index !== -1) {
    const hitBox = getTargetBox(targets[index])
    const aim = { x: hitBox.x + hitBox.width / 2, y: hitBox.y + hitBox.height / 2 }
    const distance = Math.hypot(aim.x - shot.x, aim.y - shot.y) || 1
    vx = ((aim.x - shot.x) / distance) * shot.speed
    vy = ((aim.y - shot.y) / distance) * shot.speed
    targetId = targets[index].id
  }
  const moved = { ...shot, x: shot.x + vx * deltaSeconds, y: shot.y + vy * deltaSeconds, vx, vy, targetId, ageMs }
  if (index === -1 && isOutOfRoom({ x: moved.x, y: moved.y + STAR_LIFT })) return null
  const box = { x: moved.x - STAR_RADIUS, y: moved.y - STAR_RADIUS, width: 2 * STAR_RADIUS, height: 2 * STAR_RADIUS }
  const hitIndex = targets.findIndex((target) => isTargetable(target) && overlaps(box, getTargetBox(target)))
  if (hitIndex === -1) return moved
  targets[hitIndex] = damageTarget(targets[hitIndex], shot.damage)
  return null
}

// ---------- poças da Concha ----------

// O alvo está dentro da poça? (a poça é uma elipse no chão; vale a base do alvo)
export function isInSaucePuddle(puddle, target) {
  const dx = (target.x - puddle.x) / PUDDLE_RADIUS.x
  const dy = (target.y - puddle.y) / PUDDLE_RADIUS.y
  return dx * dx + dy * dy <= 1
}

// As poças envelhecem e somem; quem está dentro de uma fica lento (enemySpeedMultiplier)
export function updatePuddles(run, stepMs) {
  if (run.puddles.length === 0) return run
  const ladle = getEffect(run, 'concha-longa')
  const puddles = []
  for (const puddle of run.puddles) {
    if (puddle.ageMs + stepMs < puddle.ms) puddles.push({ ...puddle, ageMs: puddle.ageMs + stepMs })
  }
  const targets = [...run.targets]
  if (ladle?.enemySpeedMultiplier) {
    // Com o Sabor a poça é mais lenta (0,4 em vez de 0,5); a ficha traz o número (characterStats.js)
    const sabor = getBaseStats(run.characterId).splash
    const speed = sabor ? Math.min(ladle.enemySpeedMultiplier, sabor.puddleMultiplier) : ladle.enemySpeedMultiplier
    for (let index = 0; index < targets.length; index++) {
      for (const puddle of puddles) {
        if (isInSaucePuddle(puddle, targets[index])) targets[index] = slowTarget(targets[index], speed, PUDDLE_SLOW_MS)
      }
    }
  }
  return { ...run, puddles, targets }
}

// ---------- abates ----------

// Chifre da Sorte: o brilho em volta do grão que caiu de um inimigo (o grão fica em room.drops, veja run.js)
export function createLuckyFlash(x, y) {
  return createFlash('chifre-da-sorte', 'brilho-da-sorte', x, y - LUCKY_FLASH_LIFT)
}

// Dente de Tubarão: cada abate soma uma carga do frenesi (até maxStacks) e renova o tempo dele
export function onKills(run, kills) {
  const tooth = getEffect(run, 'dente-de-tubarao')
  if (kills === 0 || !tooth?.bonusDurationMs) return run
  const frenzyStacks = Math.min(tooth.maxStacks ?? 1, run.effects.frenzyStacks + kills)
  return appendItemAudioEvent(
    { ...run, effects: { ...run.effects, frenzyStacks, frenzyMs: tooth.bonusDurationMs } },
    'dente-de-tubarao',
    'frenesi',
  )
}

// Rolo de Bronze: o impacto aparece onde o alvo empurrado bateu (targets.js marca bumped)
export function addBumpFlashes(run) {
  const roller = getEffect(run, 'rolo-de-bronze')
  if (!roller) return run
  const flashes = [...run.flashes]
  for (const target of run.targets) {
    if (target.bumped) flashes.push(createFlash('rolo-de-bronze', 'impacto-de-bronze', target.x, target.y - 10))
  }
  return { ...run, flashes }
}
