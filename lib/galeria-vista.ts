// Galería: el tamaño de las miniaturas y el aviso cuando algo no se pudo guardar.
// Solo reglas, sin pantalla (app/page.tsx y lib/use-gallery.ts).

export const TAMANOS_GALERIA = ["chico", "mediano", "grande"] as const;
export type TamanoGaleria = (typeof TAMANOS_GALERIA)[number];

const ANCHO: Record<TamanoGaleria, number> = { chico: 88, mediano: 140, grande: 240 };

// Ancho mínimo de cada miniatura (px): de ahí sale cuántas caben por fila
export const anchoMinimo = (t: TamanoGaleria): number => ANCHO[t];

export const limpiarTamano = (v: unknown): TamanoGaleria => ((TAMANOS_GALERIA as readonly unknown[]).includes(v) ? (v as TamanoGaleria) : "mediano");

const esSinEspacio = (e: unknown) => {
  const x = e as { name?: unknown; message?: unknown } | null;
  return x?.name === "QuotaExceededError" || (typeof x?.message === "string" && /quota|espacio/i.test(x.message));
};

// Para poder revisar un fallo de guardado que la persona reporta: deja en el registro del servidor el nombre del
// error y cuánto lugar había (sin nada de la persona). No falla nunca.
export function marcaDeFalloGaleria(
  error: unknown,
  uso: { used: number; quota: number } | null,
  mas: { paso?: "bajar" | "guardar"; bytes?: number; escribe?: boolean } = {},
): string {
  const x = error as { name?: unknown; message?: unknown } | null;
  const limpio = (v: unknown, max: number) => (typeof v === "string" ? v : "").replace(/[^\w .:-]/g, " ").trim().slice(0, max);
  const mb = (n: number) => String(Math.round(n / 1048576));
  return new URLSearchParams({
    gal: limpio(x?.name, 40) || "sin-nombre",
    m: limpio(x?.message, 90),
    u: uso ? mb(uso.used) : "",
    q: uso ? mb(uso.quota) : "",
    p: mas.paso ?? "",
    t: mas.bytes === undefined ? "" : mb(mas.bytes),
    e: mas.escribe === undefined ? "" : mas.escribe ? "1" : "0",
  }).toString();
}

// No se pudo copiar al aparato algo que ya está en la nube: no se perdió nada, y se dice así.
export const AVISO_NO_SE_COPIO = "Algunos archivos de tu nube no se pudieron copiar a este dispositivo. No se perdió nada: siguen a salvo en la nube. Si al disco le sobra espacio, es un ajuste del navegador: pregúntale a NOVA cómo arreglarlo.";

// Por qué no se pudo guardar, dicho con verdad. `uso`: lo que Studio ocupa y lo que el navegador le deja.
// Si a Studio le sobra lugar y aun así no hay espacio, el lleno es el disco del aparato: borrar cosas de
// la galería no lo arregla.
export function avisoDeGaleria(error: unknown, uso: { used: number; quota: number } | null): string {
  if (!esSinEspacio(error)) {
    return "No se pudo guardar en la galería en este momento. Descarga lo que quieras conservar y vuelve a intentarlo.";
  }
  if (uso && uso.quota > 0 && uso.used < uso.quota * 0.8) {
    return "No se pudo guardar en la galería: el navegador no dejó guardar más en este dispositivo. Pasa en una ventana de incógnito, cuando al disco le queda poco espacio o por un ajuste del navegador que borra los datos al cerrarlo: pregúntale a NOVA cómo arreglarlo. Descarga lo que quieras conservar.";
  }
  return "No se pudo guardar en la galería: el dispositivo se quedó sin espacio. Borra algunos elementos.";
}
