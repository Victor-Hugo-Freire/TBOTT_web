// Sons do Tung Tung Sahur: passo, golpe do bastão, TUNG, dano e morte.
// Hoje são os sons antigos (campo legado); a etapa 6 os refaz em ZzFX.
// volumeDb calibrado com npm run efeitos:medir para o centro da faixa da camada (mixLayers.js).

export const PLAYER_SOUNDS = Object.freeze({
  'player.step': {
    volumeDb: -34.1,
    legado: 'character-tung-tung-sahur-passo',
    intencao: 'Passo do Tung: diz que ele está andando.',
    categoria: 'jogo', camadaDaMixagem: 'passosELacos', prioridade: 10,
    variacao: { pitch: 0.03, volume: 0.1 }, intervaloMs: 55, vozes: 1, pan: 0.3,
  },
  'player.bat.swing': {
    volumeDb: -20.9,
    legado: 'character-tung-tung-sahur-ataque',
    intencao: 'O golpe do bastão saiu, ainda sem dizer se acertou.',
    categoria: 'jogo', camadaDaMixagem: 'acaoDoTung', prioridade: 70,
    variacao: { pitch: 0.03, volume: 0.06 }, intervaloMs: 65, vozes: 2, pan: 0.3,
  },
  'player.bat.hit': {
    volumeDb: -22.1,
    legado: 'character-tung-tung-sahur-acerto',
    intencao: 'O bastão acertou alguém: o TUNG.',
    categoria: 'jogo', camadaDaMixagem: 'acaoDoTung', prioridade: 75,
    variacao: { pitch: 0.03, volume: 0.06 }, intervaloMs: 55, vozes: 2, pan: 0.3,
  },
  'player.hurt': {
    volumeDb: -17.2,
    legado: 'character-tung-tung-sahur-dano',
    intencao: 'O Tung apanhou: o aviso mais importante do jogo.',
    categoria: 'jogo', camadaDaMixagem: 'sobrevivencia', prioridade: 100,
    variacao: { pitch: 0.01, volume: 0.03 }, intervaloMs: 120, vozes: 1, pan: 0.3,
  },
  'player.death': {
    volumeDb: -18.3,
    legado: 'character-tung-tung-sahur-morte',
    intencao: 'O Tung morreu.',
    categoria: 'jogo', camadaDaMixagem: 'sobrevivencia', prioridade: 98,
    variacao: { pitch: 0, volume: 0 }, intervaloMs: 500, vozes: 1, pan: 0.3,
  },
})
