# Efeitos: Guarda-Chuva

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Cada quadro de acerto do golpe, quando um tiro de inimigo está dentro da caixa do golpe.
- **Efeito principal:** O golpe rebate os tiros dos inimigos que voam reto (caroço do Pistacchio, nota do Tralalero e gota da Ballerina). Eles voltam na direção contrária como tiros do Tung e dão 3 de dano no primeiro inimigo que tocam.
- **Efeito secundário ou custo:** Os tiros que não voam reto (pizza, bomba, raízes, anel e banana do chefe) não são rebatidos. Sem custo de vida.
- **Duração:** O tiro rebatido voa até acertar um inimigo ou chegar na parede.
- **Efeito visual:** Uma bolinha azul-clara com contorno preto, desenhada por código (sem folha).
- **Sinergias:** A Auréola bloqueia tiros por perto; o Guarda-Chuva rebate os que chegam na caixa do golpe. Cada tiro rebatido tem dono (co-op): só anda para quem rebateu.
- **Riscos de bug ou de desequilíbrio:** Só rebate dentro da caixa do golpe, então exige mirar e bater na hora; o chefe com tiros em arco continua perigoso.
- **Como testar no jogo:** Contra o Pistacchio: bater quando o caroço chegar perto do Tung. O caroço volta e tira 3 de vida do Pistacchio.
