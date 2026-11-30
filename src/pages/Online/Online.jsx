import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import BotaoVoltar from '../../components/BotaoVoltar/BotaoVoltar.jsx'
import Login from '../../components/Login/Login.jsx'
import { useCoop } from '../../context/useCoop.js'
import { ROUTES } from '../../routes/paths.js'
import { formatCoopCodeInput, isCompleteCoopCode } from '../../utils/coopCode.js'
import { getMenuNavigationAction, getNextIndex, isTypingTarget } from '../../utils/menuKeyboard.js'
import './Online.css'

// Porta de entrada do co-op online: criar uma sala (e receber a chave) ou entrar numa sala com a chave que o outro
// jogador passou. Só aparece em desenvolvimento por enquanto (veja AppRoutes.jsx e MenuPrincipal.jsx).
export default function Online() {
  const navigate = useNavigate()
  const location = useLocation()
  const { lobby, createRoom, joinRoom, leaveRoom } = useCoop()
  const backRef = useRef(null)
  const userRef = useRef(null)
  const createRef = useRef(null)
  const joinRef = useRef(null)
  const inputRef = useRef(null)
  const [mode, setMode] = useState('menu') // 'menu' ou 'chave' (o campo para colar a chave)
  const [codeText, setCodeText] = useState('')
  const [busy, setBusy] = useState(false)
  // O aviso vem de quem mandou o jogador para cá (a sala fechou, o outro saiu...)
  const [message, setMessage] = useState(location.state?.notice ?? '')

  // Voltar para cá (inclusive pelo botão voltar do navegador) com uma sala aberta é sair dela
  useEffect(() => {
    if (lobby.status !== 'idle') leaveRoom()
    // Só ao abrir a tela: criar ou entrar muda o estado da sala, e aí a tela já foi para a sala de espera
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    if (mode === 'chave') inputRef.current?.focus()
    else createRef.current?.focus()
  }, [mode])

  useEffect(() => {
    function handleKeyDown(event) {
      if (isTypingTarget(event.target)) return
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return

      const action = getMenuNavigationAction(event.key)
      if (!action) return
      event.preventDefault()

      if (action === 'user') return userRef.current?.focus()
      if (action === 'back') return backRef.current?.focus()

      const items = [createRef.current, joinRef.current].filter(Boolean)
      const current = items.findIndex((item) => item === document.activeElement)
      items[getNextIndex(current, action, items.length)]?.focus()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [mode])

  async function enter(request) {
    setBusy(true)
    setMessage('')
    try {
      await request()
      navigate(ROUTES.salaOnline)
    } catch (error) {
      // 401 (sessão vencida) é tratado pelo SessionContext; os outros erros já vêm em português da API
      if (error?.status !== 401) setMessage(error?.message || 'Não foi possível entrar no modo online.')
      setBusy(false)
    }
  }

  function handleJoin(event) {
    event.preventDefault()
    if (!isCompleteCoopCode(codeText) || busy) return
    void enter(() => joinRoom(codeText))
  }

  function handleBack() {
    if (mode === 'chave') {
      setMode('menu')
      setMessage('')
      return
    }
    navigate(ROUTES.menuPrincipal)
  }

  return (
    <main className="online" aria-label="Jogo online">
      <title>Jogo online | The Binding of Tung Tung</title>

      <div className="online__stage">
        <BotaoVoltar ref={backRef} label={mode === 'chave' ? 'Voltar' : 'Voltar para o menu'} onClick={handleBack} />

        <Login className="online__usuario" ref={userRef} />

        <section className="online__painel" aria-label="Jogo online">
          <h1 className="visually-hidden">Jogo online</h1>

          {mode === 'menu' ? (
            <>
              <button ref={createRef} type="button" className="online__item" disabled={busy} onClick={() => void enter(createRoom)}>
                Criar sala
              </button>
              <button ref={joinRef} type="button" className="online__item" disabled={busy} onClick={() => setMode('chave')}>
                Entrar com chave
              </button>
            </>
          ) : (
            <form className="online__form" onSubmit={handleJoin}>
              <label className="online__rotulo" htmlFor="online-chave">Cole a chave da sala</label>
              <input
                id="online-chave"
                ref={inputRef}
                className="online__campo"
                type="text"
                value={codeText}
                placeholder="K7Q M4P"
                autoComplete="off"
                autoCapitalize="characters"
                spellCheck={false}
                aria-describedby="online-chave-ajuda"
                onChange={(event) => setCodeText(formatCoopCodeInput(event.target.value))}
              />
              <p id="online-chave-ajuda" className="online__ajuda">A chave tem 6 letras e números.</p>
              <button type="submit" className="online__item" disabled={!isCompleteCoopCode(codeText) || busy}>
                Entrar
              </button>
            </form>
          )}

          {message ? <p className="online__erro" role="alert">{message}</p> : null}
        </section>
      </div>
    </main>
  )
}
