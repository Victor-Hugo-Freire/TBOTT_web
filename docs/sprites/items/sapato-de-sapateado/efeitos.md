# Efeitos: Sapato de Sapateado

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Andar.
- **Efeito principal:** Uma pegada nova a cada 56 u andados. Ela fica 1,5 s e dá 1 de dano a cada 0,6 s no inimigo que pisa nela (balanceado em 2026-12-01, era 0,5 s; a conta é uma só por inimigo, pisar em várias pegadas não soma).
- **Efeito secundário ou custo:** Voadores não pisam nas pegadas. Sem custo de vida.
- **Duração:** 1,5 s por pegada.
- **Efeito visual:** Dois ovais escuros no chão (por código).
- **Sinergias:** Tênis de Mola (anda mais, mais pegadas). Cada jogador deixa as suas (slot).
- **Riscos de bug ou de desequilíbrio:** Só vale contra quem fica no caminho do Tung.
- **Como testar no jogo:** Andar na frente de um inimigo parado: as pegadas tiram 1 de vida por pisada. (F3 + L dá o próximo item de Loja, Adega ou Palco.)
