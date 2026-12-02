import { createRun, updateRun } from '../../src/utils/run.js'
import { placeDummyTarget } from './dummyTarget.js'
import { TEST_CATALOG } from './testCatalog.js'

// Banco de DPS: o personagem bate sem parar (seta para cima segurada) num boneco parado, na simulação de verdade
// (updateRun), por `seconds` segundos. Devolve o dano por segundo, com o golpe e com tudo o que os itens soltam (lascas,
// eco, pedra, estrela...). O boneco volta para o lugar a cada quadro (o empurrão não o tira do alcance) e o Tung fica logo
// abaixo dele. É a medida usada na revisão de balanceamento (docs/revisao-balanceamento.md).
const STEP = 1 / 60
const DUMMY_HEALTH = 100000

// extra = outros campos de createRun (grains, por exemplo: o Cofrinho dá dano por grão)
export function measureDps(items, { characterId = 'tung-tung-sahur', seconds = 20, extra = {} } = {}) {
  let run = placeDummyTarget(createRun({ ...extra, seed: 1, characterId, catalog: TEST_CATALOG, items }))
  const home = { x: run.targets[0].x, y: run.targets[0].y }
  run.targets[0] = { ...run.targets[0], health: DUMMY_HEALTH, maxHealth: DUMMY_HEALTH }
  const input = { movement: { x: 0, y: 0 }, attackDirection: 'up' }
  const frames = Math.round(seconds / STEP)
  for (let frame = 0; frame < frames; frame++) {
    run.targets[0] = { ...run.targets[0], x: home.x, y: home.y, push: null }
    run.player = { ...run.player, x: home.x, y: home.y + 45 }
    run = updateRun(run, input, STEP)
  }
  return (DUMMY_HEALTH - run.targets[0].health) / seconds
}
