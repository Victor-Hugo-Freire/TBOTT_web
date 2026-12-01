import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AvisoPersonagem, { AVISO_PERSONAGEM_MS } from '../../components/AvisoPersonagem/AvisoPersonagem.jsx'
import { captureCharacterAudioState, getCharacterInteractionSounds } from '../../audio/AudioEffects/Characters/characterInteractionEffects.js'
import { captureBossAudioState, getBossInteractionSounds } from '../../audio/AudioEffects/Boses/bossInteractionEffects.js'
import { captureMobAudioState, getMobInteractionSounds } from '../../audio/AudioEffects/mobs/mobInteractionEffects.js'
import { captureRoomAudioState, getRoomInteractionSounds } from '../../audio/AudioEffects/rooms/roomInteractionEffects.js'
import { getGameMusicContext, isSameGameMusicContext, notifyGameMusic } from '../../audio/music/contextoDoJogo.js'
import { useCoop } from '../../context/useCoop.js'
import { useSoundEffects } from '../../context/useSoundEffects.js'
import { ELIXIR_ITEM_ID, SABOR_ID } from '../../data/characterUnlocks.js'
import { ITEM_SPRITES } from '../../data/itemSprites.js'
import { getPlaceholderIcon } from '../SalaInicial/scene/drawItemPlaceholder.js'
import { FLOOR_KEYFRAME_MS, MAX_STEP_MS, SIMULATION_CLOCK_INTERVAL_MS } from '../../data/coop.js'
import { COOP_TEST_TOOLS } from '../../data/coopFlags.js'
import { ROUTES } from '../../routes/paths.js'
import { apiRequest } from '../../services/api.js'
import { unlockCharacter } from '../../services/unlocks.js'
import { shouldTickSimulate, startSimulationClock } from '../../utils/coopClock.js'
import { createSnapshotBuffer, getRenderRun, pushSnapshot } from '../../utils/coopInterpolation.js'
import { createNetworkSimulator } from '../../utils/coopNetSim.js'
import { applyCoopCheat, createCoopRun, getPlayers, removePlayer, takeOverRun, updateCoopRun, viewAs } from '../../utils/coopRun.js'
import { capturePartnerSounds, getPartnerSounds } from '../../utils/coopSounds.js'
import { buildStateMessage, createGuestInput, createHostSilenceWatch, createInputSender, createPingTracker, createRateCounter, isHostStall, isStateSendDue } from '../../utils/coopSession.js'
import { createRunDecoder } from '../../utils/coopSnapshot.js'
import { getRoomDoors } from '../../utils/doors.js'
import { formatRunTime } from '../../utils/formatDuration.js'
import { buildBossCatalog, buildEnemyCatalog, buildItemCatalog } from '../../utils/itemCatalog.js'
import { getRoomPedestals } from '../../utils/pedestals.js'
import { normalizePauseItemIcon } from '../../utils/pauseItemIcon.js'
import { createRunSeed } from '../../utils/random.js'
import { getCurrentRoom } from '../../utils/run.js'
import { getAttackDirection, getRoomMovement, isRoomKey, RESTART_KEY } from '../../utils/roomMovement.js'
import Opcoes from '../Opcoes/Opcoes.jsx'
import { loadHudImages } from '../SalaInicial/scene/drawHud.js'
import { loadDescriptionFont } from '../SalaInicial/scene/fonts.js'
import { loadSheets } from '../SalaInicial/scene/sheets.js'
import { getRoomView } from '../SalaInicial/scene/view.js'
import { drawOnlineFrame } from './drawOnlineFrame.js'
import './JogoOnline.css'

// A partida do co-op online. O host roda a simulação (updateCoopRun, a mesma do solo para dois jogadores) e manda o estado
// da run ~30 vezes por segundo; o convidado manda as teclas e desenha o que recebe, interpolando o movimento.
// Se o outro jogador sai (ou some), quem fica continua a MESMA run sozinho: o convidado assume a simulação a partir do
// último quadro que recebeu. Nada daqui toca no progresso salvo nem no ranking (nada de /api/progress nem /api/runs).
// O ESC abre um menu, mas o jogo NÃO para.

// Só em desenvolvimento: fixa a seed da partida que o host cria (testes que precisam de um mapa conhecido)
export const DEV_SEED_STORAGE_KEY = 'tbott.dev.coopSeed'
const NOTICE_MS = 6000

const NOTICES = {
  partnerLeft: 'O outro jogador saiu. Você continua sozinho.',
  hostLeft: 'O host saiu. Você continua sozinho.',
  hostSilent: 'O host parou de responder. Você continua sozinho.',
  connection: 'A conexão caiu. Você continua sozinho.',
  lostConnection: 'Você perdeu a conexão. Continua sozinho.', // o host travou e o convidado assumiu enquanto isso
}

const everyoneDead = (run) => getPlayers(run).every((player) => player.death)

// Sons: o jogo toca comparando o estado de antes e o de depois (como no solo)
function captureSounds(run) {
  return { room: captureRoomAudioState(run), mob: captureMobAudioState(run), character: captureCharacterAudioState(run), boss: captureBossAudioState(run) }
}

function playSounds(soundEffects, before, run) {
  for (const name of getRoomInteractionSounds(before.room, captureRoomAudioState(run))) soundEffects.playLegacy(name)
  for (const name of getMobInteractionSounds(before.mob, captureMobAudioState(run))) soundEffects.playLegacy(name)
  for (const name of getCharacterInteractionSounds(before.character, captureCharacterAudioState(run))) soundEffects.playLegacy(name)
  for (const name of getBossInteractionSounds(before.boss, captureBossAudioState(run))) soundEffects.playLegacy(name)
}

// Só em desenvolvimento: um resumo da partida para os testes no navegador (dois Chromes dirigidos pelo DevTools)
// lerem onde estão os jogadores, os inimigos, as portas e os pedestais. Não entra no build de produção.
function summarizeForTests(view, mode) {
  const room = getCurrentRoom(view)
  return {
    mode,
    slot: view.slot,
    seed: view.seed,
    floor: view.floor.number,
    roomId: view.roomId,
    roomType: room.type,
    cleared: room.cleared,
    transition: view.transition?.type ?? null,
    finished: view.finished,
    grains: view.grains,
    forks: view.forks,
    players: getPlayers(view).map((player) => ({ slot: player.slot, x: player.player.x, y: player.player.y, health: player.health, dead: Boolean(player.death), items: player.items, attacking: Boolean(player.player.attack) })),
    enemies: view.targets.filter((target) => target.enemyId && !target.dead).map((target) => ({ id: target.id, enemyId: target.enemyId, x: target.x, y: target.y, boss: Boolean(target.boss), health: target.health, maxHealth: target.maxHealth })),
    doors: getRoomDoors(view.floor, room).map((door) => ({ side: door.side, state: door.state, targetId: door.targetId, visited: Boolean(view.floor.rooms.find((other) => other.id === door.targetId)?.visited), targetType: view.floor.rooms.find((other) => other.id === door.targetId)?.type })),
    pedestals: getRoomPedestals(view, room).map((pedestal) => ({ x: pedestal.x, y: pedestal.y, itemId: pedestal.itemId, consumable: pedestal.consumable })),
    drops: room.drops.map((drop) => ({ kind: drop.kind, amount: drop.amount, x: drop.x, y: drop.y })),
  }
}

function readDevSeed() {
  if (!COOP_TEST_TOOLS) return null
  try {
    const seed = Number(window.sessionStorage.getItem(DEV_SEED_STORAGE_KEY))
    return Number.isInteger(seed) && seed > 0 ? seed : null
  } catch {
    return null
  }
}

export default function JogoOnline() {
  const navigate = useNavigate()
  const soundEffects = useSoundEffects()
  const { lobby, leaveRoom, continueAlone, send, setGameMessageHandler } = useCoop()
  const canvasRef = useRef(null)
  const rootRef = useRef(null)
  const menuRef = useRef(null)
  const [initialLobby] = useState(lobby) // o que valia ao começar a partida (o papel inicial e os jogadores)
  const controlRef = useRef({}) // o que a tela pede ao laço do jogo (o outro jogador sumiu)
  const [loadError, setLoadError] = useState('')
  const [menu, setMenu] = useState('closed') // closed | open | options | confirm (o jogo continua por trás)
  const [menuItems, setMenuItems] = useState([]) // os itens que o jogador desta tela pegou, para o menu (como na pausa do solo)
  const menuFocusRef = useRef(0) // qual botão do menu ganha o foco ao abrir (0 = CONTINUAR, 1 = OPÇÕES, 2 = SAIR)
  const [menuIndex, setMenuIndex] = useState(0) // o botão destacado do menu (acompanha o foco), como na pausa do solo
  const [ending, setEnding] = useState(null) // { result, elapsedMs }
  const [dead, setDead] = useState(false) // o jogador desta tela morreu e o outro continua
  const [notice, setNotice] = useState('')
  const [characterNotice, setCharacterNotice] = useState(null)
  const [panel, setPanel] = useState(null) // F3, só em desenvolvimento
  const menuStateRef = useRef('closed')
  const leavingRef = useRef(false) // o jogador escolheu sair (Sair da partida ou Voltar ao menu): vai para o menu

  // Sem partida (recarregou a página, ou entrou pelo endereço): volta para o começo. Quem sai de uma partida não volta.
  // Quem escolheu sair vai para o menu (handleLeave); sem esta trava, a sala limpa chegaria antes e mandaria para cá.
  useEffect(() => {
    if (lobby.status !== 'playing' && !leavingRef.current) navigate(ROUTES.online, { replace: true, state: { notice: 'Você saiu da partida.' } })
  }, [lobby.status, navigate])

  // O outro jogador saiu (o servidor avisou) ou a conexão caiu: quem fica continua a run sozinho
  useEffect(() => {
    if (lobby.partnerLeft) controlRef.current.partnerGone?.('left')
  }, [lobby.partnerLeft])

  useEffect(() => {
    if (lobby.connectionLost) controlRef.current.partnerGone?.('connection')
  }, [lobby.connectionLost])

  function openMenu(next, focusIndex = 0) {
    menuStateRef.current = next
    menuFocusRef.current = focusIndex
    setMenuIndex(focusIndex)
    setMenu(next)
  }

  const menuOptionClass = (index) => `sala-inicial__pausa-opcao${menuIndex === index ? ' sala-inicial__pausa-opcao--selecionada' : ''}`

  // Setas (e W/S) passam de um botão do menu para outro, como no menu de pausa do solo
  function handleMenuKeyDown(event) {
    const steps = { arrowup: -1, w: -1, arrowdown: 1, s: 1 }
    const step = steps[event.key.toLowerCase()]
    if (!step || event.altKey || event.ctrlKey || event.metaKey) return
    event.preventDefault()
    const buttons = [...event.currentTarget.querySelectorAll('button')]
    const current = buttons.indexOf(document.activeElement)
    buttons[(current + step + buttons.length) % buttons.length]?.focus()
  }

  function handleLeave() {
    leavingRef.current = true
    leaveRoom()
    navigate(ROUTES.menuPrincipal, { replace: true })
  }

  useEffect(() => {
    // Nas Opções (menu === 'options') quem põe o foco é a própria tela de Opções
    if (menu === 'open' || menu === 'confirm') menuRef.current?.querySelectorAll('button')[menuFocusRef.current]?.focus()
    else if (menu === 'closed') rootRef.current?.focus()
  }, [menu])

  useEffect(() => {
    const { isHost, slot, players } = initialLobby
    if (!players?.length) return undefined
    const me = players.find((player) => player.slot === slot)
    const partnerSlot = players.find((player) => player.slot !== slot)?.slot

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const hudImages = loadHudImages()
    loadDescriptionFont()
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const sheets = loadSheets(me.characterId)
    const partnerSheets = Object.fromEntries(players.map((player) => [player.characterId, loadSheets(player.characterId)]))

    // host: simula e manda o estado | guest: manda as teclas e desenha o que recebe | solo: simula sozinho (o outro saiu)
    let mode = isHost ? 'host' : 'guest'
    const pressedKeys = new Set()
    const netSim = createNetworkSimulator()
    const rate = createRateCounter()
    const noticeTimers = []
    let isCancelled = false
    let frozen = false // não há como continuar (o host saiu antes do primeiro quadro)
    let showMinimap = false
    let showPanel = false
    let view = getRoomView(0, 0)
    let pixelRatio = 1
    let animationFrame
    let previousTime
    let elapsedMs = 0
    let enterMs = 0
    let tick = 0
    let ready = false // host: a run existe; convidado: chegou o primeiro quadro
    let deadShown = false
    let drawErrorShown = false
    let elixirHandled = false
    let endSent = false
    let lastMusicContext = null
    let stalledAt = null // o host ficou sem simular por mais que HOST_STALL_MS (a página travou)
    let partnerLeftAt = null
    let partnerGoneEarly = false // o outro saiu antes de o host terminar de montar a run
    let stepsByFrame = 0
    let stepsByClock = 0
    let clockKind = '...'

    // A run simulada aqui (host e solo)
    let run = null
    let lastStepAt = null
    const guestInput = createGuestInput()
    let previousTexts = null
    let lastSentAt = -Infinity
    let lastKeyframeAt = -Infinity
    let lastBytes = 0

    // Só o convidado
    const decoder = createRunDecoder()
    const buffer = createSnapshotBuffer()
    const sender = createInputSender()
    const ping = createPingTracker()
    const silence = createHostSilenceWatch({ startedAt: performance.now() })
    let renderRun = null
    let lastCapture = null
    let lastPartnerCapture = null
    let lastElapsedFromHost = 0

    const transmit = (message) => netSim.transmit(message, (delivered) => send(delivered))

    function showNotice(text) {
      setNotice(text)
      noticeTimers.push(window.setTimeout(() => setNotice((current) => (current === text ? '' : current)), NOTICE_MS))
    }

    // Libera o Sabor ao pegar o Elixir Elétrico (os itens são de cada jogador); vitória online NÃO libera o God
    function checkElixir(mine) {
      if (elixirHandled || !mine.items.includes(ELIXIR_ITEM_ID)) return
      elixirHandled = true
      unlockCharacter(SABOR_ID).then((created) => {
        if (isCancelled || created.length === 0) return
        noticeTimers.push(window.setTimeout(() => {
          setCharacterNotice(created[0])
          noticeTimers.push(window.setTimeout(() => setCharacterNotice(null), AVISO_PERSONAGEM_MS))
        }, 2800))
      }).catch(() => {})
    }

    // ---------- host e solo: a simulação ----------

    async function startHost() {
      let catalog
      let enemyCatalog
      let bossCatalog
      try {
        const response = await apiRequest('/api/catalog', { credentials: 'include' })
        if (isCancelled) return
        catalog = buildItemCatalog(response?.items)
        enemyCatalog = buildEnemyCatalog(response?.enemies)
        bossCatalog = buildBossCatalog(response?.bosses)
      } catch (error) {
        if (!isCancelled && error?.status !== 401) setLoadError(error?.message || 'Não foi possível carregar o catálogo do jogo.')
        return
      }
      run = createCoopRun({
        players: players.map((player) => ({ slot: player.slot, characterId: player.characterId })),
        seed: readDevSeed() ?? createRunSeed(),
        floorNumber: 1,
        catalog: catalog.items,
        enemyCatalog: enemyCatalog.enemies,
        bossCatalog: bossCatalog.bosses,
      })
      if (partnerGoneEarly && partnerSlot !== undefined) {
        run = removePlayer(run, partnerSlot)
        mode = 'solo'
      }
      ready = true
    }

    // Ferramentas de teste do F3 (I: próximo item, G: recompensa da sala, T: alvo de treino), como no solo. O host mexe na
    // própria run; o convidado pede ao host pelo game:input (campo debug). Só em desenvolvimento / build de teste.
    function applyCheat(kind, cheatSlot) {
      if (COOP_TEST_TOOLS && run && !frozen) run = applyCoopCheat(run, kind, cheatSlot)
    }

    function requestCheat(kind) {
      if (mode === 'guest') transmit(sender.withDebug({ movement: getRoomMovement(pressedKeys), attackDirection: getAttackDirection(pressedKeys) }, kind))
      else applyCheat(kind, slot)
    }

    function onHostMessage(message) {
      if (mode !== 'host') return
      // As teclas do convidado (a rede ruim de mentira, no F3, pode atrasar ou perder)
      netSim.transmit(message, (delivered) => {
        if (delivered.t !== 'game:input') return
        guestInput.receive(delivered, performance.now())
        if (delivered.debug) applyCheat(delivered.debug, delivered.slot)
      })
    }

    function sendState(now) {
      if (!isStateSendDue(now, lastSentAt)) return
      // Até o convidado mandar a primeira tecla (a tela dele ainda abrindo), o quadro completo vai de 250 em 250 ms;
      // depois, só o estado, e o andar e a parte fixa de tempos em tempos (FLOOR_KEYFRAME_MS) ou quando mudam.
      const guestReady = guestInput.ack() > 0
      const keyframe = now - lastKeyframeAt >= (guestReady ? FLOOR_KEYFRAME_MS : 250)
      const { message, texts } = buildStateMessage({ run, tick, elapsedMs, previousTexts, ack: guestInput.ack(), keyframe })
      previousTexts = texts
      if (keyframe) lastKeyframeAt = now
      lastSentAt = now
      lastBytes = message.state.length + (message.floor?.length ?? 0) + (message.fixed?.length ?? 0)
      rate.tick(now)
      transmit(message)
    }

    // Um passo da simulação até agora. Chamado pelo rAF (aba visível) e pelo relógio do Worker (aba escondida): cada
    // chamada avança o tempo que passou desde a anterior, então os dois juntos nunca contam o mesmo tempo duas vezes.
    function simulate(now) {
      if (!run || frozen) return
      if (lastStepAt === null) {
        lastStepAt = now
        return
      }
      const realDeltaMs = now - lastStepAt
      if (realDeltaMs <= 0) return
      lastStepAt = now
      if (isHostStall(realDeltaMs)) {
        stalledAt = now
        // O outro já tinha assumido e o aviso saiu como "o outro saiu": agora sabemos que foi este lado que travou
        if (mode === 'solo' && partnerLeftAt !== null && now - partnerLeftAt < 5000) showNotice(NOTICES.lostConnection)
      }

      if (!run.finished) {
        const inputs = { [slot]: { movement: getRoomMovement(pressedKeys), attackDirection: getAttackDirection(pressedKeys) } }
        if (mode === 'host' && partnerSlot !== undefined) inputs[partnerSlot] = guestInput.current(now)
        const before = captureSounds(run)
        const partnerBefore = capturePartnerSounds(run, partnerSlot)
        run = updateCoopRun(run, inputs, Math.min(realDeltaMs, MAX_STEP_MS) / 1000)
        playSounds(soundEffects, before, run)
        for (const name of getPartnerSounds(partnerBefore, run, partnerSlot)) soundEffects.playLegacy(name)
        // O relógio da partida conta o tempo real (como no solo); só para quando todos morreram
        if (!everyoneDead(run)) elapsedMs += realDeltaMs
        tick += 1
      }
      checkElixir(viewAs(run, slot))
      if (mode === 'host' && partnerSlot !== undefined) sendState(now)

      if (run.finished && !endSent) {
        endSent = true
        const result = everyoneDead(run) ? 'defeat' : 'victory'
        if (mode === 'host') send({ t: 'game:end', result, elapsedMs: Math.round(elapsedMs) })
        setEnding({ result, elapsedMs })
      }
    }

    // ---------- convidado ----------

    function onGuestMessage(message) {
      netSim.transmit(message, (delivered) => {
        if (mode !== 'guest' || frozen) return
        if (delivered.t === 'game:end') {
          silence.noteEnd()
          setEnding({ result: delivered.result, elapsedMs: delivered.elapsedMs })
          return
        }
        if (delivered.t !== 'game:state' && delivered.t !== 'game:init') return

        let received
        try {
          received = decoder.decode(delivered)
        } catch {
          return // quadro estragado ou sem o andar (o próximo quadro-chave resolve)
        }
        const now = performance.now()
        pushSnapshot(buffer, { at: now, run: received })
        silence.noteState(now)
        elapsedMs = delivered.elapsedMs
        lastElapsedFromHost = delivered.elapsedMs
        tick = delivered.tick ?? tick
        if (delivered.ack) ping.acked(delivered.ack, now)
        rate.tick(now)
        lastBytes = (delivered.state?.length ?? 0) + (delivered.floor?.length ?? 0) + (delivered.fixed?.length ?? 0)

        const mine = viewAs(received, slot)
        if (lastCapture) playSounds(soundEffects, lastCapture, mine)
        lastCapture = captureSounds(mine)
        for (const name of getPartnerSounds(lastPartnerCapture, received, partnerSlot)) soundEffects.playLegacy(name)
        lastPartnerCapture = capturePartnerSounds(received, partnerSlot)
        checkElixir(mine)
        ready = true
      })
    }

    function guestStep(now) {
      // As teclas: mandadas quando mudam e a cada 100 ms. A primeira também avisa o host de que esta tela já abriu.
      const message = sender.next({ movement: getRoomMovement(pressedKeys), attackDirection: getAttackDirection(pressedKeys) }, now)
      if (message) {
        ping.sent(message.seq, now)
        transmit(message)
      }
      renderRun = getRenderRun(buffer, now)
    }

    // O convidado assume a partida: a última run que o host mandou continua aqui, sem o host
    function takeOver(reason) {
      if (mode !== 'guest') return
      const latest = buffer.at(-1)?.run
      // O host parou de responder sem o servidor perceber: este jogador sai da sala no servidor (o host, se ainda estiver
      // lá, recebe o aviso e também continua sozinho). Nos outros casos o servidor já fechou a sala.
      if (reason === 'silence') continueAlone()
      if (!latest || partnerSlot === undefined) {
        frozen = true
        mode = 'solo'
        setLoadError('O host saiu antes de a partida começar.')
        return
      }
      run = takeOverRun(latest, slot, partnerSlot)
      elapsedMs = lastElapsedFromHost
      lastStepAt = performance.now()
      renderRun = null
      mode = 'solo'
      showNotice(reason === 'silence' ? NOTICES.hostSilent : reason === 'connection' ? NOTICES.connection : NOTICES.hostLeft)
    }

    function checkHostSilence(now) {
      if (mode === 'guest' && !frozen && silence.isSilent(now)) takeOver('silence')
    }

    // O outro jogador sumiu (o servidor avisou, ou a conexão caiu)
    function partnerGone(reason) {
      if (mode === 'guest') {
        takeOver(reason)
        return
      }
      if (mode !== 'host') return
      mode = 'solo'
      if (run && partnerSlot !== undefined && getPlayers(run).some((player) => player.slot === partnerSlot)) run = removePlayer(run, partnerSlot)
      else partnerGoneEarly = true
      const now = performance.now()
      partnerLeftAt = now
      // O host que travou e volta depois que o convidado assumiu: "perdeu a conexão", e não "o outro saiu"
      const wasStalled = (stalledAt !== null && now - stalledAt < 5000) || (lastStepAt !== null && isHostStall(now - lastStepAt))
      showNotice(wasStalled ? NOTICES.lostConnection : reason === 'connection' ? NOTICES.connection : NOTICES.partnerLeft)
    }

    // ---------- laço do desenho e relógio da simulação ----------

    function currentView() {
      if (mode === 'guest') return renderRun ? viewAs(renderRun, slot) : null
      return run && run.slot !== slot ? viewAs(run, slot) : run
    }

    function update(time) {
      const frameMs = previousTime === undefined ? 0 : Math.min(time - previousTime, MAX_STEP_MS)
      previousTime = time
      const now = performance.now()

      if (mode === 'guest') {
        guestStep(now)
        checkHostSilence(now)
      } else if (run) {
        simulate(now)
        stepsByFrame += 1
      }
      if (ready) enterMs += frameMs

      const current = currentView()
      // Música do jogo: a mesma de /jogo (isGameRoute, em paths.js). Só avisa quando o contexto (andar, sala, chefe) muda.
      // No online nada pausa: o menu aberto não abafa a música.
      if (current) {
        const musicContext = getGameMusicContext(current, false)
        if (!isSameGameMusicContext(lastMusicContext, musicContext)) {
          lastMusicContext = musicContext
          notifyGameMusic(musicContext)
        }
      }
      const isDead = Boolean(current?.death) && !current.finished
      if (isDead !== deadShown) {
        deadShown = isDead
        setDead(isDead)
      }
      // Um erro ao desenhar não pode parar o laço do jogo: ele deixaria a tela congelada (e o aviso de morte preso) enquanto a
      // partida continua. O erro aparece uma vez no console.
      try {
        drawOnlineFrame(ctx, { canvas, view, pixelRatio, run: current, sheets, partnerSheets, hudImages, reduceMotion, elapsedMs, enterMs, showMinimap, showDebug: COOP_TEST_TOOLS && showPanel })
      } catch (error) {
        if (!drawErrorShown) console.error('Erro ao desenhar a partida online:', error)
        drawErrorShown = true
      }
      animationFrame = window.requestAnimationFrame(update)
    }

    // Com a aba escondida ou a janela minimizada o rAF para, mas o relógio do Worker continua: o host segue simulando
    // e mandando o estado, e o convidado segue vigiando se o host sumiu
    function onClockTick() {
      const now = performance.now()
      if (mode === 'guest') {
        checkHostSilence(now)
        return
      }
      if (run && shouldTickSimulate(now, lastStepAt)) {
        simulate(now)
        stepsByClock += 1
      }
    }

    // ---------- teclado e tela ----------

    // Os itens que o jogador desta tela pegou, com o ícone (o mesmo da pausa do solo)
    function getMyItems() {
      const mine = currentView()
      const items = []
      for (const itemId of mine?.items ?? []) {
        const item = mine.catalog?.[itemId]
        const icon = item?.icon || ITEM_SPRITES[itemId]?.icon || getPlaceholderIcon(itemId)
        if (icon) items.push({ id: itemId, name: item?.name || itemId, icon })
      }
      return items
    }

    function resize() {
      pixelRatio = window.devicePixelRatio || 1
      canvas.width = Math.round(canvas.clientWidth * pixelRatio)
      canvas.height = Math.round(canvas.clientHeight * pixelRatio)
      view = getRoomView(canvas.clientWidth, canvas.clientHeight)
    }

    function handleKeyDown(event) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return

      if (event.key === 'Escape') {
        // Nas Opções, o Esc é do botão de voltar delas
        if (menuStateRef.current === 'options') return
        event.preventDefault()
        if (event.repeat) return
        // O jogo NÃO para: o menu só aparece por cima
        const next = menuStateRef.current === 'closed' ? 'open' : 'closed'
        if (next === 'open') setMenuItems(getMyItems())
        menuStateRef.current = next
        menuFocusRef.current = 0
        setMenuIndex(0)
        setMenu(next)
        pressedKeys.clear()
        return
      }
      if (menuStateRef.current !== 'closed') return

      if (COOP_TEST_TOOLS && event.code === 'F3') {
        event.preventDefault()
        showPanel = !showPanel
        // Desligar o F3 tira o alvo de treino, como no solo
        if (!showPanel) {
          setPanel(null)
          requestCheat('training-off')
        }
        return
      }
      // Ferramentas de teste do F3, como no solo: T põe ou tira o alvo de treino, I dá o próximo item que ainda não tem e G dá
      // a recompensa de sala limpa nesta sala. Segurar a tecla não repete.
      const cheats = { KeyT: 'training', KeyI: 'item', KeyG: 'reward' }
      if (COOP_TEST_TOOLS && showPanel && cheats[event.code]) {
        event.preventDefault()
        if (!event.repeat) requestCheat(cheats[event.code])
        return
      }
      // L liga e desliga a rede ruim de mentira (+150 ms de ida e volta e 5% de perda), só com o painel F3 aberto
      if (COOP_TEST_TOOLS && showPanel && event.code === 'KeyL') {
        event.preventDefault()
        if (!event.repeat) netSim.toggle()
        return
      }
      if (event.code === 'Tab') {
        event.preventDefault()
        showMinimap = true
        return
      }
      if (!isRoomKey(event.code)) return
      event.preventDefault()
      if (event.code === RESTART_KEY) return // recomeçar a run não existe no online
      pressedKeys.add(event.code)
    }

    function handleKeyUp(event) {
      if (event.code === 'Tab') showMinimap = false
      pressedKeys.delete(event.code)
    }

    // Outra janela na frente: solta as teclas. O jogo NÃO pausa (o outro jogador continua).
    function handleBlur() {
      showMinimap = false
      pressedKeys.clear()
    }

    controlRef.current = { partnerGone }
    if (COOP_TEST_TOOLS) {
      window.__TBOTT_COOP__ = {
        state: () => {
          const current = currentView()
          return current ? { ...summarizeForTests(current, mode), elapsedMs } : { mode, slot, waiting: true }
        },
      }
    }

    // O painel F3 (só em desenvolvimento): papel, sala, ping, quadros por segundo, o relógio e a rede ruim de mentira
    const panelTimer = COOP_TEST_TOOLS
      ? window.setInterval(() => {
        if (!showPanel) return
        const now = performance.now()
        const current = currentView()
        setPanel({
          mode,
          slot,
          roomState: initialLobby.roomState,
          players: current ? getPlayers(current).map((player) => `${player.slot}: ${player.characterId} vida ${player.health} em (${Math.round(player.player.x)}, ${Math.round(player.player.y)})${player.death ? ' (morto)' : ''}`) : [],
          ping: mode === 'guest' ? ping.rtt() : null,
          inputAge: mode === 'host' ? guestInput.age(now) : null,
          perSecond: rate.perSecond(now),
          bytes: lastBytes,
          sim: netSim.isEnabled(),
          simStats: netSim.getStats(),
          tick,
          room: current?.roomId,
          floor: current?.floor.number,
          enemies: current ? current.targets.filter((target) => target.enemyId && !target.dead).length : 0,
          clock: clockKind,
          stepsByFrame,
          stepsByClock,
          visibility: document.visibilityState,
          seed: mode === 'guest' ? renderRun?.seed : run?.seed,
          elapsedMs,
        })
      }, 250)
      : null

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    const unsubscribe = setGameMessageHandler(isHost ? onHostMessage : onGuestMessage)
    const clock = startSimulationClock({
      intervalMs: SIMULATION_CLOCK_INTERVAL_MS,
      onTick: onClockTick,
      createWorker: () => new Worker(new URL('../../workers/coopClockWorker.js', import.meta.url), { type: 'module' }),
    })
    clockKind = clock.kind
    if (isHost) void startHost()
    animationFrame = window.requestAnimationFrame(update)

    return () => {
      isCancelled = true
      unsubscribe()
      clock.stop()
      window.cancelAnimationFrame(animationFrame)
      window.clearInterval(panelTimer)
      noticeTimers.forEach((timer) => window.clearTimeout(timer))
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
      if (COOP_TEST_TOOLS) delete window.__TBOTT_COOP__
    }
    // A partida começa uma vez: o papel inicial, os jogadores e as funções do contexto não mudam enquanto ela dura
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  if (!initialLobby.players?.length) return null

  return (
    <main className="jogo-online" ref={rootRef} tabIndex={0} aria-label="Partida online">
      <title>Partida online | The Binding of Tung Tung</title>
      <h1 className="visually-hidden">Partida online</h1>
      <p className="visually-hidden">
        Use as teclas W, A, S e D para mover o personagem pela sala e as setas para atacar. O jogo não para quando o menu abre.
      </p>

      <canvas ref={canvasRef} className="jogo-online__canvas" role="img" aria-label="Sala da partida online" />

      {characterNotice && <AvisoPersonagem key={characterNotice} characterId={characterNotice} />}

      {notice ? <p className="jogo-online__aviso" role="status">{notice}</p> : null}
      {dead && !ending ? <p className="jogo-online__morto" role="status">Você morreu. O outro jogador continua.</p> : null}
      {loadError ? (
        <div className="jogo-online__fundo" role="alert">
          <section className="jogo-online__painel">
            <h2>Não foi possível continuar</h2>
            <p>{loadError}</p>
            <button type="button" className="jogo-online__botao" onClick={handleLeave}>Sair da partida</button>
          </section>
        </div>
      ) : null}

      {menu === 'open' && !ending ? (
        // O mesmo menu do jogo sozinho (classes de SalaInicial.css): itens coletados, Opções e sair. O jogo NÃO para por trás.
        <div className="sala-inicial__pausa" role="dialog" aria-modal="true" aria-label="Menu da partida" ref={menuRef}>
          <section className="sala-inicial__pausa-painel">
            <section className="sala-inicial__inventario" aria-labelledby="pausa-itens-titulo">
              <h3 id="pausa-itens-titulo">ITENS COLETADOS</h3>
              {menuItems.length > 0 ? (
                <div className="sala-inicial__itens">
                  {menuItems.map((item, index) => (
                    <figure className="sala-inicial__item" key={`${item.id}-${index}`} aria-label={item.name}>
                      <img src={item.icon} alt={item.name} draggable="false" onLoad={(event) => normalizePauseItemIcon(event.currentTarget)} />
                    </figure>
                  ))}
                </div>
              ) : (
                <p className="sala-inicial__itens-vazio">Nenhum item coletado nesta run.</p>
              )}
            </section>

            <div className="sala-inicial__pausa-principal">
              <nav className="sala-inicial__pausa-menu" aria-label="Opções de pausa" onKeyDown={handleMenuKeyDown}>
                <button type="button" className={menuOptionClass(0)} onFocus={() => setMenuIndex(0)} onClick={() => openMenu('closed')}>CONTINUAR</button>
                <button type="button" className={menuOptionClass(1)} onFocus={() => setMenuIndex(1)} onClick={() => openMenu('options', 1)}>OPÇÕES</button>
                <button type="button" className={menuOptionClass(2)} onFocus={() => setMenuIndex(2)} onClick={() => openMenu('confirm')}>SAIR PARA O MENU</button>
              </nav>
              <p className="sala-inicial__itens-vazio">O jogo continua enquanto o menu está aberto.</p>
            </div>
          </section>
        </div>
      ) : null}

      {menu === 'options' && !ending ? (
        <div className="sala-inicial__opcoes" role="dialog" aria-modal="true" aria-label="Opções">
          <Opcoes embedded onClose={() => openMenu('open', 1)} />
        </div>
      ) : null}

      {menu === 'confirm' && !ending ? (
        <div className="jogo-online__fundo" role="dialog" aria-modal="true" aria-label="Sair da partida" ref={menuRef}>
          <section className="jogo-online__painel">
            <h2>Sair da partida?</h2>
            <p>Você não poderá voltar para esta partida.</p>
            <button type="button" className="jogo-online__botao" onClick={() => openMenu('open', 2)}>Cancelar</button>
            <button type="button" className="jogo-online__botao" onClick={handleLeave}>Sair</button>
          </section>
        </div>
      ) : null}

      {ending ? (
        <div className="jogo-online__fundo" role="dialog" aria-modal="true" aria-label="Fim da partida">
          <section className="jogo-online__painel">
            <h2>{ending.result === 'victory' ? 'Vitória!' : 'Derrota'}</h2>
            <p>Tempo: {formatRunTime(ending.elapsedMs)}</p>
            <p className="jogo-online__nota">Partida online não entra no ranking nem é salva.</p>
            <button type="button" className="jogo-online__botao" onClick={handleLeave} autoFocus>Voltar ao menu</button>
          </section>
        </div>
      ) : null}

      {panel ? (
        <pre className="jogo-online__painel-f3" aria-hidden="true">
          {[
            `PAPEL   ${panel.mode === 'host' ? 'host' : panel.mode === 'guest' ? 'convidado' : 'sozinho'} (slot ${panel.slot})  seed ${panel.seed ?? '-'}`,
            `SALA    ${panel.roomState}`,
            ...panel.players.map((line) => `JOGADOR ${line}`),
            panel.mode === 'host' ? `TECLAS  ${panel.inputAge === null ? 'sem notícia' : `${panel.inputAge} ms atrás`}` : `PING    ${panel.ping === null ? '...' : `${panel.ping} ms`}`,
            `QUADROS ${panel.perSecond}/s ${panel.mode === 'host' ? 'enviados' : panel.mode === 'guest' ? 'recebidos' : '(sozinho: nada pela rede)'} (${(panel.bytes / 1024).toFixed(1)} KB)`,
            `TICK    ${panel.tick}  sala ${panel.room ?? '-'}  andar ${panel.floor ?? '-'}  inimigos ${panel.enemies ?? 0}  tempo ${formatRunTime(panel.elapsedMs)}`,
            `RELÓGIO ${panel.clock}  passos rAF ${panel.stepsByFrame}  passos relógio ${panel.stepsByClock}  aba ${panel.visibility}`,
            `REDE RUIM (L)  ${panel.sim ? 'LIGADA' : 'desligada'}  perdidos ${panel.simStats.dropped}  atrasados ${panel.simStats.delayed}`,
          ].join('\n')}
        </pre>
      ) : null}
    </main>
  )
}
