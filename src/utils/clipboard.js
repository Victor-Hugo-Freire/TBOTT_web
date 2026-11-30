// Copia um texto para a área de transferência. Devolve 'copied' ou 'manual'.
//
// A API moderna (navigator.clipboard) só existe em página segura: HTTPS ou localhost. No modo apresentação em dois
// notebooks o jogo abre em http://<IP da rede>:5173, e lá ela NÃO existe. Para esse caso fica o comando antigo de
// copiar (document.execCommand('copy') num campo escondido), que os navegadores ainda aceitam fora de página segura
// quando a cópia vem de um clique do jogador. Se nem ele funcionar, devolve 'manual': a tela seleciona o texto e pede
// Ctrl+C.
// env = { nav, doc, win } (navigator, document e window; trocados nos testes)
export async function copyToClipboard(text, env = {}) {
  const nav = 'nav' in env ? env.nav : globalThis.navigator
  const doc = 'doc' in env ? env.doc : globalThis.document
  const win = 'win' in env ? env.win : globalThis.window

  if (win?.isSecureContext !== false && nav?.clipboard?.writeText) {
    try {
      await nav.clipboard.writeText(text)
      return 'copied'
    } catch {
      // permissão negada ou documento sem foco: tenta o comando antigo
    }
  }
  return copyWithCommand(text, doc) ? 'copied' : 'manual'
}

// O comando antigo: põe o texto num campo escondido, seleciona e copia. O foco volta para onde estava (o botão).
function copyWithCommand(text, doc) {
  if (typeof doc?.execCommand !== 'function' || !doc.body) return false

  const field = doc.createElement('textarea')
  field.value = text
  field.setAttribute('readonly', '')
  field.setAttribute('aria-hidden', 'true')
  field.style.position = 'fixed'
  field.style.top = '0'
  field.style.left = '0'
  field.style.opacity = '0'
  field.style.pointerEvents = 'none'
  const previousFocus = doc.activeElement

  doc.body.appendChild(field)
  try {
    field.focus()
    field.select()
    field.setSelectionRange?.(0, text.length)
    return doc.execCommand('copy') === true
  } catch {
    return false
  } finally {
    field.remove()
    previousFocus?.focus?.()
  }
}
