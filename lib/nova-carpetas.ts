// Carpetas de «Tus videos»: para ordenar los videos por proyecto. Solo reglas (sin pantalla), para poder probarlas.
// Se guardan en el aparato: los nombres de las carpetas y en cuál está cada video (por su id de la Galería).
// Un video está en una sola carpeta o en ninguna; borrar una carpeta no borra sus videos, los deja sin carpeta.
import type { Item } from "./types";

export type Carpetas = { nombres: string[]; de: Record<string, string> };

export const CLAVE_CARPETAS = "nova:carpetas";
export const MAX_CARPETAS = 30;
export const MAX_NOMBRE = 40;
export const TODOS = "*"; // la vista con todos los videos
export const SIN_CARPETA = ""; // la vista con los que no están en ninguna

export const sinCarpetas = (): Carpetas => ({ nombres: [], de: {} });

export const limpiarNombre = (n: unknown): string => (typeof n === "string" ? n.replace(/[\u0000-\u001f\u007f*]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_NOMBRE) : "");
const igual = (a: string, b: string) => a.toLocaleLowerCase() === b.toLocaleLowerCase();

// Lo guardado en el aparato, tolerando basura: nombres limpios y sin repetir, y solo videos en carpetas que existen
export function leerCarpetas(crudo: string | null | undefined): Carpetas {
  try {
    const v = JSON.parse(crudo ?? "null") as { nombres?: unknown; de?: unknown } | null;
    const nombres: string[] = [];
    for (const n of Array.isArray(v?.nombres) ? v!.nombres : []) {
      const limpio = limpiarNombre(n);
      if (limpio && !nombres.some((x) => igual(x, limpio)) && nombres.length < MAX_CARPETAS) nombres.push(limpio);
    }
    const de: Record<string, string> = {};
    if (v?.de && typeof v.de === "object" && !Array.isArray(v.de)) {
      for (const [id, n] of Object.entries(v.de as Record<string, unknown>)) if (id && typeof n === "string" && nombres.includes(n)) de[id] = n;
    }
    return { nombres, de };
  } catch {
    return sinCarpetas();
  }
}

// Crea una carpeta. Devuelve por qué no se pudo, si no se pudo.
export function crearCarpeta(c: Carpetas, nombre: unknown): { carpetas: Carpetas; nombre: string } | { error: string } {
  const limpio = limpiarNombre(nombre);
  if (!limpio) return { error: "Escribe un nombre para la carpeta." };
  if (c.nombres.some((x) => igual(x, limpio))) return { error: "Ya tienes una carpeta con ese nombre." };
  if (c.nombres.length >= MAX_CARPETAS) return { error: `Puedes tener hasta ${MAX_CARPETAS} carpetas. Borra una para crear otra.` };
  return { carpetas: { nombres: [...c.nombres, limpio], de: c.de }, nombre: limpio };
}

// Borra la carpeta; sus videos NO se borran: quedan sin carpeta
export function borrarCarpeta(c: Carpetas, nombre: string): Carpetas {
  return { nombres: c.nombres.filter((n) => n !== nombre), de: Object.fromEntries(Object.entries(c.de).filter(([, n]) => n !== nombre)) };
}

// Pasa un video a una carpeta (o a ninguna, con "" o null)
export function moverVideo(c: Carpetas, id: string, nombre: string | null): Carpetas {
  const de = { ...c.de };
  if (nombre && c.nombres.includes(nombre)) de[id] = nombre;
  else delete de[id];
  return { nombres: c.nombres, de };
}

// Olvida los videos que ya no existen (se borraron de la Galería). Devuelve el mismo objeto si no cambió nada.
export function sinHuerfanos(c: Carpetas, idsQueExisten: Iterable<string>): Carpetas {
  const vivos = new Set(idsQueExisten);
  const de = Object.fromEntries(Object.entries(c.de).filter(([id]) => vivos.has(id)));
  return Object.keys(de).length === Object.keys(c.de).length ? c : { nombres: c.nombres, de };
}

// Los videos de una vista: TODOS, SIN_CARPETA o el nombre de una carpeta
export function videosDeVista(videos: Item[], c: Carpetas, vista: string): Item[] {
  if (vista === TODOS) return videos;
  if (vista === SIN_CARPETA) return videos.filter((v) => !v.id || !c.de[v.id]);
  return videos.filter((v) => !!v.id && c.de[v.id] === vista);
}

// Cuántos videos hay en cada carpeta (para mostrarlo junto al nombre)
export function cuentaPorCarpeta(videos: Item[], c: Carpetas): Record<string, number> {
  const cuenta: Record<string, number> = Object.fromEntries(c.nombres.map((n) => [n, 0]));
  for (const v of videos) {
    const n = v.id ? c.de[v.id] : undefined;
    if (n && n in cuenta) cuenta[n]++;
  }
  return cuenta;
}

// Una vista que ya no existe (se borró su carpeta) vuelve a TODOS
export const vistaValida = (c: Carpetas, vista: string): string => (vista === TODOS || vista === SIN_CARPETA || c.nombres.includes(vista) ? vista : TODOS);
