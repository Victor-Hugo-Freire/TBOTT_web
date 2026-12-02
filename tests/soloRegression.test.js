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
// Regravados na revisão final de balanceamento (01/12/2026, docs/revisao-balanceamento.md): escala por andar dos inimigos e dos
// chefes, teto do acúmulo de dano, Barril sem invencibilidade contínua e números novos no catálogo. Conferido antes de regravar: com o
// catálogo antigo, a escala zerada, os tetos desligados, a regra antiga do Barril e sem o campo novo warningTempo, os 14 hashes de antes
// batiam, ou seja, só as regras pedidas mudaram o solo.
// Os números são arredondados na 6ª casa. Se só trocar a versão do Node e os hashes mudarem sem nenhuma mudança
// no código, a conta de ponto flutuante do motor mudou: confira com o git stash antes de regravar.
const EXPECTED_HASHES = [
  // andar 1, seed 1
  ['3bb3849dcaf41dd0', 'af7abefe82e81156', 'f7cd6c7eafa1936d', '3d1bf46731a9527d'],
  // andar 2, seed 7
  ['c316c924c9ea1f14', '262c427ae03cf5f6', '252a87411e308096', 'ee1b8721f0a57348'],
  // andar 3, seed 42, com itens e grãos
  ['f1a1157d8567afa6', '32f5404e78074fd5', 'a061429894269994', '5dc38e77cf42e05c'],
  // andar 4, seed 99
  ['b3b1a8d8e878f762', '218dd9cc5f030dcd', '7ec1a3848740f5a4', 'abf2ceee6f4a9b2e'],
  // andar 5, seed 1234, sala do chefe final
  ['f761048c75a334ec', '9aeef5e00aadc2bb', '927535401b73abf4', '16409803294b5add'],
  // andar 1, seed 5, sala do chefe
  ['b5c951f9cc1724b2', 'c282e104f1e810bb', 'db237871c3e1376e', 'b37cd8213ee296ec'],
  // andar 2, seed 3, todos os itens
  ['f5f59aab2957e719', 'dcc445ed6cd5dbb2', '3dfdd75aa405b98d', '66f30c07e8abf5db'],
  // andar 1, seed 11, sem proteção (morre)
  ['f981ada731f39644', 'f526a79f3464c027', 'f526a79f3464c027', 'f526a79f3464c027'],
  // andar 2, seed 7, começa na sala do tesouro (pega o item)
  ['a224f34e922ba31c', '9bd62f2357c12893', '7713c40f8abb23b4', 'b2242b17890ce887'],
  // andar 3, seed 21, começa na Loja (compra)
  ['bb908c65b0e39bfa', '285444205aab2be0', '16c5f15a58ad2000', '3f25da1027b56f37'],
  // andar 1, seed 2, Cinquecento Turbo
  ['a43e3ccfdc175a59', '193f3d465f80f357', '9c6336ebc9d89cbb', '6d8a31ecff31f76f'],
  // andar 4, seed 1, Bombardiro Crocodilo
  ['b007063ac91c201a', '8d5fdc9fa01cb9e9', 'c6be8d6df0cb856b', 'd84ec0b263450712'],
  // andar 3, seed 42, Cappuccino Assassino
  ['fd0d63d1ba4d33e3', 'a95e106ff59f5a1c', '10398582579a7376', 'ba2d87a4c3801a76'],
  // andar 2, seed 3, itens das levas A e B
  ['1ad3efdc834f9862', '343f8d3c4230b229', 'ad01cf18ba94c2d2', 'd49fb439fcc53e1e'],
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
