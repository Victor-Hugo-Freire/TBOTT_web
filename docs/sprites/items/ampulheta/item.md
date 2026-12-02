# Ampulheta
- id: ampulheta
- sala: Adega Secreta  (sala do plano de itens v3, 2026-11-28; ainda não confirmada pelo Victor)
- raridade: comum
- como se obtém: Em 25% das Adegas (as dos andares 1 a 4), no lugar do item raro: o primeiro item da lista da Adega que o jogador ainda não viu. O Elixir Elétrico continua à parte (5% das runs).
- frase do banner: O TEMPO PARA QUANDO DÓI
- aparência: Ver o desenho em public/sprites/items/ampulheta/ (arte-adega-palco/build.py, fora do repositório).
- humor/ideia: Ampulheta: o susto vira câmera lenta para todo mundo, menos para o Tung.
- efeito visual: `areia` (sprites/ampulheta-areia.png)
- estado da arte: ícone, pedestal (6 quadros), coleta (6 quadros), frase do banner, folha do efeito `areia` e camada no personagem (quadril (slot cintura)): feitos (arte-adega-palco/, fora do repositório).

## Onde e quando aparece (spawn, proposta)
- sala: Adega Secreta
- andares: 1, 2, 3, 4 (a Adega Secreta existe nos andares 1 a 4, atrás de uma parede que se abre com 3 golpes)
- peso de sorteio: lista da Adega Secreta embaralhada pela seed; a sala mostra o próximo item da lista que o jogador ainda não viu
- condição: sorteio de 25% por Adega (sorteio da seed e do andar)
- pedestal: pedestal único da Adega (coluna 6, linha 2, variante adega)
- repetição: não repete (o item já visto não volta); lista acabou, o pedestal some
- preço ou custo: nenhum
