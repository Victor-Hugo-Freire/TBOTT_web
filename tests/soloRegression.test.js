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
// Regravados em 01/12/2026 com os 6 itens da Loja no catálogo (Seringa de Trembolona, Ímã de Geladeira, Cofrinho, Esparadrapo, Garrafa
// Térmica e Guarda-Chuva): com o catálogo antigo os 14 hashes de antes deram iguais, ou seja, o código novo não muda o solo; mudou só o
// sorteio da lista dos itens (run.itemPools), que está no estado.
// Regravados em 01/12/2026 com os 11 itens da Adega e do Palco no catálogo: com o catálogo sem eles os 14 hashes de antes deram iguais, ou seja,
// o código novo (veneno, medo, rolada, carga da Guitarra...) não muda o solo; mudou só o sorteio da lista dos itens (run.itemPools), que está no estado.
// Regravados de novo em 01/12/2026 no balanceamento dos itens novos (Seringa de Trembolona +0,5 de dano e golpe ×1,1, Cofrinho até +1, Globo
// de Espelho a cada 0,75 s e Sapato de Sapateado a cada 0,6 s): o catálogo faz parte do estado, então só os números do catálogo mudaram.
// Regravados de novo em 01/12/2026: a Guitarra perdeu a chave chordMinMs do catálogo (o acorde só sai com a barra cheia).
// Regravados no merge da leva D (Pacto) com a Loja, a Adega e o Palco (01/12/2026): o catálogo tem os 59 itens e o sorteio das listas mudou.
// Regravados com o Dado (Fliperama) no catálogo, que tem 60 itens (01/12/2026): com o catálogo sem o Dado os 14 hashes de antes deram iguais,
// ou seja, o código novo não muda o solo; mudou só o sorteio da lista do Fliperama (run.itemPools), que está no estado.
// Os números são arredondados na 6ª casa. Se só trocar a versão do Node e os hashes mudarem sem nenhuma mudança
// no código, a conta de ponto flutuante do motor mudou: confira com o git stash antes de regravar.
const EXPECTED_HASHES = [
  // andar 1, seed 1
  ['b2d8a4921f322a7b', 'c87a1f3a594e8c45', 'b5a9c7fa136ff390', '4f3e32b50b458040'],
  // andar 2, seed 7
  ['1dce24f48305280e', '15bdd044b6369ffe', '47b71c02e6da2522', '01bf789cf310b326'],
  // andar 3, seed 42, com itens e grãos
  ['102c34e1aaa49744', '85d680186288ddf8', 'b58eb4ac31d6e161', '32300ecff2201a7d'],
  // andar 4, seed 99
  ['de876ce2fdeb5dd3', '145f854fc9a64565', '655a306e3c71a974', 'fa9ead54231d722b'],
  // andar 5, seed 1234, sala do chefe final
  ['e04aa552f9ed67c3', '4558c011004f82bb', 'd355bd4be03adc76', 'd355bd4be03adc76'],
  // andar 1, seed 5, sala do chefe
  ['75cf8b226dcfd6b1', '70c38e069f74774b', '027cec9a8b715a0b', '9fb4d907b91f79b8'],
  // andar 2, seed 3, todos os itens
  ['b7c25fb0efef0521', '7524fb44370f9135', 'c0c89f8b2ce18bbe', '40499fcd771e4ac9'],
  // andar 1, seed 11, sem proteção (morre)
  ['2b7954bdc64aaa20', '5c78b41ee0c50ac7', '5c78b41ee0c50ac7', '5c78b41ee0c50ac7'],
  // andar 2, seed 7, começa na sala do tesouro (pega o item)
  ['92f66ca6ab204977', 'b4b04f2c868ee36a', '279a650c11a1c163', '696819377d6918ff'],
  // andar 3, seed 21, começa na Loja (compra)
  ['215f9d6cea24c65d', '1209d685c3e8c71b', 'b93bf4ed6f9b224d', 'e3f664cc4a868825'],
  // andar 1, seed 2, Cinquecento Turbo
  ['e64ea16dd34ec19c', 'fea8b2fb278c6a91', '1290d41c941be578', '6f4ed06933a80ad0'],
  // andar 4, seed 1, Bombardiro Crocodilo
  ['b8021494de3667a2', '125637e583285535', 'b600e1ce1ff83907', 'adcaefd6a8193769'],
  // andar 3, seed 42, Cappuccino Assassino
  ['89edaa5620be3054', '16a0bfb152ff8d14', '1304b8dbe97b518e', '6cac271231452b88'],
  // andar 2, seed 3, itens das levas A e B
  ['f332564f832962bb', 'a5cba03c49859485', 'd4fa5081bd3d062d', 'c11891a647e890cc'],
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
