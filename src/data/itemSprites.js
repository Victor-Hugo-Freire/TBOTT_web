// Sprites dos itens (issues #17 e #19) e dos consumíveis.
// Itens: public/sprites/items/<id>/. Consumíveis: public/sprites/items/consumables/<id>/.
// - path: folha do item numa camada só (o pedestal vem de roomSprites.js: depois da escala, a mesma célula de 300x384
//   e os pés no mesmo ponto)
// - icon: imagem parada do item, sem grade
// - variants: outras folhas da mesma entidade (efeito visual do item, porta trancada do garfo, grupos e preço do grão)
// A animação "coleta" já traz as faíscas do brilho de coleta.

// ATENÇÃO, convenção diferente do protagonista (characterSprites.js):
// - no protagonista, linha = direção (down, left, right, up) e coluna = quadro;
// - aqui, linha = ANIMAÇÃO (animations.<nome>.row) e coluna = quadro. A vista é de frente;
//   para o outro lado, espelhar na horizontal. Linhas "-lado" são a vista de lado olhando para a direita.
// Cada animação: row (linha da folha), frames (quantos quadros usa, a partir da coluna 0),
// durations (ms de cada quadro), hitFrames (quadros em que o golpe acerta, se houver) e
// emits ({ frame, effect }: quadro em que nasce um efeito de effectSprites.js, se houver).
// Pivô: os pés ficam em (feetX, frameHeight - feetPadding) da célula, iguais em todos os quadros.
// Escala: frameWidth, frameHeight, feetX e feetPadding estão em pixels do ARQUIVO. Com scale: 3 o arquivo é a
// versão @1x (1 px por pixel da grade da arte, 9x menos memória): desenhe 3x maior com imageSmoothingEnabled = false,
// que o resultado é idêntico, pixel a pixel, à folha grande. Os <id>.json ao lado dos PNGs estão em pixels da folha grande (3x).
// Gerado a partir desses <id>.json. Nenhuma tela usa estes dados ainda.

// Chave = id do item (nomes da renomeação v2)
export const ITEM_SPRITES = {
  'batuta-do-maestro': {
    id: 'batuta-do-maestro',
    path: '/sprites/items/batuta-do-maestro/batuta-do-maestro.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/batuta-do-maestro/batuta-do-maestro-icone.png',
    variants: {
      'notas-no-ritmo': {
        id: 'batuta-do-maestro-notas-no-ritmo',
        path: '/sprites/items/batuta-do-maestro/batuta-do-maestro-notas-no-ritmo.png',
        scale: 3,
        frameWidth: 64,
        frameHeight: 48,
        framesPerRow: 6,
        animations: {
          'notas-no-ritmo': { row: 0, frames: 6, durations: [90, 90, 90, 90, 90, 90] },
        },
      },
    },
  },
  'cafe-duplo': {
    id: 'cafe-duplo',
    path: '/sprites/items/cafe-duplo/cafe-duplo.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/cafe-duplo/cafe-duplo-icone.png',
    variants: {
      'vapor-de-cafe': {
        id: 'cafe-duplo-vapor-de-cafe',
        path: '/sprites/items/cafe-duplo/cafe-duplo-vapor-de-cafe.png',
        scale: 3,
        frameWidth: 36,
        frameHeight: 36,
        framesPerRow: 5,
        animations: {
          'vapor-de-cafe': { row: 0, frames: 5, durations: [90, 90, 90, 90, 90] },
        },
      },
    },
  },
  'caldo-da-mamae': {
    id: 'caldo-da-mamae',
    path: '/sprites/items/caldo-da-mamae/caldo-da-mamae.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/caldo-da-mamae/caldo-da-mamae-icone.png',
    variants: {
      'escudo-de-vapor': {
        id: 'caldo-da-mamae-escudo-de-vapor',
        path: '/sprites/items/caldo-da-mamae/caldo-da-mamae-escudo-de-vapor.png',
        scale: 3,
        frameWidth: 100,
        frameHeight: 44,
        framesPerRow: 6,
        animations: {
          'escudo-de-vapor': { row: 0, frames: 6, durations: [110, 110, 110, 110, 110, 110] },
        },
      },
    },
  },
  'chifre-da-sorte': {
    id: 'chifre-da-sorte',
    path: '/sprites/items/chifre-da-sorte/chifre-da-sorte.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/chifre-da-sorte/chifre-da-sorte-icone.png',
    variants: {
      'brilho-da-sorte': {
        id: 'chifre-da-sorte-brilho-da-sorte',
        path: '/sprites/items/chifre-da-sorte/chifre-da-sorte-brilho-da-sorte.png',
        scale: 3,
        frameWidth: 40,
        frameHeight: 40,
        framesPerRow: 5,
        animations: {
          'brilho-da-sorte': { row: 0, frames: 5, durations: [70, 70, 70, 70, 70] },
        },
      },
    },
  },
  'concha-longa': {
    id: 'concha-longa',
    path: '/sprites/items/concha-longa/concha-longa.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/concha-longa/concha-longa-icone.png',
    variants: {
      'poca-de-molho': {
        id: 'concha-longa-poca-de-molho',
        path: '/sprites/items/concha-longa/concha-longa-poca-de-molho.png',
        scale: 3,
        frameWidth: 64,
        frameHeight: 28,
        framesPerRow: 4,
        animations: {
          'poca-de-molho': { row: 0, frames: 4, durations: [120, 120, 120, 120] },
        },
      },
    },
  },
  'dente-de-tubarao': {
    id: 'dente-de-tubarao',
    path: '/sprites/items/dente-de-tubarao/dente-de-tubarao.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/dente-de-tubarao/dente-de-tubarao-icone.png',
    variants: {
      mordida: {
        id: 'dente-de-tubarao-mordida',
        path: '/sprites/items/dente-de-tubarao/dente-de-tubarao-mordida.png',
        scale: 3,
        frameWidth: 48,
        frameHeight: 40,
        framesPerRow: 5,
        animations: {
          mordida: { row: 0, frames: 5, durations: [50, 50, 60, 70, 70] },
        },
      },
    },
  },
  'elixir-eletrico': {
    id: 'elixir-eletrico',
    path: '/sprites/items/elixir-eletrico/elixir-eletrico.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/elixir-eletrico/elixir-eletrico-icone.png',
    variants: {
      faisca: {
        id: 'elixir-eletrico-faisca',
        path: '/sprites/items/elixir-eletrico/elixir-eletrico-faisca.png',
        scale: 3,
        frameWidth: 64,
        frameHeight: 64,
        framesPerRow: 6,
        animations: {
          faisca: { row: 0, frames: 6, durations: [30, 40, 50, 40, 30, 30] },
        },
      },
    },
  },
  mucarela: {
    id: 'mucarela',
    path: '/sprites/items/mucarela/mucarela.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/mucarela/mucarela-icone.png',
    variants: {
      'fios-de-queijo': {
        id: 'mucarela-fios-de-queijo',
        path: '/sprites/items/mucarela/mucarela-fios-de-queijo.png',
        scale: 3,
        frameWidth: 64,
        frameHeight: 32,
        framesPerRow: 5,
        animations: {
          'fios-de-queijo': { row: 0, frames: 5, durations: [80, 80, 80, 80, 80] },
        },
      },
    },
  },
  estalinhos: {
    id: 'estalinhos',
    path: '/sprites/items/estalinhos/estalinhos.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/estalinhos/estalinhos-icone.png',
    variants: {
      estalo: {
        id: 'estalinhos-estalo',
        path: '/sprites/items/estalinhos/estalinhos-estalo.png',
        scale: 3,
        frameWidth: 56,
        frameHeight: 44,
        framesPerRow: 5,
        animations: {
          estalo: { row: 0, frames: 5, durations: [60, 60, 60, 60, 60] },
        },
      },
    },
  },
  'parmesao-curado': {
    id: 'parmesao-curado',
    path: '/sprites/items/parmesao-curado/parmesao-curado.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/parmesao-curado/parmesao-curado-icone.png',
    variants: {
      lascas: {
        id: 'parmesao-curado-lascas',
        path: '/sprites/items/parmesao-curado/parmesao-curado-lascas.png',
        scale: 3,
        frameWidth: 56,
        frameHeight: 44,
        framesPerRow: 5,
        animations: {
          lascas: { row: 0, frames: 5, durations: [60, 60, 60, 60, 60] },
        },
      },
    },
  },
  'rolo-de-bronze': {
    id: 'rolo-de-bronze',
    path: '/sprites/items/rolo-de-bronze/rolo-de-bronze.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/rolo-de-bronze/rolo-de-bronze-icone.png',
    variants: {
      'impacto-de-bronze': {
        id: 'rolo-de-bronze-impacto-de-bronze',
        path: '/sprites/items/rolo-de-bronze/rolo-de-bronze-impacto-de-bronze.png',
        scale: 3,
        frameWidth: 80,
        frameHeight: 40,
        framesPerRow: 5,
        animations: {
          'impacto-de-bronze': { row: 0, frames: 5, durations: [70, 70, 70, 70, 70] },
        },
      },
    },
  },
  achocolatado: {
    id: 'achocolatado',
    path: '/sprites/items/achocolatado/achocolatado.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/achocolatado/achocolatado-icone.png',
    variants: {
      'po-de-cacau': {
        id: 'achocolatado-po-de-cacau',
        path: '/sprites/items/achocolatado/achocolatado-po-de-cacau.png',
        scale: 3,
        frameWidth: 48,
        frameHeight: 40,
        framesPerRow: 6,
        animations: {
          'po-de-cacau': { row: 0, frames: 6, durations: [100, 100, 100, 100, 100, 100] },
        },
      },
    },
  },
  bambole: {
    id: 'bambole',
    path: '/sprites/items/bambole/bambole.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/bambole/bambole-icone.png',
    variants: {
      giro: {
        id: 'bambole-giro',
        path: '/sprites/items/bambole/bambole-giro.png',
        scale: 3,
        frameWidth: 80,
        frameHeight: 80,
        framesPerRow: 5,
        animations: {
          giro: { row: 0, frames: 5, durations: [50, 50, 50, 50, 50] },
        },
      },
    },
  },
  estilingue: {
    id: 'estilingue',
    path: '/sprites/items/estilingue/estilingue.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/estilingue/estilingue-icone.png',
    variants: {
      pedrada: {
        id: 'estilingue-pedrada',
        path: '/sprites/items/estilingue/estilingue-pedrada.png',
        scale: 3,
        frameWidth: 40,
        frameHeight: 32,
        framesPerRow: 4,
        animations: {
          pedrada: { row: 0, frames: 4, durations: [70, 70, 70, 70] },
        },
      },
    },
  },
  'tenis-de-mola': {
    id: 'tenis-de-mola',
    path: '/sprites/items/tenis-de-mola/tenis-de-mola.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/tenis-de-mola/tenis-de-mola-icone.png',
    variants: {
      mola: {
        id: 'tenis-de-mola-mola',
        path: '/sprites/items/tenis-de-mola/tenis-de-mola-mola.png',
        scale: 3,
        frameWidth: 48,
        frameHeight: 36,
        framesPerRow: 5,
        animations: {
          mola: { row: 0, frames: 5, durations: [60, 60, 60, 60, 60] },
        },
      },
    },
  },
  marmita: {
    id: 'marmita',
    path: '/sprites/items/marmita/marmita.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/marmita/marmita-icone.png',
    variants: {
      cura: {
        id: 'marmita-cura',
        path: '/sprites/items/marmita/marmita-cura.png',
        scale: 3,
        frameWidth: 48,
        frameHeight: 56,
        framesPerRow: 5,
        animations: {
          cura: { row: 0, frames: 5, durations: [80, 80, 80, 80, 80] },
        },
      },
    },
  },
  'macarrao-de-piscina': {
    id: 'macarrao-de-piscina',
    path: '/sprites/items/macarrao-de-piscina/macarrao-de-piscina.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/macarrao-de-piscina/macarrao-de-piscina-icone.png',
    variants: {
      espuma: {
        id: 'macarrao-de-piscina-espuma',
        path: '/sprites/items/macarrao-de-piscina/macarrao-de-piscina-espuma.png',
        scale: 3,
        frameWidth: 44,
        frameHeight: 36,
        framesPerRow: 5,
        animations: {
          espuma: { row: 0, frames: 5, durations: [60, 60, 60, 60, 60] },
        },
      },
    },
  },
  dicionario: {
    id: 'dicionario',
    path: '/sprites/items/dicionario/dicionario.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/dicionario/dicionario-icone.png',
    variants: {
      folhas: {
        id: 'dicionario-folhas',
        path: '/sprites/items/dicionario/dicionario-folhas.png',
        scale: 3,
        frameWidth: 48,
        frameHeight: 40,
        framesPerRow: 5,
        animations: {
          folhas: { row: 0, frames: 5, durations: [70, 70, 70, 70, 70] },
        },
      },
    },
  },
  lupa: {
    id: 'lupa',
    path: '/sprites/items/lupa/lupa.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/lupa/lupa-icone.png',
    variants: {
      critico: {
        id: 'lupa-critico',
        path: '/sprites/items/lupa/lupa-critico.png',
        scale: 3,
        frameWidth: 56,
        frameHeight: 48,
        framesPerRow: 5,
        animations: {
          critico: { row: 0, frames: 5, durations: [60, 60, 60, 60, 60] },
        },
      },
    },
  },
  retrovisor: {
    id: 'retrovisor',
    path: '/sprites/items/retrovisor/retrovisor.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/retrovisor/retrovisor-icone.png',
    variants: {
      reflexo: {
        id: 'retrovisor-reflexo',
        path: '/sprites/items/retrovisor/retrovisor-reflexo.png',
        scale: 3,
        frameWidth: 56,
        frameHeight: 48,
        framesPerRow: 5,
        animations: {
          reflexo: { row: 0, frames: 5, durations: [60, 60, 60, 60, 60] },
        },
      },
    },
  },
  'bumerangue-de-banana': {
    id: 'bumerangue-de-banana',
    path: '/sprites/items/bumerangue-de-banana/bumerangue-de-banana.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/bumerangue-de-banana/bumerangue-de-banana-icone.png',
    variants: {
      cascas: {
        id: 'bumerangue-de-banana-cascas',
        path: '/sprites/items/bumerangue-de-banana/bumerangue-de-banana-cascas.png',
        scale: 3,
        frameWidth: 48,
        frameHeight: 40,
        framesPerRow: 5,
        animations: {
          cascas: { row: 0, frames: 5, durations: [70, 70, 70, 70, 70] },
        },
      },
    },
  },
  'colher-de-pau': {
    id: 'colher-de-pau',
    path: '/sprites/items/colher-de-pau/colher-de-pau.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/colher-de-pau/colher-de-pau-icone.png',
    variants: {
      marca: {
        id: 'colher-de-pau-marca',
        path: '/sprites/items/colher-de-pau/colher-de-pau-marca.png',
        scale: 3,
        frameWidth: 40,
        frameHeight: 96,
        framesPerRow: 8,
        animations: {
          marca: { row: 0, frames: 8, durations: [250, 250, 250, 250, 250, 250, 250, 250] },
        },
      },
    },
  },
  'sapatilha-de-ponta': {
    id: 'sapatilha-de-ponta',
    path: '/sprites/items/sapatilha-de-ponta/sapatilha-de-ponta.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/sapatilha-de-ponta/sapatilha-de-ponta-icone.png',
    variants: {
      pirueta: {
        id: 'sapatilha-de-ponta-pirueta',
        path: '/sprites/items/sapatilha-de-ponta/sapatilha-de-ponta-pirueta.png',
        scale: 3,
        frameWidth: 64,
        frameHeight: 44,
        framesPerRow: 6,
        animations: {
          pirueta: { row: 0, frames: 6, durations: [25, 25, 25, 25, 25, 25] },
        },
      },
    },
  },
  'coco-do-patapim': {
    id: 'coco-do-patapim',
    path: '/sprites/items/coco-do-patapim/coco-do-patapim.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/coco-do-patapim/coco-do-patapim-icone.png',
    variants: {
      impacto: {
        id: 'coco-do-patapim-impacto',
        path: '/sprites/items/coco-do-patapim/coco-do-patapim-impacto.png',
        scale: 3,
        frameWidth: 64,
        frameHeight: 48,
        framesPerRow: 6,
        animations: {
          impacto: { row: 0, frames: 6, durations: [60, 60, 60, 60, 60, 60] },
        },
      },
    },
  },
  'capuz-do-assassino': {
    id: 'capuz-do-assassino',
    path: '/sprites/items/capuz-do-assassino/capuz-do-assassino.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/capuz-do-assassino/capuz-do-assassino-icone.png',
    variants: {
      emboscada: {
        id: 'capuz-do-assassino-emboscada',
        path: '/sprites/items/capuz-do-assassino/capuz-do-assassino-emboscada.png',
        scale: 3,
        frameWidth: 56,
        frameHeight: 48,
        framesPerRow: 5,
        animations: {
          emboscada: { row: 0, frames: 5, durations: [60, 60, 60, 60, 60] },
        },
      },
    },
  },
  'asas-de-querubim': {
    id: 'asas-de-querubim',
    path: '/sprites/items/asas-de-querubim/asas-de-querubim.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/asas-de-querubim/asas-de-querubim-icone.png',
    variants: {
      plumas: {
        id: 'asas-de-querubim-plumas',
        path: '/sprites/items/asas-de-querubim/asas-de-querubim-plumas.png',
        scale: 3,
        frameWidth: 48,
        frameHeight: 40,
        framesPerRow: 5,
        animations: {
          plumas: { row: 0, frames: 5, durations: [60, 60, 60, 60, 60] },
        },
      },
    },
  },
  aureola: {
    id: 'aureola',
    path: '/sprites/items/aureola/aureola.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/aureola/aureola-icone.png',
    variants: {
      toque: {
        id: 'aureola-toque',
        path: '/sprites/items/aureola/aureola-toque.png',
        scale: 3,
        frameWidth: 40,
        frameHeight: 40,
        framesPerRow: 5,
        animations: {
          toque: { row: 0, frames: 5, durations: [60, 60, 60, 60, 60] },
        },
      },
    },
  },
  'pao-bento': {
    id: 'pao-bento',
    path: '/sprites/items/pao-bento/pao-bento.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/pao-bento/pao-bento-icone.png',
    variants: {
      cura: {
        id: 'pao-bento-cura',
        path: '/sprites/items/pao-bento/pao-bento-cura.png',
        scale: 3,
        frameWidth: 48,
        frameHeight: 56,
        framesPerRow: 5,
        animations: {
          cura: { row: 0, frames: 5, durations: [80, 80, 80, 80, 80] },
        },
      },
    },
  },
  sino: {
    id: 'sino',
    path: '/sprites/items/sino/sino.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/sino/sino-icone.png',
    variants: {
      badalada: {
        id: 'sino-badalada',
        path: '/sprites/items/sino/sino-badalada.png',
        scale: 3,
        frameWidth: 64,
        frameHeight: 48,
        framesPerRow: 5,
        animations: {
          badalada: { row: 0, frames: 5, durations: [70, 70, 70, 70, 70] },
        },
      },
    },
  },
  'pomba-da-paz': {
    id: 'pomba-da-paz',
    path: '/sprites/items/pomba-da-paz/pomba-da-paz.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/pomba-da-paz/pomba-da-paz-icone.png',
    variants: {
      bicada: {
        id: 'pomba-da-paz-bicada',
        path: '/sprites/items/pomba-da-paz/pomba-da-paz-bicada.png',
        scale: 3,
        frameWidth: 40,
        frameHeight: 40,
        framesPerRow: 4,
        animations: {
          bicada: { row: 0, frames: 4, durations: [60, 60, 60, 60] },
        },
      },
    },
  },
  'estrela-guia': {
    id: 'estrela-guia',
    path: '/sprites/items/estrela-guia/estrela-guia.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/estrela-guia/estrela-guia-icone.png',
    variants: {
      estrelada: {
        id: 'estrela-guia-estrelada',
        path: '/sprites/items/estrela-guia/estrela-guia-estrelada.png',
        scale: 3,
        frameWidth: 56,
        frameHeight: 48,
        framesPerRow: 5,
        animations: {
          estrelada: { row: 0, frames: 5, durations: [60, 60, 60, 60, 60] },
        },
      },
    },
  },
  vitral: {
    id: 'vitral',
    path: '/sprites/items/vitral/vitral.png',
    scale: 3,
    frameWidth: 100,
    frameHeight: 128,
    feetX: 50,
    feetPadding: 10,
    framesPerRow: 6,
    animations: {
      pedestal: { row: 0, frames: 6, durations: [120, 120, 120, 120, 120, 120] },
      coleta: { row: 1, frames: 6, durations: [90, 90, 90, 160, 160, 120] },
    },
    icon: '/sprites/items/vitral/vitral-icone.png',
    variants: {
      estilhaco: {
        id: 'vitral-estilhaco',
        path: '/sprites/items/vitral/vitral-estilhaco.png',
        scale: 3,
        frameWidth: 48,
        frameHeight: 40,
        framesPerRow: 5,
        animations: {
          estilhaco: { row: 0, frames: 5, durations: [70, 70, 70, 70, 70] },
        },
      },
    },
  },
}

// Garfo (abre porta trancada) e grão de café (moeda). No preço, o quadro N-1 é o preço N.
export const CONSUMABLE_SPRITES = {
  garfo: {
    id: 'garfo',
    path: '/sprites/items/consumables/garfo/garfo.png',
    scale: 3,
    frameWidth: 44,
    frameHeight: 44,
    feetX: 22,
    feetPadding: 4,
    framesPerRow: 5,
    animations: {
      chao: { row: 0, frames: 4, durations: [140, 140, 140, 140] },
      aparecer: { row: 1, frames: 5, durations: [70, 70, 70, 90, 90] },
      coleta: { row: 2, frames: 5, durations: [60, 60, 70, 70, 90] },
    },
    icon: '/sprites/items/consumables/garfo/garfo-icone.png',
    variants: {
      'porta-trancada': {
        id: 'garfo-porta-trancada',
        path: '/sprites/items/consumables/garfo/garfo-porta-trancada.png',
        scale: 3,
        frameWidth: 64,
        frameHeight: 64,
        feetX: 32,
        feetPadding: 32,
        framesPerRow: 9,
        idleFrame: 8, // a porta trancada parada: só a chapa e o nó, sem o garfo (ele aparece ao ser colocado, no quadro 0)
        animations: {
          'porta-trancada': { row: 0, frames: 8, durations: [110, 110, 120, 120, 110, 120, 140, 160] },
        },
      },
    },
  },
  'grao-de-cafe': {
    id: 'grao-de-cafe',
    path: '/sprites/items/consumables/grao-de-cafe/grao-de-cafe.png',
    scale: 3,
    frameWidth: 44,
    frameHeight: 44,
    feetX: 22,
    feetPadding: 4,
    framesPerRow: 6,
    animations: {
      chao: { row: 0, frames: 6, durations: [110, 110, 110, 110, 110, 110] },
      aparecer: { row: 1, frames: 5, durations: [70, 70, 70, 90, 90] },
      coleta: { row: 2, frames: 5, durations: [60, 60, 70, 70, 90] },
    },
    icon: '/sprites/items/consumables/grao-de-cafe/grao-de-cafe-icone.png',
    variants: {
      grupos: {
        id: 'grao-de-cafe-grupos',
        path: '/sprites/items/consumables/grao-de-cafe/grao-de-cafe-grupos.png',
        scale: 1,
        frameWidth: 132,
        frameHeight: 132,
        feetX: 66,
        feetPadding: 12,
        framesPerRow: 3,
        animations: {
          grupos: { row: 0, frames: 3, durations: [1000, 1000, 1000] },
        },
      },
      preco: {
        id: 'grao-de-cafe-preco',
        path: '/sprites/items/consumables/grao-de-cafe/grao-de-cafe-preco.png',
        scale: 1,
        frameWidth: 72,
        frameHeight: 48,
        framesPerRow: 9,
        animations: {
          preco: { row: 0, frames: 9, durations: [1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000, 1000] },
        },
      },
    },
  },
}
