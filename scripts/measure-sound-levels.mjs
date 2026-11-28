// Mede o nível de cada som do catálogo contra a música do andar 1 e diz se ele cabe na faixa da camada dele
// (src/audio/soundEffects/mixLayers.js).
//
// Uso:
//   npm run efeitos:medir                    tabela de todos os sons
//   npm run efeitos:medir -- player. boss.   só os ids que começam com esses prefixos
//   npm run efeitos:medir -- --json          a mesma medida em JSON (para comparar uma etapa com a outra)
//   npm run efeitos:medir -- --verificar     sai com erro se algum som estiver fora da faixa ou passar do pico
//
// Como mede (regras do Victor, 2026-11-28):
// - música de referência: a faixa do andar 1 com o nível da mesa do jogo, passada pela cadeia do master (o modelo
//   offline de scripts/trilha/analise.mjs: filtros, reverb, compressor e ganho de saída); RMS do loop inteiro;
// - cada som: gerado como no jogo (soundBufferCache.js, com o pico normalizado em -1 dBFS) e multiplicado pelo
//   volumeDb da entrada; RMS no trecho audível (até cair 60 dB abaixo do pico) e pico;
// - diferença para a música com os volumes padrão das Opções (música 70, efeitos 80; telas a 0,8 do ganho).
// Pico e RMS da tabela são os do som isolado, antes do volume das Opções. Nada é gravado em disco.
// Mede também o trecho de música da prévia do volume nas Opções (volumeControlPreview.js): o RMS dele contra o da
// faixa inteira, sem e com os fades de entrada e de saída.

import { ganhoDoVolume, INTERFACE_BUS_GAIN_SHARE } from '../src/audio/AudioManager.js'
import { dbToGain, gainToDb } from '../src/audio/decibels.js'
import { prepararFaixa } from '../src/audio/masterizacao.js'
import { FAIXAS, ganhoDoNivel } from '../src/audio/music/faixas.js'
import { NIVEL_DO_JOGO } from '../src/audio/music/mesaDoJogo.js'
import { obterFaixa } from '../src/audio/music/musicas.js'
import { MIX_LAYERS, MIX_REFERENCE_MUSIC_TRACK_ID } from '../src/audio/soundEffects/mixLayers.js'
import { SOUND_CATALOG } from '../src/audio/soundEffects/soundCatalog.js'
import { normalizePeak, renderSoundEntry, SOUND_PEAK_TARGET_DBFS } from '../src/audio/soundEffects/soundBufferCache.js'
import { DEFAULT_OPTIONS } from '../src/utils/options.js'
import {
  EFFECTS_PREVIEW_SOUND_ID,
  MUSIC_PREVIEW_DURATION_MS,
  MUSIC_PREVIEW_FADE_IN_MS,
  MUSIC_PREVIEW_FADE_OUT_MS,
  MUSIC_PREVIEW_START_MS,
  MUSIC_PREVIEW_TRACK_ID,
} from '../src/audio/volumeControlPreview.js'
import { aplicarCadeiaDoMaster } from './trilha/analise.mjs'

const AUDIBLE_FLOOR_BELOW_PEAK_DB = 60
// Taxa do contexto falso: qualquer uma serve, porque o cache gera os sons antigos sempre na taxa dele (48 kHz)
const RENDER_CONTEXT_SAMPLE_RATE_HZ = 44100
const MUSIC_RANDOM_SEED = 20261128
const SUGGESTION_ROUNDING_DB = 0.1

const args = process.argv.slice(2)
const printJson = args.includes('--json')
const failOnProblems = args.includes('--verificar')
const idPrefixes = args.filter((arg) => !arg.startsWith('--'))

// Math.random com semente, só durante a música: a variação dos instrumentos fica igual em toda medição
function withSeededRandom(seed, run) {
  const originalRandom = Math.random
  let state = seed >>> 0
  Math.random = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let mixed = state
    mixed = Math.imul(mixed ^ (mixed >>> 15), mixed | 1)
    mixed ^= mixed + Math.imul(mixed ^ (mixed >>> 7), mixed | 61)
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296
  }
  try {
    return run()
  } finally {
    Math.random = originalRandom
  }
}

function rmsDbfs(channels) {
  let sum = 0
  let count = 0
  for (const channel of channels) {
    for (const sample of channel) { sum += sample * sample; count++ }
  }
  return gainToDb(Math.sqrt(sum / count))
}

// RMS do trecho audível e pico de um som mono
function measureSound(samples) {
  let peak = 0
  for (const sample of samples) peak = Math.max(peak, Math.abs(sample))
  const audibleFloor = peak * dbToGain(-AUDIBLE_FLOOR_BELOW_PEAK_DB)
  let lastAudibleIndex = 0
  for (let index = samples.length - 1; index >= 0; index--) {
    if (Math.abs(samples[index]) > audibleFloor) { lastAudibleIndex = index; break }
  }
  return {
    peakDbfs: gainToDb(peak),
    rmsDbfs: rmsDbfs([samples.subarray(0, lastAudibleIndex + 1)]),
    audibleMs: ((lastAudibleIndex + 1) / samples.sampleRate) * 1000,
  }
}

// Contexto falso só para gerar os sons antigos (eles pedem createBuffer e createBufferSource)
function createRenderContext() {
  return {
    sampleRate: RENDER_CONTEXT_SAMPLE_RATE_HZ,
    createBuffer(channelCount, length, sampleRate) {
      const channels = Array.from({ length: channelCount }, () => new Float32Array(length))
      return { length, sampleRate, numberOfChannels: channelCount, getChannelData: (index) => channels[index] }
    },
    createBufferSource() { return { buffer: null } },
  }
}

function measureReferenceMusic() {
  const trackId = MIX_REFERENCE_MUSIC_TRACK_ID
  const prepared = withSeededRandom(MUSIC_RANDOM_SEED, () => prepararFaixa(obterFaixa(trackId)))
  const gameLevel = ganhoDoNivel(trackId) * NIVEL_DO_JOGO
  const atMesaOutput = prepared.canais.map((channel) => channel.map((sample) => sample * gameLevel))
  const afterMasterChain = aplicarCadeiaDoMaster(atMesaOutput, 44100, FAIXAS[trackId].reverb)
  return { trackId, rmsDbfs: rmsDbfs(afterMasterChain), channels: afterMasterChain, sampleRate: 44100 }
}

// O trecho da prévia, recortado do loop já passado pela cadeia, sem e com as rampas lineares de entrada e de saída
function measureMusicPreview(reference) {
  const { channels, sampleRate } = reference
  const startIndex = Math.round((MUSIC_PREVIEW_START_MS / 1000) * sampleRate)
  const length = Math.round((MUSIC_PREVIEW_DURATION_MS / 1000) * sampleRate)
  const fadeInLength = Math.round((MUSIC_PREVIEW_FADE_IN_MS / 1000) * sampleRate)
  const fadeOutLength = Math.round((MUSIC_PREVIEW_FADE_OUT_MS / 1000) * sampleRate)
  const window = channels.map((channel) => channel.slice(startIndex, startIndex + length))
  const faded = window.map((channel) => channel.map((sample, index) => {
    const fadeIn = fadeInLength > 0 ? Math.min(1, index / fadeInLength) : 1
    const fadeOut = fadeOutLength > 0 ? Math.min(1, (length - index) / fadeOutLength) : 1
    return sample * Math.min(fadeIn, fadeOut)
  }))
  return { rmsDbfs: rmsDbfs(window), rmsWithFadesDbfs: rmsDbfs(faded) }
}

const music = measureReferenceMusic()
const musicOptionsGainDb = gainToDb(ganhoDoVolume(DEFAULT_OPTIONS.musicVolume))
const effectsOptionsGainDb = gainToDb(ganhoDoVolume(DEFAULT_OPTIONS.effectsVolume))
const interfaceOptionsGainDb = gainToDb(ganhoDoVolume(DEFAULT_OPTIONS.effectsVolume) * INTERFACE_BUS_GAIN_SHARE)
const musicHeardDbfs = music.rmsDbfs + musicOptionsGainDb
const musicPreview = MUSIC_PREVIEW_TRACK_ID === music.trackId ? measureMusicPreview(music) : null

const context = createRenderContext()
const rows = []
for (const [id, entry] of SOUND_CATALOG.entries) {
  if (idPrefixes.length > 0 && !idPrefixes.some((prefix) => id.startsWith(prefix))) continue
  const { samples, sampleRate } = renderSoundEntry(entry, context)
  const scaled = normalizePeak(samples).map((sample) => sample * dbToGain(entry.volumeDb))
  scaled.sampleRate = sampleRate
  const { peakDbfs, rmsDbfs: soundRmsDbfs, audibleMs } = measureSound(scaled)
  const busGainDb = entry.categoria === 'interface' ? interfaceOptionsGainDb : effectsOptionsGainDb
  const differenceDb = soundRmsDbfs + busGainDb - musicHeardDbfs
  const band = MIX_LAYERS[entry.camadaDaMixagem]
  const bandCenterDb = (band.minDb + band.maxDb) / 2
  let situation = 'ok'
  if (peakDbfs > SOUND_PEAK_TARGET_DBFS + 1e-6) situation = 'pico'
  else if (differenceDb > band.maxDb) situation = 'alto'
  else if (differenceDb < band.minDb) situation = 'baixo'
  const suggestedVolumeDb = Math.min(0, Math.round((entry.volumeDb + bandCenterDb - differenceDb) / SUGGESTION_ROUNDING_DB) * SUGGESTION_ROUNDING_DB)
  rows.push({
    id,
    camada: entry.camadaDaMixagem,
    duck: entry.duck ?? null,
    volumeDb: entry.volumeDb,
    picoDbfs: Number(peakDbfs.toFixed(1)),
    rmsDbfs: Number(soundRmsDbfs.toFixed(1)),
    diferencaDb: Number(differenceDb.toFixed(1)),
    faixaDb: [band.minDb, band.maxDb],
    duracaoAudivelMs: Math.round(audibleMs),
    situacao: situation,
    volumeDbParaOCentroDaFaixa: Number(suggestedVolumeDb.toFixed(1)),
  })
}

const previewReport = musicPreview && {
  faixa: MUSIC_PREVIEW_TRACK_ID,
  inicioMs: MUSIC_PREVIEW_START_MS,
  duracaoMs: MUSIC_PREVIEW_DURATION_MS,
  rmsDbfs: Number(musicPreview.rmsDbfs.toFixed(2)),
  diferencaParaAFaixaDb: Number((musicPreview.rmsDbfs - music.rmsDbfs).toFixed(2)),
  rmsComFadesDbfs: Number(musicPreview.rmsWithFadesDbfs.toFixed(2)),
}

if (printJson) {
  console.log(JSON.stringify({ musica: { faixa: music.trackId, rmsDbfs: music.rmsDbfs, ouvidaDbfs: musicHeardDbfs }, previaDaMusica: previewReport, sons: rows }, null, 2))
} else {
  const format = (value) => (value >= 0 ? `+${value.toFixed(1)}` : value.toFixed(1)).padStart(6)
  console.log(`Música de referência: ${music.trackId}, RMS ${music.rmsDbfs.toFixed(1)} dBFS depois da cadeia do master `
    + `(${musicHeardDbfs.toFixed(1)} dBFS com a música em ${DEFAULT_OPTIONS.musicVolume}%). Efeitos em ${DEFAULT_OPTIONS.effectsVolume}%.`)
  console.log(`${'id'.padEnd(46)} ${'camada'.padEnd(16)} ${'pico'.padStart(6)} ${'RMS'.padStart(6)} ${'vs mús.'.padStart(7)}  faixa       situação`)
  for (const row of rows) {
    const band = `${row.faixaDb[0]} a ${row.faixaDb[1]}`.padEnd(11)
    console.log(`${row.id.padEnd(46)} ${row.camada.padEnd(16)} ${format(row.picoDbfs)} ${format(row.rmsDbfs)} ${format(row.diferencaDb).padStart(7)}  ${band} ${row.situacao}${row.duck ? ` (duck ${row.duck})` : ''}`)
  }
  const bySituation = rows.reduce((counts, row) => ({ ...counts, [row.situacao]: (counts[row.situacao] ?? 0) + 1 }), {})
  console.log(`\n${rows.length} sons: ${Object.entries(bySituation).map(([name, count]) => `${count} ${name}`).join(', ')}`)
  if (previewReport) {
    console.log(`\nPrévia do volume (Opções): trecho de ${previewReport.duracaoMs} ms de ${previewReport.faixa} a partir de ${previewReport.inicioMs} ms, `
      + `RMS ${previewReport.rmsDbfs.toFixed(2)} dBFS (${previewReport.diferencaParaAFaixaDb >= 0 ? '+' : ''}${previewReport.diferencaParaAFaixaDb.toFixed(2)} dB da faixa inteira); `
      + `com os fades de ${MUSIC_PREVIEW_FADE_IN_MS}/${MUSIC_PREVIEW_FADE_OUT_MS} ms, ${previewReport.rmsComFadesDbfs.toFixed(2)} dBFS. `
      + `O golpe da prévia é ${EFFECTS_PREVIEW_SOUND_ID}.`)
  }
}

if (failOnProblems && rows.some((row) => row.situacao !== 'ok')) process.exitCode = 1
