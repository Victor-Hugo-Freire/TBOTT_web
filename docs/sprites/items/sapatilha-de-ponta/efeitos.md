# Efeitos: Sapatilha de Ponta

Tudo aqui é proposta para o Victor avaliar. Vida, dano, sorte, moeda, lentidão, empurrão e item coletável **ainda não existem** no jogo; o que depende deles está marcado.

- **Gatilho:** Começo de cada golpe.
- **Efeito principal:** Pirueta: nos primeiros 150 ms de cada golpe o Tung é invencível (nada o machuca).
- **Efeito secundário ou custo:** Velocidade ×1,10. Sem custo.
- **Duração:** 150 ms por golpe.
- **Efeito visual:** `pirueta`: anéis rosa girando em volta dos pés (6 quadros, 150 ms).
- **Sinergias:** Macarrão de Piscina: golpes muito mais rápidos deixam o Tung invencível mais vezes. Caldo da Mamãe: o escudo só gasta quando o dano passaria.
- **Riscos de bug ou de desequilíbrio:** A janela é curta: dá para atravessar um golpe de inimigo bem na hora, mas não para ficar parado no meio deles.
- **Como testar no jogo:** Golpear no instante em que um inimigo ataca: o dano é ignorado.
