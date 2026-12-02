# Efeitos: Pão Bento

Tudo aqui é proposta para o Victor avaliar. Vida, dano, sorte, moeda, lentidão, empurrão e item coletável **ainda não existem** no jogo; o que depende deles está marcado.

- **Gatilho:** Ao pegar o item, e ao entrar na Sala do Chefe (uma vez por andar).
- **Efeito principal:** Bênção: +1 coração de vida máxima e a vida enche por completo ao pegar. Em cada andar, o primeiro quadro na Sala do Chefe cura mais 1 coração.
- **Efeito secundário ou custo:** +1 coração de vida máxima (até o teto de 5). Sem custo.
- **Duração:** Uma vez ao pegar; a cura do chefe, uma vez por andar.
- **Efeito visual:** `cura`: cruzes douradas subindo em volta do Tung (5 quadros, 400 ms).
- **Sinergias:** Marmita e Muçarela: também dão +1 coração; juntos cabem no teto de 5. Caldo da Mamãe: a cura do chefe não gasta a do Caldo. Com a vida cheia ao entrar, o uso do andar se perde.
- **Riscos de bug ou de desequilíbrio:** A cura do chefe vale só no primeiro quadro na sala: curar antes (vida cheia) não rende. Fica no save (breadHealFloor): continuar a partida no mesmo andar não repete a cura.
- **Como testar no jogo:** Entrar na Sala do Chefe com a vida pela metade: ela sobe 1 coração.
