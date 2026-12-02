# Efeitos: Globo de Espelho

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Enquanto a sala tem inimigos vivos.
- **Efeito principal:** 4 raios saem do Tung e giram (uma volta em 3 s, 250 u). Cada inimigo que um raio cruza leva 1 de dano a cada 0,75 s (balanceado em 2026-12-01, era 0,5 s).
- **Efeito secundário ou custo:** Sem custo. Os raios somem quando a sala limpa.
- **Duração:** Enquanto houver inimigos.
- **Efeito visual:** Raios brancos e azuis girando (por código).
- **Sinergias:** Auréola: duas armas de órbita juntas. Os raios não são golpe (não soltam luz nem respingo).
- **Riscos de bug ou de desequilíbrio:** Sem inimigos vivos nada acontece.
- **Como testar no jogo:** Numa sala com inimigos, ficar parado: os raios giram e tiram vida de quem passa. (F3 + L dá o próximo item de Loja, Adega ou Palco.)
