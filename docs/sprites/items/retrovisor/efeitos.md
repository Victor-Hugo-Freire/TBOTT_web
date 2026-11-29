# Efeitos: Retrovisor

Tudo aqui é proposta para o Victor avaliar. Vida, dano, sorte, moeda, lentidão, empurrão e item coletável **ainda não existem** no jogo; o que depende deles está marcado.

- **Gatilho:** Cada golpe.
- **Efeito principal:** Ponto cego: o golpe também bate atrás do Tung: os inimigos de lá levam 60% do dano (quem já levou o golpe pela frente não leva de novo) e os obstáculos, o tambor e a parede secreta também contam. Os tiros dos outros itens saem também para trás (lascas do Parmesão, pedra do Estilingue e banana do Bumerangue), com 60% do dano.
- **Efeito secundário ou custo:** Velocidade ×1,10. Sem custo.
- **Duração:** Só enquanto o golpe dura.
- **Efeito visual:** `reflexo`: estrela de luz azulada no alvo atingido por trás (5 quadros, 300 ms). O arco branco do golpe aparece também atrás, mais fraco.
- **Sinergias:** Bambolê: o giro já acerta atrás, e o Retrovisor só soma o que o giro não alcança. Concha Longa: a caixa de trás cresce junto com a da frente. God e Sabor: a luz e o respingo também valem nos acertos de trás. Parmesão, Estilingue e Bumerangue: os tiros saem para os dois lados (dois leques de lascas, duas pedras no 3º golpe, duas bananas), os de trás com 60% do dano.
- **Riscos de bug ou de desequilíbrio:** O golpe de trás é mais fraco: contra um só inimigo na frente ele quase não ajuda.
- **Como testar no jogo:** Ficar entre dois inimigos e golpear: o da frente leva o dano todo, o de trás leva 60%.
