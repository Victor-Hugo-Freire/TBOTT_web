import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAudio } from '../../context/useAudio.js'
import BotaoVoltar from '../../components/BotaoVoltar/BotaoVoltar.jsx'
import Login from '../../components/Login/Login.jsx'
import { ROUTES } from '../../routes/paths.js'
import { getMenuNavigationAction, getNextIndex, isTypingTarget } from '../../utils/menuKeyboard.js'
import { OPTIONS_STORAGE_KEY, readOptions } from '../../utils/options.js'
import { useVolumeControlPreview } from './useVolumeControlPreview.js'
import './Opcoes.css'

const OPTION_ITEMS = ['music', 'effects', 'controls', 'fullscreen']

// name: chave em options (e no localStorage); item: nome usado no foco pelo teclado
const VOLUME_ITEMS = [
  { item: 'music', name: 'musicVolume', id: 'volume-musica', label: 'Music volume' },
  { item: 'effects', name: 'effectsVolume', id: 'volume-efeitos', label: 'Sound effects' },
]

// Na tela cheia, o Esc sairia dela antes de chegar à página: o jogo e os menus usam o Esc para voltar e para pausar.
// O Chrome e o Edge deixam travar a tecla (Keyboard Lock API): o Esc passa a chegar à página e, para sair da tela cheia,
// o jogador segura o Esc por um instante. O Firefox e o Safari não têm a trava: lá o Esc continua saindo da tela cheia.
async function lockEscapeKey() {
  try {
    await navigator.keyboard?.lock?.(['Escape'])
  } catch {
    // sem a trava, o Esc sai da tela cheia como sempre
  }
}

// Está em tela cheia? Vale a do botão (document.fullscreenElement) e a do F11 do navegador, que a API não enxerga:
// o F11 aparece em display-mode: fullscreen e, onde isso falha, pela janela ocupar a tela inteira.
function isInFullscreen() {
  return Boolean(document.fullscreenElement)
    || window.matchMedia('(display-mode: fullscreen)').matches
    || (window.innerWidth === window.screen.width && window.innerHeight === window.screen.height)
}

// embedded: aberta dentro do menu de pausa (sem a seta de voltar e sem o usuário); onClose volta para a pausa
// onMusicVolumeFocus(focused): avisa quando o controle do volume da música ganha ou perde o foco (a pausa deixa a música
// sem abafar enquanto ele está com o foco)
// Mexer num volume toca um som de referência na altura do jogo (useVolumeControlPreview): o golpe do Tung no de efeitos
// e, fora da pausa, um trecho da música do andar 1 no de música. Na pausa, o de música usa a música real do andar.
export default function Opcoes({ embedded = false, onClose, onMusicVolumeFocus }) {
  const navigate = useNavigate()
  const { setMusicVolume, setEffectsVolume } = useAudio()
  const backRef = useRef(null)
  const itemToFocusRef = useRef(OPTION_ITEMS[0])
  const userRef = useRef(null)
  const [itemRefs] = useState(() => new Map())
  const [initialState] = useState(readOptions)
  const [options, setOptions] = useState(initialState.options)
  const [screen, setScreen] = useState('options')
  const [isFullscreen, setIsFullscreen] = useState(isInFullscreen)
  const [statusMessage, setStatusMessage] = useState(initialState.error)
  const [storageError, setStorageError] = useState('')
  const volumePreview = useVolumeControlPreview({ musicEnabled: !embedded, active: screen === 'options' })

  function updateOption(name, value) {
    const updatedOptions = { ...options, [name]: value }
    setOptions(updatedOptions)
    setStatusMessage('')
    if (name === 'musicVolume') setMusicVolume(value)
    if (name === 'effectsVolume') setEffectsVolume(value)
    try {
      window.localStorage.setItem(OPTIONS_STORAGE_KEY, JSON.stringify(updatedOptions))
      setStorageError('')
    } catch {
      setStorageError('Não foi possível salvar as preferências neste navegador.')
    }
  }

  useEffect(() => {
    function syncFullscreen() {
      setIsFullscreen(isInFullscreen())
    }

    // O F11 não dispara fullscreenchange, mas redimensiona a janela
    document.addEventListener('fullscreenchange', syncFullscreen)
    window.addEventListener('resize', syncFullscreen)
    return () => {
      document.removeEventListener('fullscreenchange', syncFullscreen)
      window.removeEventListener('resize', syncFullscreen)
    }
  }, [])

  useEffect(() => {
    // Ao voltar de Controls, o foco volta para o botão Controls
    itemRefs.get(screen === 'options' ? itemToFocusRef.current : 'back')?.focus()

    function handleKeyDown(event) {
      const isRangeInput = event.target instanceof HTMLInputElement && event.target.type === 'range'
      if (isTypingTarget(event.target) && !isRangeInput) return
      if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return

      if (isRangeInput && (event.key === 'ArrowLeft' || event.key === 'ArrowRight')) return

      const action = getMenuNavigationAction(event.key)
      if (!action) return

      event.preventDefault()

      if (action === 'user') {
        userRef.current?.focus()
        return
      }

      if (action === 'back') {
        backRef.current?.focus()
        return
      }

      const navigableItems = screen === 'options' ? OPTION_ITEMS : ['back']
      const currentIndex = navigableItems.findIndex(
        (item) => itemRefs.get(item) === document.activeElement,
      )

      const nextIndex = getNextIndex(currentIndex, action, navigableItems.length)
      itemRefs.get(navigableItems[nextIndex])?.focus()
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [screen, itemRefs])

  async function toggleFullscreen() {
    setStatusMessage('')

    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen()
      } else if (isFullscreen) {
        // Tela cheia do F11: a página não consegue sair dela
        setStatusMessage('Esta tela cheia foi ativada pelo F11. Aperte F11 para sair.')
      } else if (document.documentElement.requestFullscreen) {
        await document.documentElement.requestFullscreen()
        await lockEscapeKey()
      } else {
        setStatusMessage('A tela cheia não é compatível com este navegador.')
      }
    } catch {
      setStatusMessage('Não foi possível alterar o modo de tela cheia.')
    }
  }

  // Guarda cada elemento navegável pelo teclado no Map, pelo nome
  function registerItem(name) {
    return (element) => {
      if (element) itemRefs.set(name, element)
      else itemRefs.delete(name)
    }
  }

  function handleBack() {
    if (screen === 'controls') {
      itemToFocusRef.current = 'controls'
      setScreen('options')
      return
    }

    if (embedded) {
      onClose?.()
      return
    }

    navigate(ROUTES.menuPrincipal)
  }

  return (
    <main className={`opcoes${embedded ? ' opcoes--embedded' : ''}`} aria-label="Options">
      {!embedded && <title>Options | The Binding of Tung Tung</title>}

      <BotaoVoltar
        ref={backRef}
        label={screen === 'controls' ? 'Voltar para opções' : 'Voltar para o menu'}
        onClick={handleBack}
      />

      {!embedded && <Login className="opcoes__usuario" ref={userRef} />}

      <section className="opcoes__painel" aria-labelledby="opcoes-titulo">
        <h1 id="opcoes-titulo">{screen === 'controls' ? 'Controls' : 'Options'}</h1>

        {screen === 'options' ? (
          <>
            <p className="opcoes__ajuda">
              Use ↑/↓ or W/S to navigate, Enter to select, and ←/→ to adjust volume.
            </p>
            <div className="opcoes__lista">
              {VOLUME_ITEMS.map(({ item, name, id, label }) => (
                <label className="opcoes__volume" htmlFor={id} key={id}>
                  <span className="opcoes__rotulo">{label}</span>
                  <span className="opcoes__controle-volume">
                    <input
                      id={id}
                      ref={registerItem(item)}
                      type="range"
                      min="0"
                      max="100"
                      step="1"
                      value={options[name]}
                      onFocus={() => item === 'music' && onMusicVolumeFocus?.(true)}
                      onBlur={() => {
                        if (item === 'music') onMusicVolumeFocus?.(false)
                        volumePreview.handleRelease(item)
                      }}
                      onPointerDown={() => volumePreview.handlePointerDown(item)}
                      onKeyDown={(event) => volumePreview.handleKeyDown(item, event)}
                      onKeyUp={() => volumePreview.handleRelease(item)}
                      onChange={(event) => {
                        const value = Number(event.target.value)
                        updateOption(name, value)
                        volumePreview.handleChange(item, value)
                      }}
                    />
                    <output htmlFor={id}>{options[name]}%</output>
                  </span>
                </label>
              ))}

              <button
                className="opcoes__item"
                ref={registerItem('controls')}
                type="button"
                onClick={() => setScreen('controls')}
              >
                Controls
              </button>

              <button
                className="opcoes__item"
                ref={registerItem('fullscreen')}
                type="button"
                aria-pressed={isFullscreen}
                onClick={toggleFullscreen}
              >
                Fullscreen <span>{isFullscreen ? 'On' : 'Off'}</span>
              </button>
            </div>
          </>
        ) : (
          <div className="opcoes__controles">
            <p>Use these controls while playing:</p>
            <dl>
              <div>
                <dt>Move</dt>
                <dd><kbd>W</kbd> <kbd>A</kbd> <kbd>S</kbd> <kbd>D</kbd></dd>
              </div>
              <div>
                <dt>Attack</dt>
                <dd><kbd>↑</kbd> <kbd>←</kbd> <kbd>↓</kbd> <kbd>→</kbd></dd>
              </div>
              <div>
                <dt>Restart run (hold)</dt>
                <dd><kbd>R</kbd></dd>
              </div>
              <div>
                <dt>Return to menu</dt>
                <dd><kbd>Esc</kbd></dd>
              </div>
            </dl>
            <button
              className="opcoes__item opcoes__item--voltar"
              ref={registerItem('back')}
              type="button"
              onClick={handleBack}
            >
              Back to options
            </button>
          </div>
        )}

        {statusMessage && <p className="opcoes__aviso" role="alert">{statusMessage}</p>}
        {storageError && <p className="opcoes__aviso" role="alert">{storageError}</p>}
      </section>
    </main>
  )
}
