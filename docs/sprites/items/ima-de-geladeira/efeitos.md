# Efeitos: Ímã de Geladeira

Tudo aqui é proposta para o Victor avaliar. Os números vêm do plano de itens v3 (2026-11-28) e ficam no seed da API (TBOTT_api/db/seeds/0002_items.sql).

- **Gatilho:** Passivo (o chão) e a cada golpe que acerta (o inimigo).
- **Efeito principal:** Grãos, garfos e corações no chão a até 300 u do Tung andam até ele (600 u/s) e são pegos. O golpe que acerta puxa o inimigo 40 u para o Tung.
- **Efeito secundário ou custo:** O puxão do inimigo para antes de encostar no Tung (a 80 u dele), para o inimigo não ficar em cima de quem o puxou. O coração no chão com a vida cheia não vem (ele não seria pego). Sem custo de vida.
- **Duração:** Para sempre. O puxão leva o mesmo tempo do empurrão dos outros itens.
- **Efeito visual:** Sem folha: o que está no chão desliza até o Tung. O puxão usa o mesmo deslize do empurrão.
- **Sinergias:** Rolo de Bronze e Dicionário empurram: se um deles está com o Tung, o empurrão vale no lugar do puxão (o puxão não soma). O chefe não é puxado (como não é empurrado). Chifre da Sorte e as Adegas: o chão vem sozinho.
- **Riscos de bug ou de desequilíbrio:** A velocidade do chão (600 u/s) é um número escolhido na implementação, não vem do PDF do plano: o Victor pode ajustar no seed (magnetSpeed). O prêmio do Fliperama que ainda não apareceu não é puxado.
- **Como testar no jogo:** Limpar uma sala que solte grãos e andar para perto: eles vêm sozinhos. Bater num inimigo: ele chega mais perto do Tung.
