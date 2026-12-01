# Efeitos: Lanterna

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Cada golpe que acerta.
- **Efeito principal:** O inimigo foge do Tung por 1,5 s. O mesmo inimigo só se assusta de novo 3 s depois do primeiro susto.
- **Efeito secundário ou custo:** O chefe não foge. Sem custo de vida.
- **Duração:** 1,5 s por susto.
- **Efeito visual:** Nenhum por enquanto.
- **Sinergias:** O Sino, o Megafone e a Muçarela prendem; o medo é outro estado (o inimigo anda, mas para longe).
- **Riscos de bug ou de desequilíbrio:** O inimigo assustado ainda machuca se encostar no Tung.
- **Como testar no jogo:** Bater num inimigo: ele corre para longe por 1,5 s. (F3 + L dá o próximo item de Loja, Adega ou Palco.)
