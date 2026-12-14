// Dictado por voz que termina solo: cuando la persona deja de hablar, el dictado se detiene y el mensaje se envía.

export const PAUSA_DICTADO_MS = 1800; // callada este tiempo después de hablar = ya terminó
export const UMBRAL_VOZ = 0.06; // nivel desde el que se cuenta como voz (al grabar, sin reconocimiento del navegador)

// ¿Ya terminó de hablar? Solo si dijo algo y lleva callada la pausa completa; sin haber hablado se sigue esperando
export function terminoDeHablar(o: { hablo: boolean; ultimoSonido: number; ahora: number; pausa?: number }): boolean {
  return o.hablo && o.ahora - o.ultimoSonido >= (o.pausa ?? PAUSA_DICTADO_MS);
}

// Qué tan fuerte suena el micrófono (0 a 1) a partir de las muestras de un AnalyserNode (bytes centrados en 128)
export function nivelDeVoz(muestras: Uint8Array): number {
  if (!muestras.length) return 0;
  let suma = 0;
  for (const m of muestras) suma += ((m - 128) / 128) ** 2;
  return Math.sqrt(suma / muestras.length);
}
