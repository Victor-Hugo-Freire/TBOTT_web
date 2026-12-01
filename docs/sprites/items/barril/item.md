# Barril
- id: barril
- sala: Adega Secreta  (sala do plano de itens v3, 2026-11-28; ainda não confirmada pelo Victor)
- raridade: incomum
- como se obtém: Em 25% das Adegas (as dos andares 1 a 4), no lugar do item raro: o primeiro item da lista da Adega que o jogador ainda não viu. O Elixir Elétrico continua à parte (5% das runs).
- frase do banner: ROLA E LEVA TUDO PELA FRENTE
- aparência: Ver o desenho em public/sprites/items/barril/ (arte-adega-palco/build.py, fora do repositório).
- humor/ideia: Barril: em vez de bater, o Tung rola como um barril ladeira abaixo.
- efeito visual: Nenhum por enquanto: o Tung desliza (a animação de rolar fica para a arte).
- estado da arte: ícone, pedestal (6 quadros), coleta (6 quadros), frase do banner, folha do efeito `poeira` e camada no personagem (costas): feitos (arte-adega-palco/, fora do repositório).

## Onde e quando aparece (spawn, proposta)
- sala: Adega Secreta
- andares: 1, 2, 3, 4 (a Adega Secreta existe nos andares 1 a 4, atrás de uma parede que se abre com 3 golpes)
- peso de sorteio: lista da Adega Secreta embaralhada pela seed; a sala mostra o próximo item da lista que o jogador ainda não viu
- condição: sorteio de 25% por Adega (sorteio da seed e do andar)
- pedestal: pedestal único da Adega (coluna 6, linha 2, variante adega)
- repetição: não repete (o item já visto não volta); lista acabou, o pedestal some
- preço ou custo: nenhum
