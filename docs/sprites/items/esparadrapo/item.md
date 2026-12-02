# Esparadrapo
- id: esparadrapo
- sala: Loja  (a loja vende itens por grãos de café, a moeda do jogo) (sala e preço do plano de itens v3, 2026-11-28; ainda não confirmados pelo Victor)
- raridade: comum
- como se obtém: Comprado na Loja por 10 grãos de café.
- frase do banner: UM CURATIVO NO FIM DA LUTA
- aparência: Curativo deitado: fita bege com furinhos e a almofada branca no meio.
- humor/ideia: Esparadrapo: um curativo a mais, e um depois de cada luta limpa.
- efeito visual: Sem efeito visual: os corações da tela mostram o coração novo e a cura.
- estado da arte: ícone, pedestal (6 quadros), coleta (6 quadros) e frase do banner: feitos (arte-loja/build.py, fora do repositório). Arte simples no plano (S): sem folha de efeito e sem camada no personagem.

## Onde e quando aparece (spawn, proposta)
- sala: Loja
- andares: 1, 2, 3, 4, 5 (a Loja existe em todos os andares)
- peso de sorteio: a lista da Loja tem 7 itens (o Achocolatado e os 6 desta leva), embaralhada pela seed; cada Loja vende o próximo da lista que o jogador ainda não viu
- condição: nenhuma (a Loja está sempre aberta)
- pedestal: pedestal do meio dos 3 do balcão (colunas 4, 6 e 8, linha 3); os outros 2 vendem garfo e coração
- repetição: não repete; se a lista da Loja acabar (ou o jogador já tem o item), o pedestal do meio vende um coração
- preço ou custo: 10 grãos de café (o garfo custa 7 e o coração 5, em src/data/economy.js)
