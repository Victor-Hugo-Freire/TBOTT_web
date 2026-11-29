// Endereços das telas. Use estas constantes em vez de escrever o caminho à mão,
// assim um erro de digitação vira erro de código, não um link quebrado.
export const ROUTES = {
  inicial: '/',
  entrar: '/entrar',
  menuPrincipal: '/menu',
  selecaoPersonagem: '/selecao-personagem',
  novaPartida: '/jogo',
  ranking: '/ranking',
  opcoes: '/opcoes',
  online: '/online', // co-op online (só em desenvolvimento por enquanto: veja AppRoutes.jsx)
  salaOnline: '/online/sala',
  jogoOnline: '/online/jogo',
  zzfxExperimental: '/__experimentos/zzfx',
}

// Telas em que a run acontece: o solo (/jogo) e a partida online (/online/jogo). A música do jogo toca nas duas
// (useMusicaDoJogo, mesaDoJogo, trackSelection e vilaEsperaMusic usam este mapeamento, e não o endereço escrito à mão).
export const GAME_ROUTES = Object.freeze([ROUTES.novaPartida, ROUTES.jogoOnline])

export function isGameRoute(pathname) {
  return GAME_ROUTES.includes(pathname)
}
