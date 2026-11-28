import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { LEGACY_SOUND_NAMES } from '../src/audio/soundEffects/legacySoundRecipes.js'
import { MIX_LAYERS } from '../src/audio/soundEffects/mixLayers.js'
import { createSoundCatalog, SOUND_CATALOG } from '../src/audio/soundEffects/soundCatalog.js'
import {
  findLegacySoundsWithoutEntry,
  validateSoundCatalog,
  validateSoundEntry,
} from '../src/audio/soundEffects/soundCatalogValidation.js'
import { PROTECTED_VOICE_PRIORITY } from '../src/audio/voicePriority.js'

const LEGACY_SOUND_COUNT = 157

// Uma entrada válida, para os testes mudarem um campo de cada vez
const VALID_ENTRY = Object.freeze({
  volumeDb: -12,
  legado: 'room-door-open',
  intencao: 'As portas abriram.',
  categoria: 'jogo',
  camadaDaMixagem: 'mundo',
  prioridade: 50,
  variacao: { pitch: 0.03, volume: 0.06 },
  intervaloMs: 100,
  vozes: 3,
  pan: 0.5,
})

const problemsOf = (entry, id = 'world.door.open') => validateSoundEntry(id, entry, { legacyNames: LEGACY_SOUND_NAMES })

describe('catálogo de sons do jogo', () => {
  test('todas as entradas cumprem as regras', () => {
    assert.deepEqual(validateSoundCatalog(SOUND_CATALOG, { legacyNames: LEGACY_SOUND_NAMES }), [])
  })

  test('os 157 sons antigos estão no catálogo, cada um uma vez só (nenhum ficaria mudo)', () => {
    assert.equal(LEGACY_SOUND_NAMES.length, LEGACY_SOUND_COUNT)
    assert.deepEqual(findLegacySoundsWithoutEntry(SOUND_CATALOG, LEGACY_SOUND_NAMES), [])
    assert.equal(SOUND_CATALOG.idByLegacyName.size, LEGACY_SOUND_COUNT)
  })

  test('sobrevivência e momentos nunca são cortados quando o barramento lota', () => {
    const critical = [...SOUND_CATALOG.entries].filter(([, entry]) => ['sobrevivencia', 'momento'].includes(entry.camadaDaMixagem))
    assert.ok(critical.length > 0)
    for (const [id, entry] of critical) assert.ok(entry.prioridade >= PROTECTED_VOICE_PRIORITY, `${id} tem prioridade ${entry.prioridade}`)
  })

  test('cada som está numa camada da mixagem que existe', () => {
    for (const [id, entry] of SOUND_CATALOG.entries) assert.ok(Object.hasOwn(MIX_LAYERS, entry.camadaDaMixagem), id)
  })
})

describe('validação de uma entrada do catálogo', () => {
  test('a entrada de exemplo é válida', () => {
    assert.deepEqual(problemsOf(VALID_ENTRY), [])
  })

  test('recusa id fora do formato <grupo>.<quem>.<evento>', () => {
    for (const id of ['door.open', 'world', 'world.Door.open', 'world.door_open', 'som1', 'world..open']) {
      assert.ok(problemsOf(VALID_ENTRY, id).some((problem) => problem.includes('formato')), id)
    }
  })

  test('recusa campo desconhecido (um erro de digitação passaria em silêncio)', () => {
    assert.ok(problemsOf({ ...VALID_ENTRY, volumDb: -3 }).some((problem) => problem.includes('campo desconhecido: volumDb')))
  })

  test('exige a intenção numa linha só', () => {
    assert.ok(problemsOf({ ...VALID_ENTRY, intencao: '' }).length > 0)
    assert.ok(problemsOf({ ...VALID_ENTRY, intencao: 'linha 1\nlinha 2' }).length > 0)
    assert.ok(problemsOf({ ...VALID_ENTRY, intencao: 'x'.repeat(161) }).length > 0)
  })

  test('volume nunca positivo, prioridade inteira de 0 a 100, variação de até 25%', () => {
    assert.ok(problemsOf({ ...VALID_ENTRY, volumeDb: 2 }).length > 0)
    assert.ok(problemsOf({ ...VALID_ENTRY, prioridade: 101 }).length > 0)
    assert.ok(problemsOf({ ...VALID_ENTRY, prioridade: 50.5 }).length > 0)
    assert.ok(problemsOf({ ...VALID_ENTRY, variacao: { pitch: 0.3, volume: 0 } }).length > 0)
    assert.ok(problemsOf({ ...VALID_ENTRY, vozes: 0 }).length > 0)
    assert.ok(problemsOf({ ...VALID_ENTRY, pan: 1.5 }).length > 0)
  })

  test('a camada "momento" (0 dB) só vale com duck na música', () => {
    const moment = { ...VALID_ENTRY, camadaDaMixagem: 'momento' }
    assert.ok(problemsOf(moment).some((problem) => problem.includes('duck')))
    assert.deepEqual(problemsOf({ ...moment, duck: 'strong' }), [])
    assert.ok(problemsOf({ ...moment, duck: 'enorme' }).length > 0)
  })

  test('só os ids ui.* usam a categoria e a camada de interface', () => {
    assert.ok(problemsOf({ ...VALID_ENTRY, categoria: 'interface', camadaDaMixagem: 'interface' }).length > 0)
    const interfaceEntry = { ...VALID_ENTRY, categoria: 'interface', camadaDaMixagem: 'interface' }
    assert.deepEqual(problemsOf(interfaceEntry, 'ui.confirm'), [])
    assert.ok(problemsOf({ ...interfaceEntry, camadaDaMixagem: 'mundo' }, 'ui.confirm').length > 0)
  })

  test('precisa de camadas ZzFX ou de legado, e só de um dos dois', () => {
    const { legado, ...withoutSource } = VALID_ENTRY
    assert.ok(legado)
    assert.ok(problemsOf(withoutSource).length > 0)
    assert.ok(problemsOf({ ...VALID_ENTRY, camadas: [{ zzfx: [1] }] }).length > 0)
    assert.deepEqual(problemsOf({ ...withoutSource, camadas: [{ zzfx: [0.5, 0, 330], em: 0.01 }] }), [])
  })

  test('confere as camadas ZzFX: até 21 números, posições vazias do designer valem, em nunca negativo', () => {
    const { legado, ...withoutSource } = VALID_ENTRY
    assert.ok(legado)
    assert.ok(problemsOf({ ...withoutSource, camadas: [] }).length > 0)
    assert.ok(problemsOf({ ...withoutSource, camadas: [{ zzfx: new Array(22).fill(0) }] }).length > 0)
    assert.ok(problemsOf({ ...withoutSource, camadas: [{ zzfx: [1, 'alto'] }] }).length > 0)
    assert.ok(problemsOf({ ...withoutSource, camadas: [{ zzfx: [1], em: -0.1 }] }).length > 0)
    assert.deepEqual(problemsOf({ ...withoutSource, camadas: [{ zzfx: [, , , , 0.1, , , , 9] }] }), []) // eslint-disable-line no-sparse-arrays
  })

  test('recusa nome de som antigo que não existe', () => {
    assert.ok(problemsOf({ ...VALID_ENTRY, legado: 'room-porta-que-nao-existe' }).length > 0)
  })
})

describe('montagem do catálogo a partir dos grupos', () => {
  test('aponta id repetido, id no arquivo de outro grupo e som antigo usado duas vezes', () => {
    const catalog = createSoundCatalog({
      world: { 'world.door.open': VALID_ENTRY, 'enemy.no-arquivo-errado.hurt': { ...VALID_ENTRY, legado: 'room-pickup' } },
      economy: { 'world.door.open': VALID_ENTRY },
    })
    const problems = validateSoundCatalog(catalog, { legacyNames: LEGACY_SOUND_NAMES })

    assert.ok(problems.some((problem) => problem.includes('world.door.open: id repetido')))
    assert.ok(problems.some((problem) => problem.includes('enemy.no-arquivo-errado.hurt: está no arquivo de outro grupo')))
  })

  test('aponta o mesmo som antigo em duas entradas', () => {
    const catalog = createSoundCatalog({
      world: { 'world.door.open': VALID_ENTRY, 'world.door.open-again': VALID_ENTRY },
    })
    const problems = validateSoundCatalog(catalog, { legacyNames: LEGACY_SOUND_NAMES })
    assert.ok(problems.some((problem) => problem.includes('room-door-open: som antigo usado por')))
  })

  test('traduz o nome antigo para o id', () => {
    assert.equal(SOUND_CATALOG.idByLegacyName.get('character-tung-tung-sahur-acerto'), 'player.bat.hit')
    assert.equal(SOUND_CATALOG.idByLegacyName.get('mob-cannolo-carica-ataque'), 'enemy.cannolo-carica.contact')
    assert.equal(SOUND_CATALOG.idByLegacyName.get('boss-nonna-lasagnona-camada'), 'boss.nonna-lasagnona.phase.layer-loss')
  })
})
