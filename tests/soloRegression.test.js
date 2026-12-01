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
// Regravados de novo em 01/12/2026 com a leva C (Sala do God): sem os 7 itens dela no catálogo de teste (e sem as chaves novas
// de effects: bossHealsUsed, halo e dove), o código mesclado deu os mesmos 14 hashes de antes; a diferença vem só do catálogo.
// Os números são arredondados na 6ª casa. Se só trocar a versão do Node e os hashes mudarem sem nenhuma mudança
// no código, a conta de ponto flutuante do motor mudou: confira com o git stash antes de regravar.
const EXPECTED_HASHES = [
  // andar 1, seed 1
  ['f3c9c45ba517a6dc', 'b384dae1b11d45c0', '4fa93a7dbc1d057a', 'eb9856eb48220d1c'],
  // andar 2, seed 7
  ['4fe917952504a276', 'ce2e551b82329841', 'cbae7d186ab3acc8', '14c58873fd9d28af'],
  // andar 3, seed 42, com itens e grãos
  ['d358a0e1b6bc1ecd', 'fe12118cefd519c9', 'a45f67eec804ab75', '4c08866c24b6150c'],
  // andar 4, seed 99
  ['1bf63a1c1988553c', '76ad4ff2a3abde61', '3f636124c0dce576', 'd0a9fc8e3624c3bb'],
  // andar 5, seed 1234, sala do chefe final
  ['40fcc9f6031ce6b2', 'abe5470bbd3f813c', '08cba3b398b07a80', '08cba3b398b07a80'],
  // andar 1, seed 5, sala do chefe
  ['f27f1e1d189e585f', '6e23ebbe9e27f57d', 'c9e7a189fc8e618f', '44e523c36823c9ef'],
  // andar 2, seed 3, todos os itens
  ['854106d7d718556d', '586a4a480b3338b7', '479c514cd4ac08d7', 'dabebce1ad5f3408'],
  // andar 1, seed 11, sem proteção (morre)
  ['afa75f4907f58fcf', 'f563c00ac3335b89', 'f563c00ac3335b89', 'f563c00ac3335b89'],
  // andar 2, seed 7, começa na sala do tesouro (pega o item)
  ['22038c438bf77a93', 'e251177dba791725', 'f11624a34f660042', '4cf5bda6c2a2cc11'],
  // andar 3, seed 21, começa na Loja (compra)
  ['0c50a4f3be1dc448', '218b9d7c91f2644f', '1835af3231806e9b', '8db4acf36740a88c'],
  // andar 1, seed 2, Cinquecento Turbo
  ['1e89645b29796397', '2a2723cc0309f11e', '97519520238520f2', '631744376f7ffcf8'],
  // andar 4, seed 1, Bombardiro Crocodilo
  ['af76e8823a91cab6', '62f008e6fba8920b', '39e0b32fd70e3624', 'e9b01dfa28bae8a0'],
  // andar 3, seed 42, Cappuccino Assassino
  ['433ea69aaa1640eb', '8e1775631d03433d', '7711056bb5e44e58', 'c6dece273c590280'],
  // andar 2, seed 3, itens das levas A e B
  ['5e788a5911c20dfb', 'd1cbb5d5071d4c69', 'fd052300248550bb', 'cf3098c4964361fa'],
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
