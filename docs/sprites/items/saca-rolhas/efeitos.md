# Efeitos: Saca-Rolhas

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Cada golpe que acerta um inimigo.
- **Efeito principal:** O alvo guarda quantos golpes já levou. A partir do 2º golpe nele, o dano sobe +0,35 por golpe anterior, até +1,05 (era +0,5 até +1,5 até a revisão de balanceamento de 2026-12-01: +50% de dano por segundo contra um alvo; agora +35%).
- **Efeito secundário ou custo:** O contador é do inimigo e não zera até ele morrer. Sem custo de vida.
- **Duração:** Até o inimigo morrer (o contador fica nele).
- **Efeito visual:** Nenhum por enquanto (marcador por código).
- **Sinergias:** Soma com os outros bônus de dano do golpe (Colher de Pau, Capuz, Batuta). No co-op o contador é do alvo: vale para o grupo.
- **Riscos de bug ou de desequilíbrio:** Contra o chefe, que tem muita vida, o bônus chega ao teto e vale a luta toda.
- **Como testar no jogo:** Bater 4 vezes num inimigo com bastante vida (um chefe): 3, 3,35, 3,7 e 4,05 de dano.
