import { FIRST_STATE_TIMEOUT_MS, HOST_SILENCE_TAKEOVER_MS, HOST_STALL_MS, INPUT_RESEND_MS, INPUT_STALE_MS, RATE_WINDOW_MS, STATE_SEND_INTERVAL_MS } from '../data/coop.js'
import { IDLE_INPUT } from './coopRun.js'
import { encodeRunParts } from './coopSnapshot.js'

// Lógica da partida online que não depende de tela nem de relógio: as teclas do convidado, o estado que o host manda,
// o ping e o contador do painel F3. Quem chama passa o instante (ms).

const sameInput = (left, right) => left.movement.x === right.movement.x
  && left.movement.y === right.movement.y
  && left.attackDirection === right.attackDirection

// ---------- convidado: as teclas ----------

// O convidado manda as teclas quando mudam e, de qualquer jeito, a cada INPUT_RESEND_MS (o host sabe que ele está vivo).
// Cada envio leva um número (seq): o host devolve o último que recebeu no estado (ack), e a diferença de tempo é o ping.
export function createInputSender() {
  let last = null // { input, sentAt }
  let seq = 0

  return {
    // Devolve a mensagem game:input a mandar, ou null se ainda não é hora
    next(input, now) {
      if (last && sameInput(last.input, input) && now - last.sentAt < INPUT_RESEND_MS) return null
      seq += 1
      last = { input, sentAt: now }
      return { t: 'game:input', seq, movement: { x: input.movement.x, y: input.movement.y }, attackDirection: input.attackDirection }
    },
    // Uma entrada com a ferramenta de teste do F3 (debug): reaproveita o último seq (não conta como tecla nova)
    withDebug(input, debug) {
      return { t: 'game:input', seq: seq, movement: { x: input.movement.x, y: input.movement.y }, attackDirection: input.attackDirection, debug }
    },
    lastSeq: () => seq,
  }
}

// ---------- host: as teclas do convidado ----------

// O host guarda a última entrada do convidado. Sem notícia por INPUT_STALE_MS (a rede engasgou, ou a aba dele parou),
// o convidado fica parado em vez de andar sozinho para sempre. ack = o último seq recebido.
export function createGuestInput() {
  let current = null // { input, at }
  let ack = 0

  return {
    receive(message, now) {
      // debug (ferramenta de teste do F3) não é tecla: quem usa é o host, à parte
      current = { input: { movement: message.movement, attackDirection: message.attackDirection }, at: now }
      if (message.seq > ack) ack = message.seq
    },
    current: (now) => (current && now - current.at <= INPUT_STALE_MS ? current.input : IDLE_INPUT),
    ack: () => ack,
    // Há quanto tempo chegou a última tecla (null = nunca): o painel F3 do host mostra
    age: (now) => (current ? Math.round(now - current.at) : null),
  }
}

// ---------- host: o estado ----------

// A mensagem game:state de agora. previousTexts = os textos fixed/floor do envio anterior: o que não mudou vai como null.
// keyframe = manda o andar e a parte fixa por inteiro mesmo sem mudança (de tempos em tempos, FLOOR_KEYFRAME_MS): se um
// quadro com o andar novo se perder, o convidado se recupera no próximo quadro-chave.
// Devolve { message, texts } (guarde texts para a próxima chamada).
export function buildStateMessage({ run, tick, elapsedMs, previousTexts, ack, events, keyframe = false }) {
  const parts = encodeRunParts(run, keyframe ? null : previousTexts)
  const message = { t: 'game:state', tick, elapsedMs: Math.round(elapsedMs), state: parts.state, floor: parts.floor, fixed: parts.fixed, ack }
  if (events?.length) message.events = events
  return { message, texts: parts.texts }
}

// Já é hora de mandar o estado? O host simula no ritmo do rAF (~16,7 ms) ou, com a aba escondida, do relógio do Worker
// (~32 ms). Exigir os 33 ms inteiros faria o relógio do Worker mandar só a cada dois passos (64 ms, 15 por segundo):
// por isso vale 80% do intervalo, e os dois ritmos ficam em ~30 por segundo.
export function isStateSendDue(now, lastSentAt, intervalMs = STATE_SEND_INTERVAL_MS) {
  return now - lastSentAt >= intervalMs * 0.8
}

// A mensagem game:init (a run inteira, no começo)
export function buildInitMessage({ run, elapsedMs }) {
  const parts = encodeRunParts(run)
  return { message: { t: 'game:init', fixed: parts.fixed, floor: parts.floor, state: parts.state, elapsedMs: Math.round(elapsedMs) }, texts: parts.texts }
}

// ---------- ping e taxa ----------

// Ping do convidado até o host e de volta, medido no jogo: o instante em que mandou o seq e o em que o host devolveu
// o ack dele. Média móvel, para o número do painel não pular.
export function createPingTracker() {
  const sentAt = new Map()
  let rtt = null

  return {
    sent(seq, now) {
      sentAt.set(seq, now)
      if (sentAt.size > 200) sentAt.delete(sentAt.keys().next().value)
    },
    acked(ack, now) {
      const at = sentAt.get(ack)
      if (at === undefined) return
      for (const seq of sentAt.keys()) if (seq <= ack) sentAt.delete(seq)
      const sample = now - at
      rtt = rtt === null ? sample : rtt * 0.8 + sample * 0.2
    },
    rtt: () => (rtt === null ? null : Math.round(rtt)),
  }
}

// Quantas vezes por segundo algo acontece (quadros recebidos, enviados...), numa janela deslizante
export function createRateCounter(windowMs = RATE_WINDOW_MS) {
  const times = []

  return {
    tick(now) {
      times.push(now)
    },
    perSecond(now) {
      while (times.length > 0 && now - times[0] > windowMs) times.shift()
      return Math.round((times.length * 1000) / windowMs)
    },
  }
}

// O passo da simulação do host demorou demais desde o anterior: a página dele travou ou foi congelada
export function isHostStall(sinceLastStepMs) {
  return sinceLastStepMs > HOST_STALL_MS
}

// ---------- convidado: o host sumiu? ----------

// O convidado percebe que o host sumiu sem aviso: nenhum quadro por HOST_SILENCE_TAKEOVER_MS (ou o primeiro quadro não
// chegou em FIRST_STATE_TIMEOUT_MS). O aviso do servidor (room:member_left) e a queda do socket são tratados à parte.
export function createHostSilenceWatch({ startedAt, silenceMs = HOST_SILENCE_TAKEOVER_MS, firstStateMs = FIRST_STATE_TIMEOUT_MS }) {
  let lastStateAt = null
  let ended = false

  return {
    noteState(now) {
      lastStateAt = now
    },
    // O host mandou game:end: a partida acabou. Depois dela ele não manda mais quadros, e isso não é ele ter sumido
    noteEnd() {
      ended = true
    },
    isSilent(now) {
      if (ended) return false
      if (lastStateAt === null) return now - startedAt > firstStateMs
      return now - lastStateAt > silenceMs
    },
    lastStateAt: () => lastStateAt,
  }
}
