import { CLOCK_FALLBACK_AFTER_MS } from '../data/coop.js'

// Relógio da simulação do co-op. O requestAnimationFrame para com a aba escondida ou a janela minimizada, e os timers
// da página ficam limitados a 1 por segundo (ou menos) em segundo plano. Os timers de um Web Worker não sofrem esse
// limite: o Worker manda um tick a cada intervalo, e a página simula no tick quando o rAF não está simulando.
// O desenho continua no rAF (não há o que desenhar numa aba escondida).

// O corpo do Worker (src/workers/coopClockWorker.js chama com o `self` dele). scope = quem recebe e manda mensagens.
export function attachClockWorker(scope, timers = globalThis) {
  let timer = null
  scope.onmessage = (event) => {
    const { type, intervalMs } = event.data ?? {}
    if (type === 'start') {
      if (timer !== null) timers.clearInterval(timer)
      timer = timers.setInterval(() => scope.postMessage({ type: 'tick' }), intervalMs)
    }
    if (type === 'stop' && timer !== null) {
      timers.clearInterval(timer)
      timer = null
    }
  }
}

// O relógio, do lado da página. createWorker() cria o Worker (a página passa o new Worker do Vite); se o navegador não
// tiver Worker, cai para um setInterval comum (que o navegador limita em segundo plano). onTick() a cada tick.
// Devolve { kind: 'worker' | 'interval', stop }.
export function startSimulationClock({ intervalMs, onTick, createWorker, timers = globalThis }) {
  let worker = null
  try {
    worker = createWorker ? createWorker() : null
  } catch {
    worker = null
  }

  if (worker) {
    worker.onmessage = (event) => {
      if (event.data?.type === 'tick') onTick()
    }
    worker.postMessage({ type: 'start', intervalMs })
    return {
      kind: 'worker',
      stop() {
        worker.postMessage({ type: 'stop' })
        worker.terminate()
      },
    }
  }

  const timer = timers.setInterval(onTick, intervalMs)
  return { kind: 'interval', stop: () => timers.clearInterval(timer) }
}

// O tick do Worker só simula se o rAF parou: com a aba visível o rAF simula a cada ~16 ms e o tick não faz nada;
// escondida, a última simulação fica velha e o tick assume.
export function shouldTickSimulate(now, lastStepAt, fallbackAfterMs = CLOCK_FALLBACK_AFTER_MS) {
  return lastStepAt === null || now - lastStepAt >= fallbackAfterMs
}
