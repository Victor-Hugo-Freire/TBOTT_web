// Números do co-op online. Todos com a unidade no nome. O que o servidor impõe (limites, validade) fica na TBOTT_api.

export const STATE_SEND_INTERVAL_MS = 33 // o host manda o estado da run ~30 vezes por segundo
export const FLOOR_KEYFRAME_MS = 1000 // a cada 1 s o host reenvia o andar e a parte fixa por inteiro: quadro perdido se recupera
export const INPUT_RESEND_MS = 100 // o convidado reenvia as teclas a cada 100 ms mesmo sem mudar (o host nunca fica sem notícia)
export const INPUT_STALE_MS = 500 // o host trata a entrada do convidado como "parado" depois de 500 ms sem notícia
export const RENDER_DELAY_MS = 100 // o convidado desenha o mundo 100 ms no passado, para interpolar entre dois quadros
export const MAX_SNAPSHOTS = 40 // quadros guardados para interpolar
export const TELEPORT_DISTANCE = 260 // u: quem andou mais que isso entre dois quadros trocou de sala (não desliza)
export const MAX_STEP_MS = 100 // o maior passo da simulação, o mesmo do solo
export const RATE_WINDOW_MS = 1000 // janela do contador de quadros por segundo do painel F3

// Rede ruim de mentira (só em desenvolvimento, tecla L): +150 ms de ida e volta (75 ms para cada lado) e 5% de perda.
// Só game:state e game:input são afetados: as mensagens da sala nunca se perdem.
export const NETWORK_SIM_RTT_MS = 150
export const NETWORK_SIM_LOSS_RATE = 0.05
