# Efeitos: Esparadrapo

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Passivo (o coração vazio) e ao limpar uma sala em que houve luta (a cura).
- **Efeito principal:** +1 coração vazio (a vida máxima sobe 2 meios corações e a vida atual não). Limpar uma sala com inimigos sem levar dano nela cura meio coração.
- **Efeito secundário ou custo:** O coração novo vem vazio: ele só enche com cura. Sala que já estava limpa ao entrar não cura. Sem custo de vida.
- **Duração:** Para sempre. A cura é uma vez por sala.
- **Efeito visual:** Sem efeito visual: os corações da tela mostram o coração novo e a cura.
- **Sinergias:** Marmita e Pão Bento também dão coração. O teto de vida (5 corações) vale. No co-op, levar dano é do grupo: se um dos jogadores se machucou na sala, ninguém ganha a cura.
- **Riscos de bug ou de desequilíbrio:** Com a vida cheia a cura não passa da vida máxima. Na sala do Chefe e no Palco a cura vale quando a luta acaba.
- **Como testar no jogo:** Pegar o Esparadrapo: um coração vazio aparece. Limpar uma sala sem levar dano: meio coração enche.
