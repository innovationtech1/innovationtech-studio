// Galería en la nube, del lado del navegador: las llamadas a /api/galeria y la subida directa a R2.
// (La sesión la agrega lib/auth-fetch.ts.)

export type UsoNube = { bytes: number; tope: number };
export type ElementoEnNube = { id: string; kind: "imagen" | "video"; tipo: string; bytes: number; prompt: string; date: string; url: string; temporal?: boolean };
export type ListaNube = { elementos: ElementoEnNube[]; quitados: string[]; uso: UsoNube; planPago: boolean };

async function leer(res: Response): Promise<Record<string, unknown>> {
  const d = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) throw new Error(typeof d.error === "string" ? d.error : "No se pudo completar. Intenta de nuevo.");
  return d;
}
const json = (method: string, cuerpo: unknown): RequestInit => ({ method, headers: { "content-type": "application/json" }, body: JSON.stringify(cuerpo) });

// null: esta cuenta no tiene nube ahora (sin sesión, sin plan o sin almacén configurado).
export async function listarNube(): Promise<ListaNube | null> {
  try {
    const res = await fetch("/api/galeria");
    if (!res.ok) return null;
    const d = (await res.json()) as ListaNube;
    return Array.isArray(d.elementos) && Array.isArray(d.quitados) && d.uso ? d : null;
  } catch {
    return null;
  }
}

export type ResultadoSubida = { r: "subido"; uso: UsoNube } | { r: "ya" } | { r: "quitado" } | { r: "lleno"; uso: UsoNube };

// Sube un archivo a la nube. Lanza un error (con texto para la persona) si algo falla.
export async function subirANube(e: { id: string; kind: string; tipo: string; blob: Blob; prompt: string; date: string; forzar?: boolean }): Promise<ResultadoSubida> {
  const d = await leer(await fetch("/api/galeria", json("POST", { id: e.id, kind: e.kind, tipo: e.tipo, bytes: e.blob.size, prompt: e.prompt, date: e.date, forzar: e.forzar === true })));
  if (d.ya) return { r: "ya" };
  if (d.quitado) return { r: "quitado" };
  if (d.lleno) return { r: "lleno", uso: d.uso as UsoNube };
  let subida: Response;
  try {
    subida = await fetch(String(d.url), { method: "PUT", headers: { "Content-Type": String(d.tipo) }, body: e.blob });
  } catch {
    throw new Error("No se pudo subir a la nube. Revisa tu conexión.");
  }
  if (!subida.ok) throw new Error("No se pudo subir a la nube. Intenta de nuevo.");
  const c = await leer(await fetch("/api/galeria", json("PUT", { id: e.id })));
  return { r: "subido", uso: c.uso as UsoNube };
}

// Quita elementos de la nube (de 100 en 100). Devuelve el espacio que queda ocupado.
export async function quitarDeNube(ids: string[]): Promise<UsoNube | null> {
  let uso: UsoNube | null = null;
  for (let i = 0; i < ids.length; i += 100) {
    const d = await leer(await fetch("/api/galeria", json("DELETE", { ids: ids.slice(i, i + 100) })));
    uso = (d.uso as UsoNube) ?? uso;
  }
  return uso;
}
