# Co-op online do TBOTT

Plano e registro de trabalho do modo co-op online (2 jogadores). Meta: funcionar de verdade na apresentação de 2/12/2026, em rede local. Repositórios: TBOTT_web (branch `feat/coop-online`) e TBOTT_api (branch `feat/salas-coop-online`).

## Requisitos da equipe

1. Co-op online no estilo do Binding of Isaac.
2. Um jogador cria uma sala e recebe uma chave.
3. Ele passa a chave por fora do jogo; o outro entra no modo online, cola a chave e entra na sala.
4. Na sala, os dois escolhem os personagens e começam a run juntos.
5. Se um sair, o outro continua a run sozinho. Quem saiu não volta para aquela run.
6. Partidas online não são salvas nem retomadas. Não existe "continuar" no online.
7. A vida dos chefes aumenta ou diminui conforme o número de jogadores.

## Decisões de jogo (respondidas pelo Victor)

| Pergunta | Decisão |
|---|---|
| Morte de um jogador com o outro vivo | O morto assiste e revive no começo do próximo andar com metade da vida máxima (em meios corações). A derrota só vem com os dois mortos. |
| Vida do chefe com 2 jogadores | 1,6 vez a vida do catálogo (+60% por jogador extra). Inimigos comuns não mudam. |
| Como diferenciar os jogadores | Podem repetir o personagem. Uma seta sobre o outro jogador e os corações dele menores no HUD. **Não está no Figma:** precisa de aprovação visual antes de fechar a etapa. |
| Desbloqueios no online | Pegar o Elixir Elétrico libera o Tung Tung Sabor (para quem pegou). Vencer online **não** libera o Tung Tung God. |
| Itens de quem sai | Somem junto com ele. |

## Arquitetura

- **Transporte:** WebSocket na própria TBOTT_api, com o pacote `ws` (já é dependência), em `/api/coop/socket`, no mesmo processo do Express. O caminho fica debaixo de `/api` para o cookie de sessão (`Path=/api`) ir junto. Sem serviço novo, conta nova nem chave nova.
  - Descartado: Supabase Realtime (o JWT fica em cookie `httpOnly`, o front nunca o vê, e exigiria a chave no front) e WebRTC (precisa de servidor de sinalização e, atrás de NAT, de TURN).
- **Autoridade:** o host simula no navegador, com a mesma `updateRun` do solo, para até 2 jogadores. O convidado manda só as teclas e recebe o estado da run.
  - Descartado: servidor autoritativo (a simulação são ~8 mil linhas no web, com catálogos da API; rodar no Node exigiria duplicar código entre dois repositórios) e lockstep (o passo de tempo varia por quadro e há contas de ponto flutuante; qualquer diferença entre navegadores dessincroniza sem volta).
- **Salas:** só em memória na API, sem tabela nem migração. Requisito 6: nada do online é salvo.
- **Saída do host:** o convidado sempre tem uma cópia completa e atual da run (item abaixo). Se o host sair, ele remonta a run do último quadro, tira o host e continua a simulação no próprio navegador, como uma run solo.
- **Ranking e progresso:** a partida online nunca chama `/api/progress` nem `POST /api/runs`. Motivo: `insertRun` (API, `runRepository.js`) **apaga o `player_progress` na mesma consulta**, então enviar a vitória online apagaria o "Continue" do solo. A tela do jogo online é outra página (`/online/jogo`), que não reaproveita o carregamento de `SalaInicial.jsx`.

### Como o estado chega ao convidado

Cada quadro (30 por segundo) o host manda a run em três partes de texto JSON:

| Parte | Conteúdo | Quando vai |
|---|---|---|
| `fixed` | seed, catálogos, `bosses`, `pedestalItems`, `branchPools` (saem da seed e dos catálogos e a simulação nunca altera) | uma vez, no começo |
| `floor` | o andar: salas visitadas, limpas, drops, pedestais vazios. A simulação altera isto **no lugar** | só quando o texto muda (o host compara com o anterior) |
| `state` | todo o resto da run: jogadores, vida, itens, efeitos, inimigos, tiros, transição, faixa | todo quadro |

O convidado guarda as últimas `fixed` e `floor` e remonta a run a cada `state` com `hydrateRun`. Implementado em [src/utils/coopSnapshot.js](../src/utils/coopSnapshot.js) e provado em [tests/coopSnapshot.test.js](../tests/coopSnapshot.test.js).

O que o JSON não guarda e como é tratado:

- `Infinity`, `-Infinity`, `NaN` e `-0` (aparecem em `player.sinceAttackStart`, `target.hurtMs`, `effects.sinceSwingEndMs`): viram um marcador `{ "$num": "..." }`. O `-0` precisa voltar como `-0`, porque `Math.atan2(-0, -1)` e `Math.atan2(0, -1)` dão sinais diferentes.
- Chave com valor `undefined` (`drop.appearMs`): some no JSON. O código já trata "sem a chave" e "undefined" igual (`!== undefined`).

### Troca de host

1. O convidado percebe a saída do host por: `room:member_left` do servidor; queda do próprio socket; ou 5 s sem `game:state`.
2. Remonta a run do último quadro (`hydrateRun`), tira o host da run (Etapa 5) e passa a rodar `updateRun` localmente, com o relógio continuando de `elapsedMs`.
3. Perde-se no máximo o último quadro (~33 ms). Andar, salas visitadas, itens, vida e tempo ficam intactos.
4. Se o convidado sair, o host faz o mesmo ao contrário.

## Salas e chaves

- **Chave:** 6 caracteres de `ABCDEFGHJKLMNPQRSTUVWXYZ23456789` (sem I, O, 0, 1), gerada com `crypto.randomInt`. Mostrada em dois grupos (`K7Q M4P`) e copiada sem espaço. Na entrada, o servidor tira espaços e hífens e passa para maiúsculas.
- **Validade:** sala em espera ou escolhendo expira em 15 min sem atividade. Em jogo, a chave não aceita mais ninguém.
- **Limite:** `MAX_COOP_PLAYERS = 2`. Uma sala por usuário. Máximo de 200 salas abertas.
- **Estados:** `waiting` (só o host) → `choosing` (os dois na sala) → `playing` → `closed`. Se o convidado sai em `choosing`, volta a `waiting` e a chave volta a valer. Se o host sai antes de jogar, a sala fecha. Em `playing`, quando sobra um jogador, a sala vai para `closed`.
- **Quem saiu não volta:** em `playing`, quem sai entra em `leftUserIds`; `join` devolve `COOP_ROOM_STARTED` e o socket é recusado.
- **Contra chute de chave:** 10 erros em 10 min por usuário, depois `429 COOP_TOO_MANY_ATTEMPTS` com `Retry-After`. "Não existe", "expirou" e "fechou" dão o mesmo erro. A chave nunca vai para o log.

## Segurança

- Os dois jogadores precisam estar logados. A identidade vem de `req.user.id` (REST) ou da sessão do socket; nenhuma mensagem do cliente carrega id de jogador. O servidor acrescenta o `slot` ao repassar.
- O `upgrade` do WebSocket **não passa** por `cors` nem `checkOrigin`. O `coopSocket.js` confere por conta própria, antes de aceitar: caminho (`404`), `Origin` em `FRONTEND_ORIGINS` (`403`; é a proteção contra *Cross-Site WebSocket Hijacking*) e sessão (`401`). A sessão usa `resolveSession` **sem renovar** o token no upgrade, porque o refresh token do Supabase é trocado a cada renovação e a resposta 101 não entrega cookies novos de forma confiável. Por isso o front chama `GET /api/auth/me` (que renova) logo antes de abrir o socket.
- Mensagens: `maxPayload` de 64 KB, validação com `zod`, papel conferido (só o host manda `game:state`; só o convidado manda `game:input`), limite de 60 mensagens por segundo.
- Escolha de personagem conferida no banco (`starts_unlocked` ou `character_unlocks` do usuário).
- Nada de token em JSON, log ou `localStorage`. Os logs seguem o padrão `[coop] stage=...`, sem chave de sala, token nem cookie.
- O outro jogador vê só `username`, `slot` e personagem (nunca o UUID).

## Contrato

### REST (TBOTT_api)

Todas com `checkOrigin` (POST) e `requireAuth`. Erros no formato `{ error, code, details? }`.

| Rota | Corpo | Sucesso | Erros |
|---|---|---|---|
| `POST /api/coop/rooms` | nenhum | `201 { room: { code, state: "waiting", maxPlayers: 2, slot: 0, expiresAt } }` | `401`, `403 ORIGIN_NOT_ALLOWED`, `409 COOP_ALREADY_PLAYING`, `503 COOP_UNAVAILABLE` |
| `POST /api/coop/rooms/join` | `{ code }` | `200 { room: { code, state: "choosing", maxPlayers: 2, slot: 1, expiresAt } }` | `400 INVALID_COOP_CODE`, `404 COOP_ROOM_NOT_FOUND`, `409 COOP_ROOM_FULL`, `409 COOP_ROOM_STARTED`, `409 COOP_ALREADY_MEMBER`, `409 COOP_ALREADY_PLAYING`, `429 COOP_TOO_MANY_ATTEMPTS`, `401`, `403` |

### WebSocket `GET /api/coop/socket?code=K7QM4P`

Antes do upgrade (HTTP): `404` outro caminho, `400` chave malformada, `403` origem, `401` sessão. Depois: `error` + fechamento com `4404 COOP_NOT_MEMBER`, `4409 COOP_ROOM_STARTED`, `4429` excesso de mensagens, `4000` sala encerrada.

**Heartbeat:** o servidor manda `ping` a cada 5 s; sem `pong` por 10 s o socket é derrubado e o jogador conta como saído.

| `t` | Quem envia | Campos |
|---|---|---|
| `lobby:pick` | membro | `characterId` |
| `lobby:start` | host | — |
| `game:init` | host | `fixed`, `floor`, `state`, `elapsedMs` |
| `game:state` | host | `tick`, `elapsedMs`, `state`, `floor?`, `events` |
| `game:input` | convidado | `seq`, `movement {x,y}`, `attackDirection` |
| `game:end` | host | `result` (`victory`/`defeat`), `elapsedMs` |
| `room:leave` | membro | — |
| `room:update` | servidor → todos | `room { code, state, you, members [...] }` |
| `game:begin` | servidor → todos | `hostSlot`, `players [...]` |
| `room:member_left` | servidor → quem fica | `slot`, `newHostSlot` (a promoção do convidado) |
| `room:closed` | servidor → todos | `reason` |
| `error` | servidor → quem errou | `error`, `code` |

### Migrações

Nenhuma. O ranking co-op, se vier depois de 2/12, usaria uma `0008` nova (nunca editar migração aplicada).

## Regras compartilhadas

| Regra | Decisão |
|---|---|
| Troca de sala | quem empurra uma porta aberta leva os dois (a tela é uma sala fixa, sem câmera) |
| Portas trancadas, Loja, Fliperama | pagas pelos grãos e garfos do grupo (um contador só) |
| Vida, itens, efeitos | de cada jogador |
| Item de pedestal | quem encostar primeiro; na sala de escolha os outros somem para os dois |
| Recompensa da sala limpa | um sorteio só; quem encostar pega. Coração no chão cura quem encostar |
| Inimigos | cada um persegue/mira o jogador vivo mais perto; tiros acertam qualquer jogador |
| Chefe | vida × 1,6 com 2 jogadores; se um sair no meio da luta, `health` e `maxHealth` são reescalados e **a porcentagem da barra não muda** |
| Pausa | o ESC abre o menu e o jogo **não para**; sem pausa ao perder o foco |
| R, F3 (jogo), T, I, G | desligados no online |
| Timer | um só, o do host; continua com quem assumir |

## Telas (sem inventar elementos fora do Figma)

Montadas só com componentes existentes (painel do `MenuPrincipal`, `BotaoVoltar`, cards da seleção, `AvisoPersonagem`, fonte Pixelify Sans). Textos novos em português; o item do menu fica em inglês como os vizinhos.

- Menu: item **Online** entre "New game" e "Ranks" (só em DEV até a Etapa 5 passar).
- `/online`: **Criar sala** e **Entrar com chave**.
- `/online/sala`: chave grande com **Copiar chave**, os dois lugares, grade de personagens liberados, **Começar** (host, com os dois escolhidos).
- `/online/jogo`: canvas e HUD do jogo; ESC abre **Continuar / Opções / Sair da partida** sem parar o jogo; aviso "O outro jogador saiu. Você continua sozinho."
- Seta sobre o outro jogador e corações dele menores: pendente de aprovação visual.

## Estado

| # | Etapa | Estado |
|---|---|---|
| 1 | A run sobrevive à rede | feita (`1964d65`, web) |
| 2 | API: salas, chave, WebSocket | feita (`a3fecc0`, TBOTT_api) |
| 3 | Telas Online e sala de espera | feita (`662609f`, só em desenvolvimento) |
| 4 | Jogar juntos | feita (`c2d2794` simulação e `f10e3bb` rede e tela; API `9812286`). O Victor deixou o teste manual para o fim da etapa 5 |
| 5 | Saída e troca de host, aba escondida, contexto seguro, música | feita (`b5f18aa`) |
| 6 | Chefe × 1,6, reviver, corações do outro, conexão perdida, sons do parceiro | feita (`20dc0ea`) |
| 7 | Teste no build de produção, liberação do Online, passo a passo da apresentação | feita (este commit). **O item Online está liberado para todos os builds** |

Como esconder o Online de novo: uma linha, `COOP_ONLINE_ENABLED` em `src/data/coopFlags.js`.

## Etapas

Regras de todas: `npm test` nos dois repositórios e `npm run lint` no web; o solo continua funcionando (New game, Continue, salvar, morrer, vencer). Commit ao fim de cada etapa que passar nos testes. Teste manual com duas contas diferentes (janela normal + anônima); duas abas do mesmo navegador são a mesma conta e recebem `COOP_ALREADY_MEMBER`.

| # | Etapa | Estimativa | Teste que fecha a etapa |
|---|---|---|---|
| 1 | A run sobrevive à rede (auditoria, snapshot, solo igual) | 4 h | (a) ida e volta idêntica; (b) determinismo em 2000 quadros; (c) remontar e continuar; (d) hashes do solo |
| 2 | API: salas, chave, WebSocket, relay, heartbeat, saída | 7 h | `node:test` com dois clientes `ws` e Auth falso |
| 3 | Telas Online e sala de espera | 4 h | testes do redutor da sala; manual com 2 navegadores |
| 4 | Jogar juntos: entradas, snapshots, interpolação, painel F3, atraso artificial | 9 h | **PARADA**: roteiro manual com duas contas, o Victor confirma |
| 5 | Saída e troca de host (com o atraso ligado) | 4 h | testes de `removePlayer` e do convidado assumindo; manual |
| 6 | Escala do chefe, morte e revive, HUD do outro jogador | 5 h | testes de regra; manual |
| 7 | Modo apresentação em rede local | 2 h | passo a passo rodado em dois notebooks |

Etapa 4 em detalhe: painel F3 só em DEV (papel host/convidado, estado da sala, ping, snapshots por segundo) e atraso artificial ligável (150 ms com 5% de perda). A perda simulada só descarta `game:state` e `game:input`; mensagens de sala e saída nunca são descartadas (o WebSocket usa TCP, então perda real não existe; o descarte testa a tolerância do jogo).

## Riscos

| Risco | Como é detectado e tratado |
|---|---|
| Hospedagem sem WebSocket | nada no repositório diz onde a API roda; o plano supõe processo Node contínuo. Para 2/12 a demonstração é em rede local (Etapa 7) |
| Latência | painel F3 e atraso artificial; interpolação do outro jogador; predição local fica para depois |
| Host fecha a aba ou cai | `room:member_left`, socket caído ou 5 s sem estado; o convidado assume do último quadro |
| Aba do host escondida ou janela minimizada (`requestAnimationFrame` para) | a simulação do host passa para o relógio de um Web Worker, que o navegador não limita (etapa 5) |
| Página da partida guardada no cache do navegador (bfcache) com a conexão viva | `pagehide` sai da sala na hora; quem volta pelo cache cai em `/online` (etapa 5) |
| Página travada ou congelada sem fechar a conexão | o convidado assume depois de 5 s sem quadro e avisa o servidor; o host, quando volta, também segue sozinho |
| Refatorar `run.js` quebra o solo | `tests/soloRegression.test.js` (hashes gravados antes da mudança) |
| Online apaga o progresso do solo | página separada; teste que proíbe módulos online de importarem progresso e `/api/runs`; conferir `GET /api/progress/exists` antes e depois |
| Mais de uma instância da API | salas ficam em memória: rodar uma instância só |

## Etapa 4: o que foi feito

**Simulação com dois jogadores** (`src/utils/coopRun.js`, e mudanças pequenas em `run.js`, `enemies.js` e `enemyShots.js`):
- o topo da run continua sendo UM jogador; os outros ficam em `run.partners`. `viewAs(run, slot)` troca os campos de jogador (vida, itens, golpe, dano...), então as funções do solo servem a cada um sem mudar;
- quem lidera o quadro roda o `updateRun` inteiro (o mundo anda **uma** vez); cada parceiro vivo roda `updatePartnerRoom`, que não avança o mundo de novo. Inimigos e projéteis miram o jogador mais perto e marcam o `slot` de quem foi atingido;
- do grupo: grãos, garfos, a sala, os inimigos, os drops, a faixa do andar, o tempo. De cada um: vida, itens, efeitos, golpe, o que pegou. A troca de sala leva os dois;
- o solo não mudou: o estado do solo não ganha nenhum campo novo e os hashes de `tests/soloRegression.test.js` (gravados antes) seguem iguais.

**Partida** (`src/pages/JogoOnline/`): o host simula e manda o estado ~30 vezes por segundo (andar e parte fixa só quando mudam, e por inteiro a cada 1 s, para um quadro perdido se recuperar); o convidado manda as teclas (quando mudam e a cada 100 ms), desenha 100 ms no passado e interpola a posição dos jogadores e dos inimigos (`coopInterpolation.js`). O ESC abre o menu **e o jogo não para**. Nada de `/api/progress` nem `/api/runs`.

**Painel F3** (só em desenvolvimento): papel, estado da sala, jogadores (vida e posição), ping (convidado) ou idade da última tecla (host), quadros por segundo, tamanho do último quadro, e a **rede ruim de mentira**: com o F3 aberto, a tecla **L** liga +150 ms de ida e volta e 5% de perda (só em `game:state` e `game:input`; as mensagens da sala nunca se perdem).

**F3 do solo no online** (só em desenvolvimento ou no build de teste): o F3 liga também o desenho e o painel de depuração do solo (caixas de colisão, alvos, portas, atributos e itens do jogador), e valem as mesmas teclas: **T** põe ou tira o alvo de treino, **I** dá o próximo item que o jogador ainda não tem e **G** dá a recompensa de sala limpa. No host elas mexem na própria run; no convidado, o pedido vai ao host pelo `game:input` (campo `debug`) e o item é do convidado. Desligar o F3 tira o alvo de treino. O build oficial não tem nada disso.

**Verificado em dois Chromes reais** na etapa 4 e de novo, com o roteiro inteiro, na regressão da etapa 5 (abaixo).

## Etapa 5: o que foi feito

**Troca de host** (`takeOverRun` e `removePlayer` em `coopRun.js`, a página da partida e `continueAlone` no `CoopContext`):
- o convidado assume quando o servidor avisa que o host saiu (`room:member_left`), quando a própria conexão cai, ou depois de **5 s sem quadro** (o host travou sem fechar a conexão; nesse caso ele também avisa o servidor, com `room:leave`, para os dois lados seguirem sozinhos);
- assumir = copiar o último quadro recebido, tirar o host da run (o convidado vira o jogador principal) e simular ali mesmo. Andar, salas visitadas, inimigos, itens, vida, grãos e o tempo continuam do quadro;
- o host que perde o convidado tira o personagem dele da run (os itens dele somem junto) e segue.

**Aba escondida e janela minimizada** (`coopClock.js` e `src/workers/coopClockWorker.js`): medido no Chrome, com a aba escondida ou a janela minimizada o `requestAnimationFrame` cai para 0/s e o `setInterval` da página para 1/s, mas o timer de um Web Worker continua a ~63/s. O relógio da simulação ficou no Worker: o tick simula quando o rAF não simulou nos últimos 25 ms (com a aba visível o rAF simula e o desenho fica liso; escondida, o Worker assume). O desenho continua no rAF.

**Contexto seguro**: auditado o código e o bundle (bibliotecas incluídas). `crypto.randomUUID` e `crypto.subtle` não são usados por ninguém; a Keyboard Lock das Opções já é opcional (`navigator.keyboard?.lock?.()`). O único uso real era o **Copiar chave**: em `http://<IP>` ele agora usa o comando antigo de copiar (`execCommand('copy')` num campo escondido), que os navegadores ainda aceitam fora de página segura dentro de um clique.

**Música**: `isGameRoute` (`routes/paths.js`) diz quais telas são de jogo (`/jogo` e `/online/jogo`), e a música usa esse mapeamento nos 4 lugares que comparavam com `/jogo` (`useMusicaDoJogo`, `mesaDoJogo`, `trackSelection`, `vilaEsperaMusic`). A partida online avisa o contexto da música (andar, sala, chefe) como o solo.

**Bugs que o teste no navegador achou e foram corrigidos:**
- com a aba escondida chegavam só 15 quadros por segundo: o Worker simula a cada ~32 ms e o envio exigia 33 ms. Agora vale 80% do intervalo (`isStateSendDue`), e os dois ritmos dão ~30/s;
- sair navegando para outro endereço deixava a página no **cache de voltar/avançar** do navegador com a conexão viva: o servidor não percebia a saída, o host ficava com o personagem do convidado parado (fantasma) e, com o botão Voltar, a partida velha "ressuscitava". Agora o jogo sai da sala no `pagehide`;
- "Sair da partida" e "Voltar ao menu" levavam para `/online` em vez do menu principal.

**Só em desenvolvimento, para os testes no navegador** (fora do build de produção, conferido no bundle): `sessionStorage.setItem('tbott.dev.coopSeed', '<seed>')` fixa a seed da partida que o host cria, e `window.__TBOTT_COOP__.state()` resume a partida (jogadores, inimigos, portas, pedestais, drops).

### Regressão nos navegadores (etapa 5)

Dois Chromes reais, com a API de teste (banco em memória e Auth falso) e o Vite, dirigidos pelo DevTools. Seed 19041 (o tesouro fica acima da sala inicial; a parede secreta da Adega com o Elixir fica na sala à direita):

| Verificação | Resultado |
|---|---|
| criar sala, Copiar chave, entrar com a chave em minúsculas e com hífen, escolher, começar | OK |
| os dois andam e atacam, e cada um vê o outro | OK |
| aba do host escondida 30 s: quadros no convidado e o convidado jogando | OK: 25 a 32 quadros/s; +927 passos pelo relógio do Worker |
| janela do host minimizada 30 s | OK: 31 a 32 quadros/s |
| porta leva os dois; inimigos morrem e a sala fica limpa | OK |
| item de pedestal só de quem pegou | OK (Muçarela no host; a vida dele vai a 8 nas duas telas) |
| parede secreta, Adega, Elixir e o aviso "NOVO PERSONAGEM / Tung Tung Sabor" | OK |
| grãos e garfos do grupo | OK: grãos 0→3 e garfos 1→2, iguais nas duas telas |
| rede ruim (L) | OK: ping ~230 ms, ~5% perdidas, o jogo segue |
| ESC abre o menu e o jogo continua | OK |
| convidado morre com o host vivo | OK: aviso, e o host segue jogando |
| host sai pelo menu com o convidado morto | OK: host no menu; o convidado assume e vê "Derrota" |
| host fecha a aba no meio de uma luta, com a rede ruim ligada no convidado | OK: assumiu em 121 ms, mesma sala, mesmos 3 inimigos, mesma Muçarela, tempo seguindo; depois limpou a sala sozinho |
| host trava 7 s (página ocupada, conexão aberta) | OK: convidado assume em 5,1 s ("O host parou de responder"); o host, quando volta, também segue sozinho |
| convidado sai pelo menu; tenta voltar com a chave | OK: host segue sozinho; volta recusada ("Essa partida já começou.") |
| sair navegando para outro endereço, nas duas direções | OK: o outro é avisado em 1 a 2 s; quem volta pelo Voltar cai em `/online` |
| Copiar chave em `http://<IP da rede>:5173` (sem `navigator.clipboard`, `crypto.randomUUID` e `crypto.subtle`) | OK: a área de transferência do Chrome ficou com a chave; o convidado colou e os dois jogaram pela rede local |
| solo (New game, jogar, Continue) | OK |

**Não verificado no navegador:** a música (os testes automáticos cobrem o mapeamento, mas ninguém ouviu) e a vitória no andar 5.

## Etapa 6: o que foi feito

- **Vida do chefe** (`bossScale.js`): cada jogador a mais soma 60% (2 jogadores = 1,6×; no catálogo, 60 → 96). Vale ao entrar na sala do chefe. Se alguém sai no meio da luta, a vida máxima é recalculada e a **porcentagem** da barra se mantém (60/96 = 63% vira 38/60). Inimigos comuns, clones e o solo não mudam.
- **Reviver**: quem morreu volta no começo do andar seguinte, no lugar dos parceiros, com metade da vida máxima (Sahur 3, Sabor 4). A run só acaba (Derrota) com os dois mortos.
- **HUD**: os corações do outro jogador numa linha menor, logo abaixo dos contadores de grão e garfo.
- **Conexão perdida**: o host que travou e volta depois de o convidado assumir vê "Você perdeu a conexão. Continua sozinho." (e não "O outro jogador saiu"). Detecção: um passo da simulação com mais de 3 s de atraso (`isHostStall`).
- **Sons do parceiro** (`coopSounds.js`): passos, golpe, dano e morte do outro jogador também tocam, sem repetir os efeitos de item do mundo.

## Etapa 7: build de produção e liberação

Testado com `npm run build` + `vite preview` em `http://<IP da rede>:5173` e dois Chromes reais, com uma API de teste (banco em memória e Auth falso; o `npm start` da API exige as credenciais reais do Supabase, que não foram usadas). O WebSocket é ligado pelo mesmo `attachCoopSocket` do `server.js`.

Dois builds foram testados: o de teste (`VITE_COOP_ONLINE=1 VITE_COOP_TEST_HOOKS=1`, que traz o F3, a tecla L, a seed fixa e o resumo da partida para o robô) e o **oficial, sem nenhuma chave**, depois da liberação. As ferramentas de teste não existem no build oficial (conferido no bundle).

| Verificação | Build de produção (de teste) | Build oficial |
|---|---|---|
| Worker do relógio empacotado e funcionando (`RELÓGIO worker`) | OK | OK |
| sala, chave (Copiar chave em `http://<IP>`), escolha, começo | OK | OK |
| os dois andam e atacam; seta; HUD com os corações do outro (linha menor) | OK | OK |
| aba do host escondida 30 s / janela minimizada 30 s | OK: 30 a 32 quadros/s | — |
| porta, inimigos, item de pedestal, grãos e garfos do grupo, Elixir e aviso | OK | — |
| rede ruim (L) | OK: ping ~215 ms | — |
| ESC abre o menu e o jogo continua | OK | menu OK |
| chefe com 2 jogadores = 1,6× (60 → 96) | OK (seed 371) | — |
| convidado sai no meio da luta do chefe: 60/96 → 38/60, mesma porcentagem (63%) | OK | — |
| convidado morre; o host vence o chefe sozinho; o morto revive no andar 2 com vida 3 (metade de 6) e anda | OK (seed 822) | — |
| host fecha a aba: o convidado assume com a mesma sala, inimigos, item e tempo | OK | OK |
| host trava 7 s: convidado assume em 5,1 s; o host, ao voltar, vê "Você perdeu a conexão" | OK | — |
| convidado sai pelo menu; volta recusada; sair navegando para outro endereço | OK | — |
| Derrota com o convidado morto assumindo | OK | — |
| solo (New game, jogar, Continue) | OK | — |
| console sem erro | OK | OK |

Não verificado: a música (ninguém ouviu; os testes automáticos cobrem o mapeamento de rotas) e a vitória no andar 5.

### Passo a passo da apresentação em dois notebooks

Um notebook (o **servidor**) roda a API e o jogo; o outro só abre o navegador. Os dois precisam estar **na mesma rede Wi-Fi**. Contas: duas contas já cadastradas no Supabase, com e-mail válido e confirmado.

1. **Descobrir o IP do servidor.** No Windows: `ipconfig` e anote o *Endereço IPv4* da placa Wi-Fi (ex.: `192.168.0.15`). Vale para o resto do passo a passo.
2. **Liberar as portas 8000 (API) e 5173 (jogo) no firewall do Windows do servidor.** PowerShell **como administrador**:
   ```powershell
   New-NetFirewallRule -DisplayName "TBOTT 8000" -Direction Inbound -Protocol TCP -LocalPort 8000 -Action Allow -Profile Private,Public
   New-NetFirewallRule -DisplayName "TBOTT 5173" -Direction Inbound -Protocol TCP -LocalPort 5173 -Action Allow -Profile Private,Public
   ```
   (Ou: Windows Defender Firewall com Segurança Avançada → Regras de Entrada → Nova Regra → Porta → TCP 8000 e 5173 → Permitir.) Depois da apresentação, apague as regras (`Remove-NetFirewallRule -DisplayName "TBOTT 8000","TBOTT 5173"`).
3. **API** (pasta TBOTT_api, branch com o co-op). O `.env` da API continua o de sempre (Supabase). Só mude, no terminal, o que a apresentação pede:
   ```powershell
   $env:FRONTEND_ORIGINS = "http://192.168.0.15:5173"
   npm start
   ```
   - `FRONTEND_ORIGINS` precisa ter o endereço **exato** do jogo (com o IP). Sem ele, o navegador do outro notebook é recusado (CORS e WebSocket).
   - **Não** use `NODE_ENV=production`: o cookie de sessão passa a exigir HTTPS (`Secure`), que não existe em `http://IP`.
   - A API ouve em todas as interfaces na porta `8000` (`PORT` no `.env`, se quiser mudar). Confira no outro notebook: abrir `http://192.168.0.15:8000/health` deve responder.
4. **Jogo** (pasta TBOTT_web). O endereço da API é gravado no build, então faça o build **depois** de definir o IP:
   ```powershell
   $env:VITE_API_URL = "http://192.168.0.15:8000"
   npm run build
   npm run preview -- --host 0.0.0.0 --port 5173 --strictPort
   ```
5. **Abrir o jogo** nos dois notebooks em `http://192.168.0.15:5173` (o IP, não `localhost`: no outro notebook `localhost` seria ele mesmo). Entre cada um com a sua conta. O botão **Copiar chave** funciona mesmo sem HTTPS; se o navegador recusar, a chave fica selecionada para Ctrl+C.
6. **Jogar**: A (no servidor ou no outro) cria a sala e passa a chave; B entra com a chave.

Se der problema:
| Sintoma | O que fazer |
|---|---|
| O outro notebook não abre `http://IP:5173` nem `http://IP:8000/health` | Confira o IP (mudou?), as duas regras do firewall (passo 2) e se os dois estão na mesma rede. Redes de escola, universidade e hotel costumam **isolar os aparelhos** um do outro. |
| A rede não deixa um notebook enxergar o outro | **Use o roteador do celular**: ative o *ponto de acesso* (hotspot) no celular, conecte **os dois** notebooks nele, refaça o passo 1 (o IP muda) e os passos 3 a 5. Funciona sem internet de verdade, desde que o Supabase (login) seja alcançável pelo servidor: o celular precisa ter dados móveis. |
| O jogo abre mas o login diz que não conectou à API | `VITE_API_URL` errado no build (refaça o passo 4 com o IP certo) ou a API fora do ar. |
| Login funciona e a sala não abre ("Origem não autorizada" ou conexão recusada) | `FRONTEND_ORIGINS` sem o IP exato (passo 3). Reinicie a API. |
| Entra e cai para a tela de entrar de novo | O cookie não foi guardado: confira que **não** está com `NODE_ENV=production` e que abriu pelo IP (não `127.0.0.1`/`localhost` em um e IP em outro). |
| "Você já está numa partida online." ao criar sala | A partida anterior ainda conta por até ~10 s se a conexão caiu sem fechar. Espere e tente de novo. |

## Roteiro de teste manual (etapas 4 a 7)

Preparação: duas contas (A e B), duas janelas (normal e anônima) no mesmo computador ou dois notebooks. A **Parte 1** usa `npm run dev` nos dois repositórios (tem o painel F3, a tecla L e a seed fixa) em `http://localhost:5173`. A **Parte 2** usa o modo apresentação (passo a passo acima).

**Parte 1: modo de desenvolvimento**

| # | Faça | Esperado |
|---|---|---|
| 1 | No console de A: `sessionStorage.setItem('tbott.dev.coopSeed', '371')`. A: Menu → **Online** → **Criar sala** → **Copiar chave** | sala de espera; "Chave copiada." |
| 2 | B: **Online → Entrar com chave**, cole; os dois escolhem; A: **Começar**; **F3** nas duas | **Começar** só liga com os dois escolhidos; a partida abre nas duas |
| 3 | Andar (WASD) e atacar (setas) nos dois | cada um vê o outro; seta sobre o *outro* jogador; **corações do outro numa linha menor** abaixo dos contadores; ouve passos e golpe do outro |
| 4 | Empurrar uma porta; lutar numa sala com inimigos | a sala troca para os **dois**; limpar a sala abre as portas |
| 5 | Pegar item, grãos e garfo | item só de quem pegou; grãos e garfos iguais nas duas telas |
| 6 | **ESC**; depois **L** (com o F3 aberto) | o menu abre e o jogo **continua**; com L: ping +150 ms e ~5% de perda, sem tremer |
| 7 | A abre outra aba por 30 s; depois minimiza a janela por 30 s | no F3 de B, **QUADROS** segue ~30/s e B anda |
| 8 | Com a seed 371, vá até a sala do chefe (3 salas, a primeira ao lado) | a barra do chefe tem **96** de vida máxima (catálogo 60) |
| 9 | Machuque o chefe até ~60% e deixe B sair (ESC → Sair da partida → Sair) | a vida máxima cai para **60** e a barra **continua nos ~60%** |
| 10 | Nova partida até o chefe; deixe B morrer; A vence o chefe e passa de andar (3 golpes no tambor) | B morto fica deitado ("Você morreu..."); no andar 2 ele **revive com metade da vida** |
| 11 | Nova partida: com **L** ligado em B, **feche a aba de A** no meio de uma luta | B: "O host saiu. Você continua sozinho."; mesma sala, vida, itens, tempo; B luta |
| 12 | Nova partida: tire o Wi-Fi de A por ~15 s (ou, no dev, deixe a página dele travada) e volte | B assume e segue; A, ao voltar, vê **"Você perdeu a conexão. Continua sozinho."** (ou "A conexão caiu...") |

**Parte 2: build oficial, em dois notebooks (modo apresentação)**

| # | Faça | Esperado |
|---|---|---|
| 13 | Siga o passo a passo; **Copiar chave** em `http://IP:5173`; B entra com a chave | funciona sem HTTPS |
| 14 | Jogue 2 minutos: andar, atacar, porta, ESC | fluido; sem F3 (não existe no build oficial) |
| 15 | B: ESC → **Sair da partida**; B tenta voltar com a mesma chave | B vai ao menu; A segue sozinho ("O outro jogador saiu..."); volta recusada |
| 16 | Nova partida: alguém digita outro endereço na barra; quem saiu aperta **Voltar** | o outro é avisado em ~1 s e segue; quem voltou cai em `/online` |
| 17 | Os dois morrem (ou o host sai com o convidado morto) | "Derrota" nas duas telas; nada vai ao ranking |
| 18 | Ouça a música em `/online/jogo` | a do andar (não "A Vila Espera") |
| 19 | Menu → **New game** / **Continue** | o solo funciona igual; a partida online não cria "Continue" |
| 20 | Se a rede isolar os notebooks | refaça com o roteador do celular (tabela acima) |

### Limitações conhecidas
- Os sons de passos, golpe, dano e morte do parceiro só tocam quando o parceiro é o Tung Tung Sahur: é o único personagem que tem esses sons no jogo.
- A rede de descanso (sono) fica desligada no co-op.
- O tambor que cai do céu depois do chefe só reposiciona o jogador principal; um parceiro parado onde ele cai pode ficar sobreposto (não testado).
- Uma aba congelada ou descartada pelo navegador recarrega ao voltar: o jogador sai da partida (o outro já seguiu sozinho).
- Se a conexão de um jogador morrer sem fechar (Wi-Fi caiu), por até 10 s o servidor ainda o considera na partida ("Você já está numa partida online." ao criar ou entrar em outra sala).
- A música em `/online/jogo` e a vitória no andar 5 não foram verificadas em navegador.
- A API em `npm start` não foi testada com o Supabase real (sem credenciais); o resto do caminho foi testado com a API de teste.

## Etapa 3: o que foi feito

- Telas: `/online` (criar sala, entrar com chave), `/online/sala` (chave grande com **Copiar chave**, os dois jogadores, escolha do personagem, **Começar** só para o host) e `/online/jogo` (provisória). Painel, itens e fonte iguais aos do menu; o Figma não tem essas telas, então nada foi inventado além disso.
- A sala e o socket vivem em `CoopContext` (da sala de espera até o fim da partida). Só as mensagens da **sala** passam pelo estado do React; as da **partida** (30 por segundo) vão direto para `setGameMessageHandler`, sem renderizar.
- Antes de abrir o socket, o front chama `GET /api/auth/me` (renova a sessão), porque o servidor não renova no upgrade.
- "Copiar chave" usa `navigator.clipboard`; em `http://<IP da rede>` (modo apresentação) ele não existe, então a chave fica selecionada e a tela pede Ctrl+C.
- Quem recarrega a página ou volta para `/online` com a sala aberta sai dela. Quem sai de uma partida não volta.
- O seletor de personagem da sala é próprio (`SalaDeEspera.jsx`): o `SessaoPersonagem.jsx` do solo não foi tocado. Refatorar os dois para um componente só fica para depois do prazo.
- Menu e rotas do co-op só existem com `import.meta.env.DEV`: no build de produção as telas ficam de fora (conferido no bundle).
- Verificado com o front e a API reais pela rede: sessão renovada antes do socket, chave com espaço e minúsculas, personagem bloqueado recusado, relay nos dois sentidos, convidado promovido continua jogando.

## Etapa 1: o que a auditoria achou

Auditoria de 12.500 quadros em 5 andares e seeds (28/11/2026), e depois nos 12 cenários dos testes.

- **Relógio na simulação:** nenhum. Não há `setTimeout`, `setInterval`, `Date.now`, `performance.now` nem `requestAnimationFrame` em `src/utils/` e `src/data/`. Só `createRunSeed()` usa `Math.random` (chamado pela página ao começar a run e ao reiniciar, nunca dentro de `updateRun`). `performance.now()` só aparece no desenho.
- **Estado não serializável:** nenhuma função, `Map`, `Set`, classe, símbolo ou `NaN` na run. Os `Map` e `Set` de `floorGenerator.js` são locais e somem ao fim da geração.
- **Referências compartilhadas entre campos** (verificado em todos os 21.849 quadros dos 12 cenários): `transition.fromPlayer` e `transition.fromObstacles` apontam para `player` e `obstacles` durante a troca de sala; `target.attacks` aponta para a lista do catálogo de chefes; `base` é dividido entre o chefe e os clones. Nenhum código altera esses objetos no lugar (só são lidos) e o JSON os transforma em cópias iguais, então a run remontada age igual. O teste (c) remonta de dentro de uma troca de sala e com todos os 8 chefes em campo.
- **Não sobrevive ao JSON:** só `Infinity` (3 campos) e a chave `undefined` de `drop.appearMs`. Ambos tratados pelo codec.
- **Estado global escondido:** só o `mapCache` (`WeakMap` por layout, em `roomLayout.js`), que é memoização sobre dados estáticos e não muda resultado.
- **Tamanho medido nos cenários dos testes:** `state` de 1,3 a 10,8 KB por quadro (média de 4 KB; o maior é a luta com o chefe), `floor` até 5 KB (só quando muda) e `fixed` 6,5 KB (uma vez). A 30 quadros por segundo são ~120 KB/s em média e ~330 KB/s no pior caso, folgado para rede local e Wi-Fi comum; `perMessageDeflate` fica como reserva se a banda apertar.
- **Mutação:** o teste (c) falha se o codec perder `Infinity` (15 testes), se o andar não for reenviado quando muda (1 teste) e o do codec falha se perder `-0`.

## Não faz parte desta entrega

Predição local do movimento do convidado, laço do host com a aba escondida, ranking co-op, 3 e 4 jogadores, hospedagem pública.
