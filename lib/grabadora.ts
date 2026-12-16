// Grabadora de NOVA: nota de voz, grabación de pantalla y video con su cámara, guardados en la Galería.
// Aquí van las reglas (qué se pidió, formato, nombre, topes); los aparatos se conectan en app/usar-grabadora.ts.

export type TipoGrabacion = "voz" | "pantalla" | "camara";

// Lo más que dura una grabación (segundos): al llegar, se detiene sola y se guarda
export const MAX_SEGUNDOS: Record<TipoGrabacion, number> = { voz: 600, pantalla: 300, camara: 120 }; // el video de la cámara, como los videos de Studio: 2 minutos

const llano = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const GRABAR = /\b(graba\w*|grabar\w*|grabadora|record\w*)\b/;
const DETENER = /\b(deten\w*|deja de|para de|parar|termina\w*|stop)\b/;
const VOZ = /\b(voz|audio|nota de voz|voice)\b/;
const PANTALLA = /\b(pantalla|screen)\b/;
const CAMARA = /\b(camara|camera)\b/;

// ¿El mensaje pide usar la grabadora? Solo frases cortas y directas; «graba el video» es otra cosa (el reel).
export function ordenDeGrabar(texto: string): TipoGrabacion | "detener" | null {
  const t = llano(texto);
  if (!t || t.split(" ").length > 9) return null;
  if (DETENER.test(t) && /\b(grabar|grabacion|recording)\b/.test(t)) return "detener";
  if (!GRABAR.test(t)) return null;
  if (PANTALLA.test(t)) return "pantalla";
  if (CAMARA.test(t)) return "camara";
  return VOZ.test(t) && !/\bvideo\b/.test(t) ? "voz" : null;
}

const FORMATOS: Record<TipoGrabacion, string[]> = {
  voz: ["audio/webm;codecs=opus", "audio/webm", "audio/mp4"],
  pantalla: ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"],
  // mp4 de verdad (H.264) primero: se comparte en cualquier red y el editor lo abre sin tropiezos; si no, webm
  camara: ["video/mp4;codecs=avc1.42E01E,mp4a.40.2", "video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm", "video/mp4"],
};

// El formato en que se graba: el primero que el aparato soporte ("" = el que elija el navegador)
export const mimeDeGrabacion = (tipo: TipoGrabacion, soporta: (mime: string) => boolean): string => FORMATOS[tipo].find(soporta) ?? "";

const dos = (n: number) => String(n).padStart(2, "0");

export function nombreDeGrabacion(tipo: TipoGrabacion, mime: string, fecha: Date): string {
  const ext = mime.includes("mp4") ? (tipo === "voz" ? "m4a" : "mp4") : "webm";
  return `${tipo}-${fecha.getFullYear()}-${dos(fecha.getMonth() + 1)}-${dos(fecha.getDate())}-${dos(fecha.getHours())}${dos(fecha.getMinutes())}.${ext}`;
}

export const reloj = (segundos: number): string => `${Math.floor(segundos / 60)}:${dos(Math.floor(segundos % 60))}`;

export const NOMBRE_GRABACION: Record<TipoGrabacion, string> = { voz: "Grabación de voz", pantalla: "Grabación de pantalla", camara: "Video de la cámara" };
export const tituloDeGrabacion = (tipo: TipoGrabacion, segundos: number): string => `${NOMBRE_GRABACION[tipo]} · ${reloj(segundos)}`;

// ---------- Subir una grabación hecha fuera de Studio ----------
// En el teléfono el navegador no deja grabar la pantalla: se graba con la grabadora del propio teléfono y el video se sube aquí.
export const MAX_SUBIDA_BYTES = 300 * 1024 * 1024;
const ES_VIDEO = /\.(mp4|mov|m4v|webm|mkv|3gp)$/i;

export function revisarSubida(a: { type: string; size: number; name: string }): { ok: true } | { ok: false; motivo: string } {
  if (!a.type.startsWith("video/") && !(a.type === "" && ES_VIDEO.test(a.name))) return { ok: false, motivo: "Ese archivo no es un video. Elige la grabación de pantalla que hiciste con tu teléfono." };
  if (a.size <= 0) return { ok: false, motivo: "Ese video está vacío. Graba la pantalla otra vez e inténtalo de nuevo." };
  if (a.size > MAX_SUBIDA_BYTES) return { ok: false, motivo: "Ese video pesa más de 300 MB. Graba un tramo más corto e inténtalo de nuevo." };
  return { ok: true };
}

export function tituloDeSubida(nombre: string): string {
  const base = nombre.replace(/\.[a-z0-9]{2,5}$/i, "").trim().slice(0, 45);
  return base ? `Grabación de pantalla · ${base}` : "Grabación de pantalla";
}
