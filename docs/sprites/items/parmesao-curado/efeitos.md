# Efeitos: Parmesão Curado

Tudo aqui é proposta para o Victor avaliar. Vida, dano, sorte, moeda, lentidão, empurrão e item coletável **ainda não existem** no jogo; o que depende deles está marcado.

- **Gatilho:** Cada golpe, acertando ou não (decisão do Victor, 2026-11-20).
- **Efeito principal:** Lascas: o golpe solta 3 lascas de queijo em leque para a frente, que voam até acertar um inimigo, um obstáculo sólido ou a parede da sala (dano 0,35 cada; era 1 até a revisão de balanceamento de 2026-12-01: num alvo só, as 3 lascas davam +100% de dano por segundo, e o teto de um item comum é +35%. Decisão do Victor, 2026-11-20: o alcance de 90 u do catálogo, shardRange, deixou de valer).
- **Efeito secundário ou custo:** Sem custo e sem mudança de atributo.
- **Duração:** Até acertar um inimigo, um obstáculo sólido (barril, tambor, pedestal) ou a parede (900 u/s).
- **Efeito visual:** `lascas`: 3 lascas amarelas girando em leque (5 quadros, 300 ms), saindo do ponto do golpe na direção dele.
- **Sinergias:** Rolo de Bronze: o empurrão afasta o inimigo, e as lascas ainda o alcançam. Elixir Elétrico: as lascas não contam para os 3 acertos (só o golpe conta).
- **Riscos de bug ou de desequilíbrio:** Em sala cheia as lascas viram dano em área (cada uma acerta um alvo). Num alvo só: +35% de dano por segundo (medido em tests/balanceamento.test.js).
- **Como testar no jogo:** Acertar um inimigo: 3 lascas saem na direção do golpe, nas 4 direções, e cada uma tira 0,35.
