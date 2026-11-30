import { NETWORK_SIM_LOSS_RATE, NETWORK_SIM_RTT_MS } from '../data/coop.js'

// Rede ruim de mentira, só em desenvolvimento, para testar o co-op como se fosse Wi-Fi ruim.
// Cada mensagem de PARTIDA que passa por aqui pode se perder (lossRate) ou chegar atrasada (metade do rttMs para cada
// lado: só um dos jogadores precisa ligar para a ida e volta ficar rttMs mais lenta).
// As mensagens da sala (escolher, começar, sair) nunca são afetadas: perdê-las não testa nada do jogo.
// O relógio e o sorteio entram como parâmetros, para testar.

const AFFECTED_TYPES = new Set(['game:state', 'game:input'])

export function createNetworkSimulator({
  random = Math.random,
  schedule = (callback, ms) => setTimeout(callback, ms),
  rttMs = NETWORK_SIM_RTT_MS,
  lossRate = NETWORK_SIM_LOSS_RATE,
} = {}) {
  const stats = { delivered: 0, delayed: 0, dropped: 0 }
  let enabled = false

  return {
    isEnabled: () => enabled,
    setEnabled(value) {
      enabled = Boolean(value)
    },
    toggle() {
      enabled = !enabled
      return enabled
    },
    getStats: () => ({ ...stats }),
    config: { rttMs, lossRate },
    // Entrega a mensagem (agora, depois de um atraso, ou nunca). deliver(message) é quem de fato usa a mensagem.
    transmit(message, deliver) {
      if (!enabled || !AFFECTED_TYPES.has(message.t)) {
        stats.delivered += 1
        deliver(message)
        return
      }
      if (random() < lossRate) {
        stats.dropped += 1
        return
      }
      stats.delayed += 1
      schedule(() => deliver(message), rttMs / 2)
    },
  }
}
