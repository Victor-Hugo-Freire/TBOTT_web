import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import BotaoVoltar from '../../components/BotaoVoltar/BotaoVoltar.jsx'
import Login from '../../components/Login/Login.jsx'
import { useCoop } from '../../context/useCoop.js'
import { ROUTES } from '../../routes/paths.js'
import { fetchCharacters } from '../../services/characters.js'
import { copyToClipboard } from '../../utils/clipboard.js'
import { formatCoopCode, normalizeCoopCode } from '../../utils/coopCode.js'
import { CLOSE_REASON_TEXT } from '../../utils/coopLobby.js'
import './SalaDeEspera.css'

const COPY_STATUS_TEXT = {
  copied: 'Chave copiada.',
  manual: 'Selecione a chave e copie com Ctrl+C.',
}

// Sala de espera do co-op online: a chave para passar ao outro jogador, os dois jogadores e a escolha do personagem.
// O host começa a partida quando os dois já escolheram. Só aparece em desenvolvimento por enquanto.
export default function SalaDeEspera() {
  const navigate = useNavigate()
  const { lobby, pickCharacter, startGame, leaveRoom } = useCoop()
  const backRef = useRef(null)
  const userRef = useRef(null)
  const codeRef = useRef(null)
  const pickerRef = useRef(null)
  const [characters, setCharacters] = useState([])
  const [loadError, setLoadError] = useState('')
  const [copyStatus, setCopyStatus] = useState('')

  // Leva para onde o estado da sala manda: sem sala, de volta; sala fechada, de volta com o motivo; partida, para o jogo
  useEffect(() => {
    if (lobby.status === 'idle') {
      navigate(ROUTES.online, { replace: true })
    } else if (lobby.status === 'closed') {
      const notice = CLOSE_REASON_TEXT[lobby.closedReason] ?? CLOSE_REASON_TEXT.connection
      leaveRoom()
      navigate(ROUTES.online, { replace: true, state: { notice } })
    } else if (lobby.status === 'playing') {
      navigate(ROUTES.jogoOnline, { replace: true })
    }
  }, [lobby.status, lobby.closedReason, navigate, leaveRoom])

  useEffect(() => {
    let active = true
    fetchCharacters()
      .then((list) => {
        if (active) setCharacters(list)
      })
      .catch((error) => {
        if (active && error?.status !== 401) setLoadError(error?.message || 'Não foi possível carregar os personagens.')
      })
    return () => {
      active = false
    }
  }, [])

  const selectable = characters.filter((character) => !character.locked)
  const byId = new Map(characters.map((character) => [character.id, character]))
  const me = lobby.members.find((member) => member.slot === lobby.slot) ?? null
  const bothPicked = lobby.members.length === 2 && lobby.members.every((member) => member.characterId)
  const canStart = lobby.isHost && bothPicked && lobby.status === 'lobby'

  function handleBack() {
    leaveRoom()
    navigate(ROUTES.online)
  }

  async function handleCopy() {
    const result = await copyToClipboard(normalizeCoopCode(lobby.code))
    setCopyStatus(result)
    // Sem área de transferência (http://<IP da rede>): deixa a chave selecionada para o jogador copiar
    if (result === 'manual' && codeRef.current) {
      const range = document.createRange()
      range.selectNodeContents(codeRef.current)
      const selection = window.getSelection()
      selection.removeAllRanges()
      selection.addRange(range)
    }
  }

  // Setas e A/D/W/S passam de um personagem para outro (como nas outras telas)
  function handlePickerKeyDown(event) {
    const keys = { arrowleft: -1, arrowup: -1, a: -1, w: -1, arrowright: 1, arrowdown: 1, d: 1, s: 1 }
    const step = keys[event.key.toLowerCase()]
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return

    const buttons = [...pickerRef.current.querySelectorAll('button:not(:disabled)')]
    const current = buttons.indexOf(document.activeElement)
    if (current === -1) return
    event.preventDefault()
    event.stopPropagation()
    buttons[(current + step + buttons.length) % buttons.length]?.focus()
  }

  const hint = lobby.members.length < 2
    ? 'Esperando o outro jogador entrar com a chave...'
    : !bothPicked
      ? 'Cada jogador escolhe o seu personagem.'
      : lobby.isHost ? 'Tudo pronto. Quando quiser, comece.' : 'Esperando o host começar...'

  return (
    <main className="sala-espera" aria-label="Sala de espera">
      <title>Sala de espera | The Binding of Tung Tung</title>

      <div className="sala-espera__stage">
        <BotaoVoltar ref={backRef} label="Sair da sala" onClick={handleBack} />
        <Login className="sala-espera__usuario" ref={userRef} />

        <section className="sala-espera__painel">
          <h1 className="visually-hidden">Sala de espera</h1>

          <div className="sala-espera__chave-bloco">
            <span className="sala-espera__rotulo">Chave da sala</span>
            <div className="sala-espera__chave-linha">
              <p ref={codeRef} className="sala-espera__chave" aria-label={`Chave da sala: ${normalizeCoopCode(lobby.code).split('').join(' ')}`}>
                {formatCoopCode(lobby.code)}
              </p>
              <button type="button" className="sala-espera__botao" onClick={() => void handleCopy()}>Copiar chave</button>
            </div>
            <p className="sala-espera__aviso" role="status">{COPY_STATUS_TEXT[copyStatus] ?? 'Passe a chave ao outro jogador por fora do jogo.'}</p>
          </div>

          <ul className="sala-espera__jogadores" aria-label="Jogadores da sala">
            {[0, 1].map((slot) => {
              const member = lobby.members.find((item) => item.slot === slot)
              const character = member?.characterId ? byId.get(member.characterId) : null

              return (
                <li key={slot} className={`sala-espera__jogador ${member ? '' : 'sala-espera__jogador--vazio'}`}>
                  {member ? (
                    <>
                      <span className="sala-espera__nome">
                        {member.username}
                        {member.slot === lobby.slot ? ' (você)' : ''}
                        {member.isHost ? ' · host' : ''}
                      </span>
                      <span className="sala-espera__escolha">
                        {character?.spritePath ? <img className="sala-espera__foto" src={character.spritePath} alt="" /> : null}
                        {member.characterId ? (character?.name ?? member.characterId) : 'Escolhendo...'}
                      </span>
                    </>
                  ) : (
                    <span className="sala-espera__nome">Esperando o outro jogador...</span>
                  )}
                </li>
              )
            })}
          </ul>

          <div className="sala-espera__escolher">
            <span className="sala-espera__rotulo" id="sala-espera-personagens">Seu personagem</span>
            {loadError ? <p className="sala-espera__erro" role="alert">{loadError}</p> : null}
            <div ref={pickerRef} className="sala-espera__personagens" role="group" aria-labelledby="sala-espera-personagens" onKeyDown={handlePickerKeyDown}>
              {selectable.map((character) => (
                <button
                  key={character.id}
                  type="button"
                  className={`sala-espera__personagem ${me?.characterId === character.id ? 'sala-espera__personagem--escolhido' : ''}`}
                  aria-pressed={me?.characterId === character.id}
                  disabled={lobby.status !== 'lobby'}
                  onClick={() => pickCharacter(character.id)}
                >
                  {character.spritePath ? <img className="sala-espera__foto" src={character.spritePath} alt="" /> : null}
                  <span>{character.name}</span>
                </button>
              ))}
            </div>
          </div>

          <div className="sala-espera__rodape">
            <p className="sala-espera__aviso">{hint}</p>
            {lobby.isHost ? (
              <button type="button" className="sala-espera__comecar" disabled={!canStart} onClick={startGame}>Começar</button>
            ) : null}
          </div>

          {lobby.error ? <p className="sala-espera__erro" role="alert">{lobby.error.message}</p> : null}
        </section>
      </div>
    </main>
  )
}
