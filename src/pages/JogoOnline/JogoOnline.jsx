import { useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import BotaoVoltar from '../../components/BotaoVoltar/BotaoVoltar.jsx'
import { useCoop } from '../../context/useCoop.js'
import { ROUTES } from '../../routes/paths.js'
import './JogoOnline.css'

// A partida online. Por enquanto só mostra quem está jogando (a simulação e o desenho entram na etapa 4).
// Sem partida (recarregou a página, ou entrou pelo endereço), volta para o começo: quem sai de uma partida não volta.
export default function JogoOnline() {
  const navigate = useNavigate()
  const { lobby, leaveRoom } = useCoop()

  useEffect(() => {
    if (lobby.status !== 'playing') navigate(ROUTES.online, { replace: true, state: { notice: 'Você saiu da partida.' } })
  }, [lobby.status, navigate])

  function handleLeave() {
    leaveRoom()
    navigate(ROUTES.online, { replace: true })
  }

  return (
    <main className="jogo-online" aria-label="Partida online">
      <title>Partida online | The Binding of Tung Tung</title>
      <BotaoVoltar label="Sair da partida" onClick={handleLeave} />
      <section className="jogo-online__aviso">
        <h1>Partida online</h1>
        <ul>
          {lobby.players.map((player) => (
            <li key={player.slot}>{player.username}: {player.characterId}</li>
          ))}
        </ul>
        <p>A partida ainda está sendo montada (etapa 4).</p>
      </section>
    </main>
  )
}
