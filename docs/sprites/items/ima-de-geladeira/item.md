# Ímã de Geladeira
- id: ima-de-geladeira
- sala: Loja  (a loja vende itens por grãos de café, a moeda do jogo) (sala e preço do plano de itens v3, 2026-11-28; ainda não confirmados pelo Victor)
- raridade: comum
- como se obtém: Comprado na Loja por 10 grãos de café.
- frase do banner: TUDO VEM ATÉ O TUNG
- aparência: Ímã de ferradura vermelho, aberto para baixo, com as pontas de aço.
- humor/ideia: Ímã de Geladeira: o que está solto no chão gruda no Tung, e o inimigo também.
- efeito visual: Sem folha: o que está no chão desliza até o Tung. O puxão usa o mesmo deslize do empurrão.
- estado da arte: ícone, pedestal (6 quadros), coleta (6 quadros) e frase do banner: feitos (arte-loja/build.py, fora do repositório). Folha do efeito `puxao` (arcos vermelho e azul no inimigo puxado) feita. Camada no personagem: aura de campo magnético no chão (slot aura).

## Onde e quando aparece (spawn, proposta)
- sala: Loja
- andares: 1, 2, 3, 4, 5 (a Loja existe em todos os andares)
- peso de sorteio: a lista da Loja tem 7 itens (o Achocolatado e os 6 desta leva), embaralhada pela seed; cada Loja vende o próximo da lista que o jogador ainda não viu
- condição: nenhuma (a Loja está sempre aberta)
- pedestal: pedestal do meio dos 3 do balcão (colunas 4, 6 e 8, linha 3); os outros 2 vendem garfo e coração
- repetição: não repete; se a lista da Loja acabar (ou o jogador já tem o item), o pedestal do meio vende um coração
- preço ou custo: 10 grãos de café (o garfo custa 7 e o coração 5, em src/data/economy.js)
