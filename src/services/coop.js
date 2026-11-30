import { API_URL, apiRequest } from './api.js'
import { normalizeCoopCode } from '../utils/coopCode.js'
import { openCoopSocket } from '../utils/coopConnection.js'

// Co-op online: as duas rotas REST da TBOTT_api e a abertura do WebSocket. A lógica da conexão fica em
// utils/coopConnection.js (sem React nem import.meta.env, para os testes).
// As mensagens de erro da API já vêm em português e prontas para a tela (ex.: "Chave não encontrada.").

// Cria uma sala. Devolve { code, state, maxPlayers, slot, expiresAt }.
export async function createCoopRoom() {
  const response = await apiRequest('/api/coop/rooms', { method: 'POST', credentials: 'include' })
  return response.room
}

// Entra numa sala com a chave (pode vir com espaço, hífen ou minúsculas). Devolve a sala, como createCoopRoom.
export async function joinCoopRoom(code) {
  const response = await apiRequest('/api/coop/rooms/join', {
    method: 'POST',
    credentials: 'include',
    body: JSON.stringify({ code: normalizeCoopCode(code) }),
  })
  return response.room
}

// Abre o socket da sala. Antes, GET /api/auth/me renova a sessão: o servidor só confere o token no upgrade.
export function connectCoopSocket({ code, onMessage, onOpen, onClose }) {
  return openCoopSocket({
    apiUrl: API_URL,
    code,
    ensureSession: () => apiRequest('/api/auth/me', { method: 'GET', credentials: 'include' }),
    onMessage,
    onOpen,
    onClose,
  })
}
