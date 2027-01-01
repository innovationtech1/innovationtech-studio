// Exportación rápida del reel: en vez de grabar el video mientras se reproduce (un video de 2 minutos
// tarda 2 minutos), se dibuja y codifica cuadro por cuadro tan rápido como dé el dispositivo.
// Solo sirve para videos hechos de fotos: un clip de video hay que reproducirlo para capturarlo.
// Aquí van las cuentas (puras, con pruebas); la codificación vive en lib/reel.ts.

export const FPS_RAPIDO = 30;
export const MUESTRAS_AUDIO = 44100; // por segundo
export const BLOQUE_AUDIO = 4096; // muestras por bloque que se le pasa al codificador

// ¿Se puede exportar cuadro por cuadro? Sí con fotos y con videos SIN sonido (las tomas con IA): de esos se toma el cuadro
// exacto de cada instante. Un video propio con sonido se graba en vivo, porque su audio entra a la mezcla mientras suena.
// (1 ene 2027: en el celular de Hector un video con 4 tomas, grabado en vivo, salió a 5 cuadros por segundo.)
export function sirveParaRapido(escenas: { segundos: number; video?: unknown }[]): boolean {
  return escenas.length > 0 && escenas.every((e) => !e.video || (e.video as { sonido?: boolean }).sonido !== true);
}

// En qué segundo de su archivo va un video cuando su escena lleva `local` segundos: respeta el recorte, la velocidad y las
// repeticiones; al acabarlas se queda en su último cuadro (igual que al grabar en vivo).
export function momentoDeClip(local: number, t: { inicio: number; fin: number; velocidad: number; repetir?: number }): number {
  const largo = Math.max(0.05, t.fin - t.inicio);
  const avance = Math.max(0, local) * (t.velocidad || 1);
  const vueltas = Math.floor(avance / largo);
  return vueltas < (t.repetir ?? 1) ? t.inicio + (avance - vueltas * largo) : t.fin - 0.04;
}

export const cuadrosDe = (segundos: number) => Math.max(1, Math.ceil(segundos * FPS_RAPIDO - 1e-6));
export const momentoDe = (cuadro: number) => cuadro / FPS_RAPIDO;

// H.264 «baseline»: lo abren todos los celulares, Instagram, TikTok y WhatsApp.
// El nivel 3.1 alcanza hasta 1280×720; el cuadrado de 1080×1080 necesita el 4.0.
export function codecDeVideo(ancho: number, alto: number): string {
  return ancho * alto > 1280 * 720 ? "avc1.42E028" : "avc1.42E01F";
}

export function trozosDeAudio(muestras: number, bloque: number = BLOQUE_AUDIO): { desde: number; cuantas: number }[] {
  const t: { desde: number; cuantas: number }[] = [];
  for (let d = 0; d < muestras; d += bloque) t.push({ desde: d, cuantas: Math.min(bloque, muestras - d) });
  return t;
}
