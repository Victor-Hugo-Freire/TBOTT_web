import { attachClockWorker } from '../utils/coopClock.js'

// Web Worker do relógio da simulação do co-op (veja utils/coopClock.js): os timers daqui continuam com a aba escondida.
attachClockWorker(self)
