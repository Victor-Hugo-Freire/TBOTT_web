// Efeitos dos itens durante o jogo: o que dispara quando um item age (escudo, cura, lascas, poça, frenesi...).
// Hoje são os sons antigos (campo legado). item.proc é o sino genérico que os 7 itens com efeito visual tocam
// juntos; a etapa 12 dá a cada um o seu som e tira este.
// volumeDb calibrado com npm run efeitos:medir.

const ITEM_PROC_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'acaoDoTung', prioridade: 45,
  variacao: Object.freeze({ pitch: 0.03, volume: 0.06 }), pan: 0.3,
})

export const ITEM_EFFECT_SOUNDS = Object.freeze({
  'item.proc': {
    volumeDb: -19.9,
    ...ITEM_PROC_MIX, intervaloMs: 85, vozes: 1,
    legado: 'character-tung-tung-sahur-item-efeito',
    intencao: 'Um efeito de item disparou (sino genérico de 7 itens até a etapa 12).',
  },
  'item.caldo-da-mamae.shield': {
    volumeDb: -19.3,
    ...ITEM_PROC_MIX, prioridade: 60, intervaloMs: 120, vozes: 1,
    legado: 'character-tung-tung-sahur-item-escudo',
    intencao: 'O escudo do Caldo da Mamãe segurou um golpe: o Tung não perdeu vida.',
  },
  'item.caldo-da-mamae.heal': {
    volumeDb: -18.5,
    ...ITEM_PROC_MIX, prioridade: 60, intervaloMs: 150, vozes: 1,
    legado: 'character-tung-tung-sahur-item-cura',
    intencao: 'O colo de mãe do Caldo curou o Tung.',
  },
  'item.cafe-duplo.boost': {
    volumeDb: -20.9,
    ...ITEM_PROC_MIX, intervaloMs: 120, vozes: 1,
    legado: 'character-tung-tung-sahur-item-cafe-impulso',
    intencao: 'O Café Duplo deu a corrida depois do dano.',
  },
  'item.tiramisu.sugar': {
    volumeDb: -19.8,
    ...ITEM_PROC_MIX, intervaloMs: 100, vozes: 1,
    legado: 'character-tung-tung-sahur-item-tiramisu',
    intencao: 'O açúcar do Tiramisu acelerou o golpe.',
  },
  'item.concha-longa.splash': {
    volumeDb: -19.6,
    ...ITEM_PROC_MIX, intervaloMs: 70, vozes: 2,
    legado: 'character-tung-tung-sahur-item-concha-poca',
    intencao: 'A Concha Longa espirrou molho no inimigo atingido.',
  },
  'item.parmesao-curado.launch': {
    volumeDb: -19.2,
    ...ITEM_PROC_MIX, intervaloMs: 80, vozes: 1,
    legado: 'character-tung-tung-sahur-item-parmesao-lancamento',
    intencao: 'O golpe soltou as lascas do Parmesão Curado.',
  },
  'item.parmesao-curado.impact': {
    volumeDb: -21.3,
    ...ITEM_PROC_MIX, intervaloMs: 70, vozes: 2,
    legado: 'character-tung-tung-sahur-item-parmesao-impacto',
    intencao: 'Uma lasca do Parmesão Curado acertou.',
  },
  'item.dente-de-tubarao.frenzy': {
    volumeDb: -20.4,
    ...ITEM_PROC_MIX, intervaloMs: 100, vozes: 1,
    legado: 'character-tung-tung-sahur-item-dente-frenesi',
    intencao: 'O abate encheu o frenesi do Dente de Tubarão.',
  },
})
