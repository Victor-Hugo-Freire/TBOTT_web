# Efeitos: Pandeiro

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Cada golpe.
- **Efeito principal:** 200 ms depois do acerto, um eco bate na mesma caixa com 35% do dano.
- **Efeito secundário ou custo:** O eco é só dano: não solta luz, respingo nem os outros efeitos.
- **Duração:** Um eco por golpe.
- **Efeito visual:** A caixa do eco aparece tracejada (por código).
- **Sinergias:** Soma com os bônus de dano dos atributos (o eco usa o dano do Tung).
- **Riscos de bug ou de desequilíbrio:** Bate em quem estiver na caixa na hora do eco, mesmo que o inimigo tenha andado.
- **Como testar no jogo:** Bater no alvo de treino: ele leva 3 e, 0,2 s depois, mais 1,05. (F3 + L dá o próximo item de Loja, Adega ou Palco.)
