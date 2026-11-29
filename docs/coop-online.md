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
| 5 | Saída e troca de host, aba escondida, contexto seguro, música | feita (este commit). **PARADA: teste manual das etapas 4 e 5 juntas (roteiro abaixo)** |
| 6 e 7 | Escala do chefe, morte e revive, HUD do outro; modo apresentação | a fazer |

Como testar: `npm run dev` nos dois repositórios, entrar com uma conta e abrir `Online` no menu. O item **Online continua só em desenvolvimento** até o Victor confirmar o teste manual das etapas 4 e 5 (liberar no build é uma linha em `MenuPrincipal.jsx` e outra em `AppRoutes.jsx`).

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

**Corte:** o item Online só aparece no modo de desenvolvimento até a Etapa 5 passar. Se na segunda (30/11) às 22h as etapas 1 a 4 não estiverem funcionando, parar e avisar o Victor.

### Etapa 7: modo apresentação em rede local

Sem deploy e sem conta nova. A API ouve em `0.0.0.0`, o Vite roda com `--host`, `VITE_API_URL` e `FRONTEND_ORIGINS` levam o IP da máquina e **não** se usa `NODE_ENV=production` (o cookie `Secure` não funciona em `http`). O passo a passo para dois notebooks será escrito aqui ao fim da Etapa 7.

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

## Roteiro de teste manual (etapas 4 e 5)

Preparação:
1. TBOTT_api (`feat/salas-coop-online`): `npm run dev`. TBOTT_web (`feat/coop-online`): `npm run dev`. Abra **`http://localhost:5173`** (não `127.0.0.1`).
2. Janela normal = conta A (host). Janela anônima = conta B. Entre em `/entrar` com e-mails válidos.
3. Opcional, para achar o tesouro e o Elixir sem procurar: na janela A, antes de criar a sala, abra o console (F12) e rode `sessionStorage.setItem('tbott.dev.coopSeed', '19041')`. Com o catálogo do seed do banco, o tesouro fica **acima** da sala inicial e a parede secreta da Adega (com o Elixir) fica na parede da **direita** da sala à **direita** da inicial (3 golpes nela, com a sala limpa). Atenção: o Elixir libera o Tung Tung Sabor de verdade para a conta que pegar.

| # | Faça | Esperado |
|---|---|---|
| 1 | A: Menu → **Online** → **Criar sala** → **Copiar chave** | sala de espera com a chave grande; "Chave copiada." |
| 2 | B: Menu → **Online** → **Entrar com chave**, cole (Ctrl+V), **Entrar** | B entra; A vê o nome de B |
| 3 | Os dois escolhem; A: **Começar**; **F3** nas duas | **Começar** só liga com os dois escolhidos; a partida abre nas duas janelas |
| 4 | B anda (WASD) e ataca (setas); A também | cada um vê o outro; a seta branca fica sobre o *outro* jogador |
| 5 | Empurre uma porta aberta | a sala troca para os **dois** |
| 6 | Numa sala com inimigos, lutem | cada inimigo vai atrás de quem está mais perto; limpar a sala abre as portas |
| 7 | No tesouro, um pega um item; recolham grãos/garfo | o item só fica com quem pegou; grãos e garfos com o mesmo número nas duas telas |
| 8 | **ESC** | o menu abre e o jogo **continua**; ESC fecha |
| 9 | Com o F3 aberto, **L** num dos lados | ping +150 ms e ~5% de perda; o outro atrasa um pouco, sem tremer. **L** desliga |
| 10 | A: abra **outra aba** e fique nela 30 s; depois **minimize** a janela A por 30 s | no F3 de B, **QUADROS** segue ~30/s e B continua andando; de volta em A, no F3, "passos relógio" cresceu |
| 11 | (seed opcional) bater 3 vezes na parede secreta, entrar na Adega, pegar o Elixir | aviso "NOVO PERSONAGEM / Tung Tung Sabor" em quem pegou |
| 12 | Deixe B morrer com A vivo (B no meio dos inimigos, A longe) | B: "Você morreu. O outro jogador continua."; A segue jogando |
| 13 | Nova partida, numa sala com inimigos, com **L** ligado em B: **feche a aba de A** (Ctrl+W) | B: "O host saiu. Você continua sozinho."; mesma sala, vida, itens, grãos; o tempo continua; F3 de B: "sozinho"; B consegue lutar |
| 14 | Nova partida: B: ESC → **Sair da partida** → **Sair** | B vai para o menu; A: "O outro jogador saiu. Você continua sozinho." |
| 15 | B tenta voltar com a mesma chave | "Essa partida já começou." |
| 16 | Nova partida: um dos dois **digita outro endereço** na barra (ex.: `localhost:5173/menu`) | o outro é avisado em ~1 s e segue; quem saiu, ao apertar **Voltar**, cai em `/online` com "Você saiu da partida." |
| 17 | Os dois morrem (ou o host sai com o convidado morto) | "Derrota" e o tempo nas duas telas; nada vai para o ranking |
| 18 | Ouça a música em `/online/jogo` | a música do jogo (a do andar), não "A Vila Espera" |
| 19 | Menu → **New game** / **Continue** | o solo funciona igual; a partida online não cria "Continue" |

Opcional (prévia da etapa 7, copiar a chave em `http://<IP>`): API com `FRONTEND_ORIGINS=http://localhost:5173,http://<IP>:5173` no ambiente; web com `VITE_API_URL=http://<IP>:8000 npx vite --host`; abra `http://<IP>:5173` e use **Copiar chave**.

**Não teste ainda** (etapa 6): vida do chefe × 1,6, reviver no andar seguinte, corações do outro jogador no HUD.

### Limitações conhecidas
- Sons do **parceiro** (passos, golpe) não tocam na tela do host; cada tela toca os sons do próprio personagem e do mundo.
- A rede de descanso (sono) fica desligada no co-op.
- O tambor que cai do céu depois do chefe só reposiciona o jogador principal; um parceiro parado onde ele cai pode ficar sobreposto a ele (não testado).
- Se o navegador congelar ou descartar a aba (economia de memória), ela recarrega ao voltar: o jogador sai da partida (o outro já seguiu sozinho).
- Se a conexão de um jogador morrer sem fechar (Wi-Fi caiu), por até 10 s o servidor ainda o considera na partida: criar ou entrar em outra sala nesse tempo responde "Você já está numa partida online.".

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
