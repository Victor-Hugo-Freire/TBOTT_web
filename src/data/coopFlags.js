// Chaves do co-op online, decididas na hora do build (import.meta.env).
//
// COOP_TEST_TOOLS: o painel F3 (papel, ping, quadros por segundo), a rede ruim de mentira (tecla L), a seed fixa e o
// resumo da partida (window.__TBOTT_COOP__) usados nos testes em navegador. Só em desenvolvimento, ou num build de teste
// feito com VITE_COOP_TEST_HOOKS=1. O build oficial NÃO as tem.
export const COOP_TEST_TOOLS = import.meta.env.DEV || import.meta.env.VITE_COOP_TEST_HOOKS === '1'

// COOP_ONLINE_ENABLED: o item "Online" do menu e as rotas /online. Liberado em todos os builds depois de o teste do build de
// produção passar (docs/coop-online.md). A chave existe para o jogo poder esconder o modo de novo com uma linha.
export const COOP_ONLINE_ENABLED = true
