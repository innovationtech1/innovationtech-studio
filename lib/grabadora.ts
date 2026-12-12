// Grabadora de NOVA: nota de voz y grabación de pantalla, guardadas en la Galería.
// Aquí van las reglas (qué se pidió, formato, nombre, topes); los aparatos se conectan en app/usar-grabadora.ts.

export type TipoGrabacion = "voz" | "pantalla";

// Lo más que dura una grabación (segundos): al llegar, se detiene sola y se guarda
export const MAX_SEGUNDOS: Record<TipoGrabacion, number> = { voz: 600, pantalla: 300 };

const llano = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const GRABAR = /\b(graba\w*|grabar\w*|grabadora|record\w*)\b/;
const DETENER = /\b(deten\w*|deja de|para de|parar|termina\w*|stop)\b/;
const VOZ = /\b(voz|audio|nota de voz|voice)\b/;
const PANTALLA = /\b(pantalla|screen)\b/;

// ¿El mensaje pide usar la grabadora? Solo frases cortas y directas; «graba el video» es otra cosa (el reel).
export function ordenDeGrabar(texto: string): TipoGrabacion | "detener" | null {
  const t = llano(texto);
  if (!t || t.split(" ").length > 9) return null;
  if (DETENER.test(t) && /\b(grabar|grabacion|recording)\b/.test(t)) return "detener";
  if (!GRABAR.test(t)) return null;
  if (PANTALLA.test(t)) return "pantalla";
  return VOZ.test(t) && !/\bvideo\b/.test(t) ? "voz" : null;
}

const FORMATOS: Record<TipoGrabacion, string[]> = {
  voz: ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"],
  pantalla: ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"],
};

// El formato en que se graba: el primero que el aparato soporte ("" = el que elija el navegador)
export const mimeDeGrabacion = (tipo: TipoGrabacion, soporta: (mime: string) => boolean): string => FORMATOS[tipo].find(soporta) ?? "";

const dos = (n: number) => String(n).padStart(2, "0");

export function nombreDeGrabacion(tipo: TipoGrabacion, mime: string, fecha: Date): string {
  const ext = mime.includes("mp4") ? (tipo === "voz" ? "m4a" : "mp4") : "webm";
  return `${tipo}-${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}-${dos(fecha.getHours())}${dos(fecha.getMinutes())}.${ext}`;
}

export const reloj = (segundos: number): string => `${Math.floor(segundos / 60)}:${dos(Math.floor(segundos % 60))}`;

export const tituloDeGrabacion = (tipo: TipoGrabacion, segundos: number): string => `${tipo === "voz" ? "Grabación de voz" : "Grabación de pantalla"} · ${reloj(segundos)}`;
