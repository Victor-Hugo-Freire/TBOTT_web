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
// Os números são arredondados na 6ª casa. Se só trocar a versão do Node e os hashes mudarem sem nenhuma mudança
// no código, a conta de ponto flutuante do motor mudou: confira com o git stash antes de regravar.
const EXPECTED_HASHES = [
  // andar 1, seed 1
  ['1365628aea46b111', 'e63c9eb6880f66e9', '780eeec9ce5e0e6c', '96aff519ba973905'],
  // andar 2, seed 7
  ['6c6ee5b7c9ca5c8d', 'd1c6853ee0f2ace3', '691f085b26a9145c', 'b94e9d707f8629e7'],
  // andar 3, seed 42, com itens e grãos
  ['f3a880d0bb017b63', '0dda2772aeb7e71d', '1e8644ca2e5ca675', 'fa9a17492fce9e9d'],
  // andar 4, seed 99
  ['43e7293c8ead07db', 'eeb5987ce866afd4', 'ad5f7660146fbc8e', 'cb8015ef7fbcd8aa'],
  // andar 5, seed 1234, sala do chefe final
  ['4fab17e8e27899ed', '5717808e811648e6', '1b2144744ebdfc8a', '1b2144744ebdfc8a'],
  // andar 1, seed 5, sala do chefe
  ['f957c60592a1c33f', '43d384a9b95e32c9', '84ff35a9bc5808fa', 'f593086b26d8b1f4'],
  // andar 2, seed 3, todos os itens
  ['6921ff9b90b6704c', 'fa541030878ea0e3', 'd67f595d27590c56', 'd2672e23dd48bcee'],
  // andar 1, seed 11, sem proteção (morre)
  ['c7e244528d56f23e', '5ef9b6ad3b4d37d4', '5ef9b6ad3b4d37d4', '5ef9b6ad3b4d37d4'],
  // andar 2, seed 7, começa na sala do tesouro (pega o item)
  ['bfdc4f6b2e7b7b9d', '69463cfd303876db', '5e78ee5c70604a05', '863e69a2c94b6ed0'],
  // andar 3, seed 21, começa na Loja (compra)
  ['bb8e59bf2f701254', '2d8f584e42a83470', 'aba0ed3c65f28c91', 'd08ffbd7745daea3'],
  // andar 1, seed 2, Cinquecento Turbo
  ['18e55d0fa1ad7c96', '01f455cdeaff458a', 'bf7973dead7f2d08', '3482366be9d85071'],
  // andar 4, seed 1, Bombardiro Crocodilo
  ['ea731ad4457c5e74', 'eaf98b30de76e0c3', 'a0dd3442364f0399', '1dada0b110ac0ac7'],
  // andar 3, seed 42, Cappuccino Assassino
  ['7de27f4d2b6084ce', 'cb6b088990c866fe', 'fca2ae55f54e373b', '6488a72691a4231d'],
  // andar 2, seed 3, itens das levas A e B
  ['45d09079afe85445', '7a87fefa072efb83', '26267e6de8cb07e5', '9ffacde8c169ec36'],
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
