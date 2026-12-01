// Itens que ainda não têm arte (ícone, pedestal e folha de animação). Enquanto a arte não chega, o jogo desenha um
// marcador feito por código: uma forma colorida com a letra inicial do item (scene/drawItemPlaceholder.js).
// - cor: a cor do marcador (cada item tem a sua, para um não parecer o outro);
// - letra: a letra inicial que aparece dentro dele;
// - forma: 'quadrado' (Loja), 'losango' (Adega) ou 'circulo' (Palco), para a sala do item aparecer de relance;
// - frase: o texto do banner embaixo do nome (como em itemBanners.js; até 32 caracteres, provisória até a arte).
// Quando o item ganhar a arte, ele sai daqui e entra em itemSprites.js e itemBanners.js.
// O nome e a descrição do item vêm do catálogo da API, como nos outros itens.
// Os itens da Loja (arte-loja/build.py), da Adega e do Palco (arte-adega-palco/build.py) já têm arte: hoje todos os itens têm folha e
// esta lista está vazia. Um item novo sem arte entra aqui até a arte chegar.
export const ITEM_PLACEHOLDERS = {}
