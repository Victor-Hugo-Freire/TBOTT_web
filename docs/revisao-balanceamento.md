# Revisão completa, balanceamento e remoção do F3 (2026-12-01)

Prazo da entrega: 2/12/2026. Esta revisão foi feita no web (`TBOTT_web`, branch `improve/51-revisao-balanceamento`) e na API
(`TBOTT_api`, branch `improve/revisao-balanceamento`). **Nada foi commitado, empurrado nem aberto como PR.** A migração nova da API
**não foi rodada** (comando na seção 5). Nenhum `.env` foi lido e o Supabase não foi chamado.

Resumo em cinco linhas:

1. O modo F3 (tecla, painel, alvo de treino, teclas I/G/L, simulador de rede) saiu inteiro, com o CSS, os testes e os textos.
2. Dois bugs altos corrigidos: o Barril deixava o Tung quase sempre invencível, e o dano acumulado não tinha teto (a build cheia chegava a 19× o dano base).
3. Os 8 chefes e 6 itens foram rebalanceados; os inimigos comuns agora crescem do andar 1 ao 5. **Uma meta ficou de fora:** com a melhor build realista, o chefe dos andares 3 a 5 cai em ~15 s no robô (a meta era ≥ 20 s; seção 4.2). E a Sapatilha de Ponta ainda dá invencibilidade em até ~43% do tempo (seção 3). As duas coisas são decisão sua.
4. Web: 1957 de 1957 testes, lint e build passam. API: 300 de 300 testes passam. O jogo **não foi aberto num navegador**: o roteiro da seção 7 é para isso.
5. Antes de apresentar, apague do ranking real as vitórias de teste (seção 8).

---

## 1. O que foi removido com o F3 e o que ficou

### Removido

| O quê | Onde |
|---|---|
| Tecla F3 (`showDebug`) e o painel de debug, que só existiam com `npm run dev` | `SalaInicial.jsx`, `JogoOnline.jsx`, `drawOnlineFrame.js`, `JogoOnline.css` |
| Alvo de treino (F3 + T) e o respawn dele | `targets.js`, `run.js`, `SalaInicial.jsx` |
| Teclas I (próximo item), L (próximo item das salas especiais) e G (recompensa da sala) do F3, e a função `giveNextItem` | `SalaInicial.jsx`, `JogoOnline.jsx`, `run.js` |
| Simulador de rede do co-op (atraso e perda artificiais) | `src/utils/coopNetSim.js` (arquivo apagado), `coopSession.js`, `coopRun.js`, `coop.js` |
| Desenho do debug da sala | `src/pages/SalaInicial/scene/drawDebug.js` (arquivo apagado), `drawScene.js` |
| Mensagem `debug` do co-op (o servidor só repassava) | API: `src/realtime/coopMessages.js` |
| Testes que só cobriam o F3 | `tests/coopCheats.test.js` (apagado), trechos de `coopNet.test.js` |
| Menções no README e nos `.md` | `README.md`, `docs/coop-online.md`, 15 `efeitos.md` de itens ("Como testar") e README da API |

Conferido no fim: nenhum `F3`, `KeyT`/`KeyI`/`KeyG`/`KeyL`, `treino` nem `drawDebug` no código, nos testes, nos `.md` nem no bundle de produção.

### Ficou, porque o jogo depende (ou porque não é o F3)

| O quê | Por que ficou |
|---|---|
| `giveRoomReward` (`src/utils/run.js:1512`) | É a recompensa da sala: roda quando morre o último inimigo e quando acabam as ondas do Palco. Só o atalho do F3 foi tirado. |
| `giveItem` (`src/utils/run.js:311`), agora `export` | Pedestais, loja e recompensas usam. Só o atalho "I" saiu. |
| `COOP_TEST_TOOLS` (`src/data/coopFlags.js:5`): seed fixa e `window.__TBOTT_COOP__` | Servem aos testes de navegador do co-op. Só existem com `import.meta.env.DEV` ou `VITE_COOP_TEST_HOOKS=1`; não vão no build de produção. Não dão item, recompensa nem alvo. |
| Rota `/__experimentos/zzfx` (só com `import.meta.env.DEV`, `AppRoutes.jsx:17`) | Página de experimento de som, sem relação com o F3. |
| `tests/helpers/dummyTarget.js` (novo) | Os testes usavam o alvo de treino como boneco parado. Agora usam um boneco que só existe nos testes (vida 30, 56×120). |

---

## 2. Bugs corrigidos

| # | Gravidade | Onde | O que era | Teste |
|---|---|---|---|---|
| 1 | **Alta** | `src/utils/itensEspeciais.js:209-230` e `:302`; contador em `src/utils/itemEffects.js:172` | **Barril: invencibilidade quase permanente.** A rolada deixava `max(invincibleMs, 150)` a cada quadro, então a folga de 150 ms emendava uma rolada na outra. Com golpe rápido (Estalinhos, Macarrão...) o Tung quase nunca levava dano. Agora só uma rolada a cada `ROLL_GUARD_MS` (1500 ms) protege, e a invencibilidade acaba com a rolada, sem folga. Pelo código, 300 ms de rolada a cada 1500 ms, ≈20% do tempo (o teste exige no máximo 30%). | `tests/itensAdegaPalco.test.js:203` |
| 2 | **Alta** | `src/utils/stats.js:23` (`DAMAGE_LIMITS`), `:51`, `:55` (`limitDamage`); `src/utils/itemEffects.js:545` (`getSwingDamage`) | **O acúmulo de dano era praticamente sem teto.** `STAT_LIMITS.damage` (máx. 20) está bem acima do que o personagem usa, e o golpe final multiplicava bônus em cima disso. A build com os 14 itens de dano chegava a **18,95×** o DPS base; a melhor build realista, a **8,34×**. Agora o dano dos atributos para em 2× a ficha, dano × velocidade para em 2× a ficha, e o golpe final para em 2,5× o dano dos atributos. | `tests/stats.test.js`, `tests/itensAdegaPalco.test.js` (teto da Guitarra), `tests/balanceamento.test.js` (build realista 2,6 a 3,5×; 14 itens ≤ 5×) |
| 3 | Média | `src/utils/stats.js:10` | O teto de velocidade de ataque era 2 (golpe de ~315 ms), mas o comentário dizia "1,8 = golpe de 350 ms". Código e comentário discordavam, e o teto de 2 deixava o DPS passar do limite do acúmulo. Ajustado para 1,8. | `tests/stats.test.js`, `tests/itemEffects.test.js` |
| 4 | Média | API `src/realtime/coopMessages.js` | O servidor repassava o campo `debug` do F3 de um jogador para o outro. O zod agora descarta o campo. | `tests/coop-socket.test.js` (campo extra é descartado) |
| 5 | Baixa | `src/utils/run.js` (comentário de `giveRoomReward`), `player.js`, `enemies.js`, `drawScene.js`, `itemEffects.js`, API `coopMessages.js` (`ack`) | Comentários que mandavam usar o F3 ou descreviam o treino. Corrigidos. | — |

Nenhum bug crítico encontrado.

---

## 3. Bugs não corrigidos

| Gravidade | Onde | O que é | Por que não mexi |
|---|---|---|---|
| **Média** | API `src/service/runService.js` | O ranking aceita qualquer `durationMs` e `status` que o cliente mandar: dá para forjar uma vitória. | Corrigir exige validar a partida no servidor. É mudança grande, fora do escopo ("sem refatoração grande"). |
| **Média** | API `POST /api/unlocks` | O cliente decide o que desbloqueia. | Mesmo motivo. |
| **Média** | API `src/controller/rankingController.js:7`, `:24` e `src/controller/characterController.js:9` | Erros sem o campo `code` na resposta (o resto da API tem). | Não quebra o jogo. O front só lê a mensagem. |
| **Média** | `src/utils/itemEffects.js:350-353` e seed `sapatilha-de-ponta` (`spinInvincibleMs: 150`) | A Sapatilha dá 150 ms de invencibilidade por golpe: ≈24% do tempo no golpe base e **até ≈43%** com velocidade 1,8. É o único item que ainda deixa invencível por tempo relevante, e o pedido diz "sem invencibilidade". Não é permanente nem emenda como o Barril (era o #1). | Mexer agora é decisão de design (reduzir para ~80 ms, ou 1 a cada 2 golpes). Recomendo decidir antes de apresentar; é um número só no seed + migração. |
| Baixa | API `package.json:24` | Dependência `helmet` instalada e não usada. | Não coloquei nem tirei dependência. |
| Baixa | `src/utils/itemEffects.js` | Efeitos soltos (lascas, estrela, pomba, auréola, eco) ficam fora do teto do golpe (`getSwingDamage`). O teto geral é o que mediu 4,66× com os 14 itens. | Cada um é pequeno e foi medido por inteiro (seção 4.3). |
| Baixa | `src/utils/enemies.js` | As almôndegas da Nonna e os clones do Cappuccino não crescem por andar (só a vida do chefe cresce). | Seguem esquivando como antes; mexer muda o padrão do chefe. |
| Baixa | build | O chunk principal passa de 500 kB (aviso do Vite, já existia). | Dividir o bundle é refatoração. |
| Baixa | `ballerina-cappuccina` | A luta dela varia muito no robô (31 a 100 s) porque ela foge girando. | Está em 120 de vida para compensar; a média mede bem. Vale sentir na mão. |
| — | Verificação | Os tempos de luta contra chefe vêm de um robô que **não desvia**. Para o humano, são estimativas. | Só o teste manual resolve (seção 7). |
| — | Verificação | O fluxo completo não foi aberto num navegador. | Seção 6. |

Sobre travar inimigo: a Muçarela prende 800 ms e só prende de novo depois de 2000 ms; o chefe fica preso no máximo 300 ms (`BOSS_STUN_MS`); o Megafone e o cetro do God também têm `restunDelayMs`. Nenhum trava para sempre.

---

## 4. Balanceamento: antes → depois

Todos os números do web ficam nos arquivos de dados que já existiam: `src/data/enemyBehavior.js` (andares, dano máximo, vida do chefe por andar), `src/utils/stats.js` (tetos) e o catálogo da API (itens e vida dos chefes; o web lê o mesmo seed nos testes via `tests/helpers/testCatalog.js`).

Base: o Tung dá 3 de dano a cada 630 ms ≈ **4,76 de dano por segundo**.

### 4.1 Inimigos comuns por andar

Antes: todo andar igual (um Formaggino tinha 6 de vida e dano 1 do andar 1 ao 5).
Depois: `ENEMY_FLOOR_SCALING` em `src/data/enemyBehavior.js`.

| Andar | Vida a mais | Dano a mais | Aviso de ataque (velocidade) |
|---|---|---|---|
| 1 | +0 | +0 | ×1 |
| 2 | +2 | +0 | ×1 |
| 3 | +4 | +0 | ×1,05 |
| 4 | +6 | +1 (até 2) | ×1,10 |
| 5 | +9 | +1 (até 2) | ×1,20 |

Motivos:

- Vida: a meta era 2 a 3 golpes no andar 1 e 5 a 7 no andar 5. O catálogo no andar 1 já cumpria, então ele não mudou.
- Dano: sobe só nos andares 4 e 5 e nunca passa de 2 (`MAX_ENEMY_DAMAGE`; 2 de vida = um coração, 1 = meio coração). Quem não machuca (dano 0) continua sem machucar.
- Aviso: só as animações de aviso aceleram (`preparando`, `acelerando`, `emergindo`, `aceso`, e as versões `-lado`). Andar e atacar seguem normais. O aviso mais curto, no andar 5, fica em pelo menos 350 ms (teste).

Golpes base (3 de dano) para matar, por inimigo:

| Inimigo (catálogo: vida / dano) | Andar 1 | Andar 2 | Andar 3 | Andar 4 | Andar 5 |
|---|---|---|---|---|---|
| Formaggino Saltellino (6 / 1) | 2 golpes | 3 | 4 | 4 (dano 2) | 5 (dano 2) |
| Pistacchio Sputacchio (6 / 1) | 2 | 3 | 4 | 4 (dano 2) | 5 (dano 2) |
| Zanzarina Tarantella (5 / 1) | 2 | 3 | 3 | 4 (dano 2) | 5 (dano 2) |
| Cannolo Carica (9 / 1) | — | 4 | 5 | 5 (dano 2) | 6 (dano 2) |
| Pinguino Sorbettino (9 / 1) | — | 4 | 5 | 5 (dano 2) | 6 (dano 2) |
| Polpetta Sotterranea (9 / 1) | — | 4 | 5 | 5 (dano 2) | 6 (dano 2) |
| Fenicottero Fornarino (9 / 2) | — | — | 5 | 5 | 6 |
| Moka Scudiera (12 / 1) | — | — | 6 | 6 (dano 2) | 7 (dano 2) |
| Vespina Lambrettina (6 / 1) | — | — | 4 | 4 (dano 2) | 5 (dano 2) |
| Peperoncino Kamikaze (5 / 2) | — | — | — | 4 | 5 |

Antes, a mesma linha de golpes valia para todos os andares (2 a 4 golpes em qualquer andar).

Quantos golpes o jogador aguenta (vida inicial ÷ dano do inimigo):

| Personagem (vida) | Andares 1 a 3 | Andares 4 e 5 |
|---|---|---|
| Sahur (6) | 6 golpes de dano 1 (3 de dano 2) | 3 golpes |
| Sabor (8) | 8 (4 de dano 2) | 4 |
| God (4) | 4 (2 de dano 2) | 2 |

### 4.2 Chefes

Vida no catálogo (seed `0004_bosses.sql` e migração `0008`) e luta medida com o robô, **sem itens**, que apanha e não desvia. O pedido: 45 a 90 s sem itens.

| Chefe | Vida antes → depois | Luta antes (robô) | Luta depois (robô) |
|---|---|---|---|
| Cinquecento Turbo | 60 → **150** | 15 a 21 s | 38 s (andar 1), 76 s (andar 2) |
| Chimpanzini Bananini | 60 → **150** | 15 a 21 s | 50 s (andar 1), 60 s (andar 2) |
| Brr Brr Patapim | 66 → **160** | 15 a 21 s | 39 s (andar 1), 46 s (andar 2) |
| Nonna Lasagnona | 72 → **160** | 15 a 21 s | 40 s (andar 2), 70 s (andar 4) |
| Ballerina Cappuccina | 84 → **120** | 15 a 21 s | 63 s (andar 3), 79 s (andar 4) |
| Cappuccino Assassino | 84 → **190** | 15 a 21 s | 47 s (andar 3), 57 s (andar 4) |
| Bombardiro Crocodilo | 90 → **200** | 15 a 21 s | 48 s (andar 3), 76 s (andar 4) |
| Tralalero Tralala | 135 → **230** | 41 s | 71 s (andar 5) |

Motivos:

- Antes os chefes morriam em 15 a 21 s sem itens, menos que uma sala comum difícil.
- A Ballerina fica em 120 porque foge girando: o robô só a acerta em ~40% do tempo, então 120 já rende 63 a 79 s.
- **Vida por andar**: o chefe ganha 20% da vida base a cada andar depois do primeiro dele (`BOSS_HEALTH_PER_FLOOR = 0.2`, `getBossFloorHealth` em `enemies.js:130`). A Nonna no andar 4 tem `ceil(160 × 1,6) = 256`.
- Co-op: o chefe continua ×1,6 com 2 jogadores (aplicado depois da vida do andar); a tabela de `docs/coop-online.md` foi atualizada (240 para os de 150).
- **Meta não atingida por inteiro: a luta com a melhor build realista.** O pedido era nunca ficar abaixo de ~20 s. Medido com o robô (que bate sem parar, sem desviar, com o escudo ligado para não morrer): andar 1 ≈ 27 s e andar 2 ≈ 29 s (ok); andares 3, 4 e 5 ≈ 15 a 16 s (mínimo 10 a 12 s). Com os 6 itens de dano mais fortes, 10 a 15 s. O robô nunca para de bater; um humano que desvia leva mais tempo, mas não medi quanto.
- O acúmulo de dano da build está dentro do teto pedido (3,22× o DPS base, a meta era ~3×). O que fica curto é a **vida dos chefes dos andares 3 a 5** para quem chega lá com 4 a 6 itens de dano. Duas saídas, nenhuma aplicada nem medida: subir a vida desses chefes (~+30%, mas a luta sem itens passaria dos 90 s no andar 4) ou baixar `DAMAGE_LIMITS.maxSwingPower` (`stats.js:23`) de 2 para algo perto de 1,8. Decida depois do teste manual do passo 11 da seção 7.

### 4.3 Itens

DPS medido na simulação real (`tests/helpers/dpsBench.js`), sempre contra o mesmo boneco parado. Só mudaram os 6 itens abaixo; os outros já estavam dentro das metas.

| Item (raridade, sala) | O que mudou | DPS antes | DPS depois | Motivo |
|---|---|---|---|---|
| Parmesão Curado (comum, Tesouro) | `shardDamage` 1 → **0,35** | 2,01× | **1,35×** | Sozinho passava de +100% e era o item de dano mais forte do jogo. Agora fica no limite de +35% dos comuns. |
| Guitarra (incomum, Palco) | `chordDamageMultiplier` 3 → **2** | 1,85× | **1,24×** (1,30× contra o Tralalero) | A nota carregada dava 3× o dano (9 com o Tung). Com 2× dá 6. |
| Saca-Rolhas (incomum, Adega) | `corkBonusPerHit` 0,5 → **0,35** e `corkMaxBonus` 1,5 → **1,05** | 1,50× | **1,34×** | O bônus subia rápido demais. Agora o dano vai de 3 a 4,05 (3; 3,35; 3,7; 4,05) e para. |
| Estrela-Guia (incomum, Sala do God) | `starDamage` 2,5 → **4** | 1,28× | **1,44×** | O melhor item de dano da Sala do God estava abaixo do melhor comum; agora passa. |
| Pomba da Paz (incomum, Sala do God) | `doveDamage` 2 → **3** | 1,26× | **1,39×** | Mesmo motivo. |
| Auréola (incomum, Sala do God) | `haloDamage` 1 → **1,5** | 1,14× | **1,22×** | Sobe um pouco, mas continua abaixo dos melhores comuns: a meta vale para o melhor de cada grupo, e o grupo da Sala do God tem a Estrela e a Pomba na frente. |

Resultado nas metas do pedido:

| Meta | Antes | Depois |
|---|---|---|
| Nenhum item comum acima de +35% de DPS | Parmesão (comum) 2,01×; também passavam Guitarra 1,85× e Saca-Rolhas 1,50× (incomuns) | todos os comuns ≤ 1,355× (Pandeiro e Parmesão, 1,35×, são os mais altos; o Cofrinho foi medido com 99 grãos) |
| Itens de Pacto e God mais fortes que os comuns | o melhor comum (2,01×) passava o melhor Pacto (Taco de Vidro, 2,00×) e o melhor da Sala do God (Estrela, 1,28×) | melhor comum 1,35×; melhor Pacto 2,00× (Taco de Vidro; o Bastão Cravado tem 1,67×); melhor da Sala do God 1,44× |
| DPS acumulado perto de 3× a base | melhor build realista **8,34×**, todos os 14 itens **18,95×** | melhor build realista (6 itens de dano) **3,22×**, só comuns 2,39×, todos os 14 itens **4,66×** |
| Identidade de cada item | — | mantida: só os números mudaram, nenhum item ganhou ou perdeu comportamento |

Itens de dano acima de +35% que não são comuns e **não** mudaram: Taco de Vidro 2,00× e Bastão Cravado 1,67× (Pacto: custam vida máxima), Bumerangue de Banana 1,38× (incomum, sala do chefe), Elixir Elétrico 1,32× (raro, também dá velocidade). Estão fora da regra dos comuns.

Os 7 `efeitos.md` correspondentes foram atualizados com os números e o motivo: `parmesao-curado`, `guitarra`, `saca-rolhas`, `estrela-guia`, `pomba-da-paz`, `aureola` e `barril`.

---

## 5. Arquivos alterados

### TBOTT_web (branch `improve/51-revisao-balanceamento`)

Código:

- `src/data/coop.js`, `src/data/coopFlags.js`, `src/data/enemyBehavior.js`
- `src/pages/JogoOnline/JogoOnline.jsx`, `JogoOnline.css`, `drawOnlineFrame.js`
- `src/pages/SalaInicial/SalaInicial.jsx`, `src/pages/SalaInicial/scene/drawScene.js`
- `src/utils/coopRun.js`, `coopSession.js`, `enemies.js`, `itemEffects.js`, `itensEspeciais.js`, `player.js`, `run.js`, `stats.js`, `targets.js`
- Apagados: `src/utils/coopNetSim.js`, `src/pages/SalaInicial/scene/drawDebug.js`

Testes:

- Novos: `tests/balanceamento.test.js` (12 testes), `tests/helpers/dummyTarget.js`, `tests/helpers/dpsBench.js`
- Apagado: `tests/coopCheats.test.js`
- Alterados: `bossBehaviors`, `bosses`, `coopNet`, `coopTakeover`, `enemyItems`, `itemEffects`, `itensAdegaPalco`, `itensChefe`, `itensFliperama`, `itensGod`, `itensLoja`, `itensPacto`, `itensTesouro`, `obstacleHits`, `personagensNovos`, `run`, `salasDoChefeEPalco`, `soloRegression`, `stats`, `targets` (todos em `tests/*.test.js`) e `tests/helpers/testCatalog.js`

Documentação:

- `README.md`, `docs/coop-online.md`, este relatório
- 19 `docs/sprites/items/*/efeitos.md`: a linha "Como testar" (que mandava usar o F3) foi corrigida em 15 deles, e 7 ganharam números novos e o motivo (os da seção 4.3 e o Barril); alguns entram nos dois grupos. Pastas: achocolatado, ampulheta, aureola, barril, concha-longa, espumante, estrela-guia, globo-de-espelho, gorgonzola, guitarra, ima-de-geladeira, lanterna, megafone, pandeiro, parmesao-curado, pomba-da-paz, saca-rolhas, sapato-de-sapateado, seringa-de-trembolona

### TBOTT_api (branch `improve/revisao-balanceamento`)

- Novo: `db/migrations/0008_rebalance_catalog.sql`
- Novo: `tests/rebalance-migration.test.js`
- Alterados: `db/seeds/0002_items.sql` (6 efeitos), `db/seeds/0004_bosses.sql` (8 vidas e comentários), `src/realtime/coopMessages.js`, `README.md`, `tests/coop-socket.test.js`, `tests/database.test.js`, `tests/game-catalog.http.test.js`
- A mudança local no `.gitignore` (linha `.omc`) não é minha: não toquei nela. No `git status` de agora ela nem aparece como modificada.

### Comando da migração

A `0008` é nova: nenhuma migração já aplicada foi editada. **Não rodei.** Para aplicar no banco real, em `TBOTT_api`:

```bash
npm run db:migrate
```

Ela só troca as chaves listadas do `effect` de 6 itens e a `health` dos 8 chefes (reaplicar não muda nada). Os seeds têm os mesmos números, então `npm run db:seed` depois da migração não desfaz nada. **Importante:** o web em produção lê o catálogo do banco; sem a migração, o jogo roda com os números antigos de itens e chefes, mas com a escala nova dos inimigos comuns (que está no código do web).

---

## 6. O que foi testado e o que não foi

### Testado (automático)

| Comando | Resultado |
|---|---|
| API: `npm test` | 300 de 300 passam |
| Web: `npm test` | 1957 de 1957 passam (408 suítes, 0 falhas, 0 ignorados) |
| Web: `npm run lint` | sem erros |
| Web: `npm run build` | passa (só o aviso de chunk acima de 500 kB, que já existia) |

Cobertura nova ou ajustada:

- Escala por andar (tabela, golpes por andar, dano com teto, inimigos da sala, aviso mais rápido só no aviso, aviso mínimo de 350 ms)
- Vida do chefe por andar e duração da luta sem itens
- Fórmulas de dano (`DAMAGE_LIMITS`, `getSwingDamage`), teto de velocidade e teto do acúmulo (DPS medido num boneco, simulação real)
- Barril (o bug) e a migração `0008` (os números novos batem com os seeds, aplicar de novo não muda nada)
- `soloRegression`: 14 hashes novos, regravados **depois** de provar que, com os números antigos nas funções novas, os hashes antigos saem idênticos. Ou seja, só as regras intencionais mudaram o jogo solo.

### Medido por simulação (não é teste automático)

Tempos de luta de chefe e DPS das builds (seção 4), com o robô de `tests/helpers/runDriver.js`. O robô apanha, mas não desvia.

### Não testado

- **Nenhuma partida num navegador.** Nem solo, nem co-op online. O co-op (dois jogadores, rede real, `JogoOnline.jsx` sem o painel F3) só tem os testes de unidade e de simulação.
- Sensação de dificuldade para um humano: tempos de luta de chefe com desvio, esquiva do aviso mais curto, andar 4 e 5 com dano 2.
- Migração `0008` num Supabase real (rodou só em PGlite, nos testes).
- Alterações de áudio, sprites e telas: não mexi.

---

## 7. Roteiro de teste manual (jogando normalmente)

Peça um banco de testes ou use uma conta sua. Para cada passo, "ok" é o que está entre parênteses.

**Antes de começar**: rode `npm run db:migrate` na API local (ou aponte para o banco onde ela já foi aplicada). Depois `npm run dev` no web.

1. **F3 sumiu.** Na sala inicial e em uma partida, aperte F3, T, I, G e L. (Nada acontece, nenhum painel, nenhum item, nenhum alvo de treino. F3 abre o que o navegador abre para ele, se abrir algo.)
2. **Andar 1, inimigo comum.** Mate um Formaggino ou Pistacchio. (2 golpes; ele tira meio coração.)
3. **Andar 2.** Mate um Cannolo. (4 golpes.)
4. **Andares 4 e 5.** Leve um golpe de qualquer inimigo comum. (Tira um coração inteiro, não meio. O aviso do ataque parece um pouco mais curto, mas ainda dá para desviar. No andar 5 um comum leva 5 a 7 golpes.)
5. **Chefe do andar 1, sem itens.** Lute sem pegar item. (45 a 90 s, não 15 s. Ele continua dando para desviar.)
6. **Chefe do andar 3 e do 5 (Tralalero).** (Parecem mais longos que antes; a Ballerina é a que mais varia, de 60 a 100 s.)
7. **Itens trocados.** Pegue, um por vez, Parmesão, Guitarra e Saca-Rolhas. (Cada um ajuda uns 25 a 35%, nenhum "quebra" o jogo. A Guitarra carregada dá 6 de dano, não 9.)
8. **Estrela-Guia (Pacto), Pomba da Paz e Auréola (God).** (Sentem-se mais fortes que os comuns.)
9. **Barril.** Pegue o Barril e segure uma seta enquanto fica no meio de inimigos. (A rolada protege, mas você leva dano entre uma rolada e outra: invencível por uns 300 ms a cada 1,5 s.)
10. **Sapatilha de Ponta.** Segure o golpe no meio de inimigos. (Você leva dano com frequência; se parecer "invencível demais", é o item da seção 3: me avise e baixo o número.)
11. **Build cheia.** Se conseguir acumular 5 ou 6 itens de dano, lute com um chefe. (Cai em ~15 s; ainda precisa dar para sentir o golpe, e a luta não termina num golpe só.)
12. **Co-op, 2 jogadores.** Crie sala, entre com outra conta, jogue até o chefe do andar 1. (Os dois se veem se mexendo; o chefe de 150 de vida tem 240 (150 × 1,6) e os de 160 têm 256; nada de painel de debug; fechar a sala não deixa erro no console.)
13. **Ranking.** Termine uma partida e veja o ranking. (A partida aparece uma vez.)

---

## 8. Lembrete: limpar o ranking antes de apresentar

Todo teste manual que **vence** uma partida grava uma linha no ranking do Supabase **real** (a API aceita qualquer duração e status, ver a seção 3). Antes de apresentar:

1. Abra a tabela do ranking no Supabase e apague as linhas das suas contas de teste (e da segunda conta do co-op).
2. Confira se os desbloqueios das contas de teste não deixaram personagens liberados que você não queria mostrar.

Eu não apaguei nada no banco real.
