// Sons do mundo: portas, tambor da sala do chefe, parede da adega, obstáculos e rede.
// Hoje são os sons antigos (campo legado). world.door.open ainda toca também ao atravessar porta, e os três golpes
// do tambor ainda são iguais; a etapa 8 separa.
// volumeDb calibrado com npm run efeitos:medir.

const WORLD_MIX = Object.freeze({
  categoria: 'jogo', camadaDaMixagem: 'mundo', prioridade: 40,
  variacao: Object.freeze({ pitch: 0.03, volume: 0.06 }), pan: 0.5,
})

export const WORLD_SOUNDS = Object.freeze({
  'world.obstacle.break.glass': {
    volumeDb: -23.9,
    ...WORLD_MIX, intervaloMs: 35, vozes: 4,
    legado: 'room-glass-break',
    intencao: 'O garrafão de vidro quebrou e virou cacos no chão.',
  },
  'world.obstacle.break': {
    volumeDb: -25.3,
    ...WORLD_MIX, intervaloMs: 45, vozes: 4,
    legado: 'room-object-break',
    intencao: 'Um obstáculo quebrável quebrou.',
  },
  'world.obstacle.roll': {
    volumeDb: -26,
    ...WORLD_MIX, intervaloMs: 60, vozes: 3,
    legado: 'room-object-roll',
    intencao: 'Um barril ou roda de queijo começou a rolar: cuidado com o caminho dele.',
  },
  'world.obstacle.impact': {
    volumeDb: -25.2,
    ...WORLD_MIX, intervaloMs: 65, vozes: 3,
    legado: 'room-object-impact',
    intencao: 'O que rolava bateu em algo e quebrou.',
  },
  'world.drum.hit': {
    volumeDb: -24.1,
    ...WORLD_MIX, prioridade: 65, intervaloMs: 80, vozes: 3,
    legado: 'room-drum-hit',
    intencao: 'Golpe no tambor da sala do chefe: três descem de andar.',
  },
  'world.drum.land': {
    volumeDb: -25.7,
    ...WORLD_MIX, prioridade: 60, intervaloMs: 150, vozes: 2,
    legado: 'room-drum-land',
    intencao: 'O tambor caiu do céu: a saída do andar apareceu.',
  },
  'world.secret-wall.hit': {
    volumeDb: -23.6,
    ...WORLD_MIX, prioridade: 60, intervaloMs: 80, vozes: 3,
    legado: 'room-wall-hit',
    intencao: 'Golpe na parede marcada: tem uma adega secreta atrás.',
  },
  'world.door.unlock': {
    volumeDb: -23.9,
    ...WORLD_MIX, prioridade: 50, intervaloMs: 100, vozes: 2,
    legado: 'room-door-unlock',
    intencao: 'A porta trancada abriu com o garfo ou com grão.',
  },
  'world.door.open': {
    volumeDb: -24.2,
    ...WORLD_MIX, prioridade: 50, intervaloMs: 100, vozes: 3,
    legado: 'room-door-open',
    intencao: 'As portas abriram (hoje também ao atravessar uma porta; a etapa 8 separa).',
  },
  'world.hammock.rest': {
    volumeDb: -24.2,
    ...WORLD_MIX, intervaloMs: 200, vozes: 1,
    legado: 'room-rest',
    intencao: 'O Tung deitou na rede para dormir e curar.',
  },
})
