import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { describe, test } from 'node:test'
import { APPEARANCE_ANCHORS, APPEARANCE_SPRITES, getLayerList } from '../src/data/appearanceSprites.js'
import { getAppearanceLayers, getVisibleItems } from '../src/utils/appearance.js'
import { getPlayerPose } from '../src/utils/player.js'
import { TEST_CATALOG } from './helpers/testCatalog.js'

const ALL_WITH_LOOK = ['chifre-da-sorte', 'rolo-de-bronze', 'concha-longa', 'caldo-da-mamae', 'elixir-eletrico']

function walkPose(direction, frame) {
  return { sheet: 'walk', direction, frame, legs: { direction, frame } }
}

function attackPose(direction, frame) {
  return { sheet: 'attack', direction, frame, legs: { direction, frame: 12 } }
}

function findLayer(layers, itemId) {
  return layers.find((layer) => layer.itemId === itemId)
}

describe('getVisibleItems (1 item por slot)', () => {
  test('itens de slots diferentes aparecem todos; itens sem desenho no Tung não aparecem', () => {
    const visible = getVisibleItems(['cafe-duplo', 'chifre-da-sorte', 'rolo-de-bronze', 'mucarela'], TEST_CATALOG)
    assert.deepEqual(visible.sort(), ['chifre-da-sorte', 'rolo-de-bronze'])
  })

  test('Concha (comum) e Elixir (raro) disputam as costas: o Elixir aparece, pegue ele antes ou depois', () => {
    assert.deepEqual(getVisibleItems(['concha-longa', 'elixir-eletrico'], TEST_CATALOG), ['elixir-eletrico'])
    assert.deepEqual(getVisibleItems(['elixir-eletrico', 'concha-longa'], TEST_CATALOG), ['elixir-eletrico'])
  })

  test('raridade empatada: aparece o mais recente', () => {
    const catalog = {
      'concha-longa': { rarity: 'raro' },
      'elixir-eletrico': { rarity: 'raro' },
    }
    assert.deepEqual(getVisibleItems(['concha-longa', 'elixir-eletrico'], catalog), ['elixir-eletrico'])
    assert.deepEqual(getVisibleItems(['elixir-eletrico', 'concha-longa'], catalog), ['concha-longa'])
  })

  test('sem itens, nada aparece', () => {
    assert.deepEqual(getVisibleItems([], TEST_CATALOG), [])
  })
})

describe('getAppearanceLayers (camadas do quadro atual)', () => {
  const visible = getVisibleItems(ALL_WITH_LOOK, TEST_CATALOG) // chifre, rolo, caldo e elixir

  test('parado, as camadas ficam no lugar do quadro 0 (deslocamento zero, mais o shift da camada, se ela tiver)', () => {
    for (const direction of ['down', 'left', 'right', 'up']) {
      for (const layer of getAppearanceLayers(visible, walkPose(direction, 0))) {
        const shift = APPEARANCE_SPRITES[layer.itemId].layers[direction].shift ?? [0, 0]
        assert.deepEqual(layer.offset, shift, `${direction} ${layer.itemId}`)
        assert.equal(layer.rotation, 0, `${direction} ${layer.itemId}`)
      }
    }
  })

  test('andando, a cabeça segue a cabeça do quadro, as costas seguem o corpo e a aura fica parada no chão', () => {
    const layers = getAppearanceLayers(visible, walkPose('down', 3))
    assert.deepEqual(findLayer(layers, 'chifre-da-sorte').offset, APPEARANCE_ANCHORS.down.walk[3].head)
    assert.deepEqual(findLayer(layers, 'caldo-da-mamae').offset, [0, 0])
    const side = getAppearanceLayers(visible, walkPose('left', 9))
    const [bodyX, bodyY] = APPEARANCE_ANCHORS.left.walkBody[9]
    const [shiftX, shiftY] = APPEARANCE_SPRITES['elixir-eletrico'].layers.left.shift
    assert.deepEqual(findLayer(side, 'elixir-eletrico').offset, [bodyX + shiftX, bodyY + shiftY])
  })

  test('o Elixir de lado fica nas costas (na altura do tronco, na frente do corpo), espelhado nos dois lados', () => {
    const { left, right } = APPEARANCE_SPRITES['elixir-eletrico'].layers
    assert.equal(left.position, 'frente')
    assert.equal(right.position, 'frente')
    // desceu da nuca até o tronco e foi para dentro, do lado do corpo
    assert.ok(left.shift[1] > 60 && right.shift[1] === left.shift[1])
    assert.equal(left.shift[0], -right.shift[0])
  })

  test('de costas a cabeça balança para os lados e o corpo não: a Concha acompanha o corpo, sem balançar', () => {
    const concha = ['concha-longa']
    // quadro 2 de costas: a cabeça vai 3 px para o lado (head[0] = 3)
    assert.equal(APPEARANCE_ANCHORS.up.walk[2].head[0], 3)
    const layer = findLayer(getAppearanceLayers(concha, walkPose('up', 2)), 'concha-longa')
    assert.equal(layer.offset[0], 0)
    assert.deepEqual(layer.offset, APPEARANCE_ANCHORS.up.walkBody[2])
  })

  test('a tabela do corpo tem os 12 quadros do andar nas 4 direções, e o quadro 0 é a pose parada', () => {
    for (const direction of ['down', 'left', 'right', 'up']) {
      const { walkBody } = APPEARANCE_ANCHORS[direction]
      assert.equal(walkBody.length, 12, direction)
      assert.deepEqual(walkBody[0], [0, 0], direction)
    }
  })

  test('o Chifre tem imagem própria por personagem; os outros itens usam a pasta do Sahur', () => {
    for (const [characterId, folder] of [['tung-tung-sahur', 'tung-tung-sahur'], ['tung-tung-sabor', 'tung-tung-sabor'], ['tung-tung-god', 'tung-tung-god'], [undefined, 'tung-tung-sahur']]) {
      const layers = getAppearanceLayers(['chifre-da-sorte', 'rolo-de-bronze'], walkPose('left', 0), characterId)
      assert.equal(findLayer(layers, 'chifre-da-sorte').path, `/sprites/characters/${folder}/aparencia/chifre-da-sorte-esquerda.png`, String(characterId))
      assert.equal(findLayer(layers, 'rolo-de-bronze').path, '/sprites/characters/tung-tung-sahur/aparencia/rolo-de-bronze-esquerda.png', String(characterId))
    }
  })

  test('toda imagem de camada de todos os personagens existe em public', () => {
    const walk = walkPose('left', 0)
    for (const characterId of ['tung-tung-sahur', 'tung-tung-sabor', 'tung-tung-god']) {
      for (const direction of ['down', 'left', 'right', 'up']) {
        for (const layer of getAppearanceLayers(Object.keys(APPEARANCE_SPRITES), { ...walk, direction }, characterId)) {
          assert.ok(existsSync(new URL('../public' + layer.path, import.meta.url)), layer.path)
        }
      }
    }
  })

  test('andando, o bastão anda com o anel e gira com o ângulo, em volta do anel do quadro 0', () => {
    const { walk } = APPEARANCE_ANCHORS.right
    const rolo = findLayer(getAppearanceLayers(visible, walkPose('right', 9)), 'rolo-de-bronze')
    assert.deepEqual(rolo.offset, [walk[9].batRing[0] - walk[0].batRing[0], walk[9].batRing[1] - walk[0].batRing[1]])
    assert.equal(rolo.rotation, walk[9].batAngle - walk[0].batAngle)
    assert.deepEqual(rolo.pivot, walk[0].batRing)
  })

  test('no golpe, cabeça e costas seguem a cabeça do golpe e o bastão gira em volta do ombro', () => {
    const layers = getAppearanceLayers(visible, attackPose('up', 4))
    assert.deepEqual(findLayer(layers, 'chifre-da-sorte').offset, APPEARANCE_ANCHORS.up.attackHead[4])
    assert.ok(findLayer(layers, 'caldo-da-mamae'))
    const rolo = findLayer(layers, 'rolo-de-bronze')
    const [dx, dy, angle] = APPEARANCE_ANCHORS.up.attackBat[4]
    assert.deepEqual(rolo.offset, [dx, dy])
    assert.equal(rolo.rotation, angle)
    assert.deepEqual(rolo.pivot, APPEARANCE_ANCHORS.up.shoulder)
  })

  test('no golpe, a ponta do bastão some só nos quadros em que fica atrás da cabeça ou do corpo', () => {
    assert.equal(findLayer(getAppearanceLayers(visible, attackPose('up', 0)), 'rolo-de-bronze'), undefined)
    assert.equal(findLayer(getAppearanceLayers(visible, attackPose('down', 1)), 'rolo-de-bronze'), undefined)
    assert.ok(findLayer(getAppearanceLayers(visible, attackPose('down', 2)), 'rolo-de-bronze'))
  })

  test('a tabela do golpe tem os 8 quadros nas 4 direções, e o último é a pose parada', () => {
    for (const direction of ['down', 'left', 'right', 'up']) {
      const { attackBat } = APPEARANCE_ANCHORS[direction]
      assert.equal(attackBat.length, 8, direction)
      assert.deepEqual(attackBat[7], [0, 0, 0], direction)
      const rolo = findLayer(getAppearanceLayers(visible, attackPose(direction, 7)), 'rolo-de-bronze')
      assert.deepEqual(rolo.offset, [0, 0], direction)
    }
  })

  test('no dano e na morte, nenhuma camada aparece', () => {
    const hurt = getPlayerPose({ x: 0, y: 0, direction: 'left', hurt: { direction: 'left', elapsed: 100 } })
    assert.equal(hurt.sheet, 'hurt')
    assert.deepEqual(getAppearanceLayers(visible, hurt), [])
    const dead = getPlayerPose({ x: 0, y: 0, direction: 'down', dead: { elapsed: 0 } })
    assert.deepEqual(getAppearanceLayers(visible, dead), [])
  })

  test('o Elixir não aparece de frente (a cabeça esconde); nas outras direções aparece', () => {
    assert.equal(findLayer(getAppearanceLayers(visible, walkPose('down', 0)), 'elixir-eletrico'), undefined)
    for (const direction of ['left', 'right', 'up']) {
      assert.ok(findLayer(getAppearanceLayers(visible, walkPose(direction, 0)), 'elixir-eletrico'), direction)
    }
  })

  test('cada camada diz quando é desenhada: a aura no chão, a Concha atrás (de costas, na frente)', () => {
    const concha = ['concha-longa', 'caldo-da-mamae']
    const down = getAppearanceLayers(concha, walkPose('down', 0))
    assert.equal(findLayer(down, 'concha-longa').position, 'atras')
    assert.equal(findLayer(down, 'caldo-da-mamae').position, 'aura')
    assert.equal(findLayer(getAppearanceLayers(concha, walkPose('up', 0)), 'concha-longa').position, 'frente')
  })

  test('o Chifre fica no lado esquerdo da cabeça: virado para a direita, esse lado fica atrás da cabeça', () => {
    const horn = (direction) => findLayer(getAppearanceLayers(['chifre-da-sorte'], walkPose(direction, 0)), 'chifre-da-sorte')
    assert.equal(horn('right').position, 'atras')
    for (const direction of ['down', 'left', 'up']) assert.equal(horn(direction).position, 'frente', direction)
  })

  test('a pose de verdade (getPlayerPose) andando dá o deslocamento do quadro da caminhada', () => {
    const player = { x: 0, y: 0, direction: 'up', walkDistance: 25 }
    const pose = getPlayerPose(player)
    assert.notEqual(pose.frame, 0)
    const chifre = findLayer(getAppearanceLayers(visible, pose), 'chifre-da-sorte')
    assert.deepEqual(chifre.offset, APPEARANCE_ANCHORS.up.walk[pose.frame].head)
  })
})

// Leva A (2026-11-28): monóculo da Lupa (rosto), aro do Bambolê (cintura), luva do Macarrão (bastão) e Estilingue (costas)
describe('aparência dos itens da leva A', () => {
  const NEW_ITEMS = ['lupa', 'bambole', 'macarrao-de-piscina', 'estilingue']

  test('getLayerList: null vira lista vazia, uma camada vira lista de uma, e várias ficam como estão', () => {
    assert.deepEqual(getLayerList(APPEARANCE_SPRITES.lupa, 'up'), [])
    assert.equal(getLayerList(APPEARANCE_SPRITES.lupa, 'down').length, 1)
    assert.deepEqual(getLayerList(APPEARANCE_SPRITES.bambole, 'down').map((layer) => layer.position), ['atras', 'frente'])
  })

  test('os 4 itens novos estão nos slots certos, e o rosto e a cintura são slots novos', () => {
    assert.deepEqual(NEW_ITEMS.map((id) => APPEARANCE_SPRITES[id].slot), ['rosto', 'cintura', 'bastao', 'costas'])
    assert.equal(APPEARANCE_SPRITES['tenis-de-mola'].slot, 'pes')
  })

  test('o monóculo aparece junto com o chifre (rosto e cabeça são slots diferentes)', () => {
    const visible = getVisibleItems(['chifre-da-sorte', 'lupa'], TEST_CATALOG)
    assert.deepEqual(visible.sort(), ['chifre-da-sorte', 'lupa'])
  })

  test('o Macarrão (incomum) e o Rolo (incomum) disputam o bastão: aparece o mais recente', () => {
    assert.deepEqual(getVisibleItems(['rolo-de-bronze', 'macarrao-de-piscina'], TEST_CATALOG), ['macarrao-de-piscina'])
    assert.deepEqual(getVisibleItems(['macarrao-de-piscina', 'rolo-de-bronze'], TEST_CATALOG), ['rolo-de-bronze'])
  })

  test('o Estilingue (comum) disputa as costas: perde para o Elixir (raro) e empata com a Concha (o mais recente aparece)', () => {
    assert.deepEqual(getVisibleItems(['estilingue', 'elixir-eletrico'], TEST_CATALOG), ['elixir-eletrico'])
    assert.deepEqual(getVisibleItems(['concha-longa', 'estilingue'], TEST_CATALOG), ['estilingue'])
    assert.deepEqual(getVisibleItems(['estilingue', 'concha-longa'], TEST_CATALOG), ['concha-longa'])
  })

  test('o monóculo (no olho direito do Tung) aparece de frente e virado para a direita, anda com a cabeça, e não aparece virado para a esquerda nem de costas', () => {
    const glasses = (direction, frame) => findLayer(getAppearanceLayers(['lupa'], walkPose(direction, frame)), 'lupa')
    for (const direction of ['down', 'right']) assert.ok(glasses(direction, 0), direction)
    for (const direction of ['left', 'up']) assert.equal(glasses(direction, 0), undefined, direction)
    assert.deepEqual(glasses('down', 3).offset, APPEARANCE_ANCHORS.down.walk[3].head)
    assert.deepEqual(findLayer(getAppearanceLayers(['lupa'], attackPose('down', 4)), 'lupa').offset, APPEARANCE_ANCHORS.down.attackHead[4])
  })

  test('o monóculo tem imagem própria para o Sabor e para o God (a cabeça deles é mais baixa)', () => {
    for (const [characterId, folder] of [['tung-tung-sahur', 'tung-tung-sahur'], ['tung-tung-sabor', 'tung-tung-sabor'], ['tung-tung-god', 'tung-tung-god']]) {
      const layer = findLayer(getAppearanceLayers(['lupa'], walkPose('down', 0), characterId), 'lupa')
      assert.equal(layer.path, `/sprites/characters/${folder}/aparencia/lupa-baixo.png`, characterId)
    }
  })

  test('o aro do Bambolê tem duas camadas em todas as direções (a de trás antes do corpo, a da frente depois) e anda com o corpo', () => {
    for (const direction of ['down', 'left', 'right', 'up']) {
      const layers = getAppearanceLayers(['bambole'], walkPose(direction, 5)).filter((layer) => layer.itemId === 'bambole')
      assert.deepEqual(layers.map((layer) => layer.position), ['atras', 'frente'], direction)
      for (const layer of layers) assert.deepEqual(layer.offset, APPEARANCE_ANCHORS[direction].walkBody[5], direction)
    }
    const attack = getAppearanceLayers(['bambole'], attackPose('left', 3))
    assert.equal(attack.length, 2)
    assert.deepEqual(attack[0].offset, APPEARANCE_ANCHORS.left.attackHead[3])
  })

  test('a luva do Macarrão gira com o bastão, em volta do anel (andando) e do ombro (golpe), como o Rolo', () => {
    const { walk } = APPEARANCE_ANCHORS.right
    const walking = findLayer(getAppearanceLayers(['macarrao-de-piscina'], walkPose('right', 9)), 'macarrao-de-piscina')
    assert.equal(walking.rotation, walk[9].batAngle - walk[0].batAngle)
    assert.deepEqual(walking.pivot, walk[0].batRing)
    const attacking = findLayer(getAppearanceLayers(['macarrao-de-piscina'], attackPose('up', 4)), 'macarrao-de-piscina')
    const [dx, dy, angle] = APPEARANCE_ANCHORS.up.attackBat[4]
    assert.deepEqual([...attacking.offset, attacking.rotation], [dx, dy, angle])
  })

  test('o Estilingue fica atrás do corpo (de costas, na frente) e anda com o corpo', () => {
    const sling = (direction) => findLayer(getAppearanceLayers(['estilingue'], walkPose(direction, 2)), 'estilingue')
    for (const direction of ['down', 'left', 'right']) assert.equal(sling(direction).position, 'atras', direction)
    assert.equal(sling('up').position, 'frente')
    assert.deepEqual(sling('up').offset, APPEARANCE_ANCHORS.up.walkBody[2])
  })

  test('o Tênis de Mola: um tênis para cada pé, depois das pernas, andando com o pé dele (o quadro das pernas, não o do tronco)', () => {
    for (const direction of ['down', 'left', 'right', 'up']) {
      const { feet } = APPEARANCE_ANCHORS[direction]
      assert.equal(feet.length, 13, direction) // 12 do andar + o parado
      assert.deepEqual(feet[12], [0, 0], `${direction}: o quadro parado é a referência`)
      for (const frame of [0, 3, 8, 12]) {
        const layers = getAppearanceLayers(['tenis-de-mola'], walkPose(direction, frame)).filter((layer) => layer.itemId === 'tenis-de-mola')
        assert.deepEqual(layers.map((layer) => layer.position), ['sapatos', 'sapatos'], direction)
        assert.deepEqual(layers.map((layer) => layer.offset), [[feet[frame][0], 0], [feet[frame][1], 0]], `${direction} quadro ${frame}`)
      }
    }
  })

  test('no golpe, o tênis segue o quadro das PERNAS (o passo continua), e não o quadro do golpe', () => {
    const pose = { sheet: 'attack', direction: 'left', frame: 2, legs: { direction: 'left', frame: 9 } }
    const layers = getAppearanceLayers(['tenis-de-mola'], pose).filter((layer) => layer.itemId === 'tenis-de-mola')
    assert.deepEqual(layers.map((layer) => layer.offset[0]), APPEARANCE_ANCHORS.left.feet[9])
  })

  test('o tênis parado (quadro 12 das pernas) fica no lugar em que foi desenhado', () => {
    const layers = getAppearanceLayers(['tenis-de-mola'], { sheet: 'walk', direction: 'down', frame: 0, legs: { direction: 'down', frame: 12 } })
    assert.deepEqual(layers.map((layer) => layer.offset), [[0, 0], [0, 0]])
  })
})

// Leva B (2026-11-28): capuz (cabeça), sapatilha (pés), retrovisor (costas), banana (cintura) e colher (bastão). O Coco não tem camada.
describe('aparência dos itens da leva B', () => {
  test('cada item está no slot certo, e o Coco do Patapim fica sem camada', () => {
    const slots = ['capuz-do-assassino', 'sapatilha-de-ponta', 'retrovisor', 'bumerangue-de-banana', 'colher-de-pau'].map((id) => APPEARANCE_SPRITES[id].slot)
    assert.deepEqual(slots, ['cabeca', 'pes', 'costas', 'cintura', 'bastao'])
    assert.equal(APPEARANCE_SPRITES['coco-do-patapim'], undefined)
  })

  test('as disputas de slot: o mais raro aparece; empatando, o mais recente', () => {
    assert.deepEqual(getVisibleItems(['chifre-da-sorte', 'capuz-do-assassino'], TEST_CATALOG), ['capuz-do-assassino'], 'capuz (incomum) x chifre (comum)')
    assert.deepEqual(getVisibleItems(['sapatilha-de-ponta', 'tenis-de-mola'], TEST_CATALOG), ['sapatilha-de-ponta'], 'sapatilha (incomum) x tênis (comum)')
    assert.deepEqual(getVisibleItems(['retrovisor', 'estilingue'], TEST_CATALOG), ['estilingue'])
    assert.deepEqual(getVisibleItems(['estilingue', 'retrovisor'], TEST_CATALOG), ['retrovisor'])
    assert.deepEqual(getVisibleItems(['bambole', 'bumerangue-de-banana'], TEST_CATALOG), ['bumerangue-de-banana'])
    assert.deepEqual(getVisibleItems(['bumerangue-de-banana', 'bambole'], TEST_CATALOG), ['bambole'])
    assert.deepEqual(getVisibleItems(['macarrao-de-piscina', 'colher-de-pau'], TEST_CATALOG), ['macarrao-de-piscina'], 'colher (comum) x macarrão (incomum)')
  })

  test('o capuz cobre a cabeça nas 4 direções, anda com ela e tem imagem própria para o Sabor e o God', () => {
    for (const direction of ['down', 'left', 'right', 'up']) {
      const layer = findLayer(getAppearanceLayers(['capuz-do-assassino'], walkPose(direction, 3)), 'capuz-do-assassino')
      assert.ok(layer, direction)
      assert.deepEqual(layer.offset, APPEARANCE_ANCHORS[direction].walk[3].head, direction)
    }
    for (const folder of ['tung-tung-sahur', 'tung-tung-sabor', 'tung-tung-god']) {
      const layer = findLayer(getAppearanceLayers(['capuz-do-assassino'], walkPose('down', 0), folder), 'capuz-do-assassino')
      assert.equal(layer.path, `/sprites/characters/${folder}/aparencia/capuz-do-assassino-baixo.png`, folder)
      assert.ok(existsSync(`public${layer.path}`), layer.path)
    }
  })

  test('a sapatilha: uma para cada pé, depois das pernas, andando com o pé (como o tênis)', () => {
    for (const direction of ['down', 'left', 'right', 'up']) {
      const { feet } = APPEARANCE_ANCHORS[direction]
      const layers = getAppearanceLayers(['sapatilha-de-ponta'], walkPose(direction, 5)).filter((layer) => layer.itemId === 'sapatilha-de-ponta')
      assert.deepEqual(layers.map((layer) => layer.position), ['sapatos', 'sapatos'], direction)
      assert.deepEqual(layers.map((layer) => layer.offset), [[feet[5][0], 0], [feet[5][1], 0]], direction)
    }
  })

  test('o retrovisor fica atrás do corpo (de costas, na frente); a banana, o capuz e a colher ficam na frente', () => {
    const position = (id, direction) => findLayer(getAppearanceLayers([id], walkPose(direction, 2)), id).position
    for (const direction of ['down', 'left', 'right']) assert.equal(position('retrovisor', direction), 'atras', direction)
    assert.equal(position('retrovisor', 'up'), 'frente')
    for (const id of ['bumerangue-de-banana', 'colher-de-pau', 'capuz-do-assassino']) assert.equal(position(id, 'down'), 'frente', id)
  })

  test('a banana anda com o corpo e a colher gira com o bastão', () => {
    const banana = findLayer(getAppearanceLayers(['bumerangue-de-banana'], walkPose('left', 4)), 'bumerangue-de-banana')
    assert.deepEqual(banana.offset, APPEARANCE_ANCHORS.left.walkBody[4])
    const { walk } = APPEARANCE_ANCHORS.right
    const spoon = findLayer(getAppearanceLayers(['colher-de-pau'], walkPose('right', 9)), 'colher-de-pau')
    assert.equal(spoon.rotation, walk[9].batAngle - walk[0].batAngle)
    assert.deepEqual(spoon.pivot, walk[0].batRing)
  })
})
