import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { hashSoloScenario, SOLO_CHECKPOINTS, SOLO_SCENARIOS } from './helpers/soloScenarios.js'

// O modo solo não pode mudar quando a simulação ganha o co-op (issue do co-op online, etapa 1 em diante).
// Cada cenário joga uma run com entradas roteirizadas e seed fixa e compara o hash do estado nos quadros
// SOLO_CHECKPOINTS com o valor gravado ANTES de qualquer mudança na simulação (tests/helpers/soloScenarios.js).
//
// Se um hash mudar:
// - sem ter mexido no jogo de propósito: o solo mudou, e é um erro a corrigir;
// - de propósito (uma regra nova do solo): confira o que mudou, depois regrave os valores com
//   `node -e "..."` usando hashSoloScenario. Nunca regrave só para o teste passar.
// Regravados em 30/11/2026 na mescla da feat/novos-itens com o co-op: os valores vieram da feat/novos-itens SOZINHA (sem o co-op) e
// a mescla deu os mesmos hashes nos 14 cenários, ou seja, o co-op não muda o solo.
// Regravados de novo em 01/12/2026 com os 7 itens da Sala do God no catálogo (leva C): com o catálogo antigo os 14 hashes de antes
// deram iguais, ou seja, o código novo não muda o solo; mudou só o sorteio da lista dos itens (run.itemPools), que está no estado.
// Regravados outra vez em 01/12/2026, quando a Pomba da Paz passou de doveEveryMs 1200 para 1600 (o catálogo faz parte do estado): com
// 1200 os hashes da linha acima batiam, ou seja, o código novo da pomba e das asas não muda o solo.
// Regravados mais uma vez em 01/12/2026: o estado da run ganhou o campo effects.breadHealFloor (a cura do Pão Bento vai no save). Com o campo
// só quando for maior que 0, os hashes de antes batiam nos 14 cenários, ou seja, o jogo solo não mudou, só o estado.
// Regravados na leva D (01/12/2026): o estado da run ganhou entry, effects.catUsed e effects.glassBrokenFloor e o catálogo ganhou os 10
// itens do Pacto. Com o catálogo antigo e esses 3 campos fora do hash, os 14 hashes de antes batiam: o jogo solo não mudou.
// Os números são arredondados na 6ª casa. Se só trocar a versão do Node e os hashes mudarem sem nenhuma mudança
// no código, a conta de ponto flutuante do motor mudou: confira com o git stash antes de regravar.
const EXPECTED_HASHES = [
  // andar 1, seed 1
  ['06ed1090621e6734', 'f5b179a169baac75', '6d2beee275dc50dc', 'c5d987f6e1aa96e2'],
  // andar 2, seed 7
  ['05d92c0a517f8dda', 'b349f91d52dac049', 'f171829158a0ae7e', '9e64c89459481725'],
  // andar 3, seed 42, com itens e grãos
  ['d5888cece1920cb5', 'b9ffdc28930cd5cf', 'fc5ebaa591d568f3', 'bcf33be6ab9bf8ef'],
  // andar 4, seed 99
  ['802aa2c7c162e4a5', '933d31550f760e71', 'd0e1fbe6427bbcfb', '459a649d26e9ffc4'],
  // andar 5, seed 1234, sala do chefe final
  ['1c95bc4519cc8bfa', 'c84043fd13effaeb', '93ee516bb61eaecc', '93ee516bb61eaecc'],
  // andar 1, seed 5, sala do chefe
  ['02138f480645172c', '9e8d5be0e7e4cef0', '46beadabfcbbf0e9', '273958d4d1e2cc0c'],
  // andar 2, seed 3, todos os itens
  ['ccb8e39239072cc3', '72fb6c934d241aa9', '4fec01abb051e2b9', 'e8c2c9bca18ba1fe'],
  // andar 1, seed 11, sem proteção (morre)
  ['1de6eaf3bb0c58fd', '3ffc799783ba50a9', '3ffc799783ba50a9', '3ffc799783ba50a9'],
  // andar 2, seed 7, começa na sala do tesouro (pega o item)
  ['8cdab112aa06f365', '1a04678fbb21d0d4', 'f26dd1e1b49fafad', 'ba13089ffd086dc3'],
  // andar 3, seed 21, começa na Loja (compra)
  ['353fe0b5e5ca121e', '31626c395022d5af', '1b57aafba7d821bf', '72d57d5564cfc6d6'],
  // andar 1, seed 2, Cinquecento Turbo
  ['c25116dcb46025bc', '6b24c748b90f8150', 'b8e8eee8bcc0bd7e', '6e3cc26c755c5bee'],
  // andar 4, seed 1, Bombardiro Crocodilo
  ['6c99ce855533d106', 'f573fe2aec2ee5b8', 'bf72a6ee2cc0701f', 'c2bdadf9f24c3c85'],
  // andar 3, seed 42, Cappuccino Assassino
  ['7b8ffbf84a3334c1', '70d4dcf165b429f2', '31e147bf7400b26d', '3e88a6bd81ed0a8f'],
  // andar 2, seed 3, itens das levas A e B
  ['eb43d21b8de4aad0', '4388b4ad09d26860', 'be4ae1be042eeb7f', '72817d635a4cbd12'],
]

describe('solo igual antes e depois do co-op', () => {
  test('há um hash esperado para cada cenário e quadro', () => {
    assert.equal(EXPECTED_HASHES.length, SOLO_SCENARIOS.length)
    for (const hashes of EXPECTED_HASHES) assert.equal(hashes.length, SOLO_CHECKPOINTS.length)
  })

  SOLO_SCENARIOS.forEach((scenario, index) => {
    test(scenario.name, () => {
      assert.deepEqual(hashSoloScenario(scenario), EXPECTED_HASHES[index])
    })
  })
})
