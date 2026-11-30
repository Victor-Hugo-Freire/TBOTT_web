import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { decodeSnapshot, encodeRunParts, encodeSnapshot, FIXED_RUN_KEYS, hydrateRun, joinRun, splitRun } from '../src/utils/coopSnapshot.js'
import { createSoloScenarioRun, getDriverOptions, SOLO_SCENARIOS } from './helpers/soloScenarios.js'
import { runScenario, stepScenario } from './helpers/runDriver.js'
import { TEST_BOSSES } from './helpers/testCatalog.js'

// A run tem que sobreviver à rede: o convidado remonta a run do host a partir de texto e, se o host sair,
// continua a simulação dali. Estes testes provam que o estado vai e volta sem perder nada e que a simulação
// continua igual depois da volta.

const TICKS = 2000

const optionsOf = getDriverOptions

// A run sem as chaves com valor undefined (o JSON as descarta e o código trata "sem a chave" e "undefined" igual)
function withoutUndefined(value) {
  if (Array.isArray(value)) return value.map(withoutUndefined)
  if (value !== null && typeof value === 'object') {
    const result = {}
    for (const [key, child] of Object.entries(value)) {
      if (child !== undefined) result[key] = withoutUndefined(child)
    }
    return result
  }
  return value
}

// Tudo que o JSON não guarda direito. Infinity e chaves undefined são tratados pelo codec e ficam de fora.
function findUnsafeValues(value, path = 'run', found = []) {
  if (typeof value === 'function' || typeof value === 'symbol' || typeof value === 'bigint') found.push(`${path}: ${typeof value}`)
  else if (typeof value === 'number' && Number.isNaN(value)) found.push(`${path}: NaN`)
  else if (value instanceof Map || value instanceof Set) found.push(`${path}: ${value.constructor.name}`)
  else if (Array.isArray(value)) {
    if (Object.keys(value).length !== value.length) found.push(`${path}: lista com buracos`)
    value.forEach((child, index) => {
      if (child === undefined) found.push(`${path}[${index}]: undefined dentro de lista`)
      else findUnsafeValues(child, `${path}[${index}]`, found)
    })
  } else if (value !== null && typeof value === 'object') {
    const proto = Object.getPrototypeOf(value)
    if (proto !== Object.prototype && proto !== null) found.push(`${path}: instância de ${proto.constructor?.name}`)
    for (const [key, child] of Object.entries(value)) findUnsafeValues(child, `${path}.${key}`, found)
  }
  return found
}

// Os quadros em que a run está num momento difícil de remontar: no meio de uma troca de sala ou de andar,
// com o chefe vivo, com tiros no ar, efeitos na tela, coisas no chão, morrendo...
const MOMENTS = {
  'troca de sala': (run) => run.transition?.type === 'room',
  'troca de andar': (run) => run.transition?.type === 'floor',
  'chefe vivo': (run) => run.targets.some((target) => target.boss && !target.dead),
  'chefe morrendo': (run) => run.targets.some((target) => target.boss && target.dead),
  'tiros no ar': (run) => run.enemyShots.length > 0,
  'efeitos na tela': (run) => run.flashes.length > 0,
  'coisas no chão': (run) => run.floor.rooms.some((room) => room.drops.length > 0),
  'poças e lascas dos itens': (run) => run.puddles.length > 0 || run.shards.length > 0,
  'tambor caindo': (run) => Boolean(run.drumDrop),
  'item sobre a cabeça': (run) => Boolean(run.pickup),
  morrendo: (run) => Boolean(run.death),
}

// Joga o cenário uma vez e devolve o primeiro quadro de cada momento (o número do quadro já jogado)
function findMoments(scenario) {
  const options = optionsOf(scenario)
  let run = createSoloScenarioRun(scenario)
  const found = {}
  for (let tick = 0; tick < TICKS && !run.finished; tick++) {
    run = stepScenario(run, tick, options)
    for (const [name, matches] of Object.entries(MOMENTS)) {
      if (!(name in found) && matches(run)) found[name] = tick + 1
    }
  }
  return found
}

// A run original joga TICKS quadros sem parar. A outra joga `rebuildAt`, é remontada pela rede (três textos) e
// joga o resto. As duas têm que terminar iguais.
function rebuiltFinalRun(scenario, rebuildAt) {
  const options = optionsOf(scenario)
  const before = runScenario(createSoloScenarioRun(scenario), 0, rebuildAt, options)
  const parts = encodeRunParts(before)
  const rebuilt = hydrateRun(parts)
  return runScenario(rebuilt, rebuildAt, TICKS - rebuildAt, options)
}

describe('codec do snapshot', () => {
  test('guarda Infinity, -Infinity, NaN e -0', () => {
    const value = { a: Infinity, b: -Infinity, c: NaN, d: -0, e: 0, f: [Infinity, 1.5], g: { h: Infinity } }
    const back = decodeSnapshot(encodeSnapshot(value))
    assert.deepStrictEqual(back, value) // deepStrictEqual separa -0 de 0 e confere NaN
    assert.ok(Object.is(back.d, -0))
    assert.ok(Object.is(back.e, 0))
  })

  test('números comuns voltam exatamente iguais', () => {
    const value = { a: 0.1 + 0.2, b: 1 / 3, c: 123456789.12345679, d: 1e-9, e: -2.5e21 }
    assert.deepStrictEqual(decodeSnapshot(encodeSnapshot(value)), value)
  })

  test('chave com valor undefined some, e o resto fica', () => {
    const back = decodeSnapshot(encodeSnapshot({ kind: 'graos', appearMs: undefined, x: 1 }))
    assert.deepStrictEqual(back, { kind: 'graos', x: 1 })
  })

  test('recusa um dado com a chave do marcador, e texto de número desconhecido', () => {
    assert.throws(() => encodeSnapshot({ a: { $num: 'Infinity' } }), /\$num/)
    assert.throws(() => decodeSnapshot('{"a":{"$num":"banana"}}'), /desconhecido/)
  })

  test('texto quebrado lança erro, em vez de devolver lixo', () => {
    assert.throws(() => decodeSnapshot('{"a":'))
    assert.throws(() => decodeSnapshot(''))
  })
})

describe('auditoria do estado da run', () => {
  test('a run não tem função, Map, Set, classe, símbolo, NaN nem lista com buraco', () => {
    for (const scenario of SOLO_SCENARIOS) {
      const options = optionsOf(scenario)
      let run = createSoloScenarioRun(scenario)
      for (let tick = 0; tick < TICKS && !run.finished; tick++) {
        run = stepScenario(run, tick, options)
        if (tick % 25 === 0) assert.deepEqual(findUnsafeValues(run), [], `${scenario.name}, quadro ${tick}`)
      }
    }
  })

  test('os cenários passam por todos os chefes do catálogo (cada um tem estado próprio)', () => {
    const seen = new Set()
    for (const scenario of SOLO_SCENARIOS) {
      const options = optionsOf(scenario)
      let run = createSoloScenarioRun(scenario)
      for (let tick = 0; tick < TICKS && !run.finished; tick++) {
        run = stepScenario(run, tick, options)
        for (const target of run.targets) if (target.boss) seen.add(target.enemyId)
      }
    }
    assert.deepEqual([...seen].sort(), Object.keys(TEST_BOSSES).sort())
  })

  test('o detector enxerga o que procura', () => {
    const unsafe = findUnsafeValues({ a: () => 1, b: new Map(), c: new Set(), d: [1, undefined], e: new (class Foo {})(), f: NaN })
    assert.equal(unsafe.length, 6)
  })

  test('as partes fixas não mudam durante a run (catálogos, chefes, pedestais)', () => {
    for (const scenario of SOLO_SCENARIOS) {
      const options = optionsOf(scenario)
      let run = createSoloScenarioRun(scenario)
      const initial = encodeSnapshot(splitRun(run).fixed)
      for (let tick = 0; tick < TICKS && !run.finished; tick++) {
        run = stepScenario(run, tick, options)
        if (tick % 100 === 0) assert.equal(encodeSnapshot(splitRun(run).fixed), initial, `${scenario.name}, quadro ${tick}`)
      }
      assert.equal(encodeSnapshot(splitRun(run).fixed), initial, scenario.name)
    }
  })

  test('splitRun e joinRun não perdem nem repetem campos', () => {
    const run = createSoloScenarioRun(SOLO_SCENARIOS[0])
    const parts = splitRun(run)
    assert.deepEqual(Object.keys(parts.fixed).sort(), [...FIXED_RUN_KEYS].sort())
    assert.ok(!('floor' in parts.state))
    assert.deepStrictEqual(joinRun(parts), run)
  })

  test('o estado de um quadro cabe num envio pequeno', () => {
    // Medido em 28/11/2026 nestes cenários: o estado vai de 1,3 a 10,8 KB (média de 4 KB; o maior é a luta com o
    // chefe), o andar chega a 5 KB e as partes fixas são 6,5 KB (só no começo). Os tetos abaixo têm folga e avisam
    // se algo passar a crescer sem limite.
    let largestState = 0
    let largestFloor = 0
    for (const scenario of SOLO_SCENARIOS) {
      const options = optionsOf(scenario)
      let run = createSoloScenarioRun(scenario)
      for (let tick = 0; tick < TICKS && !run.finished; tick++) {
        run = stepScenario(run, tick, options)
        if (tick % 10 === 0) {
          const parts = encodeRunParts(run)
          largestState = Math.max(largestState, parts.state.length)
          largestFloor = Math.max(largestFloor, parts.floor.length)
        }
      }
    }
    assert.ok(largestState < 24 * 1024, `estado de ${largestState} bytes`)
    assert.ok(largestFloor < 16 * 1024, `andar de ${largestFloor} bytes`)
  })
})

describe('(a) serializar e reconstruir o meio de uma run dá o mesmo estado', () => {
  for (const scenario of SOLO_SCENARIOS) {
    test(scenario.name, () => {
      const options = optionsOf(scenario)
      let run = createSoloScenarioRun(scenario)
      for (let tick = 0; tick < TICKS && !run.finished; tick++) {
        run = stepScenario(run, tick, options)
        if (tick % 50 === 0) {
          const rebuilt = hydrateRun(encodeRunParts(run))
          assert.deepStrictEqual(rebuilt, withoutUndefined(run), `quadro ${tick}`)
        }
      }
    })
  }

  test('serializar o que voltou dá o mesmo texto', () => {
    const run = runScenario(createSoloScenarioRun(SOLO_SCENARIOS[6]), 0, 700, optionsOf(SOLO_SCENARIOS[6]))
    const first = encodeRunParts(run)
    const second = encodeRunParts(hydrateRun(first))
    assert.deepEqual(second.texts, first.texts)
    assert.equal(decodeSnapshot(second.fixed).seed, run.seed)
  })
})

describe('(b) a mesma seed e as mesmas entradas dão a mesma run', () => {
  for (const scenario of SOLO_SCENARIOS) {
    test(`${scenario.name}: ${TICKS} quadros`, () => {
      const options = optionsOf(scenario)
      let one = createSoloScenarioRun(scenario)
      let other = createSoloScenarioRun(scenario)
      for (let tick = 0; tick < TICKS; tick++) {
        one = stepScenario(one, tick, options)
        other = stepScenario(other, tick, options)
        if (tick % 250 === 249) assert.deepStrictEqual(other, one, `quadro ${tick}`)
      }
      assert.deepStrictEqual(other, one)
    })
  }

  test('a seed muda a run (o teste não passa por coincidência)', () => {
    const first = runScenario(createSoloScenarioRun({ seed: 1, floorNumber: 1 }), 0, 500, { seed: 1 })
    const second = runScenario(createSoloScenarioRun({ seed: 2, floorNumber: 1 }), 0, 500, { seed: 1 })
    assert.notDeepStrictEqual(second.floor, first.floor)
  })
})

describe('(c) remontar de um snapshot e continuar dá o mesmo resultado da run original', () => {
  for (const scenario of SOLO_SCENARIOS) {
    test(`${scenario.name}: remontada em quadros espalhados`, () => {
      const original = runScenario(createSoloScenarioRun(scenario), 0, TICKS, optionsOf(scenario))
      for (const rebuildAt of [1, 333, 777, 1200, 1999]) {
        assert.deepStrictEqual(withoutUndefined(rebuiltFinalRun(scenario, rebuildAt)), withoutUndefined(original), `remontada no quadro ${rebuildAt}`)
      }
    })
  }

  test('remontada em momentos difíceis (troca de sala e de andar, chefe, tiros, efeitos, morte...)', () => {
    const covered = new Set()
    for (const scenario of SOLO_SCENARIOS) {
      const original = withoutUndefined(runScenario(createSoloScenarioRun(scenario), 0, TICKS, optionsOf(scenario)))
      for (const [moment, rebuildAt] of Object.entries(findMoments(scenario))) {
        if (rebuildAt >= TICKS) continue
        covered.add(moment)
        assert.deepStrictEqual(withoutUndefined(rebuiltFinalRun(scenario, rebuildAt)), original, `${scenario.name}: ${moment} (quadro ${rebuildAt})`)
      }
    }
    // Se os cenários deixarem de passar por um momento, o teste avisa em vez de ficar mais fraco em silêncio
    assert.deepEqual([...covered].sort(), Object.keys(MOMENTS).sort())
  })

  test('o convidado que recebe um quadro por vez (e o andar só quando muda) fica igual ao host a cada quadro', () => {
    for (const scenario of [SOLO_SCENARIOS[0], SOLO_SCENARIOS[3], SOLO_SCENARIOS[6]]) {
      const options = optionsOf(scenario)
      let host = createSoloScenarioRun(scenario)
      let received = null // o que o convidado guardou: { fixed, floor } em texto
      let previous = null // o que o host mandou na vez anterior
      let floorFrames = 0
      for (let tick = 0; tick < TICKS && !host.finished; tick++) {
        host = stepScenario(host, tick, options)
        const parts = encodeRunParts(host, previous)
        previous = parts.texts
        if (parts.floor !== null) floorFrames++
        received = { fixed: parts.fixed ?? received.fixed, floor: parts.floor ?? received.floor }
        const guest = hydrateRun({ ...received, state: parts.state })
        if (tick % 10 === 0) assert.deepStrictEqual(guest, withoutUndefined(host), `${scenario.name}, quadro ${tick}`)
      }
      // O andar não vai em todo quadro: é o que faz o envio caber em poucos KB
      assert.ok(floorFrames < TICKS / 2, `${scenario.name}: andar enviado em ${floorFrames} de ${TICKS} quadros`)
    }
  })

  test('o convidado remontado do último quadro vira a run principal e continua sem o host', () => {
    // O host some depois do quadro 900: o convidado tem o quadro 900 e joga o resto sozinho
    const scenario = SOLO_SCENARIOS[1]
    const options = optionsOf(scenario)
    const original = runScenario(createSoloScenarioRun(scenario), 0, TICKS, options)
    const lastFrame = encodeRunParts(runScenario(createSoloScenarioRun(scenario), 0, 900, options))
    const takenOver = runScenario(hydrateRun(lastFrame), 900, TICKS - 900, options)
    assert.deepStrictEqual(withoutUndefined(takenOver), withoutUndefined(original))
    assert.ok(takenOver.floor.rooms.filter((room) => room.visited).length > 1, 'o andar tem salas visitadas')
  })
})

describe('snapshot inválido não derruba o convidado', () => {
  const good = () => encodeRunParts(runScenario(createSoloScenarioRun(SOLO_SCENARIOS[0]), 0, 50, optionsOf(SOLO_SCENARIOS[0])))

  test('texto cortado', () => {
    const parts = good()
    assert.throws(() => hydrateRun({ ...parts, state: parts.state.slice(0, 40) }))
  })

  test('sem o andar, sem a sala atual ou sem jogador', () => {
    const parts = good()
    const state = decodeSnapshot(parts.state)
    assert.throws(() => hydrateRun({ ...parts, state: encodeSnapshot({ ...state, roomId: 'sala-que-nao-existe' }) }), /inválido/)
    assert.throws(() => hydrateRun({ ...parts, state: encodeSnapshot({ ...state, player: null }) }), /inválido/)
    assert.throws(() => hydrateRun({ ...parts, floor: encodeSnapshot({ rooms: 'nada' }) }), /inválido/)
    assert.throws(() => hydrateRun({ ...parts, state: encodeSnapshot({ ...state, targets: {} }) }), /inválido/)
  })
})
