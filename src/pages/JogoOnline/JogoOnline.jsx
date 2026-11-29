import { useEffect, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import AvisoPersonagem, { AVISO_PERSONAGEM_MS } from '../../components/AvisoPersonagem/AvisoPersonagem.jsx'
import { captureBossAudioState, getBossInteractionSounds } from '../../audio/AudioEffects/Boses/bossInteractionEffects.js'
import { captureCharacterAudioState, getCharacterInteractionSounds } from '../../audio/AudioEffects/Characters/characterInteractionEffects.js'
import { captureMobAudioState, getMobInteractionSounds } from '../../audio/AudioEffects/mobs/mobInteractionEffects.js'
import { captureRoomAudioState, getRoomInteractionSounds } from '../../audio/AudioEffects/rooms/roomInteractionEffects.js'
import { useCoop } from '../../context/useCoop.js'
import { useSoundEffects } from '../../context/useSoundEffects.js'
import { ELIXIR_ITEM_ID, SABOR_ID } from '../../data/characterUnlocks.js'
import { FLOOR_KEYFRAME_MS, MAX_STEP_MS, STATE_SEND_INTERVAL_MS } from '../../data/coop.js'
import { ROUTES } from '../../routes/paths.js'
import { apiRequest } from '../../services/api.js'
import { unlockCharacter } from '../../services/unlocks.js'
import { createSnapshotBuffer, getRenderRun, pushSnapshot } from '../../utils/coopInterpolation.js'
import { createNetworkSimulator } from '../../utils/coopNetSim.js'
import { createCoopRun, getPlayers, updateCoopRun, viewAs } from '../../utils/coopRun.js'
import { buildStateMessage, createGuestInput, createInputSender, createPingTracker, createRateCounter } from '../../utils/coopSession.js'
import { createRunDecoder } from '../../utils/coopSnapshot.js'
import { formatRunTime } from '../../utils/formatDuration.js'
import { buildBossCatalog, buildEnemyCatalog, buildItemCatalog } from '../../utils/itemCatalog.js'
import { createRunSeed } from '../../utils/random.js'
import { getAttackDirection, getRoomMovement, isRoomKey, RESTART_KEY } from '../../utils/roomMovement.js'
import { loadHudImages } from '../SalaInicial/scene/drawHud.js'
import { loadDescriptionFont } from '../SalaInicial/scene/fonts.js'
import { loadSheets } from '../SalaInicial/scene/sheets.js'
import { getRoomView } from '../SalaInicial/scene/view.js'
import { drawOnlineFrame } from './drawOnlineFrame.js'
import './JogoOnline.css'

// A partida do co-op online. O host roda a simulação (updateCoopRun, a mesma do solo para dois jogadores) e manda o estado
// da run ~30 vezes por segundo; o convidado manda as teclas e desenha o que recebe, interpolando o movimento.
// Nada daqui toca no progresso salvo nem no ranking: partida online não é salva (nada de /api/progress nem /api/runs).
// O ESC abre um menu, mas o jogo NÃO para.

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

export default function JogoOnline() {
  const navigate = useNavigate()
  const soundEffects = useSoundEffects()
  const { lobby, leaveRoom, send, setGameMessageHandler } = useCoop()
  const canvasRef = useRef(null)
  const rootRef = useRef(null)
  const menuRef = useRef(null)
  const [initialLobby] = useState(lobby) // o que valia ao começar a partida (o papel e os jogadores não mudam durante ela)
  const controlRef = useRef({}) // o que a tela pede ao laço do jogo: tirar o parceiro, parar de desenhar...
  const [loadError, setLoadError] = useState('')
  const [menu, setMenu] = useState('closed') // closed | open | confirm (o jogo continua por trás)
  const [ending, setEnding] = useState(null) // { result, elapsedMs }
  const [dead, setDead] = useState(false) // o jogador desta tela morreu e o outro continua
  const [characterNotice, setCharacterNotice] = useState(null)
  const [panel, setPanel] = useState(null) // F3, só em desenvolvimento
  const menuStateRef = useRef('closed')

  // Sem partida (recarregou a página, ou entrou pelo endereço): volta para o começo. Quem sai de uma partida não volta.
  useEffect(() => {
    if (lobby.status !== 'playing') navigate(ROUTES.online, { replace: true, state: { notice: 'Você saiu da partida.' } })
  }, [lobby.status, navigate])

  // O outro jogador saiu no meio da partida
  useEffect(() => {
    if (!lobby.partnerLeft) return
    // Host: tira o parceiro da run e segue sozinho. Convidado: a troca de host (assumir a simulação) é a etapa 5;
    // por ora a tela para no último quadro.
    if (initialLobby.isHost) controlRef.current.removePartner?.(lobby.partnerLeft.slot)
    else controlRef.current.freeze?.()
  }, [lobby.partnerLeft, initialLobby.isHost])

  let notice = ''
  if (lobby.partnerLeft) notice = initialLobby.isHost ? 'O outro jogador saiu. Você continua sozinho.' : 'O host saiu da partida.'

  function openMenu(next) {
    menuStateRef.current = next
    setMenu(next)
  }

  function handleLeave() {
    leaveRoom()
    navigate(ROUTES.menuPrincipal, { replace: true })
  }

  useEffect(() => {
    if (menu !== 'closed') menuRef.current?.querySelector('button')?.focus()
    else rootRef.current?.focus()
  }, [menu])

  useEffect(() => {
    const { isHost, slot, players } = initialLobby
    if (!players?.length) return undefined
    const me = players.find((player) => player.slot === slot)
    const guestSlot = players.find((player) => player.slot !== slot)?.slot

    const canvas = canvasRef.current
    const ctx = canvas.getContext('2d')
    const hudImages = loadHudImages()
    loadDescriptionFont()
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const sheets = loadSheets(me.characterId)
    const partnerSheets = Object.fromEntries(players.map((player) => [player.characterId, loadSheets(player.characterId)]))

    const pressedKeys = new Set()
    const netSim = createNetworkSimulator()
    const rate = createRateCounter()
    let isCancelled = false
    let frozen = false // o host saiu e a troca de host ainda não existe: a tela para no último quadro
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
    let elixirHandled = false
    let endSent = false

    // Só os do host
    let run = null
    const guestInput = createGuestInput()
    let previousTexts = null
    let lastSentAt = -Infinity
    let lastKeyframeAt = -Infinity
    let lastBytes = 0

    // Só os do convidado
    const decoder = createRunDecoder()
    const buffer = createSnapshotBuffer()
    const sender = createInputSender()
    const ping = createPingTracker()
    let renderRun = null
    let lastCapture = null

    const transmit = (message) => netSim.transmit(message, (delivered) => send(delivered))

    // Libera o Sabor ao pegar o Elixir Elétrico (os itens são de cada jogador); vitória online NÃO libera o God
    function checkElixir(view) {
      if (elixirHandled || !view.items.includes(ELIXIR_ITEM_ID)) return
      elixirHandled = true
      unlockCharacter(SABOR_ID).then((created) => {
        if (isCancelled || created.length === 0) return
        window.setTimeout(() => {
          setCharacterNotice(created[0])
          window.setTimeout(() => setCharacterNotice(null), AVISO_PERSONAGEM_MS)
        }, 2800)
      }).catch(() => {})
    }

    // ---------- host ----------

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
        seed: createRunSeed(),
        floorNumber: 1,
        catalog: catalog.items,
        enemyCatalog: enemyCatalog.enemies,
        bossCatalog: bossCatalog.bosses,
      })
      ready = true
    }

    function onHostMessage(message) {
      // As teclas do convidado (a rede ruim de mentira, no F3, pode atrasar ou perder)
      netSim.transmit(message, (delivered) => {
        if (delivered.t === 'game:input') guestInput.receive(delivered, performance.now())
      })
    }

    function hostStep(now, deltaMs) {
      if (!run || frozen) return
      if (!run.finished) {
        const inputs = { [slot]: { movement: getRoomMovement(pressedKeys), attackDirection: getAttackDirection(pressedKeys) } }
        if (guestSlot !== undefined) inputs[guestSlot] = guestInput.current(now)
        const before = captureSounds(run)
        run = updateCoopRun(run, inputs, deltaMs / 1000)
        playSounds(soundEffects, before, run)
        if (!everyoneDead(run)) elapsedMs += deltaMs
        tick += 1
      }
      checkElixir(run)

      // O estado para o convidado. Até ele mandar a primeira tecla (a tela dele ainda abrindo), o quadro completo vai de
      // 250 em 250 ms; depois, só o estado, e o andar e a parte fixa de tempos em tempos (FLOOR_KEYFRAME_MS) ou quando mudam.
      if (guestSlot !== undefined && now - lastSentAt >= STATE_SEND_INTERVAL_MS) {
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

      if (run.finished && !endSent) {
        endSent = true
        const result = everyoneDead(run) ? 'defeat' : 'victory'
        send({ t: 'game:end', result, elapsedMs: Math.round(elapsedMs) })
        setEnding({ result, elapsedMs })
      }
    }

    // ---------- convidado ----------

    function onGuestMessage(message) {
      netSim.transmit(message, (delivered) => {
        if (frozen) return
        if (delivered.t === 'game:end') {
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
        elapsedMs = delivered.elapsedMs
        tick = delivered.tick ?? tick // o quadro do host (o painel F3 mostra)
        if (delivered.ack) ping.acked(delivered.ack, now)
        rate.tick(now)
        lastBytes = (delivered.state?.length ?? 0) + (delivered.floor?.length ?? 0) + (delivered.fixed?.length ?? 0)

        const mine = viewAs(received, slot)
        if (lastCapture) playSounds(soundEffects, lastCapture, mine)
        lastCapture = captureSounds(mine)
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
      if (!frozen) renderRun = getRenderRun(buffer, now)
    }

    // ---------- laço ----------

    function currentView() {
      if (isHost) return run
      return renderRun ? viewAs(renderRun, slot) : null
    }

    function update(time) {
      const deltaMs = previousTime === undefined ? 0 : Math.min(time - previousTime, MAX_STEP_MS)
      previousTime = time
      const now = performance.now()

      if (isHost) hostStep(now, deltaMs)
      else guestStep(now)
      if (ready) enterMs += deltaMs

      const current = currentView()
      const isDead = Boolean(current?.death) && !current.finished
      if (isDead !== deadShown) {
        deadShown = isDead
        setDead(isDead)
      }
      drawOnlineFrame(ctx, { canvas, view, pixelRatio, run: current, sheets, partnerSheets, hudImages, reduceMotion, elapsedMs, enterMs, showMinimap })
      animationFrame = window.requestAnimationFrame(update)
    }

    // ---------- teclado e tela ----------

    function resize() {
      pixelRatio = window.devicePixelRatio || 1
      canvas.width = Math.round(canvas.clientWidth * pixelRatio)
      canvas.height = Math.round(canvas.clientHeight * pixelRatio)
      view = getRoomView(canvas.clientWidth, canvas.clientHeight)
    }

    function handleKeyDown(event) {
      if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return

      if (event.key === 'Escape') {
        event.preventDefault()
        if (event.repeat) return
        // O jogo NÃO para: o menu só aparece por cima
        const next = menuStateRef.current === 'closed' ? 'open' : 'closed'
        menuStateRef.current = next
        setMenu(next)
        pressedKeys.clear()
        return
      }
      if (menuStateRef.current !== 'closed') return

      if (import.meta.env.DEV && event.code === 'F3') {
        event.preventDefault()
        showPanel = !showPanel
        if (!showPanel) setPanel(null)
        return
      }
      // L liga e desliga a rede ruim de mentira (+150 ms de ida e volta e 5% de perda), só com o painel F3 aberto
      if (import.meta.env.DEV && showPanel && event.code === 'KeyL') {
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

    controlRef.current = {
      removePartner(partnerSlot) {
        if (run) run = { ...run, partners: run.partners.filter((other) => other.slot !== partnerSlot), pendingHits: [] }
      },
      freeze() {
        frozen = true
        pressedKeys.clear()
      },
    }

    // O painel F3 (só em desenvolvimento): papel, sala, ping, quadros por segundo e a rede ruim de mentira
    const panelTimer = import.meta.env.DEV
      ? window.setInterval(() => {
        if (!showPanel) return
        const now = performance.now()
        const current = currentView()
        setPanel({
          role: isHost ? 'host' : 'convidado',
          slot,
          roomState: initialLobby.roomState,
          players: current ? getPlayers(current).map((player) => `${player.slot}: ${player.characterId} vida ${player.health} em (${Math.round(player.player.x)}, ${Math.round(player.player.y)})${player.death ? ' (morto)' : ''}`) : [],
          ping: isHost ? null : ping.rtt(),
          inputAge: isHost ? guestInput.age(now) : null,
          perSecond: rate.perSecond(now),
          bytes: lastBytes,
          sim: netSim.isEnabled(),
          simStats: netSim.getStats(),
          tick,
          elapsedMs,
          room: current?.roomId,
          floor: current?.floor.number,
          enemies: current ? current.targets.filter((target) => target.enemyId && !target.dead).length : 0,
        })
      }, 250)
      : null

    resize()
    window.addEventListener('resize', resize)
    window.addEventListener('keydown', handleKeyDown)
    window.addEventListener('keyup', handleKeyUp)
    window.addEventListener('blur', handleBlur)
    const unsubscribe = setGameMessageHandler(isHost ? onHostMessage : onGuestMessage)
    if (isHost) void startHost()
    animationFrame = window.requestAnimationFrame(update)

    return () => {
      isCancelled = true
      unsubscribe()
      window.cancelAnimationFrame(animationFrame)
      window.clearInterval(panelTimer)
      window.removeEventListener('resize', resize)
      window.removeEventListener('keydown', handleKeyDown)
      window.removeEventListener('keyup', handleKeyUp)
      window.removeEventListener('blur', handleBlur)
    }
    // A partida começa uma vez: o papel, os jogadores e as funções do contexto não mudam enquanto ela dura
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
            <h2>Não foi possível começar</h2>
            <p>{loadError}</p>
            <button type="button" className="jogo-online__botao" onClick={handleLeave}>Sair da partida</button>
          </section>
        </div>
      ) : null}

      {menu !== 'closed' && !ending ? (
        <div className="jogo-online__fundo" role="dialog" aria-modal="true" aria-label="Menu da partida" ref={menuRef}>
          <section className="jogo-online__painel">
            {menu === 'open' ? (
              <>
                <h2>Partida online</h2>
                <p className="jogo-online__nota">O jogo continua enquanto o menu está aberto.</p>
                <button type="button" className="jogo-online__botao" onClick={() => openMenu('closed')}>Continuar</button>
                <button type="button" className="jogo-online__botao" onClick={() => openMenu('confirm')}>Sair da partida</button>
              </>
            ) : (
              <>
                <h2>Sair da partida?</h2>
                <p>Você não poderá voltar para esta partida.</p>
                <button type="button" className="jogo-online__botao" onClick={() => openMenu('closed')}>Cancelar</button>
                <button type="button" className="jogo-online__botao" onClick={handleLeave}>Sair</button>
              </>
            )}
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
            `PAPEL   ${panel.role} (slot ${panel.slot})`,
            `SALA    ${panel.roomState}`,
            ...panel.players.map((line) => `JOGADOR ${line}`),
            panel.role === 'host' ? `TECLAS  ${panel.inputAge === null ? 'sem notícia' : `${panel.inputAge} ms atrás`}` : `PING    ${panel.ping === null ? '...' : `${panel.ping} ms`}`,
            `QUADROS ${panel.perSecond}/s ${panel.role === 'host' ? 'enviados' : 'recebidos'} (${(panel.bytes / 1024).toFixed(1)} KB)`,
            `TICK    ${panel.tick}  sala ${panel.room ?? '-'}  andar ${panel.floor ?? '-'}  inimigos ${panel.enemies ?? 0}`,
            `REDE RUIM (L)  ${panel.sim ? 'LIGADA' : 'desligada'}  perdidos ${panel.simStats.dropped}  atrasados ${panel.simStats.delayed}`,
          ].join('\n')}
        </pre>
      ) : null}
    </main>
  )
}
