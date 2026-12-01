# Efeitos: Sino

Tudo aqui é proposta para o Victor avaliar. Vida, dano, sorte, moeda, lentidão, empurrão e item coletável **ainda não existem** no jogo; o que depende deles está marcado.

- **Gatilho:** Cada vez que o Tung perde vida.
- **Efeito principal:** Badalada: só o inimigo mais perto do Tung fica atordoado por 1,5 s (o chefe, pelo tempo curto de sempre). O mesmo inimigo só é atordoado de novo depois de 3 s. Sem inimigo vivo na sala, nada acontece.
- **Efeito secundário ou custo:** Sem custo.
- **Duração:** 1,5 s por badalada.
- **Efeito visual:** `badalada`: ondas de som douradas abrindo em volta do Tung (5 quadros, 350 ms).
- **Sinergias:** Caldo da Mamãe: o escudo que anula o dano não toca o sino (só toca quando a vida cai). Luz do God e Muçarela: o atordoamento não soma, vale o maior.
- **Riscos de bug ou de desequilíbrio:** Só ajuda depois de se machucar: dá tempo de fugir ou de contra-atacar, mas não evita o dano.
- **Como testar no jogo:** Levar um golpe: o inimigo mais perto congela por 1,5 s.
