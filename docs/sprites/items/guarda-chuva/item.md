# Guarda-Chuva
- id: guarda-chuva
- sala: Loja  (a loja vende itens por grãos de café, a moeda do jogo) (sala e preço do plano de itens v3, 2026-11-28; ainda não confirmados pelo Victor)
- raridade: incomum
- como se obtém: Comprado na Loja por 15 grãos de café.
- frase do banner: DEVOLVE O QUE VEM DO CÉU
- aparência: Guarda-chuva aberto, roxo, com as varetas, a bainha em ondas e o cabo de madeira com gancho.
- humor/ideia: Guarda-Chuva: chove caroço, o Tung rebate e o caroço volta para quem jogou.
- efeito visual: Uma bolinha azul-clara com contorno preto, desenhada por código (sem folha).
- estado da arte: ícone, pedestal (6 quadros), coleta (6 quadros) e frase do banner: feitos (arte-loja/build.py, fora do repositório). Folha do efeito `rebote` (estalo azul no tiro rebatido) feita. Camada no personagem: guarda-chuva fechado nas costas (slot costas).

## Onde e quando aparece (spawn, proposta)
- sala: Loja
- andares: 1, 2, 3, 4, 5 (a Loja existe em todos os andares)
- peso de sorteio: a lista da Loja tem 7 itens (o Achocolatado e os 6 desta leva), embaralhada pela seed; cada Loja vende o próximo da lista que o jogador ainda não viu
- condição: nenhuma (a Loja está sempre aberta)
- pedestal: pedestal do meio dos 3 do balcão (colunas 4, 6 e 8, linha 3); os outros 2 vendem garfo e coração
- repetição: não repete; se a lista da Loja acabar (ou o jogador já tem o item), o pedestal do meio vende um coração
- preço ou custo: 15 grãos de café (o garfo custa 7 e o coração 5, em src/data/economy.js)
