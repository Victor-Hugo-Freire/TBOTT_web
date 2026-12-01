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
  ['792013f2cf493884', 'c34443f816b74c97', '3f1a358428980a3d', '3c10825247d221ea'],
  // andar 2, seed 7
  ['dcca916381ce6ed5', 'b2d63f8bd6403ba5', '592c7c259ae34063', '673c3a3155b3851a'],
  // andar 3, seed 42, com itens e grãos
  ['a6baa50258d6e632', '53754a0419985a9c', '5ba53013cf535e79', 'c6fcb137736ef253'],
  // andar 4, seed 99
  ['149a5344c0cf7c8e', 'add02d6a754527c5', 'c2c414c7c6c646fe', '45296b469dc16f47'],
  // andar 5, seed 1234, sala do chefe final
  ['7801e98e17ffa246', 'af5970612cb53961', 'ab2552da9007ea51', 'ab2552da9007ea51'],
  // andar 1, seed 5, sala do chefe
  ['dea0195dd5147c6d', 'e2166e8b33ced8cd', '7c3624d4d4b42fa4', '138efa98b1abc9d6'],
  // andar 2, seed 3, todos os itens
  ['243dbd74511ba03a', 'cf530079cd835d2e', '7d5b1cba6aead7a3', '7e94f92f88f0c3d7'],
  // andar 1, seed 11, sem proteção (morre)
  ['9157c335d7889e59', '77940bcfadfa1593', '77940bcfadfa1593', '77940bcfadfa1593'],
  // andar 2, seed 7, começa na sala do tesouro (pega o item)
  ['869dd8a3e918f0fd', 'c6be912ce37f35f2', 'fe21d4c95ab515f6', 'b9aacf318e09ac62'],
  // andar 3, seed 21, começa na Loja (compra)
  ['cf3cbf85edd68748', '003bf6c0d2aa2f4f', '74d01e3874614d79', '582558289fa8b081'],
  // andar 1, seed 2, Cinquecento Turbo
  ['b6002c8fbdd24c5f', '0e820d1017a93004', '0a8ab9129333bd4b', '403fc0d847d7595a'],
  // andar 4, seed 1, Bombardiro Crocodilo
  ['df8ac202bccfc522', '51bcd790be84b025', '6236025dc518a285', 'e65bb6f866a20301'],
  // andar 3, seed 1, Cappuccino Assassino
  ['33146c8788e541eb', '2f28c773be9a1604', '27a4f1654064b35a', 'eca5b3f99e96f8f3'],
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
