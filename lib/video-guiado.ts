// «Crear video con NOVA»: el recorrido por fases (fotos, de qué trata, qué se ve en cada foto, la voz, la música y listo).
// Solo reglas, sin pantalla ni navegador: las usa app/video-guiado.tsx y se prueban solas.
// Al armar, el recorrido se entrega como una secuencia de fotos (lib/secuencia-video.ts): desde ahí
// sigue el camino que ya existe (el editor carga las fotos y NOVA escribe el guion y graba la voz).

import { limpiarGiro } from "./plantillas-video";
import type { ReelFormat } from "./reel";
import { MAX_FOTOS } from "./secuencia";
import { MIN_FOTOS_VIDEO } from "./secuencia-pantalla";

export type PasoGuiado = 1 | 2 | 3 | 4 | 5 | 6;
// Una toma con IA ya guardada en la cuenta, elegida como si fuera una foto: `src` es su portada y al armar el
// video sale la toma (no se pide ni se cobra otra). `cuando`: cuándo se obtuvo su enlace (caduca en 1 hora).
export type TomaGuiada = { id: string; movimiento: string; clipUrl: string; cuando: number };
export type FotoGuiada = { id: string; src: string; toma?: TomaGuiada };
export type EstadoGuiado = {
  paso: PasoGuiado;
  fotos: FotoGuiada[]; // en el orden en que salen en el video
  tema: string;
  formato: ReelFormat;
  lineas: Record<string, string>; // qué se ve en cada foto (por id)
  animar: string[]; // fotos que se animan con IA (ids)
  giro: string; // tipo de negocio elegido (id de lib/plantillas-video.ts) o ""
};

export const MAX_TEMA_GUIADO = 200;
export const MAX_LINEA_GUIADA = 80; // lo mismo que un «momento» de la secuencia
export const PASOS_GUIADO = 6; // 1 fotos · 2 de qué trata · 3 qué se ve · 4 la voz · 5 la música · 6 listo
export const PASO_LISTO: PasoGuiado = 6;
export const ULTIMO_PASO_ANTES_DE_CREAR: PasoGuiado = 5;
const FORMATOS: ReelFormat[] = ["9:16", "1:1", "16:9"];

export const GUIADO_VACIO: EstadoGuiado = { paso: 1, fotos: [], tema: "", formato: "9:16", lineas: {}, animar: [], giro: "" };

// Fotos nuevas al final, sin repetir y hasta el máximo; `sobraron` son las que ya no cupieron
export function agregarFotos(e: EstadoGuiado, nuevas: FotoGuiada[]): { estado: EstadoGuiado; sobraron: number } {
  const fotos = [...e.fotos];
  let sobraron = 0;
  for (const f of nuevas) {
    if (!f || !f.id || !f.src || fotos.some((x) => x.id === f.id)) continue;
    if (f.toma && fotos.some((x) => x.toma?.id === f.toma!.id)) continue; // la misma toma no entra dos veces
    if (fotos.length >= MAX_FOTOS) sobraron++;
    else fotos.push(f.toma ? { id: f.id, src: f.src, toma: f.toma } : { id: f.id, src: f.src });
  }
  return { estado: { ...e, fotos }, sobraron };
}

export function quitarFoto(e: EstadoGuiado, id: string): EstadoGuiado {
  const lineas = { ...e.lineas };
  delete lineas[id];
  return { ...e, fotos: e.fotos.filter((f) => f.id !== id), lineas, animar: e.animar.filter((x) => x !== id) };
}

export function moverFoto(e: EstadoGuiado, id: string, dir: -1 | 1): EstadoGuiado {
  const i = e.fotos.findIndex((f) => f.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= e.fotos.length) return e;
  const fotos = [...e.fotos];
  [fotos[i], fotos[j]] = [fotos[j], fotos[i]];
  return { ...e, fotos };
}

// Lo que falta para pasar al siguiente paso (null = se puede seguir)
export function faltaPara(e: EstadoGuiado): string | null {
  if (e.paso === 1 && e.fotos.length < MIN_FOTOS_VIDEO) return `Sube al menos ${MIN_FOTOS_VIDEO} fotos.`;
  if (e.paso === 2 && !e.tema.trim()) return "Escribe de qué trata el video.";
  return null;
}

export function avanzar(e: EstadoGuiado): EstadoGuiado {
  if (e.paso >= ULTIMO_PASO_ANTES_DE_CREAR || faltaPara(e)) return e; // del 5 al 6 se pasa al crear el video, no con «Siguiente"
  return { ...e, paso: (e.paso + 1) as PasoGuiado };
}

export function regresar(e: EstadoGuiado): EstadoGuiado {
  return e.paso <= 1 ? e : { ...e, paso: (e.paso - 1) as PasoGuiado };
}

// Marca o desmarca una foto para animarla con IA. `tomasQuedan`: las que le quedan hoy a su plan
// (sin dato = sin tope conocido; el servidor decide al generar).
export function alternarAnimar(e: EstadoGuiado, id: string, tomasQuedan?: number): EstadoGuiado {
  if (e.animar.includes(id)) return { ...e, animar: e.animar.filter((x) => x !== id) };
  const foto = e.fotos.find((f) => f.id === id);
  if (!foto || foto.toma) return e; // una toma guardada ya está animada
  if (tomasQuedan !== undefined && e.animar.length >= Math.max(0, tomasQuedan)) return e;
  return { ...e, animar: [...e.animar, id] };
}

// Lo que NOVA dice arriba de cada paso
export type EstadoVision = "viendo" | "lista" | "parcial" | "fallo";
const DE_VISION: Record<EstadoVision, string> = {
  viendo: "Estoy viendo tus fotos…",
  lista: "Vi tus fotos y escribí lo que se ve en cada una. Cambia lo que no te guste.",
  parcial: "Vi casi todas tus fotos. Escribe tú las que quedaron vacías.",
  fallo: "No pude ver tus fotos. Escribe en pocas palabras qué se ve en cada una.",
};

export function mensajeNova(e: EstadoGuiado, o: { tomasQuedan?: number; sobraron?: number; vision?: EstadoVision } = {}): string {
  if (e.paso === 1) {
    const base = "Sube las fotos de tu video, en el orden en que quieres que salgan.";
    return o.sobraron && o.sobraron > 0 ? `${base} El máximo son ${MAX_FOTOS} fotos.` : base;
  }
  if (e.paso === 2) return "Cuéntame en una frase de qué es el video.";
  if (e.paso === 3) {
    if (o.vision === "viendo") return DE_VISION.viendo;
    const base = o.vision ? DE_VISION[o.vision] : "Escribe en pocas palabras qué se ve en cada foto. Con eso escribo el guion.";
    return o.tomasQuedan === 0 ? `${base} Hoy no te quedan animaciones con IA.` : base;
  }
  if (e.paso === 4) return "Ahora la voz: elige quién narra y cuánto dura tu video.";
  if (e.paso === 5) return "Por último, la música. Después hago tu video.";
  return "Listo. Tu video ya está en el editor.";
}

// Las fotos que todavía no tienen escrito qué se ve
export const fotosSinLinea = (e: EstadoGuiado): FotoGuiada[] => e.fotos.filter((f) => !e.lineas[f.id]?.trim());

// Lo que NOVA vio en las fotos (`ids` y `descripciones` van a la par). Nunca pisa lo que la persona
// ya escribió, ni revive una foto que quitó mientras NOVA miraba.
export function llenarLineas(e: EstadoGuiado, ids: string[], descripciones: (string | null)[]): { estado: EstadoGuiado; llenas: number; faltaron: number } {
  const lineas = { ...e.lineas };
  let llenas = 0;
  let faltaron = 0;
  ids.forEach((id, i) => {
    if (!e.fotos.some((f) => f.id === id) || lineas[id]?.trim()) return;
    const d = descripciones[i];
    if (typeof d === "string" && d.trim()) {
      lineas[id] = d.trim().slice(0, MAX_LINEA_GUIADA);
      llenas++;
    } else faltaron++;
  });
  return { estado: { ...e, lineas }, llenas, faltaron };
}

const unaLinea = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

// El recorrido, listo para el editor: una línea por foto (la vacía viaja como «Foto N»)
export function aSecuencia(e: EstadoGuiado): { tema: string; momentos: string[]; fotos: string[]; formato: ReelFormat; animar: boolean[]; tomas?: (TomaGuiada | null)[]; plantilla?: string } {
  const giro = limpiarGiro(e.giro);
  return {
    ...(giro ? { plantilla: giro } : {}),
    tema: unaLinea(e.tema).slice(0, MAX_TEMA_GUIADO),
    momentos: e.fotos.map((f, i) => (unaLinea(e.lineas[f.id]) || `Foto ${i + 1}`).slice(0, MAX_LINEA_GUIADA)),
    fotos: e.fotos.map((f) => f.src),
    formato: e.formato,
    animar: e.fotos.map((f) => !f.toma && e.animar.includes(f.id)),
    ...(e.fotos.some((f) => f.toma) ? { tomas: e.fotos.map((f) => f.toma ?? null) } : {}),
  };
}

// Lo que se guarda en el aparato entre visitas (las fotos no: solo viven mientras la app está abierta)
export function limpiarTextoGuiado(x: unknown): { tema: string; formato: ReelFormat; giro: string } {
  const s = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  return {
    tema: typeof s.tema === "string" ? s.tema.slice(0, MAX_TEMA_GUIADO) : "",
    formato: FORMATOS.includes(s.formato as ReelFormat) ? (s.formato as ReelFormat) : "9:16",
    giro: limpiarGiro(s.giro),
  };
}

// ---------- Retomar el video donde se quedó ----------
// Lo escrito (tema, formato, giro) ya se guarda aparte. Aquí va el resto: en qué paso iba, el orden de las fotos,
// sus líneas y cuáles se animan. Las fotos mismas se guardan como archivos en el dispositivo (archivoDeFoto).

export type AvanceGuiado = { paso: PasoGuiado; fotos: string[]; lineas: Record<string, string>; animar: string[]; tomas?: Record<string, TomaGuiada> };
export const archivoDeFoto = (id: string) => `guiado-${id}`;

// Lo que hay que guardar. null = nada que retomar (sin fotos, o el video ya se entregó al editor).
export function avanceDe(e: EstadoGuiado): AvanceGuiado | null {
  if (!e.fotos.length || e.paso === PASO_LISTO) return null;
  const ids = e.fotos.map((f) => f.id);
  return {
    paso: e.paso,
    fotos: ids,
    lineas: Object.fromEntries(ids.filter((id) => e.lineas[id]?.trim()).map((id) => [id, e.lineas[id]])),
    animar: e.animar.filter((id) => ids.includes(id)),
    ...(e.fotos.some((f) => f.toma) ? { tomas: Object.fromEntries(e.fotos.filter((f) => f.toma).map((f) => [f.id, f.toma!])) } : {}),
  };
}

export function limpiarToma(x: unknown): TomaGuiada | null {
  const t = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  if (typeof t.id !== "string" || !t.id || typeof t.clipUrl !== "string" || !/^https?:/.test(t.clipUrl)) return null;
  return { id: t.id.slice(0, 200), movimiento: typeof t.movimiento === "string" ? t.movimiento.slice(0, 300) : "", clipUrl: t.clipUrl, cuando: typeof t.cuando === "number" ? t.cuando : 0 };
}

export function limpiarAvance(x: unknown): AvanceGuiado | null {
  const s = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  if (!Array.isArray(s.fotos)) return null;
  const fotos = [...new Set(s.fotos.filter((f): f is string => typeof f === "string" && !!f))].slice(0, MAX_FOTOS);
  if (!fotos.length) return null;
  const crudas = (s.lineas && typeof s.lineas === "object" ? s.lineas : {}) as Record<string, unknown>;
  return {
    paso: s.paso === 2 || s.paso === 3 || s.paso === 4 || s.paso === 5 ? s.paso : 1,
    fotos,
    lineas: Object.fromEntries(fotos.filter((id) => typeof crudas[id] === "string" && crudas[id]).map((id) => [id, (crudas[id] as string).slice(0, MAX_LINEA_GUIADA)])),
    animar: (Array.isArray(s.animar) ? s.animar : []).filter((id): id is string => typeof id === "string" && fotos.includes(id)),
    ...(() => {
      const crudasT = (s.tomas && typeof s.tomas === "object" ? s.tomas : {}) as Record<string, unknown>;
      const tomas = Object.fromEntries(fotos.map((id) => [id, limpiarToma(crudasT[id])] as const).filter((p): p is [string, TomaGuiada] => !!p[1]));
      return Object.keys(tomas).length ? { tomas } : {};
    })(),
  };
}

// Arma el recorrido con las fotos que sí siguen en el dispositivo (en su orden).
export function retomar(a: AvanceGuiado, disponibles: FotoGuiada[]): Pick<EstadoGuiado, "paso" | "fotos" | "lineas" | "animar"> {
  const fotos = a.fotos
    .map((id) => disponibles.find((f) => f.id === id))
    .filter((f): f is FotoGuiada => !!f)
    .map((f) => (a.tomas?.[f.id] ? { id: f.id, src: f.src, toma: a.tomas[f.id] } : { id: f.id, src: f.src }));
  const ids = fotos.map((f) => f.id);
  return {
    paso: fotos.length >= 2 ? a.paso : 1,
    fotos,
    lineas: Object.fromEntries(ids.filter((id) => a.lineas[id]).map((id) => [id, a.lineas[id]])),
    animar: a.animar.filter((id) => ids.includes(id) && !a.tomas?.[id]),
  };
}
