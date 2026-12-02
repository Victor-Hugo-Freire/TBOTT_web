// Aparência do Tung Tung com itens. Usada na sala: utils/appearance.js decide o que aparece e
// scene/drawPlayer.js desenha as camadas (imagens em public/sprites/characters/tung-tung-sahur/aparencia/).
// Cada item visível é uma camada separada, por cima ou por baixo do personagem; o Tung original não muda.
// Os três personagens (Sahur, Sabor e God) usam as mesmas camadas, porque as folhas novas foram derivadas das do Sahur.
// A exceção é o chifre (perCharacter: true): a cabeça do Sabor e a do God ficam mais baixas, então cada um tem o seu
// arquivo em public/sprites/characters/<id>/aparencia/ (getAppearancePath).
// - Cada camada é uma imagem do tamanho da célula do tronco (296x259, a mesma de tungTungSahurAndar) e já vem
//   desenhada no lugar certo do QUADRO 0 do andar. Só existe esse quadro: nos outros, o jogo soma o deslocamento de APPEARANCE_ANCHORS.
// - Slots: cabeca, rosto, costas, cintura, bastao, pes e aura. No máximo 1 item por slot; se 2 itens disputam o
//   slot, fica visível o de maior raridade e, empatando, o mais recente (o efeito do escondido continua valendo).
//   O rosto (monóculo da Lupa) e a cintura (aro do Bambolê) são da leva A de itens (2026-11-28): o rosto anda com a cabeça e a
//   cintura anda com o corpo, como as costas.
// - Uma direção pode ter MAIS DE UMA camada (uma lista em vez de um objeto): o Bambolê tem a metade de trás do aro (antes do
//   corpo) e a da frente (depois). Use getLayerList para ler as camadas de uma direção.
// - shift (opcional, na camada de uma direção): [dx, dy] em px da célula, somado ao deslocamento do quadro. Muda o lugar
//   da camada sem refazer a imagem (o Elixir de lado usa).
// - position diz quando desenhar a camada:
//   1) 'aura' (no chão) e 2) 'atras', antes das pernas; 3) pernas; 4) 'sapatos', logo depois das pernas e dentro do mesmo giro delas
//   (quem voa balança as pernas, e os tênis vão junto); 5) tronco; 6) 'frente', depois do tronco.
// - Deslocamento por quadro (px da célula, em relação ao quadro 0 do andar):
//   cabeca segue APPEARANCE_ANCHORS.<direção>.walk[quadro].head (no golpe, attackHead; no dano, hurtHead);
//   costas seguem o CORPO, que não se mexe igual à cabeça: de frente e de costas a cabeça balança até 3 px para os
//   lados e o corpo não (andando, walkBody[quadro]; no golpe, attackHead);
//   bastao segue batRing (o anel muda de lugar) e batAngle (o ângulo muda até 8 graus no andar). No golpe o bastão
//   dá a volta inteira em volta do ombro (shoulder): attackBat[quadro] = [dx, dy, giro em graus] do ombro, com as
//   mesmas contas que geraram ataque.png (golpe.py); null = a ponta fica atrás da cabeça ou do corpo (some no quadro);
//   aura não se mexe (os pés ficam parados);
//   pes: cada tênis (uma camada por pé, com foot: 'left' ou 'right') anda com o pé dele: feet[quadro das PERNAS][pé] (dx, em px da
//   célula; os pés não sobem). O quadro das pernas é o de pose.legs.frame (no golpe também), e 12 é o parado.
// - Dano: o 1º quadro é o Tung inteiro branco e os outros são vermelhos; esconda as camadas no dano ou tinja igual.
// Gerado a partir de ancoras.json e das camadas da arte (docs/sprites/aparencia/).

import { getCharacterFolder } from './characterSprites.js'

// Ordem de desenho das posições (pernas e tronco são do personagem)
export const APPEARANCE_DRAW_ORDER = ['aura', 'atras', 'pernas', 'sapatos', 'tronco', 'frente']

// Bater de asas das Asas de Querubim e do Bombardiro: uma camada com `frames` troca de imagem pelo relógio do voo (player.flyMs), em ciclos de 0,6 s como o
// God (veja getAppearanceLayers). `path` é o primeiro quadro (a asa parada). Os arquivos são o normal e -f1 a -f5.
const FLAP_FRAMES = 6

function flapFrames(itemId, direction) {
  const base = `/sprites/characters/tung-tung-sahur/aparencia/${itemId}-${direction}`
  const frames = [`${base}.png`]
  for (let k = 1; k < FLAP_FRAMES; k++) frames.push(`${base}-f${k}.png`)
  return frames
}

// Chave = id do item (o mesmo de itemSprites.js). layers.<direção> = null: a camada não aparece nessa direção.
export const APPEARANCE_SPRITES = {
  'chifre-da-sorte': {
    slot: 'cabeca',
    perCharacter: true,
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/chifre-da-sorte-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/chifre-da-sorte-esquerda.png', position: 'frente' },
      // Virado para a direita, o lado esquerdo da cabeça fica do lado de lá: o chifre vai atrás e só a ponta aparece
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/chifre-da-sorte-direita.png', position: 'atras' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/chifre-da-sorte-cima.png', position: 'frente' },
    },
  },
  'rolo-de-bronze': {
    slot: 'bastao',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/rolo-de-bronze-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/rolo-de-bronze-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/rolo-de-bronze-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/rolo-de-bronze-cima.png', position: 'frente' },
    },
  },
  'concha-longa': {
    slot: 'costas',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/concha-longa-baixo.png', position: 'atras' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/concha-longa-esquerda.png', position: 'atras' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/concha-longa-direita.png', position: 'atras' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/concha-longa-cima.png', position: 'frente' },
    },
  },
  'caldo-da-mamae': {
    slot: 'aura',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/caldo-da-mamae-baixo.png', position: 'aura' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/caldo-da-mamae-esquerda.png', position: 'aura' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/caldo-da-mamae-direita.png', position: 'aura' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/caldo-da-mamae-cima.png', position: 'aura' },
    },
  },
  // Leva A (2026-11-28). O monóculo da Lupa fica no olho DIREITO do Tung (o da esquerda da tela, de frente): de lado ele só aparece
  // quando o Tung olha para a direita (o olho que aparece é o direito). Virado para a esquerda o olho é o outro, e de costas não há
  // rosto: sem camada. Como o chifre, tem imagem por personagem (a cabeça do Sabor e a do God ficam mais baixas).
  // (por isso não existe lupa-esquerda.png).
  lupa: {
    slot: 'rosto',
    perCharacter: true,
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/lupa-baixo.png', position: 'frente' },
      left: null,
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/lupa-direita.png', position: 'frente' },
      up: null,
    },
  },
  // O aro do Bambolê é igual nas quatro direções: as mesmas duas imagens (a de cima do aro atrás do corpo, a de baixo na frente)
  bambole: {
    slot: 'cintura',
    layers: {
      down: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/bambole-atras.png', position: 'atras' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/bambole-frente.png', position: 'frente' },
      ],
      left: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/bambole-atras.png', position: 'atras' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/bambole-frente.png', position: 'frente' },
      ],
      right: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/bambole-atras.png', position: 'atras' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/bambole-frente.png', position: 'frente' },
      ],
      up: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/bambole-atras.png', position: 'atras' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/bambole-frente.png', position: 'frente' },
      ],
    },
  },
  // A luva de espuma cobre a ponta do bastão e gira com ele (como o anel do Rolo de Bronze)
  'macarrao-de-piscina': {
    slot: 'bastao',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/macarrao-de-piscina-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/macarrao-de-piscina-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/macarrao-de-piscina-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/macarrao-de-piscina-cima.png', position: 'frente' },
    },
  },
  // Como a Concha: preso nas costas, com o garfo por cima do ombro (de frente e de lado atrás do tronco; de costas, na frente)
  estilingue: {
    slot: 'costas',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/estilingue-baixo.png', position: 'atras' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/estilingue-esquerda.png', position: 'atras' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/estilingue-direita.png', position: 'atras' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/estilingue-cima.png', position: 'frente' },
    },
  },
  // Tênis de Mola (leva A): um tênis para cada pé, no slot `pes`, desenhado entre as pernas e o tronco
  'tenis-de-mola': {
    slot: 'pes',
    layers: {
      down: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/tenis-de-mola-baixo-esquerdo.png', position: 'sapatos', foot: 'left' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/tenis-de-mola-baixo-direito.png', position: 'sapatos', foot: 'right' },
      ],
      left: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/tenis-de-mola-esquerda-esquerdo.png', position: 'sapatos', foot: 'left' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/tenis-de-mola-esquerda-direito.png', position: 'sapatos', foot: 'right' },
      ],
      right: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/tenis-de-mola-direita-esquerdo.png', position: 'sapatos', foot: 'left' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/tenis-de-mola-direita-direito.png', position: 'sapatos', foot: 'right' },
      ],
      up: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/tenis-de-mola-cima-esquerdo.png', position: 'sapatos', foot: 'left' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/tenis-de-mola-cima-direito.png', position: 'sapatos', foot: 'right' },
      ],
    },
  },
  // Leva B (2026-11-28), itens da Sala do Chefe. O Capuz do Assassino cobre o alto da cabeça e, como o chifre, tem imagem por personagem
  // (perCharacter). O Retrovisor é preso nas costas, como o Estilingue; a banana do Bumerangue vai enfiada no cinto (slot cintura,
  // o mesmo do Bambolê: os dois trocam o golpe); a concha da Colher de Pau cobre a ponta do bastão, como a luva do Macarrão.
  // O Coco do Patapim fica sem camada (só o ícone e o efeito).
  'capuz-do-assassino': {
    slot: 'cabeca',
    perCharacter: true,
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/capuz-do-assassino-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/capuz-do-assassino-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/capuz-do-assassino-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/capuz-do-assassino-cima.png', position: 'frente' },
    },
  },
  'sapatilha-de-ponta': {
    slot: 'pes',
    layers: {
      down: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapatilha-de-ponta-baixo-esquerdo.png', position: 'sapatos', foot: 'left' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapatilha-de-ponta-baixo-direito.png', position: 'sapatos', foot: 'right' },
      ],
      left: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapatilha-de-ponta-esquerda-esquerdo.png', position: 'sapatos', foot: 'left' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapatilha-de-ponta-esquerda-direito.png', position: 'sapatos', foot: 'right' },
      ],
      right: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapatilha-de-ponta-direita-esquerdo.png', position: 'sapatos', foot: 'left' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapatilha-de-ponta-direita-direito.png', position: 'sapatos', foot: 'right' },
      ],
      up: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapatilha-de-ponta-cima-esquerdo.png', position: 'sapatos', foot: 'left' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapatilha-de-ponta-cima-direito.png', position: 'sapatos', foot: 'right' },
      ],
    },
  },
  retrovisor: {
    slot: 'costas',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/retrovisor-baixo.png', position: 'atras' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/retrovisor-esquerda.png', position: 'atras' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/retrovisor-direita.png', position: 'atras' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/retrovisor-cima.png', position: 'frente' },
    },
  },
  'bumerangue-de-banana': {
    slot: 'cintura',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/bumerangue-de-banana-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/bumerangue-de-banana-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/bumerangue-de-banana-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/bumerangue-de-banana-cima.png', position: 'frente' },
    },
  },
  'colher-de-pau': {
    slot: 'bastao',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/colher-de-pau-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/colher-de-pau-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/colher-de-pau-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/colher-de-pau-cima.png', position: 'frente' },
    },
  },
  // Leva C (2026-12-01), itens da Sala do God. As Asas de Querubim ficam nas costas (de frente e de lado, atras do corpo; de costas,
  // na frente) e GANHAM o slot das costas de qualquer outro item (quem voa tem de mostrar as asas, veja getVisibleItems). O God ja tem
  // as dele: hiddenFor o esconde. A Auréola flutua em cima da cabeca e, como o chifre, tem imagem por personagem (perCharacter). O Sino
  // fica pendurado no cinto (slot cintura, o mesmo do Bambole). Pao Bento, Pomba, Estrela-Guia e Vitral ficam sem camada.
  'asas-de-querubim': {
    slot: 'costas',
    hiddenFor: ['tung-tung-god'],
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/asas-de-querubim-baixo.png', frames: flapFrames('asas-de-querubim', 'baixo'), position: 'atras' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/asas-de-querubim-esquerda.png', frames: flapFrames('asas-de-querubim', 'esquerda'), position: 'atras' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/asas-de-querubim-direita.png', frames: flapFrames('asas-de-querubim', 'direita'), position: 'atras' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/asas-de-querubim-cima.png', frames: flapFrames('asas-de-querubim', 'cima'), position: 'frente' },
    },
  },
  aureola: {
    slot: 'cabeca',
    perCharacter: true,
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/aureola-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/aureola-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/aureola-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/aureola-cima.png', position: 'frente' },
    },
  },
  sino: {
    slot: 'cintura',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/sino-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/sino-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/sino-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/sino-cima.png', position: 'frente' },
    },
  },
  // Leva D (2026-12-01), itens da Sala do Pacto. As Asas do Bombardiro funcionam como as de Querubim (voam, batem as asas, ganham o slot das
  // costas e o God não as mostra). Os cravos do Bastão Cravado e a capa de vidro do Taco de Vidro ficam no bastão (slot bastao); a Coroa
  // de Espinhos flutua na cabeça e, como o chifre e a Auréola, tem imagem por personagem (perCharacter). Os outros itens do Pacto
  // ficam sem camada.
  'asas-do-bombardiro': {
    slot: 'costas',
    hiddenFor: ['tung-tung-god'],
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/asas-do-bombardiro-baixo.png', frames: flapFrames('asas-do-bombardiro', 'baixo'), position: 'atras' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/asas-do-bombardiro-esquerda.png', frames: flapFrames('asas-do-bombardiro', 'esquerda'), position: 'atras' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/asas-do-bombardiro-direita.png', frames: flapFrames('asas-do-bombardiro', 'direita'), position: 'atras' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/asas-do-bombardiro-cima.png', frames: flapFrames('asas-do-bombardiro', 'cima'), position: 'frente' },
    },
  },
  'bastao-cravado': {
    slot: 'bastao',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/bastao-cravado-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/bastao-cravado-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/bastao-cravado-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/bastao-cravado-cima.png', position: 'frente' },
    },
  },
  'taco-de-vidro': {
    slot: 'bastao',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/taco-de-vidro-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/taco-de-vidro-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/taco-de-vidro-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/taco-de-vidro-cima.png', position: 'frente' },
    },
  },
  'coroa-de-espinhos': {
    slot: 'cabeca',
    perCharacter: true,
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/coroa-de-espinhos-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/coroa-de-espinhos-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/coroa-de-espinhos-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/coroa-de-espinhos-cima.png', position: 'frente' },
    },
  },
  'elixir-eletrico': {
    slot: 'costas',
    layers: {
      down: null,
      // De lado, a imagem foi desenhada na nuca (atrás da cabeça). O Victor quis o Elixir nas costas (2026-11-26), então o
      // jogo desce a camada até o tronco (shift) e a desenha na frente do corpo: atrás do corpo ele sumia no Sabor (preto
      // sobre preto) e no God (atrás das asas). Para ajustar, mexa só no shift.
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/elixir-eletrico-esquerda.png', position: 'frente', shift: [-32, 85] },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/elixir-eletrico-direita.png', position: 'frente', shift: [32, 85] },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/elixir-eletrico-cima.png', position: 'frente' },
    },
  },
  // Loja (2026-12-01): o campo magnético do Ímã é uma aura no chão (igual nas 4 direções), a garrafa fica pendurada no quadril
  // e o guarda-chuva fechado vai preso nas costas, na diagonal (como a concha). A Seringa de Trembolona não tem camada: o que se vê é o Tung maior.
  'ima-de-geladeira': {
    slot: 'aura',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/ima-de-geladeira-aura.png', position: 'aura' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/ima-de-geladeira-aura.png', position: 'aura' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/ima-de-geladeira-aura.png', position: 'aura' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/ima-de-geladeira-aura.png', position: 'aura' },
    },
  },
  'garrafa-termica': {
    slot: 'cintura',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/garrafa-termica-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/garrafa-termica-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/garrafa-termica-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/garrafa-termica-cima.png', position: 'frente' },
    },
  },
  'guarda-chuva': {
    slot: 'costas',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/guarda-chuva-baixo.png', position: 'atras' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/guarda-chuva-esquerda.png', position: 'atras' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/guarda-chuva-direita.png', position: 'atras' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/guarda-chuva-cima.png', position: 'frente' },
    },
  },
  // Adega e Palco (2026-12-01): Lanterna, Saca-Rolhas, Ampulheta, Pandeiro e Gorgonzola pendurados no quadril (slot cintura, como a garrafa
  // térmica e o bambolê); Guitarra, Megafone e Barril presos nas costas na diagonal (como o guarda-chuva e a concha); o Sapato de Sapateado
  // nos pés (um por pé, como os tênis) e as luzes do Globo de Espelho no chão (slot aura). Quem disputa o slot segue a regra de raridade.
  lanterna: {
    slot: 'cintura',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/lanterna-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/lanterna-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/lanterna-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/lanterna-cima.png', position: 'frente' },
    },
  },
  'saca-rolhas': {
    slot: 'cintura',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/saca-rolhas-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/saca-rolhas-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/saca-rolhas-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/saca-rolhas-cima.png', position: 'frente' },
    },
  },
  ampulheta: {
    slot: 'cintura',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/ampulheta-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/ampulheta-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/ampulheta-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/ampulheta-cima.png', position: 'frente' },
    },
  },
  pandeiro: {
    slot: 'cintura',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/pandeiro-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/pandeiro-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/pandeiro-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/pandeiro-cima.png', position: 'frente' },
    },
  },
  gorgonzola: {
    slot: 'cintura',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/gorgonzola-baixo.png', position: 'frente' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/gorgonzola-esquerda.png', position: 'frente' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/gorgonzola-direita.png', position: 'frente' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/gorgonzola-cima.png', position: 'frente' },
    },
  },
  guitarra: {
    slot: 'costas',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/guitarra-baixo.png', position: 'atras' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/guitarra-esquerda.png', position: 'atras' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/guitarra-direita.png', position: 'atras' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/guitarra-cima.png', position: 'frente' },
    },
  },
  megafone: {
    slot: 'costas',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/megafone-baixo.png', position: 'atras' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/megafone-esquerda.png', position: 'atras' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/megafone-direita.png', position: 'atras' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/megafone-cima.png', position: 'frente' },
    },
  },
  barril: {
    slot: 'costas',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/barril-baixo.png', position: 'atras' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/barril-esquerda.png', position: 'atras' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/barril-direita.png', position: 'atras' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/barril-cima.png', position: 'frente' },
    },
  },
  espumante: {
    slot: 'costas',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/espumante-baixo.png', position: 'atras' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/espumante-esquerda.png', position: 'atras' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/espumante-direita.png', position: 'atras' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/espumante-cima.png', position: 'frente' },
    },
  },
  'globo-de-espelho': {
    slot: 'aura',
    layers: {
      down: { path: '/sprites/characters/tung-tung-sahur/aparencia/globo-de-espelho-aura.png', position: 'aura' },
      left: { path: '/sprites/characters/tung-tung-sahur/aparencia/globo-de-espelho-aura.png', position: 'aura' },
      right: { path: '/sprites/characters/tung-tung-sahur/aparencia/globo-de-espelho-aura.png', position: 'aura' },
      up: { path: '/sprites/characters/tung-tung-sahur/aparencia/globo-de-espelho-aura.png', position: 'aura' },
    },
  },
  'sapato-de-sapateado': {
    slot: 'pes',
    layers: {
      down: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapato-de-sapateado-baixo-esquerdo.png', position: 'sapatos', foot: 'left' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapato-de-sapateado-baixo-direito.png', position: 'sapatos', foot: 'right' },
      ],
      left: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapato-de-sapateado-esquerda-esquerdo.png', position: 'sapatos', foot: 'left' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapato-de-sapateado-esquerda-direito.png', position: 'sapatos', foot: 'right' },
      ],
      right: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapato-de-sapateado-direita-esquerdo.png', position: 'sapatos', foot: 'left' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapato-de-sapateado-direita-direito.png', position: 'sapatos', foot: 'right' },
      ],
      up: [
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapato-de-sapateado-cima-esquerdo.png', position: 'sapatos', foot: 'left' },
        { path: '/sprites/characters/tung-tung-sahur/aparencia/sapato-de-sapateado-cima-direito.png', position: 'sapatos', foot: 'right' },
      ],
    },
  },
}

// As camadas de um item numa direção, sempre como lista: [] se ele não aparece nessa direção (null), uma só camada, ou
// várias (o Bambolê)
export function getLayerList(item, direction) {
  const layers = item.layers[direction]
  if (!layers) return []
  return Array.isArray(layers) ? layers : [layers]
}

// Caminho da imagem de uma camada: o do Sahur, ou o da pasta do personagem nos itens perCharacter
export function getAppearancePath(layer, item, characterId) {
  if (!item.perCharacter) return layer.path
  return layer.path.replace('/sprites/characters/tung-tung-sahur', getCharacterFolder(characterId))
}

// Âncoras medidas no Tung (12 quadros do andar, 8 do ataque e 4 do dano, por direção)
export const APPEARANCE_ANCHORS = {
  down: {
    // feet: deslocamento horizontal [pé esquerdo, pé direito] em px da célula de cada quadro das pernas (0 a 11 = o andar; 12 = parado),
    // em relação ao parado. Medido em pernas.png (medir_pes.py): os pés nunca sobem, só andam para os lados.
    feet: [[0, 0], [1, 0], [6, 0], [6, 0], [6, 0], [1, 0], [0, 0], [0, -1], [0, -6], [0, -6], [0, -6], [0, -1], [0, 0]],
    walk: [
      { head: [0, 0], batRing: [240.2, 213.9], batAngle: -137.8 },
      { head: [1, -2], batRing: [233.3, 220.8], batAngle: -134.2 },
      { head: [3, -4], batRing: [237.3, 215.8], batAngle: -130.8 },
      { head: [3, -5], batRing: [236.6, 215.6], batAngle: -129.9 },
      { head: [3, -4], batRing: [237.3, 215.8], batAngle: -130.8 },
      { head: [1, -2], batRing: [233.3, 220.8], batAngle: -134.2 },
      { head: [0, 0], batRing: [240.2, 213.9], batAngle: -137.8 },
      { head: [-1, -2], batRing: [242.1, 208.2], batAngle: -141.8 },
      { head: [-3, -4], batRing: [242.4, 203.1], batAngle: -144.7 },
      { head: [-3, -5], batRing: [243.1, 200.5], batAngle: -145.8 },
      { head: [-3, -4], batRing: [242.4, 203.1], batAngle: -144.7 },
      { head: [-2, -3], batRing: [241.1, 207.2], batAngle: -141.8 },
    ],
    walkBody: [[0, 0], [0, -1], [0, -4], [0, -6], [0, -5], [0, -1], [0, 0], [0, -1], [0, -4], [0, -6], [0, -4], [0, -2]],
    attackHead: [[0, -3], [0, -6], [0, 2], [0, 5], [0, 7], [0, 5], [0, 2], [0, 0]],
    hurtHead: [[0, -4], [0, -8], [0, -4], [0, 0]],
    shoulder: [184, 167],
    attackBat: [[-17, 9.5, -35.3], null, [-34, 27, -14.2], [-34, 30, 30.8], [-34, 32, 75.8], [-34, 30, 125.8], null, [0, 0, 0]],
  },
  left: {
    // feet: deslocamento horizontal [pé esquerdo, pé direito] em px da célula de cada quadro das pernas (0 a 11 = o andar; 12 = parado),
    // em relação ao parado. Medido em pernas.png (medir_pes.py): os pés nunca sobem, só andam para os lados.
    feet: [[-21, 21], [-12, 15], [-3, 3], [9, -15], [-2, -3], [-15, 6], [-18, 15], [-9, 12], [3, -1], [12, -9], [-5, 0], [-18, 9], [0, 0]],
    walk: [
      { head: [0, 0], batRing: [246.1, 160.8], batAngle: 141.9 },
      { head: [0, -1], batRing: [246.5, 163.0], batAngle: 144.3 },
      { head: [0, -3], batRing: [247.1, 163.4], batAngle: 146.0 },
      { head: [0, -3], batRing: [247.9, 164.1], batAngle: 146.8 },
      { head: [0, -3], batRing: [247.1, 163.4], batAngle: 146.0 },
      { head: [0, -1], batRing: [246.5, 163.0], batAngle: 144.3 },
      { head: [0, 0], batRing: [246.1, 160.8], batAngle: 141.9 },
      { head: [0, -1], batRing: [245.9, 160.7], batAngle: 139.1 },
      { head: [0, -3], batRing: [245.4, 158.3], batAngle: 137.3 },
      { head: [0, -3], batRing: [244.5, 152.4], batAngle: 136.9 },
      { head: [0, -3], batRing: [245.4, 158.3], batAngle: 137.3 },
      { head: [0, -2], batRing: [245.9, 159.7], batAngle: 139.1 },
    ],
    walkBody: [[0, 0], [0, -1], [0, -4], [0, -5], [0, -4], [0, -1], [0, 0], [0, -1], [0, -4], [0, -5], [0, -4], [0, -1]],
    attackHead: [[3, 0], [6, 0], [-2, 0], [-5, 0], [-7, 0], [-5, 0], [-2, 0], [0, 0]],
    hurtHead: [[5, 0], [18, 18], [15, 4], [0, 0]],
    shoulder: [181, 180],
    attackBat: [[-26.5, 6, 28.6], [-53, 12, 52], [-61, 12, 102], [-64, 12, 152], [-66, 12, 202], null, null, [0, 0, 0]],
  },
  right: {
    // feet: deslocamento horizontal [pé esquerdo, pé direito] em px da célula de cada quadro das pernas (0 a 11 = o andar; 12 = parado),
    // em relação ao parado. Medido em pernas.png (medir_pes.py): os pés nunca sobem, só andam para os lados.
    feet: [[-10, 6], [-17, 12], [-3, 0], [12, -9], [3, 0], [-6, 12], [-18, 18], [-12, 6], [0, -3], [9, -12], [0, 5], [-12, 18], [0, 0]],
    walk: [
      { head: [0, 0], batRing: [39.4, 159.6], batAngle: 31.8 },
      { head: [0, -1], batRing: [39.8, 155.6], batAngle: 34.4 },
      { head: [0, -3], batRing: [39.3, 154.3], batAngle: 36.6 },
      { head: [0, -3], batRing: [39.0, 156.6], batAngle: 37.5 },
      { head: [0, -3], batRing: [39.3, 154.3], batAngle: 36.6 },
      { head: [0, -1], batRing: [39.8, 155.6], batAngle: 34.4 },
      { head: [0, 0], batRing: [39.4, 159.6], batAngle: 31.8 },
      { head: [0, -1], batRing: [38.9, 162.8], batAngle: 29.5 },
      { head: [0, -3], batRing: [39.1, 167.3], batAngle: 28.2 },
      { head: [0, -3], batRing: [39.3, 169.1], batAngle: 27.6 },
      { head: [0, -3], batRing: [39.1, 167.3], batAngle: 28.2 },
      { head: [0, -2], batRing: [38.9, 161.8], batAngle: 29.5 },
    ],
    walkBody: [[0, 0], [0, -1], [0, -4], [0, -5], [0, -4], [0, -1], [0, 0], [0, -1], [0, -4], [0, -5], [0, -4], [0, -1]],
    attackHead: [[-3, 0], [-6, 0], [2, 0], [5, 0], [7, 0], [5, 0], [2, 0], [0, 0]],
    hurtHead: [[-4, 0], [-18, 16], [-12, 3], [0, 0]],
    shoulder: [116, 165],
    attackBat: [[26, 13.5, -22.3], [52, 27, 319.5], [60, 27, 269.5], [63, 27, 219.5], [65, 27, 169.5], null, null, [0, 0, 0]],
  },
  up: {
    // feet: deslocamento horizontal [pé esquerdo, pé direito] em px da célula de cada quadro das pernas (0 a 11 = o andar; 12 = parado),
    // em relação ao parado. Medido em pernas.png (medir_pes.py): os pés nunca sobem, só andam para os lados.
    feet: [[-1, 2], [0, 2], [5, 2], [5, 2], [5, 2], [0, 2], [-1, 2], [-1, 1], [-1, -4], [-1, -4], [-1, -4], [-1, 1], [0, 0]],
    walk: [
      { head: [0, 0], batRing: [242.4, 155.3], batAngle: 137.2 },
      { head: [1, -2], batRing: [244.3, 158.0], batAngle: 141.4 },
      { head: [3, -4], batRing: [245.5, 158.0], batAngle: 144.4 },
      { head: [3, -5], batRing: [246.2, 158.5], batAngle: 145.7 },
      { head: [3, -4], batRing: [245.5, 158.0], batAngle: 144.4 },
      { head: [1, -2], batRing: [244.3, 158.0], batAngle: 141.4 },
      { head: [0, 0], batRing: [242.4, 155.3], batAngle: 137.2 },
      { head: [-1, -2], batRing: [241.2, 150.1], batAngle: 131.1 },
      { head: [-3, -4], batRing: [239.5, 147.2], batAngle: 127.0 },
      { head: [-3, -5], batRing: [239.0, 143.5], batAngle: 125.6 },
      { head: [-3, -4], batRing: [239.5, 147.2], batAngle: 127.0 },
      { head: [-2, -3], batRing: [240.5, 149.3], batAngle: 130.2 },
    ],
    walkBody: [[0, 0], [0, -1], [0, -4], [0, -6], [0, -5], [0, -1], [0, 0], [0, -1], [0, -4], [0, -6], [0, -4], [0, -2]],
    attackHead: [[0, 3], [0, 6], [0, -2], [0, -5], [0, -7], [0, -5], [0, -2], [0, 0]],
    hurtHead: [[0, 4], [0, 8], [0, 4], [0, 0]],
    shoulder: [187, 165],
    attackBat: [null, null, [-37, -123, 247.6], [-37, -126, 289.6], [-37, -128, 331.6], null, null, [0, 0, 0]],
  },
}
