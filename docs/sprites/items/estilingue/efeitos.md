# Efeitos: Estilingue

Tudo aqui é proposta para o Victor avaliar. Vida, dano, sorte, moeda, lentidão, empurrão e item coletável **ainda não existem** no jogo; o que depende deles está marcado.

- **Gatilho:** A cada 3º golpe (acertando ou não).
- **Efeito principal:** Pedrada: o 3º golpe solta uma pedra para a frente (2 de dano) que quica 2 vezes nas paredes e nos obstáculos e acerta o primeiro inimigo que encontrar.
- **Efeito secundário ou custo:** Sem custo.
- **Duração:** A pedra voa até acertar um inimigo ou bater pela 3ª vez (parede ou obstáculo).
- **Efeito visual:** `pedrada`: poeira cinza e lascas no ponto em que a pedra acerta (4 quadros, 280 ms).
- **Sinergias:** Concha Longa e Muçarela: a pedra não solta poça nem prende (só o golpe). Parmesão Curado: as lascas e a pedra saem juntas no 3º golpe.
- **Riscos de bug ou de desequilíbrio:** A pedra quicando pode acertar o Tung? Não: só inimigos.
- **Como testar no jogo:** Dar 3 golpes: no 3º sai uma pedra que quica até 2 vezes e some.
