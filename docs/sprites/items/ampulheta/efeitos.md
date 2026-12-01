# Efeitos: Ampulheta

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Cada vez que o Tung perde vida.
- **Efeito principal:** Por 2,5 s, os inimigos e os tiros deles andam a 30% da velocidade.
- **Efeito secundário ou custo:** Sem custo. Só ajuda depois de se machucar.
- **Duração:** 2,5 s por dano (levar dano de novo renova).
- **Efeito visual:** Nenhum por enquanto.
- **Sinergias:** O Vitral também deixa os tiros mais lentos: os dois valem (o tiro fica ainda mais lento). No co-op vale para o grupo todo.
- **Riscos de bug ou de desequilíbrio:** O Tung e o golpe dele andam normal, então é uma janela para contra-atacar.
- **Como testar no jogo:** Levar um golpe: os inimigos e os caroços ficam lentos por 2,5 s. (F3 + L dá o próximo item de Loja, Adega ou Palco.)
