# Efeitos: Seringa de Trembolona

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Passivo: vale desde que o Tung pega o item.
- **Efeito principal:** +0,5 de dano no golpe, golpe 10% mais rápido (×1,1 na velocidade do golpe) e o personagem fica 25% maior (desenho e caixa que leva dano).
- **Efeito secundário ou custo:** O Tung maior é mais fácil de acertar: os tiros e o contato dos inimigos acertam uma caixa 25% maior. A caixa dos pés (a que anda e passa pelas portas) não muda, para ele não ficar preso nas portas. Sem custo de vida.
- **Duração:** Para sempre, até o fim da partida.
- **Efeito visual:** O corpo e os itens do Tung são desenhados 25% maiores a partir dos pés (por código, sem folha). O item sobre a cabeça sobe junto.
- **Sinergias:** Cofrinho e Dicionário somam no dano. Balanceado em 2026-12-01 (era +1 e ×1,2): fica perto de 1 ponto de poder (cerca de +28% de dano por segundo). Os tetos de STAT_LIMITS valem. No co-op cada jogador tem o seu tamanho.
- **Riscos de bug ou de desequilíbrio:** O tamanho nunca passa de 50% maior (teto 1,5). O desenho maior ainda não tem a arte de aparência dos outros itens redimensionada: isso fica para a etapa de sprites.
- **Como testar no jogo:** F3 + L até pegar a Seringa: o Tung cresce e o dano sobe para 3,5. Deixar um caroço passar de raspão: ele acerta o Tung maior.
