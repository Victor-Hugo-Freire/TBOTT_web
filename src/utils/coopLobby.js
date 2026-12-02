// Estado da sala do co-op online no front-end, como um redutor puro (testado sem React).
// Mensagens do servidor: veja o README da TBOTT_api, seção "Co-op online". Só as mensagens da sala passam por aqui;
// as da partida (game:state e game:input, 30 por segundo) vão direto para a tela do jogo e não mexem neste estado.

export const CLOSE_REASON_TEXT = {
  host_left: 'Quem criou a sala saiu.',
  expired: 'A sala expirou por falta de atividade.',
  finished: 'A partida terminou.',
  alone: 'O outro jogador saiu.',
  abandoned: 'A partida foi encerrada.',
  connection: 'A conexão com a sala caiu.',
}

export const INITIAL_LOBBY = {
  // idle: fora de qualquer sala | connecting: criou ou entrou e está abrindo o socket | lobby: na sala de espera
  // playing: a partida começou (continua assim mesmo se o outro sair: a run segue sozinha) | closed: a sala acabou
  status: 'idle',
  code: null,
  slot: null,
  isHost: false,
  hostSlot: 0,
  roomState: null, // waiting | choosing | playing | closed (como o servidor diz)
  members: [], // [{ slot, username, characterId, isHost, connected }]
  players: [], // quem começou a partida: [{ slot, username, characterId }]
  partnerLeft: null, // { slot, newHostSlot }: o outro saiu no meio da partida
  closedReason: null, // chave de CLOSE_REASON_TEXT
  connectionLost: false, // a conexão caiu no meio da partida
  error: null, // { code, message } do último erro que o servidor mandou
}

// action: { type: 'joined', room } (resposta do REST) | { type: 'message', message } | { type: 'socket_closed', code }
//       | { type: 'clear_error' } | { type: 'reset' }
export function lobbyReducer(state, action) {
  switch (action.type) {
    case 'reset':
      return INITIAL_LOBBY

    case 'joined':
      return { ...INITIAL_LOBBY, status: 'connecting', code: action.room.code, slot: action.room.slot, isHost: action.room.slot === 0, roomState: action.room.state }

    case 'clear_error':
      return { ...state, error: null }

    // O jogador saiu da sala por conta própria e continua a run sozinho (o convidado que assumiu porque o host parou de
    // responder): a partida continua para ele, sem conexão
    case 'continue_alone':
      return state.status === 'playing' ? { ...state, connectionLost: true, isHost: true } : state

    case 'socket_closed':
      if (state.status === 'idle' || state.status === 'closed') return state
      // No meio da partida o jogo continua: quem fica assume a run (o jogo decide, veja a tela da partida).
      // Exceto no fim normal: o servidor fecha a sala (finished) e o socket logo depois, e isso não é queda de conexão
      if (state.status === 'playing') return state.closedReason === 'finished' ? state : { ...state, connectionLost: true }
      return { ...state, status: 'closed', closedReason: state.closedReason ?? 'connection' }

    case 'message':
      return reduceMessage(state, action.message)

    default:
      return state
  }
}

function reduceMessage(state, message) {
  switch (message.t) {
    case 'room:update': {
      const { room } = message
      return {
        ...state,
        status: state.status === 'playing' ? 'playing' : 'lobby',
        code: room.code,
        slot: room.you.slot,
        isHost: room.you.isHost,
        hostSlot: room.hostSlot,
        roomState: room.state,
        members: room.members,
      }
    }

    case 'game:begin':
      return { ...state, status: 'playing', roomState: 'playing', hostSlot: message.hostSlot, isHost: message.hostSlot === state.slot, players: message.players }

    case 'room:member_left':
      return { ...state, partnerLeft: { slot: message.slot, newHostSlot: message.newHostSlot }, hostSlot: message.newHostSlot, isHost: message.newHostSlot === state.slot }

    case 'room:closed':
      // Em jogo, o outro ter saído não tira ninguém da partida; antes dela, a sala acabou
      if (state.status === 'playing') return { ...state, closedReason: message.reason }
      return { ...state, status: 'closed', closedReason: message.reason }

    case 'error':
      return { ...state, error: { code: message.code, message: message.error } }

    default:
      return state
  }
}
