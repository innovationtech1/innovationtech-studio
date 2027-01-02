// «Hacer el video con NOVA»: lo que llega de «Secuencia de fotos» al Creador de Reels. Funciones puras
// (se prueban en Node): qué duración usar, los clips de foto en orden, si el video abierto ya tiene algo
// (para preguntar antes de reemplazarlo) y el aviso antes de gastar la voz en off.

import { limpiarGiro } from "./plantillas-video";
import { CIERRE, FOTO_DEFECTO, MAX_FOTO, MIN_FOTO, SEGUNDOS_TOMA, nuevoClip, type Clip } from "./linea-tiempo";
import { DURACIONES_SECUENCIA, MAX_FOTOS, MAX_MOMENTO } from "./secuencia";
import type { ReelFormat } from "./reel";

export type DuracionSecuencia = (typeof DURACIONES_SECUENCIA)[number];
// `animar`: las fotos que llegan marcadas para animarse con IA (del creador guiado), una por foto
// `nuevo`: llega pidiendo su propio video (no reemplazar el abierto)
// `tomas`: las fotos que en realidad son tomas con IA ya guardadas (una por foto, o null): el clip sale con esa toma
export type TomaEntrante = { id: string; movimiento: string; clipUrl: string; cuando: number };
export type SecuenciaEntrante = { tema: string; momentos: string[]; fotos: string[]; formato: ReelFormat; n: number; animar?: boolean[]; tomas?: (TomaEntrante | null)[]; nuevo?: boolean; plantilla?: string; auto?: boolean; segundos?: DuracionSecuencia; voz?: string | false; musica?: string | false };

export const DURACION_DEFECTO: DuracionSecuencia = 15;
export const MIN_POR_FOTO = 2; // segundos: menos que eso no se alcanza a ver la foto
const FORMATOS: ReelFormat[] = ["9:16", "1:1", "16:9"];

// 15 s si cada foto dura al menos 2 s; si no, la duración más cercana a 15 en la que sí (empate: la más larga)
export function duracionParaFotos(n: number): DuracionSecuencia {
  const caben = DURACIONES_SECUENCIA.filter((d) => n > 0 && d / n >= MIN_POR_FOTO && d / n <= MAX_FOTO);
  const lista = caben.length ? caben : [...DURACIONES_SECUENCIA];
  return lista.reduce((mejor, d) => {
    const a = Math.abs(d - DURACION_DEFECTO);
    const b = Math.abs(mejor - DURACION_DEFECTO);
    return a < b || (a === b && d > mejor) ? d : mejor;
  });
}

// Las duraciones que sí se pueden llenar con esas fotos: cada foto dura a lo más 15 s, así que con 3 fotos no se
// ofrece 60 s (la voz duraría más que el video y se cortaría). Sin fotos (o con un número raro) se ofrecen todas.
export function duracionesPara(nFotos: number): DuracionSecuencia[] {
  if (!(nFotos > 0)) return [...DURACIONES_SECUENCIA];
  return DURACIONES_SECUENCIA.filter((d) => d / nFotos <= MAX_FOTO);
}

// Lo que dura el video con lo elegido si nadie estira nada: cada foto unos 8 s, cada toma con IA sus 5 s, más el cierre.
export function duracionNatural(fotos: number, tomas: number): number {
  return Math.max(0, fotos) * FOTO_DEFECTO + Math.max(0, tomas) * SEGUNDOS_TOMA + CIERRE;
}
// De las duraciones que se ofrecen, la más cercana a la natural (empate: la más corta, que no estira nada)
export function duracionRecomendada(natural: number, opciones: DuracionSecuencia[]): DuracionSecuencia {
  const lista = opciones.length ? opciones : [...DURACIONES_SECUENCIA];
  return lista.reduce((mejor, d) => (Math.abs(d - natural) < Math.abs(mejor - natural) ? d : mejor));
}
export function textoDeMaterial(fotos: number, tomas: number): string {
  const f = fotos === 1 ? "1 foto" : `${fotos} fotos`;
  const t = tomas === 1 ? "1 toma con IA" : `${tomas} tomas con IA`;
  return fotos > 0 && tomas > 0 ? `${f} y ${t}` : tomas > 0 ? t : f;
}

// Segundos de cada foto (con un decimal), dentro de lo que acepta un clip (1.5 a 15)
export function segundosPorFoto(total: number, n: number): number {
  if (!(n > 0)) return MAX_FOTO;
  return Math.min(MAX_FOTO, Math.max(MIN_FOTO, Math.round((total / n) * 10) / 10));
}

// Un clip de foto por foto, en orden. El momento queda como descripción (sirve para «Crear con IA»).
export function clipsDeSecuencia(fotos: string[], momentos: string[], total: number, animar?: boolean[], tomas?: (TomaEntrante | null)[]): Clip[] {
  const segundos = segundosPorFoto(total, fotos.length);
  return fotos.map((image, i) => {
    const t = tomas?.[i];
    // Una toma guardada: el clip apunta a ella (trabajoId); no se pide ni se cobra otra
    if (t) return nuevoClip({ image, prompt: momentos[i] ?? "", segundos, tipo: "toma", trabajoId: t.id, movimiento: t.movimiento, deIA: true });
    return nuevoClip({ image, prompt: momentos[i] ?? "", segundos, ...(animar?.[i] === true ? { tipo: "toma" as const } : {}) });
  });
}

// Otra duración: se reparte entre las fotos (las tomas con IA y los videos no cambian)
export function repartirEnFotos(clips: Clip[], total: number): Clip[] {
  const esFoto = (c: Clip) => c.tipo === "foto" && !!c.image;
  const segundos = segundosPorFoto(total, clips.filter(esFoto).length);
  return clips.map((c) => (esFoto(c) && c.segundos !== segundos ? { ...c, segundos } : c));
}

// ¿El video abierto ya tiene algo que se perdería? (lo guardado: la foto puede estar solo en el aparato)
export function tieneContenido(clips: unknown, guion: unknown): boolean {
  if (typeof guion === "string" && guion.trim()) return true;
  if (!Array.isArray(clips)) return false;
  return clips.some((c) => !!c && typeof c === "object" && !!((c as Clip).image || (c as Clip).imageId || (c as Clip).archivoId));
}

// Qué hacer al llegar una secuencia: cargarla directo, o preguntar (y si se puede crear un video nuevo)
// `quiereNuevo` (el creador guiado): se crea un video nuevo sin preguntar, porque el abierto queda
// guardado; solo si ya no cabe otro se pregunta si se reemplaza el abierto.
export function decidirEntrada(o: {
  hayContenido: boolean;
  proyectos: number;
  max: number;
  quiereNuevo?: boolean;
}): { preguntar: false; crearNuevo?: true } | { preguntar: true; puedeNuevo: boolean } {
  if (!o.hayContenido) return { preguntar: false };
  if (o.quiereNuevo) return o.proyectos < o.max ? { preguntar: false, crearNuevo: true } : { preguntar: true, puedeNuevo: false };
  return { preguntar: true, puedeNuevo: o.proyectos > 0 && o.proyectos < o.max };
}

// Revisa lo que llega: de 2 a 8 fotos, un momento corto por foto («Foto N» si falta) y un formato válido
export function limpiarEntrante(x: unknown): SecuenciaEntrante | null {
  if (!x || typeof x !== "object") return null;
  const s = x as Record<string, unknown>;
  const fotos = (Array.isArray(s.fotos) ? s.fotos : []).filter((f): f is string => typeof f === "string" && !!f).slice(0, MAX_FOTOS);
  if (fotos.length < 2) return null;
  const momentos = Array.isArray(s.momentos) ? s.momentos : [];
  const crudasT = Array.isArray(s.tomas) ? s.tomas : [];
  const tomas = fotos.map((_, i) => {
    const t = (crudasT[i] && typeof crudasT[i] === "object" ? crudasT[i] : null) as Record<string, unknown> | null;
    if (!t || typeof t.id !== "string" || !t.id || typeof t.clipUrl !== "string" || !/^https?:/.test(t.clipUrl)) return null;
    return { id: t.id, movimiento: typeof t.movimiento === "string" ? t.movimiento : "", clipUrl: t.clipUrl, cuando: typeof t.cuando === "number" ? t.cuando : 0 };
  });
  const marcas = Array.isArray(s.animar) && s.animar.every((a) => typeof a === "boolean") ? (s.animar as boolean[]) : null;
  return {
    tema: typeof s.tema === "string" ? s.tema.trim() : "",
    momentos: fotos.map((_, i) => {
      const m = typeof momentos[i] === "string" ? (momentos[i] as string).replace(/\s+/g, " ").trim() : "";
      return (m || `Foto ${i + 1}`).slice(0, MAX_MOMENTO);
    }),
    fotos,
    formato: FORMATOS.includes(s.formato as ReelFormat) ? (s.formato as ReelFormat) : "9:16",
    n: typeof s.n === "number" ? s.n : 0,
    ...(marcas ? { animar: fotos.map((_, i) => marcas[i] === true && !tomas[i]) } : {}),
    ...(tomas.some(Boolean) ? { tomas } : {}),
    ...(s.nuevo === true ? { nuevo: true as const } : {}),
    // auto: NOVA lo hace todo sola (guion, voz y video). segundos: la duración elegida, si esas fotos la pueden llenar
    ...(s.auto === true ? { auto: true as const } : {}),
    // voz: la voz elegida (id) o false = sin narración. musica: el estilo elegido (id) o false = sin música. Sin dato: lo de siempre.
    ...(s.voz === false ? { voz: false as const } : typeof s.voz === "string" && /^[\w-]{1,40}$/.test(s.voz) ? { voz: s.voz } : {}),
    ...(s.musica === false ? { musica: false as const } : typeof s.musica === "string" && /^[\w-]{1,40}$/.test(s.musica) ? { musica: s.musica } : {}),
    ...(duracionesPara(fotos.length).includes(s.segundos as DuracionSecuencia) ? { segundos: s.segundos as DuracionSecuencia } : {}),
    ...(limpiarGiro(s.plantilla) ? { plantilla: limpiarGiro(s.plantilla) } : {}),
  };
}

// «Generar la voz usa 1 voz en off de tu plan (te quedan N). ¿La genero?»; sin cuentas, sin «te quedan».
export function textoConfirmarVoz(quedan?: number): string {
  const resto = typeof quedan === "number" ? (quedan === 1 ? " (te queda 1)" : ` (te quedan ${quedan})`) : "";
  return `Generar la voz usa 1 voz en off de tu plan${resto}. ¿La genero?`;
}
