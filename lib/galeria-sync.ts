// Galería en la nube, del lado del aparato: qué falta subir y qué falta bajar. Solo reglas, sin pantalla
// ni red (lib/use-gallery.ts las usa). Etapa 1: imágenes y videos; la voz y las grabaciones de pantalla
// se quedan en el aparato.

export type LocalSync = { id: string; kind: string; tieneArchivo: boolean };
export type NubeSync = { id: string; temporal?: boolean };

export const vaALaNube = (kind: string): kind is "imagen" | "video" => kind === "imagen" || kind === "video";

export type EntradaSync = {
  locales: LocalSync[]; // en el orden de la Galería (lo más nuevo primero)
  nube: NubeSync[];
  quitados: string[]; // lo que la persona quitó de la nube: no se sube solo
  porBorrar: string[]; // borrados en este aparato que aún no se avisan a la nube: no se bajan
  planPago: boolean;
};

export function planDeSync(e: EntradaSync): { subir: string[]; bajar: string[] } {
  const enNube = new Map(e.nube.map((n) => [n.id, n]));
  const quitados = new Set(e.quitados);
  const porBorrar = new Set(e.porBorrar);
  const aqui = new Set(e.locales.map((l) => l.id));
  const subir = e.locales
    .filter((l) => {
      if (!l.tieneArchivo || !vaALaNube(l.kind) || quitados.has(l.id) || porBorrar.has(l.id)) return false;
      const n = enNube.get(l.id);
      // Lo que quedó en la carpeta temporal de la prueba se sube de nuevo cuando el negocio ya paga
      return !n || (!!n.temporal && e.planPago);
    })
    .map((l) => l.id);
  const bajar = e.nube.filter((n) => !aqui.has(n.id) && !porBorrar.has(n.id)).map((n) => n.id);
  return { subir, bajar };
}

// El tipo de archivo que acepta la nube (sin códecs), o "" si ese archivo no se sube.
const TIPOS: Record<string, string[]> = { imagen: ["image/jpeg", "image/png", "image/webp"], video: ["video/mp4", "video/webm"] };
export function tipoParaNube(kind: string, mime: string): string {
  const t = (mime || "").split(";")[0].trim().toLowerCase();
  return (TIPOS[kind] ?? []).includes(t) ? t : "";
}

export type EstadoEnNube = "nube" | "quitado" | "aparato" | "no_aplica";

// Cómo está un elemento respecto a la nube (para su etiqueta y sus botones).
export function estadoEnNube(item: { id?: string; kind: string; external?: boolean }, enNube: ReadonlySet<string>, quitados: ReadonlySet<string>): EstadoEnNube {
  if (!item.id || item.external || !vaALaNube(item.kind)) return "no_aplica";
  if (enNube.has(item.id)) return "nube";
  return quitados.has(item.id) ? "quitado" : "aparato";
}

// «1.2 GB de 3 GB»: el espacio de la nube dicho corto.
export function textoDeUso(bytes: number, tope: number): string {
  const gb = (n: number) => n / (1024 * 1024 * 1024);
  const mb = bytes / (1024 * 1024);
  const usado = bytes >= 1024 * 1024 * 1024 ? `${gb(bytes).toFixed(1)} GB` : bytes > 0 && mb < 1 ? "menos de 1 MB" : `${Math.max(0, Math.round(mb))} MB`;
  const total = Number.isInteger(gb(tope)) ? `${gb(tope)} GB` : `${gb(tope).toFixed(1)} GB`;
  return `${usado} de ${total}`;
}
