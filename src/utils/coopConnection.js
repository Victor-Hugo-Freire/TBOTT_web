import { normalizeCoopCode } from './coopCode.js'

// Conexão com o WebSocket do co-op (TBOTT_api, src/realtime/coopSocket.js). Sem React nem `import.meta.env`, para testar
// com node:test: o endereço da API, a renovação da sessão e a criação do socket entram como parâmetros.

export const COOP_SOCKET_PATH = '/api/coop/socket'
const OPEN = 1 // WebSocket.OPEN

// ws://... ou wss://... a partir do endereço da API (http ou https), com a chave na consulta
export function getCoopSocketUrl(apiUrl, code) {
  const url = new URL(COOP_SOCKET_PATH, apiUrl)
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:'
  url.searchParams.set('code', normalizeCoopCode(code))
  return url.toString()
}

// Abre o socket da sala.
// - ensureSession: chamado ANTES de abrir. Deve ser GET /api/auth/me, que renova a sessão: o servidor só confere o
//   access token no upgrade e nunca renova (a resposta do upgrade não entrega cookies novos);
// - onMessage(message): cada mensagem JSON com o campo "t" (o resto é ignorado);
// - onClose({ code, reason }): o socket fechou (o servidor, a rede ou close()).
// Devolve { send, close, isOpen }. Se ensureSession falhar, o erro sobe e nenhum socket é criado.
export async function openCoopSocket({ apiUrl, code, ensureSession, createSocket = (url) => new WebSocket(url), onMessage, onOpen, onClose }) {
  await ensureSession()
  const socket = createSocket(getCoopSocketUrl(apiUrl, code))

  socket.addEventListener('open', () => onOpen?.())
  socket.addEventListener('message', (event) => {
    let message
    try {
      message = JSON.parse(event.data)
    } catch {
      return // lixo no socket não derruba o jogo
    }
    if (message && typeof message.t === 'string') onMessage?.(message)
  })
  socket.addEventListener('close', (event) => onClose?.({ code: event.code, reason: event.reason ?? '' }))
  socket.addEventListener('error', () => {}) // o 'close' vem logo depois e avisa

  return {
    isOpen: () => socket.readyState === OPEN,
    // false = não enviou (o socket não está aberto)
    send(message) {
      if (socket.readyState !== OPEN) return false
      socket.send(JSON.stringify(message))
      return true
    },
    close(code = 1000, reason = 'left') {
      socket.close(code, reason)
    },
  }
}
