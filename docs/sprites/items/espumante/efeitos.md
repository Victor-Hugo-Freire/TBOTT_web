# Efeitos: Espumante

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** O primeiro golpe depois de ficar parado 0,8 s.
- **Efeito principal:** Sai uma rolha na direção do golpe: 6 de dano no primeiro inimigo que ela toca e empurra 80 u.
- **Efeito secundário ou custo:** Para sair outra rolha, o Tung tem de andar e ficar parado 0,8 s de novo. Sem custo de vida.
- **Duração:** A rolha voa até acertar um inimigo ou chegar na parede.
- **Efeito visual:** A rolha é um cilindro bege desenhado por código.
- **Sinergias:** A rolha é um projétil: não solta a luz do God nem o respingo do Sabor. Cada jogador tem a sua (slot).
- **Riscos de bug ou de desequilíbrio:** Exige ficar parado, então combina mal com quem anda muito (Tênis de Mola).
- **Como testar no jogo:** Ficar parado quase 1 s e bater: a rolha sai e empurra o alvo. (F3 + L dá o próximo item de Loja, Adega ou Palco.)
