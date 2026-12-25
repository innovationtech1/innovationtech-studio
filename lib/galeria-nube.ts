import "server-only";
import { firestoreStore } from "./account-store";
import { duenoDe, firestoreGaleriaStore, type ElementoNube, type GaleriaStore } from "./galeria-nube-store";
import { borrarArchivo, carpetaEntorno, configR2, firmarUrl, negocioActivo, SIN_ALMACEN, type DepsR2, type Falla } from "./r2";
import type { Plan } from "./plans";
import { clipVencido } from "./video-store";

// Galería en la nube (etapa 1: imágenes y videos finales). Cada persona guarda una copia de lo que crea
// en R2, dentro de la carpeta de su negocio, para verlo en cualquier aparato. El espacio se cuenta por
// negocio y tiene tope: al llenarse no se sube nada más (lo nuevo se queda en el aparato) y se avisa.

export type DepsGaleria = DepsR2 & {
  galeria?: GaleriaStore;
  env?: Record<string, string | undefined>;
  // Borra un archivo de R2 (las pruebas pasan el suyo). Nunca debe tumbar la operación.
  borrar?: (llave: string) => Promise<void>;
};

const GB = 1024 * 1024 * 1024;
export const TOPE_GB_PREDETERMINADO = 3;

// El espacio de cada negocio, en bytes. Se cambia con GALERIA_TOPE_GB (acepta decimales).
export function topeGaleria(env: Record<string, string | undefined> = process.env): number {
  const v = Number((env.GALERIA_TOPE_GB ?? "").trim());
  return Math.round((Number.isFinite(v) && v > 0 ? v : TOPE_GB_PREDETERMINADO) * GB);
}

const EXTENSION: Record<ElementoNube["kind"], Record<string, string>> = {
  imagen: { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" },
  video: { "video/mp4": "mp4", "video/webm": "webm" },
};
export const MAX_IMAGEN = 25 * 1024 * 1024;
export const MAX_VIDEO = 500 * 1024 * 1024;
const SEGUNDOS_SUBIDA = 15 * 60;
const SEGUNDOS_VER = 60 * 60;
const SUBIDA_ATORADA_MS = 60 * 60 * 1000;
const ID_VALIDO = /^[A-Za-z0-9_-]{1,64}$/;

const falla = (status: number, error: string): Falla => ({ ok: false, status, error });

// La galería en la nube viene en la prueba y en los planes de pago. En el plan Gratis todo se queda en el
// aparato: la app lo toma como «sin nube» y no muestra nada de la nube (lib/use-gallery.ts).
export const SIN_NUBE_EN_GRATIS = "La galería en la nube viene en los planes de pago. En el plan Gratis tus imágenes y videos se guardan en este dispositivo.";
async function quienConNube(uid: string, deps: DepsGaleria) {
  const quien = await negocioActivo(uid, deps);
  return quien.ok && quien.plan === "gratis" ? falla(403, SIN_NUBE_EN_GRATIS) : quien;
}

// Los de la prueba gratis van bajo demo/ (R2 los borra a los 30 días), igual que las tomas con IA.
export function llaveGaleria(negocioId: string, uid: string, plan: Plan, id: string, ext: string): string {
  return `${plan === "prueba" ? "demo/" : ""}${carpetaEntorno()}negocios/${negocioId}/galeria/${uid}/${id}.${ext}`;
}

const piezas = (deps: DepsGaleria) => ({
  galeria: deps.galeria ?? firestoreGaleriaStore(),
  cfg: deps.cfg === undefined ? configR2() : deps.cfg,
  ahora: deps.now ?? Date.now(),
  tope: topeGaleria(deps.env),
});

async function borrarSinFallar(deps: DepsGaleria, llave: string | undefined, cfg: ReturnType<typeof configR2>) {
  if (!llave) return;
  try {
    await (deps.borrar ? deps.borrar(llave) : borrarArchivo(llave, { cfg }));
  } catch (e) {
    // El registro ya no lo cuenta; el archivo suelto se va con la carpeta del negocio
    console.error(`Galería en la nube: no se pudo borrar un archivo (${e instanceof Error ? e.message : String(e)}).`);
  }
}

export type Uso = { bytes: number; tope: number };
export type RespuestaSubida =
  | { ok: true; url: string; tipo: string } // a subir
  | { ok: true; ya: true } // ya estaba en la nube
  | { ok: true; quitado: true } // la persona lo quitó de la nube: no se sube solo
  | { ok: true; lleno: true; uso: Uso }; // no cabe

// Pide el enlace para subir un elemento. `forzar`: la persona tocó «Subir a la nube» (vale aunque lo hubiera quitado).
export async function pedirSubidaGaleria(uid: string, datos: Record<string, unknown>, deps: DepsGaleria = {}): Promise<RespuestaSubida | Falla> {
  const quien = await quienConNube(uid, deps);
  if (!quien.ok) return quien;
  const { galeria, cfg, ahora, tope } = piezas(deps);
  const id = datos.id;
  if (typeof id !== "string" || !ID_VALIDO.test(id)) return falla(400, "No se pudo preparar la subida. Intenta de nuevo.");
  const kind = datos.kind === "imagen" || datos.kind === "video" ? datos.kind : null;
  if (!kind) return falla(400, "Por ahora la nube guarda imágenes y videos.");
  const tipo = typeof datos.tipo === "string" ? datos.tipo.split(";")[0].trim().toLowerCase() : "";
  const ext = EXTENSION[kind][tipo];
  if (!ext) return falla(400, kind === "imagen" ? "La imagen debe ser JPG, PNG o WebP." : "El video debe ser MP4 o WebM.");
  const bytes = datos.bytes;
  const maximo = kind === "imagen" ? MAX_IMAGEN : MAX_VIDEO;
  if (typeof bytes !== "number" || !Number.isInteger(bytes) || bytes < 1) return falla(400, "No se pudo preparar la subida. Intenta de nuevo.");
  if (bytes > maximo) return falla(400, kind === "imagen" ? "La imagen pesa demasiado para la nube (máximo 25 MB)." : "El video pesa demasiado para la nube (máximo 500 MB).");
  if (!cfg) return falla(503, SIN_ALMACEN);

  const negocioId = quien.negocio.id;
  const antes = await galeria.get(negocioId, uid, id);
  if (antes?.borrado && datos.forzar !== true) return { ok: true, quitado: true };
  const key = llaveGaleria(negocioId, uid, quien.plan, id, ext);
  // Ya está arriba y en su lugar. (Si quedó en demo/ y el negocio ya paga, se sube de nuevo a su carpeta fija.)
  if (antes?.listo && !antes.borrado && antes.key === key) return { ok: true, ya: true };

  const fecha = typeof datos.date === "string" && Number.isFinite(Date.parse(datos.date)) ? datos.date : new Date(ahora).toISOString();
  const r = await galeria.reservar(
    {
      id,
      negocioId,
      uid,
      dueno: duenoDe(negocioId, uid),
      kind,
      tipo,
      bytes,
      key,
      prompt: typeof datos.prompt === "string" ? datos.prompt.slice(0, 2000) : "",
      date: fecha,
      creado: ahora,
      listo: false,
    },
    tope,
  );
  if (r.r === "lleno") return { ok: true, lleno: true, uso: { bytes: r.usado, tope } };
  if (antes?.key && antes.key !== key) await borrarSinFallar(deps, antes.key, cfg);
  return { ok: true, url: firmarUrl("PUT", key, SEGUNDOS_SUBIDA, { tipo, bytes, cfg, ahora: new Date(ahora) }), tipo };
}

// El archivo ya terminó de subir.
export async function confirmarSubidaGaleria(uid: string, id: unknown, deps: DepsGaleria = {}): Promise<{ ok: true; uso: Uso } | Falla> {
  const quien = await quienConNube(uid, deps);
  if (!quien.ok) return quien;
  const { galeria, tope } = piezas(deps);
  if (typeof id !== "string" || !ID_VALIDO.test(id)) return falla(400, "No se pudo confirmar la subida.");
  if (!(await galeria.confirmar(quien.negocio.id, uid, id))) return falla(404, "Esa subida ya no existe. Intenta de nuevo.");
  return { ok: true, uso: { bytes: await galeria.usado(quien.negocio.id), tope } };
}

export type ElementoListo = { id: string; kind: ElementoNube["kind"]; tipo: string; bytes: number; prompt: string; date: string; url: string; temporal?: boolean };

// Lo que la persona tiene en la nube, con enlaces para verlo (duran una hora), lo que quitó y el espacio del negocio.
export async function listarGaleria(
  uid: string,
  deps: DepsGaleria = {},
): Promise<{ ok: true; elementos: ElementoListo[]; quitados: string[]; uso: Uso; planPago: boolean } | Falla> {
  const quien = await quienConNube(uid, deps);
  if (!quien.ok) return quien;
  const { galeria, cfg, ahora, tope } = piezas(deps);
  if (!cfg) return falla(503, SIN_ALMACEN);
  const negocioId = quien.negocio.id;
  const elementos: ElementoListo[] = [];
  const quitados: string[] = [];
  for (const e of await galeria.listar(negocioId, uid)) {
    if (e.borrado) {
      quitados.push(e.id);
      continue;
    }
    // Subidas que nunca terminaron y archivos de la prueba que R2 ya borró: se sueltan y dejan de contar
    const atorada = !e.listo && ahora - e.creado > SUBIDA_ATORADA_MS;
    const vencido = !!e.key && clipVencido(e.key, e.creado, ahora);
    if (atorada || vencido) {
      await galeria.soltar(negocioId, uid, e.id);
      if (atorada) await borrarSinFallar(deps, e.key, cfg);
      continue;
    }
    if (!e.listo || !e.key) continue;
    elementos.push({
      id: e.id,
      kind: e.kind,
      tipo: e.tipo,
      bytes: e.bytes,
      prompt: e.prompt,
      date: e.date,
      url: firmarUrl("GET", e.key, SEGUNDOS_VER, { cfg, ahora: new Date(ahora) }),
      ...(e.key.startsWith("demo/") ? { temporal: true } : {}),
    });
  }
  elementos.sort((a, b) => (a.date < b.date ? 1 : -1));
  return { ok: true, elementos, quitados, uso: { bytes: await galeria.usado(negocioId), tope }, planPago: quien.plan !== "prueba" };
}

export const MAX_QUITAR = 200;

// Quita elementos de la nube (el archivo y su espacio). Sirve aunque la cuenta esté en pausa: borrar siempre se puede.
export async function quitarDeGaleria(uid: string, ids: unknown, deps: DepsGaleria = {}): Promise<{ ok: true; quitados: string[]; uso: Uso } | Falla> {
  if (!uid) return falla(401, "Inicia sesión para continuar.");
  const usuario = await (deps.store ?? firestoreStore()).getUsuario(uid);
  if (!usuario) return falla(403, "Crea tu cuenta para empezar.");
  const { galeria, cfg, ahora, tope } = piezas(deps);
  const lista = Array.isArray(ids) ? ids.filter((i): i is string => typeof i === "string" && ID_VALIDO.test(i)) : [];
  if (lista.length === 0 || lista.length > MAX_QUITAR) return falla(400, "No se pudo quitar de la nube. Intenta de nuevo.");
  const quitados: string[] = [];
  for (const id of [...new Set(lista)]) {
    const antes = await galeria.quitar(usuario.negocioId, uid, id, ahora);
    if (cfg || deps.borrar) await borrarSinFallar(deps, antes?.key, cfg);
    quitados.push(id);
  }
  return { ok: true, quitados, uso: { bytes: await galeria.usado(usuario.negocioId), tope } };
}

// Todo lo de UNA persona (cuando un miembro del equipo borra su cuenta): archivos, lista y espacio.
export async function borrarGaleriaDePersona(negocioId: string, uid: string, deps: DepsGaleria = {}): Promise<number> {
  const { galeria, cfg } = piezas(deps);
  const suyos = await galeria.listar(negocioId, uid);
  for (const e of suyos) {
    await galeria.soltar(negocioId, uid, e.id);
    if (cfg || deps.borrar) await borrarSinFallar(deps, e.key, cfg);
  }
  return suyos.length;
}
