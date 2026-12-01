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
// Os números são arredondados na 6ª casa. Se só trocar a versão do Node e os hashes mudarem sem nenhuma mudança
// no código, a conta de ponto flutuante do motor mudou: confira com o git stash antes de regravar.
const EXPECTED_HASHES = [
  // andar 1, seed 1
  ['ba69b80657dd5b5c', 'e06e33ceb6bc8dc5', '0bb48e29eedade61', '4030ddfc6e83b580'],
  // andar 2, seed 7
  ['d6d02b3d86dd8f3d', '196784ddfdeb6905', 'e61db9f80d06e1b7', '5a4ad11de887acf9'],
  // andar 3, seed 42, com itens e grãos
  ['3499960f3a2bc957', '4d39ed8f4be12397', '7b60a6528615eb11', 'ae716d2a5ea66b8b'],
  // andar 4, seed 99
  ['e9106ef05a869f7f', '23eeefa7dc73e1fc', '72426859d10791aa', 'aeccb6e46d503e78'],
  // andar 5, seed 1234, sala do chefe final
  ['df1a95f3fc578257', '8b907a58a63925c3', '98c39d269d334b23', '98c39d269d334b23'],
  // andar 1, seed 5, sala do chefe
  ['70d37f7605863a6f', '7c9cb72f530bff7c', '1281b7495cfa2452', 'ce9210b3ad6fad79'],
  // andar 2, seed 3, todos os itens
  ['f8de8507e3a96bfd', '6f7cc600e22cdace', '8484f262e028614a', '4110f7d83f06df9f'],
  // andar 1, seed 11, sem proteção (morre)
  ['060cbbea40db5685', 'a3d50dea949abdd3', 'a3d50dea949abdd3', 'a3d50dea949abdd3'],
  // andar 2, seed 7, começa na sala do tesouro (pega o item)
  ['6ddf0116e05aa4ea', '11cc0014c29e1fca', '6931ca83b2c5548c', 'bd29455c007ebb35'],
  // andar 3, seed 21, começa na Loja (compra)
  ['230a7592373dd657', 'e6c75234352f82c2', 'ff38f55628a0d53b', '67981df4a19e33b1'],
  // andar 1, seed 2, Cinquecento Turbo
  ['90cc177a7f5bb2a7', '3d945d3fb5be3ed9', '3af1d99040c4b8e7', 'f419c017ff110d21'],
  // andar 4, seed 1, Bombardiro Crocodilo
  ['26e8ed3a9d30a805', 'cf6f1042697e8563', 'b319ecb4c5f1e191', '41f0d8591845a672'],
  // andar 3, seed 42, Cappuccino Assassino
  ['547fb65a6d232be3', 'dc8dce81f81f4cfc', '6b4e58a4c80a0779', '77e10b2638e764b3'],
  // andar 2, seed 3, itens das levas A e B
  ['fa0a618973a80c14', '353c7e338a6040e8', 'c6712eabfe2a1266', 'aefdb22b67e0e08b'],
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
