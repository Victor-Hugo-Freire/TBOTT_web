# Efeitos: Garrafa Térmica

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Passivo: ao levar dano (a invencibilidade) e a cada golpe enquanto o Tung está invencível (o dano).
- **Efeito principal:** +600 ms de invencibilidade depois de levar dano. Enquanto o Tung está invencível, o golpe dá +1,5 de dano.
- **Efeito secundário ou custo:** Sem custo.
- **Duração:** A invencibilidade dura o tempo normal do personagem mais 600 ms (1000 para 1600 ms no Sahur); o teto de STAT_LIMITS é 2000 ms.
- **Efeito visual:** Sem efeito visual: o Tung já pisca enquanto está invencível.
- **Sinergias:** Batuta do Maestro também soma invencibilidade. A Sapatilha de Ponta deixa o Tung invencível no começo do golpe: o dano a mais vale nesse golpe. O escudo do Caldo da Mamãe também conta como invencível.
- **Riscos de bug ou de desequilíbrio:** Combinado com a Batuta e a Sapatilha, o Tung fica invencível quase sempre; o teto de 2000 ms segura a soma.
- **Como testar no jogo:** Levar um golpe e bater logo depois: o dano é 3 + 1,5. Depois de 1,6 s o dano volta a 3.
