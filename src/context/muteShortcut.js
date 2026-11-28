import { isTypingTarget } from '../utils/menuKeyboard.js'

// Atalho do mudo: a tecla M liga e desliga o som em qualquer tela. Pela letra (event.key), e não pela posição da
// tecla: "M" de mudo é o que a pessoa lê, em qualquer layout de teclado.
// Não vale: segurando a tecla (repeat), com Ctrl, Alt ou Meta, durante a composição de um texto, e com o foco num
// campo de texto (cadastro e entrada pedem e-mail e senha, que têm "m").
export const MUTE_SHORTCUT_KEY = 'm'

export function installMuteShortcut(target, toggleMute) {
  function handleKeyDown(event) {
    if (typeof event.key !== 'string' || event.key.toLowerCase() !== MUTE_SHORTCUT_KEY) return
    if (event.repeat || event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
    if (isTypingTarget(event.target)) return
    toggleMute()
  }

  target.addEventListener('keydown', handleKeyDown)
  return () => target.removeEventListener('keydown', handleKeyDown)
}
