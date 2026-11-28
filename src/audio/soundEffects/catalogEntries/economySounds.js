// Sons da economia: pegar item, pegar grão, garfo e coração, Loja e Fliperama.
// Hoje são os sons antigos (campo legado): economy.pickup ainda serve para tudo que se pega e o resultado do
// Fliperama ainda é igual para prêmio e "nada"; a etapa 12 separa.
// volumeDb calibrado com npm run efeitos:medir.

const ECONOMY_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'economia', prioridade: 40,
  variacao: Object.freeze({ pitch: 0.02, volume: 0.05 }), pan: 0.4,
})

export const ECONOMY_SOUNDS = Object.freeze({
  'economy.item.pickup': {
    volumeDb: -24.3,
    ...ECONOMY_MIX, prioridade: 70, intervaloMs: 100, vozes: 1,
    legado: 'character-tung-tung-sahur-item-coleta',
    intencao: 'Pegou um item que muda a run.',
  },
  'economy.pickup': {
    volumeDb: -25.3,
    ...ECONOMY_MIX, intervaloMs: 45, vozes: 4,
    legado: 'room-pickup',
    intencao: 'Pegou grão, garfo ou coração, ou comprou na Loja (um som só até a etapa 12).',
  },
  'economy.arcade.spin': {
    volumeDb: -26.1,
    ...ECONOMY_MIX, intervaloMs: 100, vozes: 2,
    legado: 'room-arcade-spin',
    intencao: 'Pagou o Fliperama: o tambor está sorteando.',
  },
  'economy.arcade.result': {
    volumeDb: -24.3,
    ...ECONOMY_MIX, intervaloMs: 120, vozes: 2,
    legado: 'room-arcade-result',
    intencao: 'O sorteio do Fliperama acabou (prêmio e "nada" soam igual até a etapa 12).',
  },
})
