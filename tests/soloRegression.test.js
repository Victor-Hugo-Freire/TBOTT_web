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
// Os números são arredondados na 6ª casa. Se só trocar a versão do Node e os hashes mudarem sem nenhuma mudança
// no código, a conta de ponto flutuante do motor mudou: confira com o git stash antes de regravar.
const EXPECTED_HASHES = [
  // andar 1, seed 1
  ['de1363c84f296f6f', 'c2af4c06aa23348f', '10f7a8ccac3d3ed3', 'cf2c9d9641f12f4c'],
  // andar 2, seed 7
  ['c5c794fe054e4d38', '3a3d5f5d421f2bd5', 'db505facf8900640', '1dd38127ab6c0d5a'],
  // andar 3, seed 42, com itens e grãos
  ['2fbb34ab6770a77d', '8b26fd72ede0146f', 'd4b780fdb6492a9f', '3c025565dea2f179'],
  // andar 4, seed 99
  ['1824f25eba1dde16', '1832298a49ee3284', '94d2457ca317f881', '6280a64acbbae547'],
  // andar 5, seed 1234, sala do chefe final
  ['8e9bffe227da59cb', '2c9789ed8f209fc8', 'caf9c6110721055f', 'caf9c6110721055f'],
  // andar 1, seed 5, sala do chefe
  ['8e35f70b14b28b71', '2e5f8b8e46eee8b6', '68f65ad32251cb50', '1da3837a24fbb815'],
  // andar 2, seed 3, todos os itens
  ['9934c5e9e6572bcd', 'd2336ba5a7f51843', 'd20f2ec29d30bd7a', '2494c8550ea97b6b'],
  // andar 1, seed 11, sem proteção (morre)
  ['ca267be9216969bc', '721be1437096218a', '721be1437096218a', '721be1437096218a'],
  // andar 2, seed 7, começa na sala do tesouro (pega o item)
  ['c958e15fa5518d97', '1328429f081ebaf1', '64d0b503f365bf5b', 'd0fe1ad37bdfc64e'],
  // andar 3, seed 21, começa na Loja (compra)
  ['6cecccf0235bdc2d', '5d54de6a235d3224', 'd14b1a1f64de0a2e', '4eb50f122014c505'],
  // andar 1, seed 2, Cinquecento Turbo
  ['92d91ac9ff5a7e41', '15fad42e6f94a04e', 'bc5697a0611f97e0', '9a959d104ff76c2b'],
  // andar 4, seed 1, Bombardiro Crocodilo
  ['32b56f34594fdebf', '647d1000d54515f7', '0c24b0fcefc5281f', 'e98d7ab1603cbe18'],
  // andar 3, seed 42, Cappuccino Assassino
  ['408f614f7d5cc1b4', '5ca8953fbca9c074', '0f87269d4986b41e', '2239548984091933'],
  // andar 2, seed 3, itens das levas A e B
  ['3fc3b7459a2c74a4', '24bd13a333d85893', 'b3475ae372a47f72', '16ae23d987641291'],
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
