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
// Os números são arredondados na 6ª casa. Se só trocar a versão do Node e os hashes mudarem sem nenhuma mudança
// no código, a conta de ponto flutuante do motor mudou: confira com o git stash antes de regravar.
const EXPECTED_HASHES = [
  // andar 1, seed 1
  ['1e8f1c2bb061265a', '114fde753e7ff029', '993b81184bfcc0c9', 'd99ce5c4846d15ec'],
  // andar 2, seed 7
  ['9a3208ae73fa0a2d', '6e06aaa551aa1542', '18889ea01169efaf', '40a25b5f2c7b2a2f'],
  // andar 3, seed 42, com itens e grãos
  ['6dc38013f1360c93', '9d8b4b1c213a5679', '31ee7603ccebe7a6', '6c9d9c54f1637e11'],
  // andar 4, seed 99
  ['ef55ff5e6f73ce72', 'bdeb82d435a16112', '7f0d0f0062febc54', '4b0280569581f61e'],
  // andar 5, seed 1234, sala do chefe final
  ['6a114ada4a17788e', '0667959188498023', 'ec139bd17d267aa9', 'ec139bd17d267aa9'],
  // andar 1, seed 5, sala do chefe
  ['5ad58ae0b5d1b9f2', '319e32b6f85f1c4e', 'bbb35ff2a2bd59cd', 'c42daef5216505a3'],
  // andar 2, seed 3, todos os itens
  ['71c167d4fb54bc02', 'd86acdda4a331a11', '51d49bef7a853dce', '804742d799a2087f'],
  // andar 1, seed 11, sem proteção (morre)
  ['ff33a4ff985505bd', '20c9eb63f759a085', '20c9eb63f759a085', '20c9eb63f759a085'],
  // andar 2, seed 7, começa na sala do tesouro (pega o item)
  ['83770d77b35b1f88', 'e642bd534b1cea94', '3f995c8ceb83ae2d', 'b06bf15803d7e529'],
  // andar 3, seed 21, começa na Loja (compra)
  ['b84723b374d30b37', 'bc1e3c40cbf93de6', '1c0dfbca12d47a64', '0885d57be9616b7f'],
  // andar 1, seed 2, Cinquecento Turbo
  ['e9c501ba160cc64e', '01600db9871de39b', 'f31bbceb22d43fb3', 'b29b10ae7cad6665'],
  // andar 4, seed 1, Bombardiro Crocodilo
  ['49c5d6b7b7525f9d', '2d923d9c5f41a705', '58f84534fcf70561', 'bc3e756b336d2e38'],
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
