# Pandeiro
- id: pandeiro
- sala: Palco  (sala do plano de itens v3, 2026-11-28; ainda não confirmada pelo Victor)
- raridade: comum
- como se obtém: Recompensa do desafio do Palco: o item do pedestal aparece no Palco (andares 2 a 5) e pegá-lo inicia a luta das ondas; só entra com a vida cheia.
- frase do banner: BATE E BATE DE NOVO
- aparência: Ver o desenho em public/sprites/items/pandeiro/ (arte-adega-palco/build.py, fora do repositório).
- humor/ideia: Pandeiro: o golpe tem reverberação.
- efeito visual: A caixa do eco aparece tracejada (por código).
- estado da arte: ícone, pedestal (6 quadros), coleta (6 quadros), frase do banner, folha do efeito `tilintar` e camada no personagem (quadril (slot cintura)): feitos (arte-adega-palco/, fora do repositório).

## Onde e quando aparece (spawn, proposta)
- sala: Palco
- andares: 2, 3, 4, 5 (no máximo um Palco por andar, se sobrar beco)
- peso de sorteio: lista da Palco embaralhada pela seed; a sala mostra o próximo item da lista que o jogador ainda não viu
- condição: só entra com a vida cheia (regra da issue #18)
- pedestal: pedestal único do Palco (coluna 6, linha 3)
- repetição: não repete (o item já visto não volta); lista acabou, o pedestal some
- preço ou custo: nenhum
