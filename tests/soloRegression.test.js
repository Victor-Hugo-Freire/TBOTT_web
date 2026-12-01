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
// Regravados em 01/12/2026 com os 6 itens da Loja no catálogo (Seringa de Trembolona, Ímã de Geladeira, Cofrinho, Esparadrapo, Garrafa
// Térmica e Guarda-Chuva): com o catálogo antigo os 14 hashes de antes deram iguais, ou seja, o código novo não muda o solo; mudou só o
// sorteio da lista dos itens (run.itemPools), que está no estado.
// Regravados em 01/12/2026 com os 11 itens da Adega e do Palco no catálogo: com o catálogo sem eles os 14 hashes de antes deram iguais, ou seja,
// o código novo (veneno, medo, rolada, carga da Guitarra...) não muda o solo; mudou só o sorteio da lista dos itens (run.itemPools), que está no estado.
// Regravados de novo em 01/12/2026 no balanceamento dos itens novos (Seringa de Trembolona +0,5 de dano e golpe ×1,1, Cofrinho até +1, Globo
// de Espelho a cada 0,75 s e Sapato de Sapateado a cada 0,6 s): o catálogo faz parte do estado, então só os números do catálogo mudaram.
// Regravados de novo em 01/12/2026: a Guitarra perdeu a chave chordMinMs do catálogo (o acorde só sai com a barra cheia).
// Os números são arredondados na 6ª casa. Se só trocar a versão do Node e os hashes mudarem sem nenhuma mudança
// no código, a conta de ponto flutuante do motor mudou: confira com o git stash antes de regravar.
const EXPECTED_HASHES = [
  // andar 1, seed 1
  ['ef851b4ca2eb307d', '996a25ff8a25cbb2', 'cff920e63c4f0316', 'e3454696f028871c'],
  // andar 2, seed 7
  ['10fac859f2b4db27', 'f772be14db5fd0a0', 'a586f1d76d68be87', '5e571cd9fe161b3f'],
  // andar 3, seed 42, com itens e grãos
  ['1d8500536677d1a0', '92fe77e9d8b75236', '5f91b7454b75a811', 'c3cad2b97e0ae0dd'],
  // andar 4, seed 99
  ['ae43864a1e8429fd', 'a16e3b93a9314cb9', '9921e14e7ce82b4f', '7de936b10d4acd5c'],
  // andar 5, seed 1234, sala do chefe final
  ['b2c275c964da8716', '562726bb1c9782ef', '36572a425040c287', '36572a425040c287'],
  // andar 1, seed 5, sala do chefe
  ['a2531a08e10c2f05', '7c20a106794341bf', '7e6da90acad32f36', 'a5097ce4003614a7'],
  // andar 2, seed 3, todos os itens
  ['5e67c7766e4fd043', 'c9c7b4b64c949d1d', '82f91c5984d65eee', '75ed97509c5a943e'],
  // andar 1, seed 11, sem proteção (morre)
  ['2bc4c5f1430f4e5f', '95a110dbe3f42302', '95a110dbe3f42302', '95a110dbe3f42302'],
  // andar 2, seed 7, começa na sala do tesouro (pega o item)
  ['95ee2c6d2db55105', '5fa0cceb369e2b60', '0fea639f9e6f079d', '542b4db326ea8c1e'],
  // andar 3, seed 21, começa na Loja (compra)
  ['aa063e09f02b9a35', '60ad9405bd3f0b35', '7ffdb8585cdfde01', '004dac1c0c99845e'],
  // andar 1, seed 2, Cinquecento Turbo
  ['9551e17758f858c1', 'f449ac3fae43ce64', 'de749a41ff58274c', '3a7efb340ac31529'],
  // andar 4, seed 1, Bombardiro Crocodilo
  ['bbecd6a35182e750', 'a8db04e9b5371169', '7ddbc4d5b9b076c8', 'ee56bd797e41612c'],
  // andar 3, seed 42, Cappuccino Assassino
  ['41de2f4e7cf1b785', '3f641544d6a65855', '1370eeabdd698447', '3e55535afacd2c87'],
  // andar 2, seed 3, itens das levas A e B
  ['531477c9685718ea', 'a52e6c6e7fdec2fb', '8dbb5fa82750b803', 'e06eafb7be778d5b'],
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
