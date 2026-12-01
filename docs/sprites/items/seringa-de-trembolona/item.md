# Seringa de Trembolona
- id: seringa-de-trembolona
- sala: Loja  (a loja vende itens por grãos de café, a moeda do jogo) (sala e preço do plano de itens v3, 2026-11-28; ainda não confirmados pelo Victor)
- raridade: incomum
- como se obtém: Comprado na Loja por 15 grãos de café.
- frase do banner: MAIOR, MAIS FORTE, MAIS PERIGOSO
- aparência: Seringa em pé, com a agulha para baixo: êmbolo e aletas de aço, corpo de vidro com o líquido vermelho e as marcas de dose.
- humor/ideia: Seringa de Trembolona: o Tung malha demais, cresce 25% e bate mais forte, mas fica um alvo maior.
- efeito visual: O corpo e os itens do Tung são desenhados 25% maiores a partir dos pés (por código, sem folha). O item sobre a cabeça sobe junto.
- estado da arte: ícone, pedestal (6 quadros), coleta (6 quadros) e frase do banner: feitos (arte-loja/build.py, fora do repositório). Folha do efeito `pico` (cruzes vermelhas ao pegar) feita. Sem camada no personagem: o que se vê é o Tung 25% maior.

## Onde e quando aparece (spawn, proposta)
- sala: Loja
- andares: 1, 2, 3, 4, 5 (a Loja existe em todos os andares)
- peso de sorteio: a lista da Loja tem 7 itens (o Achocolatado e os 6 desta leva), embaralhada pela seed; cada Loja vende o próximo da lista que o jogador ainda não viu
- condição: nenhuma (a Loja está sempre aberta)
- pedestal: pedestal do meio dos 3 do balcão (colunas 4, 6 e 8, linha 3); os outros 2 vendem garfo e coração
- repetição: não repete; se a lista da Loja acabar (ou o jogador já tem o item), o pedestal do meio vende um coração
- preço ou custo: 15 grãos de café (o garfo custa 7 e o coração 5, em src/data/economy.js)
