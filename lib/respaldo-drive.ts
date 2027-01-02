// «Respaldar todo en Drive»: un toque en la Galería sube al Google Drive de la persona lo que aún no ha respaldado
// desde este aparato. Aquí va solo la lógica (qué falta, con qué nombre y qué queda anotado); la pantalla está en
// app/respaldo-drive.tsx. Lo ya respaldado se anota por id en el aparato, para no subirlo dos veces.

// «toma»: una toma con IA suelta (vive en la nube de Studio, no en la Galería del aparato)
export type ElementoRespaldo = { id?: string; kind: "imagen" | "video" | "voz" | "pantalla" | "toma"; date: string; mime?: string };

// Las tomas con IA de la cuenta, listas para respaldarse junto con la Galería. Su id lleva «toma:» para no
// confundirse con los de la Galería al anotar lo ya subido.
export function tomasParaRespaldo(tomas: { id: string; fecha: number; clipUrl: string }[]): { id: string; kind: "toma"; date: string; url: string }[] {
  return tomas.filter((t) => t.id && t.clipUrl).map((t) => ({ id: `toma:${t.id}`, kind: "toma" as const, date: new Date(t.fecha || 0).toISOString(), url: t.clipUrl }));
}

export const CLAVE_RESPALDO = "drive:respaldados";
export const MAX_ANOTADOS = 3000; // ids que se recuerdan; al pasar de ahí se olvidan los más viejos

// Lo anotado en el aparato, tolerando basura
export function leerAnotados(crudo: string | null | undefined): string[] {
  try {
    const v = JSON.parse(crudo ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x).slice(-MAX_ANOTADOS) : [];
  } catch {
    return [];
  }
}

// Anota uno más (sin repetir) y devuelve lo que se guarda
export function anotar(anotados: string[], id: string): string[] {
  return anotados.includes(id) ? anotados : [...anotados, id].slice(-MAX_ANOTADOS);
}

// Lo que falta por respaldar, de lo más viejo a lo más nuevo (lo que no tiene id no se puede anotar: no entra)
export function pendientes<T extends ElementoRespaldo>(elementos: T[], anotados: string[]): T[] {
  const hechos = new Set(anotados);
  return elementos.filter((e) => !!e.id && !hechos.has(e.id)).sort((a, b) => a.date.localeCompare(b.date));
}

const EXT: Record<ElementoRespaldo["kind"], (mime: string) => string> = {
  imagen: (m) => (m.includes("png") ? "png" : m.includes("webp") ? "webp" : "jpg"),
  video: (m) => (m.includes("webm") ? "webm" : "mp4"),
  pantalla: (m) => (m.includes("webm") ? "webm" : "mp4"),
  voz: (m) => (m.includes("mp4") ? "m4a" : "webm"),
  toma: (m) => (m.includes("webm") ? "webm" : "mp4"),
};

// El nombre en Drive lleva la fecha y la hora, para que no queden veinte archivos llamados igual:
// «innovationtech-video-2026-12-17-2130.mp4»
export function nombreDeRespaldo(e: ElementoRespaldo, mime = e.mime ?? ""): string {
  const d = new Date(e.date);
  const dos = (n: number) => String(n).padStart(2, "0");
  const marca = Number.isNaN(d.getTime()) ? "" : `-${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}-${dos(d.getHours())}${dos(d.getMinutes())}`;
  return `innovationtech-${e.kind === "toma" ? "toma-ia" : e.kind}${marca}.${EXT[e.kind](mime)}`;
}

// Cuánto lleva TODO el respaldo, de 0 a 100: los archivos ya subidos más lo que lleva el actual. (Antes se mostraba
// el porcentaje del archivo en curso: los archivos chicos suben de un jalón y se veía siempre en 0.)
export function avanceGeneral(hechos: number, total: number, pct: number): number {
  if (!(total > 0)) return 0;
  const delActual = hechos < total ? Math.max(0, Math.min(100, pct)) / 100 : 0;
  return Math.max(0, Math.min(100, Math.floor(((Math.min(hechos, total) + delActual) * 100) / total)));
}

// Lo que dice el botón y el aviso mientras sube
export const textoAvance = (hechos: number, total: number, pct: number): string => `${Math.min(hechos + 1, total)} / ${total} · ${avanceGeneral(hechos, total, pct)}%`;
