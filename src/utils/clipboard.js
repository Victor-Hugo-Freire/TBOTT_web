// Copia um texto para a área de transferência. O navegador só libera isso em páginas seguras (HTTPS ou localhost):
// num endereço http://<IP da rede> (o modo apresentação em dois notebooks) ele não existe. Nesse caso devolve
// 'manual', e a tela seleciona o texto e pede para o jogador copiar com Ctrl+C.
// Devolve 'copied' ou 'manual'.
export async function copyToClipboard(text, nav = globalThis.navigator) {
  if (!nav?.clipboard?.writeText) return 'manual'

  try {
    await nav.clipboard.writeText(text)
    return 'copied'
  } catch {
    return 'manual'
  }
}
