import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { CLOSE_REASON_TEXT, INITIAL_LOBBY, lobbyReducer } from '../src/utils/coopLobby.js'

const update = (overrides = {}) => ({
  t: 'room:update',
  room: {
    code: 'K7QM4P',
    state: 'choosing',
    maxPlayers: 2,
    hostSlot: 0,
    you: { slot: 0, isHost: true },
    members: [
      { slot: 0, username: 'Ana', characterId: null, isHost: true, connected: true },
      { slot: 1, username: 'Beto', characterId: null, isHost: false, connected: true },
    ],
    ...overrides,
  },
})

const run = (...actions) => actions.reduce(lobbyReducer, INITIAL_LOBBY)
const message = (value) => ({ type: 'message', message: value })

describe('estado da sala no front', () => {
  test('começa fora de qualquer sala', () => {
    assert.equal(INITIAL_LOBBY.status, 'idle')
    assert.equal(INITIAL_LOBBY.code, null)
  })

  test('criou ou entrou pelo REST: conectando, com a chave e a vaga', () => {
    const host = run({ type: 'joined', room: { code: 'K7QM4P', slot: 0, state: 'waiting' } })
    assert.deepEqual([host.status, host.code, host.slot, host.isHost], ['connecting', 'K7QM4P', 0, true])

    const guest = run({ type: 'joined', room: { code: 'K7QM4P', slot: 1, state: 'choosing' } })
    assert.deepEqual([guest.status, guest.slot, guest.isHost], ['connecting', 1, false])
  })

  test('room:update leva para a sala de espera com os jogadores', () => {
    const state = run({ type: 'joined', room: { code: 'K7QM4P', slot: 0, state: 'waiting' } }, message(update()))

    assert.equal(state.status, 'lobby')
    assert.equal(state.roomState, 'choosing')
    assert.deepEqual(state.members.map((member) => member.username), ['Ana', 'Beto'])
    assert.equal(state.isHost, true)
  })

  test('escolher personagem aparece no room:update seguinte', () => {
    const picked = update({
      members: [
        { slot: 0, username: 'Ana', characterId: 'tung-tung-sahur', isHost: true, connected: true },
        { slot: 1, username: 'Beto', characterId: null, isHost: false, connected: true },
      ],
    })
    const state = run(message(update()), message(picked))

    assert.equal(state.members[0].characterId, 'tung-tung-sahur')
    assert.equal(state.members[1].characterId, null)
  })

  test('game:begin começa a partida e guarda quem joga', () => {
    const players = [
      { slot: 0, username: 'Ana', characterId: 'tung-tung-sahur' },
      { slot: 1, username: 'Beto', characterId: 'tung-tung-sabor' },
    ]
    const state = run(message(update()), message({ t: 'game:begin', hostSlot: 0, players }))

    assert.equal(state.status, 'playing')
    assert.deepEqual(state.players, players)
    assert.equal(state.isHost, true)
  })

  test('um room:update durante a partida não tira ninguém dela', () => {
    const state = run(message(update()), message({ t: 'game:begin', hostSlot: 0, players: [] }), message(update({ state: 'playing' })))

    assert.equal(state.status, 'playing')
  })

  test('antes da partida: sala fechada leva ao estado "closed" com o motivo', () => {
    const state = run(message(update()), message({ t: 'room:closed', reason: 'host_left' }))

    assert.equal(state.status, 'closed')
    assert.equal(state.closedReason, 'host_left')
    assert.ok(CLOSE_REASON_TEXT[state.closedReason])
  })

  test('durante a partida: o outro sai e quem fica continua jogando (e vira host se o host saiu)', () => {
    const playing = run(
      message({ ...update(), room: { ...update().room, you: { slot: 1, isHost: false } } }),
      message({ t: 'game:begin', hostSlot: 0, players: [] }),
    )
    assert.equal(playing.isHost, false)

    const state = lobbyReducer(lobbyReducer(playing, message({ t: 'room:member_left', slot: 0, newHostSlot: 1 })), message({ t: 'room:closed', reason: 'alone' }))

    assert.equal(state.status, 'playing', 'a partida continua')
    assert.deepEqual(state.partnerLeft, { slot: 0, newHostSlot: 1 })
    assert.equal(state.isHost, true, 'o convidado foi promovido')
    assert.equal(state.hostSlot, 1)
    assert.equal(state.closedReason, 'alone')
  })

  test('durante a partida: o host que perde o convidado continua host', () => {
    const state = run(message(update()), message({ t: 'game:begin', hostSlot: 0, players: [] }), message({ t: 'room:member_left', slot: 1, newHostSlot: 0 }))

    assert.equal(state.isHost, true)
    assert.deepEqual(state.partnerLeft, { slot: 1, newHostSlot: 0 })
  })

  test('socket fechado antes da partida: sala fechada por falta de conexão; o motivo do servidor vale mais', () => {
    assert.equal(run(message(update()), { type: 'socket_closed', code: 1006 }).closedReason, 'connection')
    assert.equal(run(message(update()), message({ t: 'room:closed', reason: 'expired' }), { type: 'socket_closed', code: 4000 }).closedReason, 'expired')
  })

  test('socket fechado no meio da partida não encerra a partida: só marca a conexão perdida', () => {
    const state = run(message(update()), message({ t: 'game:begin', hostSlot: 0, players: [] }), { type: 'socket_closed', code: 1006 })

    assert.equal(state.status, 'playing')
    assert.equal(state.connectionLost, true)
  })

  test('fim normal da partida: o servidor fecha a sala (finished) e o socket em seguida, e isso NÃO é conexão perdida', () => {
    const state = run(
      message(update()),
      message({ t: 'game:begin', hostSlot: 0, players: [] }),
      message({ t: 'room:closed', reason: 'finished' }),
      { type: 'socket_closed', code: 4000 },
    )

    assert.equal(state.status, 'playing')
    assert.equal(state.closedReason, 'finished')
    assert.equal(state.connectionLost, false, 'a tela do fim não pode mostrar "A conexão caiu"')
  })

  test('fechar o socket de quem não está em sala não muda nada', () => {
    assert.equal(lobbyReducer(INITIAL_LOBBY, { type: 'socket_closed', code: 1000 }), INITIAL_LOBBY)
  })

  test('erro do servidor fica guardado até ser limpo', () => {
    const state = run(message(update()), message({ t: 'error', code: 'COOP_NOT_READY', error: 'Os dois precisam escolher.' }))
    assert.deepEqual(state.error, { code: 'COOP_NOT_READY', message: 'Os dois precisam escolher.' })
    assert.equal(lobbyReducer(state, { type: 'clear_error' }).error, null)
  })

  test('continuar sozinho (o convidado que assumiu porque o host parou de responder): a partida segue, sem conexão', () => {
    const playing = run(message(update()), message({ t: 'game:begin', hostSlot: 0, players: [] }))
    const alone = lobbyReducer(playing, { type: 'continue_alone' })

    assert.equal(alone.status, 'playing')
    assert.equal(alone.connectionLost, true)
    assert.equal(alone.isHost, true)
    assert.equal(lobbyReducer(INITIAL_LOBBY, { type: 'continue_alone' }), INITIAL_LOBBY, 'fora de partida não muda nada')
  })

  test('reset volta ao começo e mensagens desconhecidas são ignoradas', () => {
    assert.equal(run(message(update()), { type: 'reset' }), INITIAL_LOBBY)
    const state = run(message(update()))
    assert.equal(lobbyReducer(state, message({ t: 'coisa:nova' })), state)
  })

  test('todos os motivos de fechamento que a API manda têm texto', () => {
    for (const reason of ['host_left', 'expired', 'finished', 'alone', 'abandoned']) {
      assert.ok(CLOSE_REASON_TEXT[reason], reason)
    }
  })
})
