// Sons dos 10 inimigos: aviso de ataque, dano, morte, contato (quando ele acerta o Tung) e cada passo do ataque.
// Hoje são os sons antigos (campo legado); o redesenho por material vem nas etapas 9 (andar 1) e depois de 2/12.
// Os eventos chegam pela comparação de estado do jogo (AudioEffects/mobs/mobInteractionEffects.js) até depois de 2/12.
// volumeDb calibrado com npm run efeitos:medir.

const ENEMY_WARNING_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'inimigosEChefes', prioridade: 80,
  variacao: Object.freeze({ pitch: 0.01, volume: 0.03 }), intervaloMs: 100, vozes: 2, pan: 0.6,
})
const ENEMY_HURT_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'inimigosEChefes', prioridade: 55,
  variacao: Object.freeze({ pitch: 0.03, volume: 0.06 }), intervaloMs: 45, vozes: 3, pan: 0.6,
})
const ENEMY_DEATH_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'inimigosEChefes', prioridade: 60,
  variacao: Object.freeze({ pitch: 0.03, volume: 0.06 }), intervaloMs: 120, vozes: 2, pan: 0.6,
})
const ENEMY_CONTACT_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'inimigosEChefes', prioridade: 60,
  variacao: Object.freeze({ pitch: 0.03, volume: 0.06 }), intervaloMs: 65, vozes: 3, pan: 0.6,
})
// Passos de um ataque (investida, pouso, mordida...): cada um com as vozes e o intervalo do som antigo
const ENEMY_ATTACK_STEP_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'inimigosEChefes', prioridade: 50,
  variacao: Object.freeze({ pitch: 0.03, volume: 0.06 }), pan: 0.6,
})

export const ENEMY_SOUNDS = Object.freeze({
  // ---------- Cannolo Carica (andar 2): raspa o pé, investe em linha reta e fica atordoado na parede ----------
  'enemy.cannolo-carica.warn': {
    volumeDb: -21.9,
    ...ENEMY_WARNING_MIX, legado: 'mob-cannolo-carica-aviso',
    intencao: 'O Cannolo raspa o pé: vai investir em linha reta.',
  },
  'enemy.cannolo-carica.hurt': {
    volumeDb: -23.7,
    ...ENEMY_HURT_MIX, legado: 'mob-cannolo-carica-dano',
    intencao: 'O Cannolo levou o golpe.',
  },
  'enemy.cannolo-carica.death': {
    volumeDb: -23.2,
    ...ENEMY_DEATH_MIX, legado: 'mob-cannolo-carica-morte',
    intencao: 'O Cannolo morreu.',
  },
  'enemy.cannolo-carica.contact': {
    volumeDb: -23.9,
    ...ENEMY_CONTACT_MIX, legado: 'mob-cannolo-carica-ataque',
    intencao: 'A investida do Cannolo acertou o Tung.',
  },
  'enemy.cannolo-carica.attack.charge': {
    volumeDb: -25,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 120, vozes: 2, legado: 'mob-cannolo-carica-investida',
    intencao: 'O Cannolo disparou na investida.',
  },
  'enemy.cannolo-carica.attack.impact': {
    volumeDb: -24.6,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 120, vozes: 2, legado: 'mob-cannolo-carica-impacto',
    intencao: 'O Cannolo bateu na parede e ficou atordoado: hora de bater.',
  },

  // ---------- Fenicottero Fornarino (andar 3): o forno acende e lança uma pizza em arco ----------
  'enemy.fenicottero-fornarino.warn': {
    volumeDb: -19.6,
    ...ENEMY_WARNING_MIX, legado: 'mob-fenicottero-fornarino-aviso',
    intencao: 'A boca do forno do Fenicottero acendeu: vem pizza.',
  },
  'enemy.fenicottero-fornarino.hurt': {
    volumeDb: -21.4,
    ...ENEMY_HURT_MIX, legado: 'mob-fenicottero-fornarino-dano',
    intencao: 'O Fenicottero levou o golpe.',
  },
  'enemy.fenicottero-fornarino.death': {
    volumeDb: -22.1,
    ...ENEMY_DEATH_MIX, legado: 'mob-fenicottero-fornarino-morte',
    intencao: 'O Fenicottero morreu.',
  },
  'enemy.fenicottero-fornarino.contact': {
    volumeDb: -20.4,
    ...ENEMY_CONTACT_MIX, legado: 'mob-fenicottero-fornarino-ataque',
    intencao: 'A pizza ou o queijo quente do Fenicottero machucou o Tung.',
  },
  'enemy.fenicottero-fornarino.attack.launch': {
    volumeDb: -20,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 90, vozes: 3, legado: 'mob-fenicottero-fornarino-lancamento',
    intencao: 'O Fenicottero lançou a pizza.',
  },
  'enemy.fenicottero-fornarino.attack.flight': {
    volumeDb: -19.7,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 200, vozes: 2, legado: 'mob-fenicottero-fornarino-voo',
    intencao: 'A pizza está no ar, indo para a marca no chão.',
  },
  'enemy.fenicottero-fornarino.attack.landing': {
    volumeDb: -21.8,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 140, vozes: 2, legado: 'mob-fenicottero-fornarino-pouso',
    intencao: 'A pizza caiu e deixou queijo quente no chão.',
  },

  // ---------- Formaggino Saltellino (andar 1): agacha, salta e morde ----------
  'enemy.formaggino-saltellino.warn': {
    volumeDb: -20.6,
    ...ENEMY_WARNING_MIX, legado: 'mob-formaggino-saltellino-aviso',
    intencao: 'O Formaggino agachou: vai saltar e morder.',
  },
  'enemy.formaggino-saltellino.hurt': {
    volumeDb: -20.9,
    ...ENEMY_HURT_MIX, legado: 'mob-formaggino-saltellino-dano',
    intencao: 'O Formaggino levou o golpe.',
  },
  'enemy.formaggino-saltellino.death': {
    volumeDb: -21.8,
    ...ENEMY_DEATH_MIX, legado: 'mob-formaggino-saltellino-morte',
    intencao: 'O Formaggino morreu.',
  },
  'enemy.formaggino-saltellino.contact': {
    volumeDb: -21.9,
    ...ENEMY_CONTACT_MIX, legado: 'mob-formaggino-saltellino-ataque',
    intencao: 'A mordida do Formaggino acertou o Tung.',
  },
  'enemy.formaggino-saltellino.attack.bite': {
    volumeDb: -22.7,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 110, vozes: 2, legado: 'mob-formaggino-saltellino-mordida',
    intencao: 'O Formaggino mordeu no salto.',
  },
  'enemy.formaggino-saltellino.attack.landing': {
    volumeDb: -23.3,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 140, vozes: 2, legado: 'mob-formaggino-saltellino-pouso',
    intencao: 'O Formaggino pousou: hora de bater.',
  },

  // ---------- Moka Scudiera (andar 3): apita soltando um anel de vapor ou põe escudo num aliado ----------
  'enemy.moka-scudiera.warn': {
    volumeDb: -20,
    ...ENEMY_WARNING_MIX, legado: 'mob-moka-scudiera-aviso',
    intencao: 'A Moka vai apitar: vem anel de vapor ou escudo num aliado.',
  },
  'enemy.moka-scudiera.hurt': {
    volumeDb: -19.4,
    ...ENEMY_HURT_MIX, legado: 'mob-moka-scudiera-dano',
    intencao: 'A Moka levou o golpe.',
  },
  'enemy.moka-scudiera.death': {
    volumeDb: -21.2,
    ...ENEMY_DEATH_MIX, legado: 'mob-moka-scudiera-morte',
    intencao: 'A Moka morreu.',
  },
  'enemy.moka-scudiera.contact': {
    volumeDb: -20.5,
    ...ENEMY_CONTACT_MIX, legado: 'mob-moka-scudiera-ataque',
    intencao: 'O anel de vapor da Moka acertou o Tung.',
  },
  'enemy.moka-scudiera.attack.shield': {
    volumeDb: -20,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 120, vozes: 2, legado: 'mob-moka-scudiera-escudo',
    intencao: 'A Moka pôs um escudo de vapor num aliado: o próximo golpe nele não passa.',
  },
  'enemy.moka-scudiera.attack.steam-ring': {
    volumeDb: -20,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 120, vozes: 2, legado: 'mob-moka-scudiera-anel',
    intencao: 'A Moka soltou o anel de vapor, que cresce em volta dela.',
  },

  // ---------- Peperoncino Kamikaze (andar 4): corre, acende e explode ----------
  'enemy.peperoncino-kamikaze.warn': {
    volumeDb: -14.5,
    ...ENEMY_WARNING_MIX, camadaDaMixagem: 'sobrevivencia', prioridade: 90, legado: 'mob-peperoncino-kamikaze-aviso',
    intencao: 'O Peperoncino acendeu o pavio: vai explodir, saia de perto.',
  },
  'enemy.peperoncino-kamikaze.hurt': {
    volumeDb: -20.1,
    ...ENEMY_HURT_MIX, legado: 'mob-peperoncino-kamikaze-dano',
    intencao: 'O Peperoncino levou o golpe.',
  },
  'enemy.peperoncino-kamikaze.death': {
    volumeDb: -22.6,
    ...ENEMY_DEATH_MIX, legado: 'mob-peperoncino-kamikaze-morte',
    intencao: 'O Peperoncino morreu.',
  },
  'enemy.peperoncino-kamikaze.contact': {
    volumeDb: -19.8,
    ...ENEMY_CONTACT_MIX, legado: 'mob-peperoncino-kamikaze-ataque',
    intencao: 'A explosão do Peperoncino acertou o Tung.',
  },
  'enemy.peperoncino-kamikaze.attack.explosion': {
    volumeDb: -18.9,
    ...ENEMY_ATTACK_STEP_MIX, prioridade: 70, intervaloMs: 250, vozes: 1, legado: 'mob-peperoncino-kamikaze-explosao',
    intencao: 'O Peperoncino explodiu.',
  },

  // ---------- Pinguino Sorbettino (andar 2): desliza de barriga deixando gelo; cada golpe derruba uma bola ----------
  'enemy.pinguino-sorbettino.warn': {
    volumeDb: -18,
    ...ENEMY_WARNING_MIX, legado: 'mob-pinguino-sorbettino-aviso',
    intencao: 'O Pinguino vai se jogar de barriga.',
  },
  'enemy.pinguino-sorbettino.hurt': {
    volumeDb: -19.9,
    ...ENEMY_HURT_MIX, legado: 'mob-pinguino-sorbettino-dano',
    intencao: 'O Pinguino levou o golpe e perdeu uma bola de sorvete.',
  },
  'enemy.pinguino-sorbettino.death': {
    volumeDb: -20.9,
    ...ENEMY_DEATH_MIX, legado: 'mob-pinguino-sorbettino-morte',
    intencao: 'O Pinguino morreu.',
  },
  'enemy.pinguino-sorbettino.contact': {
    volumeDb: -20.7,
    ...ENEMY_CONTACT_MIX, legado: 'mob-pinguino-sorbettino-ataque',
    intencao: 'O Pinguino acertou o Tung deslizando.',
  },
  'enemy.pinguino-sorbettino.attack.slide': {
    volumeDb: -20.3,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 130, vozes: 2, legado: 'mob-pinguino-sorbettino-deslize',
    intencao: 'O Pinguino começou a deslizar em linha reta.',
  },
  'enemy.pinguino-sorbettino.attack.ice-trail': {
    volumeDb: -21.2,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 180, vozes: 2, legado: 'mob-pinguino-sorbettino-gelo',
    intencao: 'O rastro de gelo do Pinguino ficou no chão: escorrega.',
  },
  'enemy.pinguino-sorbettino.attack.impact': {
    volumeDb: -20.5,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 140, vozes: 2, legado: 'mob-pinguino-sorbettino-impacto',
    intencao: 'O Pinguino bateu em algo no deslize.',
  },
  'enemy.pinguino-sorbettino.attack.landing': {
    volumeDb: -22.1,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 140, vozes: 2, legado: 'mob-pinguino-sorbettino-pouso',
    intencao: 'O Pinguino parou de deslizar.',
  },

  // ---------- Pistacchio Sputacchio (andar 1): abre a casca e cospe um caroço ----------
  'enemy.pistacchio-sputacchio.warn': {
    volumeDb: -18.7,
    ...ENEMY_WARNING_MIX, legado: 'mob-pistacchio-sputacchio-aviso',
    intencao: 'O Pistacchio abriu a casca: vai cuspir o caroço.',
  },
  'enemy.pistacchio-sputacchio.hurt': {
    volumeDb: -19.8,
    ...ENEMY_HURT_MIX, legado: 'mob-pistacchio-sputacchio-dano',
    intencao: 'O Pistacchio levou o golpe.',
  },
  'enemy.pistacchio-sputacchio.death': {
    volumeDb: -20,
    ...ENEMY_DEATH_MIX, legado: 'mob-pistacchio-sputacchio-morte',
    intencao: 'O Pistacchio morreu.',
  },
  'enemy.pistacchio-sputacchio.contact': {
    volumeDb: -21.1,
    ...ENEMY_CONTACT_MIX, legado: 'mob-pistacchio-sputacchio-ataque',
    intencao: 'O caroço do Pistacchio acertou o Tung.',
  },
  'enemy.pistacchio-sputacchio.attack.launch': {
    volumeDb: -20.9,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 130, vozes: 2, legado: 'mob-pistacchio-sputacchio-lancamento',
    intencao: 'O Pistacchio cuspiu o caroço.',
  },
  'enemy.pistacchio-sputacchio.attack.impact': {
    volumeDb: -19.7,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 140, vozes: 2, legado: 'mob-pistacchio-sputacchio-impacto',
    intencao: 'O caroço bateu numa parede ou num obstáculo.',
  },

  // ---------- Polpetta Sotterranea (andar 2): escondida no molho, emerge mordendo e afunda ----------
  'enemy.polpetta-sotterranea.warn': {
    volumeDb: -21.5,
    ...ENEMY_WARNING_MIX, legado: 'mob-polpetta-sotterranea-aviso',
    intencao: 'A Polpetta está emergindo do molho: vai morder.',
  },
  'enemy.polpetta-sotterranea.hurt': {
    volumeDb: -23,
    ...ENEMY_HURT_MIX, legado: 'mob-polpetta-sotterranea-dano',
    intencao: 'A Polpetta levou o golpe.',
  },
  'enemy.polpetta-sotterranea.death': {
    volumeDb: -22.5,
    ...ENEMY_DEATH_MIX, legado: 'mob-polpetta-sotterranea-morte',
    intencao: 'A Polpetta morreu.',
  },
  'enemy.polpetta-sotterranea.contact': {
    volumeDb: -23.8,
    ...ENEMY_CONTACT_MIX, legado: 'mob-polpetta-sotterranea-ataque',
    intencao: 'A mordida da Polpetta acertou o Tung.',
  },
  'enemy.polpetta-sotterranea.attack.bite': {
    volumeDb: -24.1,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 130, vozes: 2, legado: 'mob-polpetta-sotterranea-mordida',
    intencao: 'A Polpetta mordeu.',
  },
  'enemy.polpetta-sotterranea.attack.sink': {
    volumeDb: -23,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 160, vozes: 2, legado: 'mob-polpetta-sotterranea-afundar',
    intencao: 'A Polpetta afundou de novo no molho.',
  },

  // ---------- Vespina Lambrettina (andar 3): acelera, mergulha com a ferroada e faz curvas fechadas ----------
  'enemy.vespina-lambrettina.warn': {
    volumeDb: -20,
    ...ENEMY_WARNING_MIX, legado: 'mob-vespina-lambrettina-aviso',
    intencao: 'A Vespina acelerou: vai mergulhar com a ferroada.',
  },
  'enemy.vespina-lambrettina.hurt': {
    volumeDb: -19.3,
    ...ENEMY_HURT_MIX, legado: 'mob-vespina-lambrettina-dano',
    intencao: 'A Vespina levou o golpe.',
  },
  'enemy.vespina-lambrettina.death': {
    volumeDb: -20.5,
    ...ENEMY_DEATH_MIX, legado: 'mob-vespina-lambrettina-morte',
    intencao: 'A Vespina morreu.',
  },
  'enemy.vespina-lambrettina.contact': {
    volumeDb: -21.4,
    ...ENEMY_CONTACT_MIX, legado: 'mob-vespina-lambrettina-ataque',
    intencao: 'A ferroada da Vespina acertou o Tung.',
  },
  'enemy.vespina-lambrettina.attack.engine': {
    volumeDb: -19.5,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 130, vozes: 2, legado: 'mob-vespina-lambrettina-motor',
    intencao: 'O motor da Vespina roncou.',
  },
  'enemy.vespina-lambrettina.attack.dive': {
    volumeDb: -21.6,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 100, vozes: 2, legado: 'mob-vespina-lambrettina-mergulho',
    intencao: 'A Vespina mergulhou.',
  },
  'enemy.vespina-lambrettina.attack.turn': {
    volumeDb: -22.1,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 100, vozes: 2, legado: 'mob-vespina-lambrettina-curva',
    intencao: 'A Vespina fez a curva para mergulhar de novo.',
  },
  'enemy.vespina-lambrettina.attack.impact': {
    volumeDb: -21.1,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 140, vozes: 2, legado: 'mob-vespina-lambrettina-impacto',
    intencao: 'A Vespina bateu em algo.',
  },

  // ---------- Zanzarina Tarantella (andar 1): dança no ar e mergulha com o ferrão ----------
  'enemy.zanzarina-tarantella.warn': {
    volumeDb: -18.9,
    ...ENEMY_WARNING_MIX, legado: 'mob-zanzarina-tarantella-aviso',
    intencao: 'A Zanzarina vai mergulhar com o ferrão.',
  },
  'enemy.zanzarina-tarantella.hurt': {
    volumeDb: -17.7,
    ...ENEMY_HURT_MIX, legado: 'mob-zanzarina-tarantella-dano',
    intencao: 'A Zanzarina levou o golpe.',
  },
  'enemy.zanzarina-tarantella.death': {
    volumeDb: -18.8,
    ...ENEMY_DEATH_MIX, legado: 'mob-zanzarina-tarantella-morte',
    intencao: 'A Zanzarina morreu.',
  },
  'enemy.zanzarina-tarantella.contact': {
    volumeDb: -18.9,
    ...ENEMY_CONTACT_MIX, legado: 'mob-zanzarina-tarantella-ataque',
    intencao: 'O ferrão da Zanzarina acertou o Tung.',
  },
  'enemy.zanzarina-tarantella.attack.dive': {
    volumeDb: -20.4,
    ...ENEMY_ATTACK_STEP_MIX, intervaloMs: 120, vozes: 2, legado: 'mob-zanzarina-tarantella-mergulho',
    intencao: 'A Zanzarina mergulhou.',
  },
})
