// Conversão entre decibéis e ganho linear (amplitude): 0 dB = ganho 1, -6 dB ≈ ganho 0,5.

export function dbToGain(decibels) {
  return 10 ** (decibels / 20)
}

export function gainToDb(gain) {
  return 20 * Math.log10(gain)
}
