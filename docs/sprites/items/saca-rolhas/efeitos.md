# Efeitos: Saca-Rolhas

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Cada golpe que acerta um inimigo.
- **Efeito principal:** O alvo guarda quantos golpes já levou. A partir do 2º golpe nele, o dano sobe +0,5 por golpe anterior, até +1,5.
- **Efeito secundário ou custo:** O contador é do inimigo e não zera até ele morrer. Sem custo de vida.
- **Duração:** Até o inimigo morrer (o contador fica nele).
- **Efeito visual:** Nenhum por enquanto (marcador por código).
- **Sinergias:** Soma com os outros bônus de dano do golpe (Colher de Pau, Capuz, Batuta). No co-op o contador é do alvo: vale para o grupo.
- **Riscos de bug ou de desequilíbrio:** Contra o chefe, que tem muita vida, o bônus chega ao teto e vale a luta toda.
- **Como testar no jogo:** Bater 4 vezes no alvo de treino (F3 + T): 3, 3,5, 4 e 4,5 de dano. (F3 + L dá o próximo item de Loja, Adega ou Palco.)
