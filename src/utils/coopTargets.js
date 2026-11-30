// Co-op: em quem os inimigos e os tiros miram. No solo, world.players não existe e nada disto roda.
// world.players = [{ slot, x, y }] dos jogadores vivos (os pés de cada um); world.player continua sendo o ponto em que
// o inimigo ou o tiro "enxerga" o jogador, e é trocado pelo do jogador mais perto antes de cada um agir.

// O jogador vivo mais perto do ponto (empate: o de menor slot, para o resultado não depender da ordem da lista)
export function nearestPlayer(players, point) {
  let best = players[0]
  let bestDistance = Math.hypot(best.x - point.x, best.y - point.y)
  for (let index = 1; index < players.length; index++) {
    const player = players[index]
    const distance = Math.hypot(player.x - point.x, player.y - point.y)
    if (distance < bestDistance || (distance === bestDistance && player.slot < best.slot)) {
      best = player
      bestDistance = distance
    }
  }
  return best
}

// Marca com o slot do jogador atingido os golpes que entraram em `hits` desde o índice `from`
export function tagHits(hits, from, slot) {
  for (let index = from; index < hits.length; index++) hits[index].slot ??= slot
}
