# Garrafa Térmica
- id: garrafa-termica
- sala: Loja  (a loja vende itens por grãos de café, a moeda do jogo) (sala e preço do plano de itens v3, 2026-11-28; ainda não confirmados pelo Victor)
- raridade: incomum
- como se obtém: Comprado na Loja por 12 grãos de café.
- frase do banner: QUENTE DENTRO, FORTE FORA
- aparência: Garrafa térmica de aço em pé, com a tampa-copo vermelha, uma faixa vermelha no meio e a alça do lado.
- humor/ideia: Garrafa Térmica: depois de um susto, o Tung fica quente por mais tempo e bate mais forte.
- efeito visual: Sem efeito visual: o Tung já pisca enquanto está invencível.
- estado da arte: ícone, pedestal (6 quadros), coleta (6 quadros) e frase do banner: feitos (arte-loja/build.py, fora do repositório). Folha do efeito `vapor` (baforadas no alvo atingido) feita. Camada no personagem: garrafa pendurada no quadril (slot cintura).

## Onde e quando aparece (spawn, proposta)
- sala: Loja
- andares: 1, 2, 3, 4, 5 (a Loja existe em todos os andares)
- peso de sorteio: a lista da Loja tem 7 itens (o Achocolatado e os 6 desta leva), embaralhada pela seed; cada Loja vende o próximo da lista que o jogador ainda não viu
- condição: nenhuma (a Loja está sempre aberta)
- pedestal: pedestal do meio dos 3 do balcão (colunas 4, 6 e 8, linha 3); os outros 2 vendem garfo e coração
- repetição: não repete; se a lista da Loja acabar (ou o jogador já tem o item), o pedestal do meio vende um coração
- preço ou custo: 12 grãos de café (o garfo custa 7 e o coração 5, em src/data/economy.js)
