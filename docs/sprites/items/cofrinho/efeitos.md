# Efeitos: Cofrinho

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Passivo: lê os grãos que o Tung está guardando a todo momento.
- **Efeito principal:** +0,1 de dano no golpe por grão guardado, até +1 (a partir de 10 grãos; balanceado em 2026-12-01, era +1,5).
- **Efeito secundário ou custo:** Gastar grãos (na Loja ou no Fliperama) tira o bônus na hora. Sem custo de vida.
- **Duração:** Enquanto o Tung tem o item; o bônus acompanha o número de grãos.
- **Efeito visual:** Sem efeito visual (o número de grãos já está na tela).
- **Sinergias:** Soma com a Seringa de Trembolona e o Dicionário. No co-op os grãos são do grupo: os dois jogadores com o item ganham o bônus pelos mesmos grãos.
- **Riscos de bug ou de desequilíbrio:** Quem junta grãos para o Cofrinho gasta menos na Loja. O teto do dano (20) vale.
- **Como testar no jogo:** Pegar o Cofrinho com 10 grãos: o dano sobe de 3 para 4 (teto). Comprar algo: o dano desce.
