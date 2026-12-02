// Camadas da mixagem dos efeitos: a faixa de nível de cada uma, em dB de RMS relativos à música do andar 1.
// Regra do Victor (2026-11-28): o que afeta a sobrevivência fica por cima; passos e laços ficam bem embaixo.
// A conferência é feita por npm run efeitos:medir (scripts/measure-sound-levels.mjs), que mede cada som contra a
// música de referência com os volumes padrão das Opções.

// Faixa da música de referência (0 dB)
export const MIX_REFERENCE_MUSIC_TRACK_ID = 'andar-cantina'

export const MIX_LAYERS = Object.freeze({
  // dano no Tung, avisos de chefe, pavio do Peperoncino: no nível da música, no máximo +2 dB
  sobrevivencia: Object.freeze({ minDb: -2, maxDb: 2 }),
  // 3º golpe do tambor, morte de chefe, golpe final no Tralalero: 0 dB, curtos e só com duck na música
  momento: Object.freeze({ minDb: -1, maxDb: 1 }),
  // golpe, TUNG, abate e os efeitos de item que saem do golpe
  acaoDoTung: Object.freeze({ minDb: -6, maxDb: -3 }),
  inimigosEChefes: Object.freeze({ minDb: -8, maxDb: -4 }),
  // portas, tambor, adega, obstáculos
  mundo: Object.freeze({ minDb: -10, maxDb: -6 }),
  // grão, garfo, coração, Loja, Fliperama, pegar item
  economia: Object.freeze({ minDb: -12, maxDb: -8 }),
  passosELacos: Object.freeze({ minDb: -20, maxDb: -16 }),
  // menus e pausa: -10 dB
  interface: Object.freeze({ minDb: -11, maxDb: -9 }),
})

// Camadas que só valem com duck na música
export const MIX_LAYERS_REQUIRING_DUCK = Object.freeze(['momento'])
