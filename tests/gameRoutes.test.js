import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { shouldStartGameMusic } from '../src/audio/music/mesaDoJogo.js'
import { getTrackForContext } from '../src/audio/music/trackSelection.js'
import { shouldPlayVilaEsperaForPathname } from '../src/data/vilaEsperaMusic.js'
import { GAME_ROUTES, isGameRoute, ROUTES } from '../src/routes/paths.js'

// A partida online (/online/jogo) usa a mesma música do solo (/jogo): só o mapeamento de rotas mudou (paths.js).

describe('telas do jogo para a música', () => {
  test('o solo e a partida online são telas do jogo; o resto não', () => {
    assert.deepEqual(GAME_ROUTES, ['/jogo', '/online/jogo'])
    assert.ok(isGameRoute(ROUTES.novaPartida))
    assert.ok(isGameRoute(ROUTES.jogoOnline))
    for (const pathname of ['/', '/menu', '/online', '/online/sala', '/selecao-personagem', '/ranking', '/opcoes', '/jogo/', '/online/jogo/x']) {
      assert.equal(isGameRoute(pathname), false, pathname)
    }
  })

  test('a Vila Espera para nas duas telas do jogo e toca nas outras', () => {
    assert.equal(shouldPlayVilaEsperaForPathname('/jogo'), false)
    assert.equal(shouldPlayVilaEsperaForPathname('/online/jogo'), false)
    assert.equal(shouldPlayVilaEsperaForPathname('/online/sala'), true)
    assert.equal(shouldPlayVilaEsperaForPathname('/menu'), true)
  })

  test('a música do jogo começa nas duas telas do jogo (com o áudio destravado)', () => {
    for (const pathname of ['/jogo', '/online/jogo']) {
      assert.equal(shouldStartGameMusic({ pathname, audioState: 'ready', activeMusicName: null }), true, pathname)
      assert.equal(shouldStartGameMusic({ pathname, audioState: 'idle', activeMusicName: null }), false, pathname)
    }
    assert.equal(shouldStartGameMusic({ pathname: '/online/sala', audioState: 'ready', activeMusicName: null }), false)
  })

  test('a faixa da partida online é a mesma do solo em cada contexto', () => {
    for (const context of [{ floorNumber: 1, roomType: 'comum' }, { floorNumber: 3, roomType: 'loja' }, { floorNumber: 2, roomType: 'chefe', bossPhase: 1, bossState: 'luta' }]) {
      assert.equal(getTrackForContext({ ...context, pathname: '/online/jogo' }), getTrackForContext({ ...context, pathname: '/jogo' }), JSON.stringify(context))
    }
    assert.notEqual(getTrackForContext({ floorNumber: 1, roomType: 'comum', pathname: '/online/sala' }), getTrackForContext({ floorNumber: 1, roomType: 'comum', pathname: '/online/jogo' }))
  })
})
