import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { getCoopSocketUrl, openCoopSocket } from '../src/utils/coopConnection.js'

// Um WebSocket de mentira: guarda o que foi enviado e deixa o teste disparar os eventos
class FakeSocket extends EventTarget {
  constructor(url) {
    super()
    this.url = url
    this.readyState = 0
    this.sent = []
    this.closedWith = null
  }

  open() {
    this.readyState = 1
    this.dispatchEvent(new Event('open'))
  }

  receive(data) {
    this.dispatchEvent(Object.assign(new Event('message'), { data }))
  }

  shut(code, reason = '') {
    this.readyState = 3
    this.dispatchEvent(Object.assign(new Event('close'), { code, reason }))
  }

  send(text) {
    this.sent.push(text)
  }

  close(code, reason) {
    this.closedWith = { code, reason }
    this.shut(code, reason)
  }
}

describe('endereço do socket', () => {
  test('http vira ws e https vira wss, com a chave normalizada', () => {
    assert.equal(getCoopSocketUrl('http://localhost:8000', 'k7q m4p'), 'ws://localhost:8000/api/coop/socket?code=K7QM4P')
    assert.equal(getCoopSocketUrl('https://api.exemplo.com', 'K7QM4P'), 'wss://api.exemplo.com/api/coop/socket?code=K7QM4P')
    assert.equal(getCoopSocketUrl('http://192.168.0.10:8000', 'K7QM4P'), 'ws://192.168.0.10:8000/api/coop/socket?code=K7QM4P')
  })
})

describe('abrir o socket da sala', () => {
  async function open(overrides = {}) {
    const events = { order: [], messages: [], closes: [], sockets: [] }
    const connection = await openCoopSocket({
      apiUrl: 'http://localhost:8000',
      code: 'K7QM4P',
      ensureSession: async () => { events.order.push('sessão') },
      createSocket: (url) => {
        events.order.push('socket')
        const socket = new FakeSocket(url)
        events.sockets.push(socket)
        return socket
      },
      onMessage: (message) => events.messages.push(message),
      onClose: (info) => events.closes.push(info),
      ...overrides,
    })
    return { connection, events, socket: events.sockets[0] }
  }

  test('renova a sessão (GET /api/auth/me) ANTES de criar o socket', async () => {
    const { events, socket } = await open()

    assert.deepEqual(events.order, ['sessão', 'socket'])
    assert.equal(socket.url, 'ws://localhost:8000/api/coop/socket?code=K7QM4P')
  })

  test('se a sessão não renova, o erro sobe e nenhum socket é criado', async () => {
    const created = []

    await assert.rejects(
      openCoopSocket({
        apiUrl: 'http://localhost:8000',
        code: 'K7QM4P',
        ensureSession: async () => { throw Object.assign(new Error('Faça login para continuar.'), { status: 401 }) },
        createSocket: (url) => { created.push(url); return new FakeSocket(url) },
      }),
      /Faça login/,
    )
    assert.deepEqual(created, [])
  })

  test('entrega só mensagens JSON com o campo "t"; o resto é ignorado', async () => {
    const { events, socket } = await open()

    socket.receive(JSON.stringify({ t: 'room:update', room: { code: 'K7QM4P' } }))
    socket.receive('isto não é json')
    socket.receive(JSON.stringify({ semTipo: true }))
    socket.receive(JSON.stringify(['lista']))
    socket.receive('null')
    socket.receive(JSON.stringify({ t: 'game:begin', hostSlot: 0, players: [] }))

    assert.deepEqual(events.messages.map((message) => message.t), ['room:update', 'game:begin'])
  })

  test('send só envia com o socket aberto, e em JSON', async () => {
    const { connection, socket } = await open()

    assert.equal(connection.isOpen(), false)
    assert.equal(connection.send({ t: 'lobby:start' }), false)
    assert.deepEqual(socket.sent, [])

    socket.open()
    assert.equal(connection.isOpen(), true)
    assert.equal(connection.send({ t: 'lobby:pick', characterId: 'tung-tung-sahur' }), true)
    assert.deepEqual(socket.sent, ['{"t":"lobby:pick","characterId":"tung-tung-sahur"}'])
  })

  test('avisa quando o socket fecha, com o código e o motivo', async () => {
    const { events, socket } = await open()

    socket.open()
    socket.shut(4409, 'COOP_ROOM_STARTED')

    assert.deepEqual(events.closes, [{ code: 4409, reason: 'COOP_ROOM_STARTED' }])
  })

  test('close() fecha com o código pedido (1000 por padrão)', async () => {
    const { connection, socket } = await open()
    socket.open()

    connection.close()
    assert.deepEqual(socket.closedWith, { code: 1000, reason: 'left' })
  })

  test('um erro de rede do socket não vira exceção', async () => {
    const { socket } = await open()

    assert.doesNotThrow(() => socket.dispatchEvent(new Event('error')))
  })
})
