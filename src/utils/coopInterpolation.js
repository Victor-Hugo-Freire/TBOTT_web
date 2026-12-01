import { MAX_SNAPSHOTS, RENDER_DELAY_MS, TELEPORT_DISTANCE } from '../data/coop.js'

// O convidado não simula: desenha o que o host manda. Os quadros chegam a ~30 por segundo, com atraso e jitter da rede;
// para o movimento não "dar saltos", ele desenha o mundo RENDER_DELAY_MS no passado e interpola a posição dos jogadores
// e dos inimigos entre os dois quadros que cercam esse instante. O resto (vida, itens, efeitos...) vem do quadro mais novo.
// Funções puras, sem relógio: quem chama passa o instante (ms).

export function createSnapshotBuffer() {
  return []
}

// snapshot = { at: instante em que chegou (ms), run: a run do host, já remontada }
export function pushSnapshot(buffer, snapshot) {
  buffer.push(snapshot)
  while (buffer.length > MAX_SNAPSHOTS) buffer.shift()
  return buffer
}

const lerp = (from, to, t) => from + (to - from) * t

// Entre dois pontos; um salto grande (trocou de sala) não desliza: vale o destino
function lerpPoint(from, to, t) {
  if (!from) return to
  if (Math.hypot(to.x - from.x, to.y - from.y) > TELEPORT_DISTANCE) return to
  return { ...to, x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) }
}

// A run no instante t (0 a 1) entre dois quadros. Troca de sala ou de andar entre eles: vale o mais novo.
export function interpolateRuns(from, to, t) {
  if (from.roomId !== to.roomId || from.floor.number !== to.floor.number || from.transition || to.transition) return to

  const partners = to.partners?.map((other) => {
    const before = from.partners?.find((item) => item.slot === other.slot)
    return before ? { ...other, player: lerpPoint(before.player, other.player, t) } : other
  })
  const beforeTargets = new Map(from.targets.map((target) => [target.id, target]))
  const targets = to.targets.map((target) => {
    const before = beforeTargets.get(target.id)
    return before && !before.dead && !target.dead ? lerpPoint(before, target, t) : target
  })

  return { ...to, player: lerpPoint(from.player, to.player, t), ...(partners ? { partners } : {}), targets }
}

// O que desenhar agora. Sem quadros: null. Com um só, ou antes do primeiro, ou depois do último: o que houver.
export function getRenderRun(buffer, now) {
  if (buffer.length === 0) return null
  const renderAt = now - RENDER_DELAY_MS
  if (buffer.length === 1 || renderAt <= buffer[0].at) return buffer[0].run

  let index = buffer.length - 2
  while (index > 0 && buffer[index].at > renderAt) index -= 1
  const from = buffer[index]
  const to = buffer[index + 1]
  if (renderAt >= to.at) return to.run

  const t = (renderAt - from.at) / Math.max(1, to.at - from.at)
  return interpolateRuns(from.run, to.run, Math.min(1, Math.max(0, t)))
}
