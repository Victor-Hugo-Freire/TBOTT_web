# Efeitos: Gorgonzola

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Cada golpe que acerta.
- **Efeito principal:** O alvo perde 1 de vida por segundo por 3 s. Envenenar de novo renova o tempo. Quando morre envenenado, quem está a até 100 u fica envenenado também.
- **Efeito secundário ou custo:** Sem custo. O chefe também se envenena.
- **Duração:** 3 s por golpe.
- **Efeito visual:** Nenhum por enquanto.
- **Sinergias:** Em salas cheias o veneno corre de inimigo em inimigo. Não conta como golpe (não solta luz nem respingo).
- **Riscos de bug ou de desequilíbrio:** O veneno que passa de um morto para outro só vale se o morto ainda estava envenenado.
- **Como testar no jogo:** Bater uma vez no alvo de treino: ele perde 1 por segundo por 3 s. (F3 + L dá o próximo item de Loja, Adega ou Palco.)
