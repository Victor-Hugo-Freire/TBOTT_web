import { useCallback, useEffect, useMemo, useReducer, useRef } from 'react'
import { connectCoopSocket, createCoopRoom, joinCoopRoom } from '../services/coop.js'
import { INITIAL_LOBBY, lobbyReducer } from '../utils/coopLobby.js'
import { CoopContext } from './useCoop.js'
import { useSession } from './useSession.js'

// A sala do co-op online e o socket dela, que vivem da sala de espera até o fim da partida (por isso ficam num contexto,
// e não dentro de uma tela). Só as mensagens da SALA passam pelo estado do React (veja utils/coopLobby.js).
// As da PARTIDA (game:init, game:state, game:input e game:end, até 30 por segundo) vão direto para a função registrada
// em setGameMessageHandler, sem renderizar nada.
export function CoopProvider({ children }) {
  const { isAuthenticated } = useSession()
  const [lobby, dispatch] = useReducer(lobbyReducer, INITIAL_LOBBY)
  const connectionRef = useRef(null)
  const gameHandlerRef = useRef(null)
  const generationRef = useRef(0) // cada conexão tem um número: eventos de um socket antigo são ignorados

  const dropConnection = useCallback(() => {
    generationRef.current += 1
    connectionRef.current?.close()
    connectionRef.current = null
  }, [])

  const connect = useCallback(async (code) => {
    dropConnection()
    const generation = generationRef.current

    const connection = await connectCoopSocket({
      code,
      onMessage: (message) => {
        if (generation !== generationRef.current) return
        if (message.t.startsWith('game:') && message.t !== 'game:begin') gameHandlerRef.current?.(message)
        else dispatch({ type: 'message', message })
      },
      onClose: ({ code: closeCode }) => {
        if (generation === generationRef.current) dispatch({ type: 'socket_closed', code: closeCode })
      },
    })

    // Saiu da sala enquanto o socket abria
    if (generation !== generationRef.current) {
      connection.close()
      return
    }
    connectionRef.current = connection
  }, [dropConnection])

  const enterRoom = useCallback(async (request) => {
    const room = await request()
    dispatch({ type: 'joined', room })

    try {
      await connect(room.code)
    } catch (error) {
      // Sem sessão ou sem rede: a sala fica no servidor e expira sozinha (30 s sem o socket)
      dropConnection()
      dispatch({ type: 'reset' })
      throw error
    }
    return room
  }, [connect, dropConnection])

  const createRoom = useCallback(() => enterRoom(createCoopRoom), [enterRoom])
  const joinRoom = useCallback((code) => enterRoom(() => joinCoopRoom(code)), [enterRoom])

  // Sai da sala (ou da partida): avisa o servidor, fecha o socket e esquece a sala. Quem sai de uma partida não volta.
  const leaveRoom = useCallback(() => {
    connectionRef.current?.send({ t: 'room:leave' })
    dropConnection()
    dispatch({ type: 'reset' })
  }, [dropConnection])

  // Sai da sala no servidor, mas a partida continua neste navegador: o convidado que assumiu porque o host parou de
  // responder avisa o servidor (room:leave), e os dois lados param de achar que estão juntos
  const continueAlone = useCallback(() => {
    connectionRef.current?.send({ t: 'room:leave' })
    dropConnection()
    dispatch({ type: 'continue_alone' })
  }, [dropConnection])

  // Devolve false se o socket não estava aberto
  const send = useCallback((message) => connectionRef.current?.send(message) ?? false, [])

  const pickCharacter = useCallback((characterId) => {
    dispatch({ type: 'clear_error' })
    return send({ t: 'lobby:pick', characterId })
  }, [send])

  const startGame = useCallback(() => {
    dispatch({ type: 'clear_error' })
    return send({ t: 'lobby:start' })
  }, [send])

  // A tela da partida registra aqui quem recebe as mensagens game:*; devolve a função que desfaz o registro
  const setGameMessageHandler = useCallback((handler) => {
    gameHandlerRef.current = handler
    return () => {
      if (gameHandlerRef.current === handler) gameHandlerRef.current = null
    }
  }, [])

  // Saiu da conta: sai da sala. Fechou a página: o navegador fecha o socket e o servidor conta como saída.
  useEffect(() => {
    if (!isAuthenticated) {
      dropConnection()
      dispatch({ type: 'reset' })
    }
  }, [isAuthenticated, dropConnection])

  useEffect(() => dropConnection, [dropConnection])

  // A página vai embora: outro endereço, fechar a aba, recarregar, ou o botão Voltar do navegador. Nos dois primeiros
  // casos o navegador pode guardar a página no cache de voltar/avançar (bfcache) COM a conexão viva, e o servidor não
  // perceberia a saída: o outro jogador ficaria esperando um fantasma. Por isso sai da sala aqui, na hora. Se a página
  // voltar do cache, ela encontra a sala vazia e a tela da partida manda para /online ("Você saiu da partida.").
  useEffect(() => {
    const handlePageHide = () => {
      if (connectionRef.current) leaveRoom()
    }
    window.addEventListener('pagehide', handlePageHide)
    return () => window.removeEventListener('pagehide', handlePageHide)
  }, [leaveRoom])

  const value = useMemo(
    () => ({ lobby, createRoom, joinRoom, leaveRoom, continueAlone, pickCharacter, startGame, send, setGameMessageHandler }),
    [lobby, createRoom, joinRoom, leaveRoom, continueAlone, pickCharacter, startGame, send, setGameMessageHandler],
  )

  return <CoopContext.Provider value={value}>{children}</CoopContext.Provider>
}
