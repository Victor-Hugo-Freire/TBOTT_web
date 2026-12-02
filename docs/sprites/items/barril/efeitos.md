# Efeitos: Barril

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Cada golpe.
- **Efeito principal:** O Tung rola 220 u na direção da seta (300 ms) e acerta, uma vez, tudo em volta dele no caminho, com 120% do dano. A caixa do golpe normal não acerta (a rolada é o golpe).
- **Efeito secundário ou custo:** Invencível enquanto rola, só numa rolada a cada 1,5 s (ROLL_GUARD_MS em src/utils/itensEspeciais.js) e sem folga depois dela. Até a revisão de 2026-12-01 toda rolada protegia, com 150 ms de folga: com golpe rápido o Tung ficava invencível o tempo todo (bug). Para nas paredes e obstáculos. Decisão do Victor (2026-12-01): o Barril SOMA com os outros itens que trocam o golpe (Bambolê, Bumerangue).
- **Duração:** 300 ms por golpe (o tempo da rolada não estava no PDF: escolhido na implementação, ajuste rollMs no seed).
- **Efeito visual:** Nenhum por enquanto: o Tung desliza (a animação de rolar fica para a arte).
- **Sinergias:** Bambolê e Bumerangue de Banana valem juntos. A rolada passa pelo caminho de acerto do golpe (God solta a luz, Sabor o respingo). Garrafa Térmica: na rolada que protege, o golpe dá +1,5.
- **Riscos de bug ou de desequilíbrio:** Rolar para a parede perde a distância; item forte em sala cheia.
- **Como testar no jogo:** Bater com o Barril: o Tung anda 220 u e o alvo no caminho leva 3,6 de dano. Segurando a seta, ele pisca invencível só numa rolada a cada 1,5 s: um inimigo encostando entre elas machuca.
