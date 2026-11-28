// Sons dos 8 chefes: aviso de ataque, dano, morte, contato (quando ele acerta o Tung), troca de fase, janela de
// bater e cada passo dos ataques.
// Hoje são os sons antigos (campo legado). O aviso ainda é um só por chefe; a etapa 10 dá um aviso a cada ataque
// (andares 1 e 2) e a 11 refaz o Tralalero. Os eventos chegam pela comparação de estado do jogo
// (AudioEffects/Boses/bossInteractionEffects.js) até depois de 2/12.
// A morte de chefe é um "momento" (0 dB): só vale com duck na música (regra do Victor).
// volumeDb calibrado com npm run efeitos:medir.

const BOSS_WARNING_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'sobrevivencia', prioridade: 95,
  variacao: Object.freeze({ pitch: 0.01, volume: 0.03 }), intervaloMs: 100, vozes: 3, pan: 0.4,
})
const BOSS_HURT_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'inimigosEChefes', prioridade: 60,
  variacao: Object.freeze({ pitch: 0.02, volume: 0.05 }), intervaloMs: 55, vozes: 3, pan: 0.4,
})
const BOSS_DEATH_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'momento', prioridade: 92, duck: 'strong',
  variacao: Object.freeze({ pitch: 0, volume: 0 }), intervaloMs: 55, vozes: 3, pan: 0.4,
})
const BOSS_CONTACT_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'inimigosEChefes', prioridade: 60,
  variacao: Object.freeze({ pitch: 0.02, volume: 0.05 }), intervaloMs: 55, vozes: 3, pan: 0.4,
})
const BOSS_ATTACK_STEP_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'inimigosEChefes', prioridade: 70,
  variacao: Object.freeze({ pitch: 0.02, volume: 0.05 }), intervaloMs: 55, vozes: 3, pan: 0.4,
})
const BOSS_PHASE_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'inimigosEChefes', prioridade: 85,
  variacao: Object.freeze({ pitch: 0.01, volume: 0.03 }), intervaloMs: 55, vozes: 3, pan: 0.4,
})
const BOSS_VULNERABLE_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'inimigosEChefes', prioridade: 75,
  variacao: Object.freeze({ pitch: 0.01, volume: 0.03 }), intervaloMs: 55, vozes: 3, pan: 0.4,
})

export const BOSS_SOUNDS = Object.freeze({
  // ---------- Cinquecento Turbo (andares 1 e 2): investe e ricocheteia, buzina e abre o capô para esfriar ----------
  'boss.cinquecento-turbo.warn': {
    volumeDb: -17.1,
    ...BOSS_WARNING_MIX, legado: 'boss-cinquecento-turbo-aviso',
    intencao: 'O Cinquecento vai atacar: investida ou buzina (um aviso para cada a partir da etapa 10).',
  },
  'boss.cinquecento-turbo.hurt': {
    volumeDb: -23.7,
    ...BOSS_HURT_MIX, legado: 'boss-cinquecento-turbo-dano',
    intencao: 'O Cinquecento levou o golpe.',
  },
  'boss.cinquecento-turbo.death': {
    volumeDb: -16.2,
    ...BOSS_DEATH_MIX, legado: 'boss-cinquecento-turbo-morte',
    intencao: 'O Cinquecento foi vencido.',
  },
  'boss.cinquecento-turbo.contact': {
    volumeDb: -24,
    ...BOSS_CONTACT_MIX, legado: 'boss-cinquecento-turbo-ataque',
    intencao: 'O Cinquecento acertou o Tung.',
  },
  'boss.cinquecento-turbo.attack.honk': {
    volumeDb: -22.1,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-cinquecento-turbo-buzina',
    intencao: 'A buzina do Cinquecento: a onda de som é o ataque.',
  },
  'boss.cinquecento-turbo.attack.charge': {
    volumeDb: -21.9,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-cinquecento-turbo-investida',
    intencao: 'O Cinquecento disparou na investida.',
  },
  'boss.cinquecento-turbo.attack.impact': {
    volumeDb: -23.6,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-cinquecento-turbo-impacto',
    intencao: 'O Cinquecento bateu na parede e ricocheteou.',
  },
  'boss.cinquecento-turbo.vulnerable': {
    volumeDb: -20.7,
    ...BOSS_VULNERABLE_MIX, legado: 'boss-cinquecento-turbo-vulneravel',
    intencao: 'O Cinquecento abriu o capô para esfriar: hora de bater.',
  },

  // ---------- Tralalero Tralala (andar 5, chefe final): investidas, mordida, canto, pauta e mergulho ----------
  'boss.tralalero-tralala.warn': {
    volumeDb: -17.3,
    ...BOSS_WARNING_MIX, legado: 'boss-tralalero-tralala-aviso',
    intencao: 'O Tralalero vai atacar (um aviso para cada ataque a partir da etapa 11).',
  },
  'boss.tralalero-tralala.hurt': {
    volumeDb: -23,
    ...BOSS_HURT_MIX, legado: 'boss-tralalero-tralala-dano',
    intencao: 'O Tralalero levou o golpe.',
  },
  'boss.tralalero-tralala.death': {
    volumeDb: -14.5,
    ...BOSS_DEATH_MIX, legado: 'boss-tralalero-tralala-morte',
    intencao: 'O Tralalero foi vencido: só falta o tambor para acabar a run.',
  },
  'boss.tralalero-tralala.contact': {
    volumeDb: -23.2,
    ...BOSS_CONTACT_MIX, legado: 'boss-tralalero-tralala-ataque',
    intencao: 'O Tralalero acertou o Tung.',
  },
  'boss.tralalero-tralala.attack.song': {
    volumeDb: -20.5,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-tralalero-tralala-canto',
    intencao: 'O Tralalero cantou: vêm notas musicais voando.',
  },
  'boss.tralalero-tralala.attack.staff': {
    volumeDb: -21.2,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-tralalero-tralala-pauta',
    intencao: 'O Tralalero lançou a pauta musical.',
  },
  'boss.tralalero-tralala.attack.dive': {
    volumeDb: -20.6,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-tralalero-tralala-mergulho',
    intencao: 'O Tralalero mergulhou: a barbatana vem por baixo.',
  },
  'boss.tralalero-tralala.attack.splash': {
    volumeDb: -21.8,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-tralalero-tralala-respingo',
    intencao: 'O Tralalero espirrou água.',
  },
  'boss.tralalero-tralala.attack.bite': {
    volumeDb: -23,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-tralalero-tralala-mordida',
    intencao: 'A mordida do Tralalero.',
  },
  'boss.tralalero-tralala.attack.charge': {
    volumeDb: -22.1,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-tralalero-tralala-investida',
    intencao: 'O Tralalero disparou na investida.',
  },
  'boss.tralalero-tralala.attack.impact': {
    volumeDb: -22.9,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-tralalero-tralala-impacto',
    intencao: 'O Tralalero bateu em algo.',
  },
  'boss.tralalero-tralala.vulnerable': {
    volumeDb: -20.2,
    ...BOSS_VULNERABLE_MIX, legado: 'boss-tralalero-tralala-vulneravel',
    intencao: 'O Tralalero tropeçou: hora de bater.',
  },
  'boss.tralalero-tralala.phase.2': {
    volumeDb: -18.7,
    ...BOSS_PHASE_MIX, legado: 'boss-tralalero-tralala-fase2',
    intencao: 'O Tralalero passou para a fase 2.',
  },
  'boss.tralalero-tralala.phase.3': {
    volumeDb: -18.9,
    ...BOSS_PHASE_MIX, legado: 'boss-tralalero-tralala-fase3',
    intencao: 'O Tralalero passou para a fase 3, a última.',
  },

  // ---------- Chimpanzini Bananini (andares 1 e 2): banana-bumerangue e casca; na fase 2 perde a casca ----------
  'boss.chimpanzini-bananini.warn': {
    volumeDb: -16.9,
    ...BOSS_WARNING_MIX, legado: 'boss-chimpanzini-bananini-aviso',
    intencao: 'O Chimpanzini vai atacar (um aviso para cada ataque a partir da etapa 10).',
  },
  'boss.chimpanzini-bananini.hurt': {
    volumeDb: -23.3,
    ...BOSS_HURT_MIX, legado: 'boss-chimpanzini-bananini-dano',
    intencao: 'O Chimpanzini levou o golpe.',
  },
  'boss.chimpanzini-bananini.death': {
    volumeDb: -15.7,
    ...BOSS_DEATH_MIX, legado: 'boss-chimpanzini-bananini-morte',
    intencao: 'O Chimpanzini foi vencido.',
  },
  'boss.chimpanzini-bananini.contact': {
    volumeDb: -24.7,
    ...BOSS_CONTACT_MIX, legado: 'boss-chimpanzini-bananini-ataque',
    intencao: 'O Chimpanzini ou a banana dele acertou o Tung.',
  },
  'boss.chimpanzini-bananini.attack.banana-throw': {
    volumeDb: -23,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-chimpanzini-bananini-banana',
    intencao: 'O Chimpanzini jogou a banana-bumerangue: ela vai e volta.',
  },
  'boss.chimpanzini-bananini.attack.peel': {
    volumeDb: -21.6,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-chimpanzini-bananini-casca',
    intencao: 'O Chimpanzini deixou a casca escorregadia no chão.',
  },
  'boss.chimpanzini-bananini.phase.2': {
    volumeDb: -19.8,
    ...BOSS_PHASE_MIX, legado: 'boss-chimpanzini-bananini-fase2',
    intencao: 'O Chimpanzini descascou: fase 2, mais rápido.',
  },

  // ---------- Nonna Lasagnona (andares 1 a 4): colherada com onda, almôndegas e 4 camadas de lasanha ----------
  'boss.nonna-lasagnona.warn': {
    volumeDb: -17.8,
    ...BOSS_WARNING_MIX, legado: 'boss-nonna-lasagnona-aviso',
    intencao: 'A Nonna vai atacar (um aviso para cada ataque a partir da etapa 10).',
  },
  'boss.nonna-lasagnona.hurt': {
    volumeDb: -23.8,
    ...BOSS_HURT_MIX, legado: 'boss-nonna-lasagnona-dano',
    intencao: 'A Nonna levou o golpe.',
  },
  'boss.nonna-lasagnona.death': {
    volumeDb: -16.1,
    ...BOSS_DEATH_MIX, legado: 'boss-nonna-lasagnona-morte',
    intencao: 'A Nonna foi vencida.',
  },
  'boss.nonna-lasagnona.contact': {
    volumeDb: -25.3,
    ...BOSS_CONTACT_MIX, legado: 'boss-nonna-lasagnona-ataque',
    intencao: 'A Nonna acertou o Tung.',
  },
  'boss.nonna-lasagnona.attack.spoon-slam': {
    volumeDb: -23.1,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-nonna-lasagnona-colherada',
    intencao: 'A colherada da Nonna: onda de choque no chão.',
  },
  'boss.nonna-lasagnona.attack.summon': {
    volumeDb: -21.8,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-nonna-lasagnona-invocar',
    intencao: 'A Nonna chamou almôndegas.',
  },
  'boss.nonna-lasagnona.phase.layer-loss': {
    volumeDb: -20.7,
    ...BOSS_PHASE_MIX, legado: 'boss-nonna-lasagnona-camada',
    intencao: 'A Nonna perdeu uma camada de lasanha.',
  },

  // ---------- Brr Brr Patapim (andares 1 e 2): pisão com onda de choque e linha de raízes ----------
  'boss.brr-brr-patapim.warn': {
    volumeDb: -18.4,
    ...BOSS_WARNING_MIX, legado: 'boss-brr-brr-patapim-aviso',
    intencao: 'O Patapim vai atacar (um aviso para cada ataque a partir da etapa 10).',
  },
  'boss.brr-brr-patapim.hurt': {
    volumeDb: -24.4,
    ...BOSS_HURT_MIX, legado: 'boss-brr-brr-patapim-dano',
    intencao: 'O Patapim levou o golpe.',
  },
  'boss.brr-brr-patapim.death': {
    volumeDb: -17.1,
    ...BOSS_DEATH_MIX, legado: 'boss-brr-brr-patapim-morte',
    intencao: 'O Patapim foi vencido.',
  },
  'boss.brr-brr-patapim.contact': {
    volumeDb: -26.3,
    ...BOSS_CONTACT_MIX, legado: 'boss-brr-brr-patapim-ataque',
    intencao: 'O Patapim acertou o Tung.',
  },
  'boss.brr-brr-patapim.attack.stomp': {
    volumeDb: -24,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-brr-brr-patapim-pisao',
    intencao: 'O pisão do Patapim: onda de choque no chão.',
  },
  'boss.brr-brr-patapim.attack.roots': {
    volumeDb: -22.9,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-brr-brr-patapim-raizes',
    intencao: 'O Patapim soltou a linha de raízes na direção do Tung.',
  },

  // ---------- Ballerina Cappuccina (andares 3 e 4): pirueta que ricocheteia e gotas de café ----------
  'boss.ballerina-cappuccina.warn': {
    volumeDb: -15.7,
    ...BOSS_WARNING_MIX, legado: 'boss-ballerina-cappuccina-aviso',
    intencao: 'A Ballerina vai atacar (um aviso para cada ataque depois de 2/12).',
  },
  'boss.ballerina-cappuccina.hurt': {
    volumeDb: -21.9,
    ...BOSS_HURT_MIX, legado: 'boss-ballerina-cappuccina-dano',
    intencao: 'A Ballerina levou o golpe.',
  },
  'boss.ballerina-cappuccina.death': {
    volumeDb: -14.3,
    ...BOSS_DEATH_MIX, legado: 'boss-ballerina-cappuccina-morte',
    intencao: 'A Ballerina foi vencida.',
  },
  'boss.ballerina-cappuccina.contact': {
    volumeDb: -22.3,
    ...BOSS_CONTACT_MIX, legado: 'boss-ballerina-cappuccina-ataque',
    intencao: 'A Ballerina ou as gotas dela acertaram o Tung.',
  },
  'boss.ballerina-cappuccina.attack.spin': {
    volumeDb: -19.3,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-ballerina-cappuccina-pirueta',
    intencao: 'A Ballerina começou a pirueta que ricocheteia.',
  },
  'boss.ballerina-cappuccina.attack.coffee-drops': {
    volumeDb: -21.7,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-ballerina-cappuccina-gotas',
    intencao: 'A Ballerina soltou gotas de café em volta dela.',
  },
  'boss.ballerina-cappuccina.attack.impact': {
    volumeDb: -21.7,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-ballerina-cappuccina-impacto',
    intencao: 'A pirueta da Ballerina bateu na parede.',
  },
  'boss.ballerina-cappuccina.vulnerable': {
    volumeDb: -19.3,
    ...BOSS_VULNERABLE_MIX, legado: 'boss-ballerina-cappuccina-vulneravel',
    intencao: 'A Ballerina ficou tonta: hora de bater.',
  },

  // ---------- Bombardiro Crocodilo (andares 3 e 4): marca o chão e bombardeia; pousa para abastecer ----------
  'boss.bombardiro-crocodilo.warn': {
    volumeDb: -19.4,
    ...BOSS_WARNING_MIX, legado: 'boss-bombardiro-crocodilo-aviso',
    intencao: 'O Bombardiro vai atacar (um aviso para cada ataque depois de 2/12).',
  },
  'boss.bombardiro-crocodilo.hurt': {
    volumeDb: -25,
    ...BOSS_HURT_MIX, legado: 'boss-bombardiro-crocodilo-dano',
    intencao: 'O Bombardiro levou o golpe.',
  },
  'boss.bombardiro-crocodilo.death': {
    volumeDb: -18.1,
    ...BOSS_DEATH_MIX, legado: 'boss-bombardiro-crocodilo-morte',
    intencao: 'O Bombardiro foi vencido.',
  },
  'boss.bombardiro-crocodilo.contact': {
    volumeDb: -26.2,
    ...BOSS_CONTACT_MIX, legado: 'boss-bombardiro-crocodilo-ataque',
    intencao: 'O Bombardiro ou uma bomba acertou o Tung.',
  },
  'boss.bombardiro-crocodilo.attack.bomb': {
    volumeDb: -24,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-bombardiro-crocodilo-bomba',
    intencao: 'O Bombardiro marcou o chão: a bomba vai cair ali.',
  },
  'boss.bombardiro-crocodilo.attack.explosion': {
    volumeDb: -24.6,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-bombardiro-crocodilo-explosao',
    intencao: 'A bomba do Bombardiro explodiu.',
  },
  'boss.bombardiro-crocodilo.vulnerable': {
    volumeDb: -23.2,
    ...BOSS_VULNERABLE_MIX, legado: 'boss-bombardiro-crocodilo-pouso',
    intencao: 'O Bombardiro pousou para abastecer: hora de bater.',
  },

  // ---------- Cappuccino Assassino (andares 3 e 4): corte de katana, teleporte e clones ----------
  'boss.cappuccino-assassino.warn': {
    volumeDb: -16.3,
    ...BOSS_WARNING_MIX, legado: 'boss-cappuccino-assassino-aviso',
    intencao: 'O Cappuccino vai atacar (um aviso para cada ataque depois de 2/12).',
  },
  'boss.cappuccino-assassino.hurt': {
    volumeDb: -22.9,
    ...BOSS_HURT_MIX, legado: 'boss-cappuccino-assassino-dano',
    intencao: 'O Cappuccino levou o golpe.',
  },
  'boss.cappuccino-assassino.death': {
    volumeDb: -15.1,
    ...BOSS_DEATH_MIX, legado: 'boss-cappuccino-assassino-morte',
    intencao: 'O Cappuccino foi vencido.',
  },
  'boss.cappuccino-assassino.contact': {
    volumeDb: -23.5,
    ...BOSS_CONTACT_MIX, legado: 'boss-cappuccino-assassino-ataque',
    intencao: 'O Cappuccino acertou o Tung.',
  },
  'boss.cappuccino-assassino.attack.slash': {
    volumeDb: -22.6,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-cappuccino-assassino-corte',
    intencao: 'O corte de katana do Cappuccino.',
  },
  'boss.cappuccino-assassino.attack.teleport': {
    volumeDb: -21.8,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-cappuccino-assassino-teleporte',
    intencao: 'O Cappuccino virou fumaça e se teleportou.',
  },
  'boss.cappuccino-assassino.attack.clones': {
    volumeDb: -20.9,
    ...BOSS_ATTACK_STEP_MIX, legado: 'boss-cappuccino-assassino-clones',
    intencao: 'O Cappuccino fez clones de si mesmo.',
  },
  'boss.cappuccino-assassino.clone.hurt': {
    volumeDb: -23.9,
    ...BOSS_HURT_MIX, legado: 'boss-cappuccino-assassino-clone-dano',
    intencao: 'Um clone do Cappuccino levou o golpe.',
  },
  'boss.cappuccino-assassino.clone.dissolve': {
    volumeDb: -23.3,
    ...BOSS_HURT_MIX, legado: 'boss-cappuccino-assassino-clone-dissolver',
    intencao: 'Um clone do Cappuccino se desfez.',
  },
})
