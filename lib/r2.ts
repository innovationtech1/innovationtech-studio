import "server-only";
import { createHash, createHmac } from "node:crypto";
import { firestoreStore, type AccountStore } from "./account-store";
import { esEntornoPrincipal } from "./colecciones";
import { stripeModoLive } from "./stripe-server";
import { estadoEfectivo, type Negocio, type Plan, esProOMas } from "./plans";

// Cloudflare R2 (API de S3): fotos y clips de los videos con IA. Todo privado; se entra con
// enlaces firmados (SigV4) que duran poco. Sin dependencias: la firma se hace con node:crypto.

export type ConfigR2 = { accountId: string; accessKeyId: string; secretAccessKey: string; bucket: string };

export function configR2(env: Record<string, string | undefined> = process.env): ConfigR2 | null {
  const v = (k: string) => (env[k] ?? "").trim();
  const cfg = {
    accountId: v("R2_ACCOUNT_ID"),
    accessKeyId: v("R2_ACCESS_KEY_ID"),
    secretAccessKey: v("R2_SECRET_ACCESS_KEY"),
    bucket: v("R2_BUCKET"),
  };
  return cfg.accountId && cfg.accessKeyId && cfg.secretAccessKey && cfg.bucket ? cfg : null;
}

// Codificación de AWS: todo menos letras, números y - _ . ~
const codificar = (s: string) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`);
const hmac = (llave: Buffer | string, dato: string) => createHmac("sha256", llave).update(dato, "utf8").digest();
const sha256hex = (dato: string) => createHash("sha256").update(dato, "utf8").digest("hex");

export type Prefirma = {
  metodo: "GET" | "PUT" | "DELETE";
  host: string;
  ruta: string; // ya codificada, empieza con /
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  segundos: number;
  ahora?: Date;
  // Encabezados que quedan firmados además de host (el que use el enlace debe mandarlos iguales)
  encabezados?: Record<string, string>;
  // Datos extra de la consulta (por ejemplo, para listar una carpeta). Quedan firmados.
  consulta?: Record<string, string>;
};

// Enlace prefirmado SigV4 (firma en la consulta, contenido sin firmar).
export function prefirmar(p: Prefirma): string {
  const fecha = (p.ahora ?? new Date()).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, ""); // 20130524T000000Z
  const dia = fecha.slice(0, 8);
  const alcance = `${dia}/${p.region}/s3/aws4_request`;
  const encabezados: Record<string, string> = { host: p.host };
  for (const [k, v] of Object.entries(p.encabezados ?? {})) encabezados[k.toLowerCase()] = v.trim();
  const nombres = Object.keys(encabezados).sort();
  const consulta: [string, string][] = [
    ["X-Amz-Algorithm", "AWS4-HMAC-SHA256"],
    ["X-Amz-Credential", `${p.accessKeyId}/${alcance}`],
    ["X-Amz-Date", fecha],
    ["X-Amz-Expires", String(p.segundos)],
    ["X-Amz-SignedHeaders", nombres.join(";")],
    ...Object.entries(p.consulta ?? {}),
  ];
  // La firma exige la consulta ordenada por nombre (ya codificado)
  const consultaTexto = consulta
    .map(([k, v]) => [codificar(k), codificar(v)] as const)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${v}`)
    .join("&");
  const canonica = [
    p.metodo,
    p.ruta,
    consultaTexto,
    ...nombres.map((n) => `${n}:${encabezados[n]}`),
    "",
    nombres.join(";"),
    "UNSIGNED-PAYLOAD",
  ].join("\n");
  const paraFirmar = ["AWS4-HMAC-SHA256", fecha, alcance, sha256hex(canonica)].join("\n");
  const llave = hmac(hmac(hmac(hmac(`AWS4${p.secretAccessKey}`, dia), p.region), "s3"), "aws4_request");
  const firma = createHmac("sha256", llave).update(paraFirmar, "utf8").digest("hex");
  return `https://${p.host}${p.ruta}?${consultaTexto}&X-Amz-Signature=${firma}`;
}

export type OpcionesFirma = { tipo?: string; bytes?: number; ahora?: Date; cfg?: ConfigR2 | null };

// Enlace temporal para leer (GET) o subir (PUT) un archivo de R2. En PUT, el tipo y el tamaño
// quedan firmados: con ese enlace no se puede subir otra cosa.
export function firmarUrl(metodo: "GET" | "PUT", llave: string, segundos: number, opts: OpcionesFirma = {}): string {
  const cfg = opts.cfg === undefined ? configR2() : opts.cfg;
  if (!cfg) throw new Error("R2 sin configurar");
  const encabezados: Record<string, string> = {};
  if (metodo === "PUT" && opts.tipo) encabezados["content-type"] = opts.tipo;
  if (metodo === "PUT" && opts.bytes !== undefined) encabezados["content-length"] = String(opts.bytes);
  return prefirmar({
    metodo,
    host: `${cfg.accountId}.r2.cloudflarestorage.com`,
    ruta: `/${codificar(cfg.bucket)}/${llave.split("/").map(codificar).join("/")}`,
    region: "auto",
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    segundos,
    ahora: opts.ahora,
    encabezados,
  });
}

// ---------- Borrar la carpeta de un negocio (al borrar su cuenta) ----------

// Producción y las versiones de prueba comparten el bucket de R2. Cada versión de prueba (con su propio
// STUDIO_COLECCION_PREFIJO) guarda todo bajo pruebas/; producción, como siempre. Las de la prueba gratis
// siguen empezando con demo/ (la regla de R2 las borra a los 30 días): demo/pruebas/… en las de prueba.
//   producción:  negocios/<id>/…          demo/negocios/<id>/…
//   pruebas:     pruebas/negocios/<id>/…  demo/pruebas/negocios/<id>/…
export const carpetaEntorno = () => (esEntornoPrincipal() ? "" : "pruebas/");

// Las dos carpetas de un negocio en ESTA versión (para borrarlas con la cuenta).
export function carpetasNegocio(negocioId: string): [string, string] {
  const e = carpetaEntorno();
  return [`${e}negocios/${negocioId}/`, `demo/${e}negocios/${negocioId}/`];
}

// Solo la carpeta completa de UN negocio de esta versión. Nada más amplio, nada de la otra versión.
const carpetaNegocioValida = (prefijo: string) =>
  new RegExp(`^(demo/)?${carpetaEntorno().replace(/\//g, "\\/")}negocios/[A-Za-z0-9_-]+/$`).test(prefijo);

type OpcionesBorrar = { cfg?: ConfigR2 | null; traer?: typeof fetch; ahora?: Date };

function firmarBucket(cfg: ConfigR2, metodo: "GET" | "DELETE", llave: string, consulta: Record<string, string> | undefined, ahora?: Date) {
  return prefirmar({
    metodo,
    host: `${cfg.accountId}.r2.cloudflarestorage.com`,
    ruta: `/${codificar(cfg.bucket)}${llave ? `/${llave.split("/").map(codificar).join("/")}` : ""}`,
    region: "auto",
    accessKeyId: cfg.accessKeyId,
    secretAccessKey: cfg.secretAccessKey,
    segundos: 120,
    ahora,
    consulta,
  });
}

const deXml = (t: string) => t.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

// Borra todos los archivos de la carpeta de un negocio. Devuelve cuántos borró; si algo falla, lanza
// un error (quien llama lo anota para revisarlo a mano).
export async function borrarCarpeta(prefijo: string, opts: OpcionesBorrar = {}): Promise<number> {
  if (!carpetaNegocioValida(prefijo)) throw new Error("Carpeta no permitida: solo se borra la carpeta de un negocio.");
  const cfg = opts.cfg === undefined ? configR2() : opts.cfg;
  if (!cfg) throw new Error("R2 sin configurar");
  const traer = opts.traer ?? fetch;
  let borrados = 0;
  let token: string | undefined;
  // Tope de vueltas: 200 páginas de 1,000 archivos es mucho más de lo que un negocio puede tener
  for (let vuelta = 0; vuelta < 200; vuelta++) {
    const consulta: Record<string, string> = { "list-type": "2", prefix: prefijo };
    if (token) consulta["continuation-token"] = token;
    const lista = await traer(firmarBucket(cfg, "GET", "", consulta, opts.ahora));
    if (!lista.ok) throw new Error(`R2 no dejó listar la carpeta (${lista.status}).`);
    const texto = await lista.text();
    const llaves = [...texto.matchAll(/<Key>([\s\S]*?)<\/Key>/g)].map((m) => deXml(m[1]));
    // Doble seguro: jamás se borra algo que no empiece con la carpeta pedida
    if (llaves.some((k) => !k.startsWith(prefijo))) throw new Error("R2 devolvió archivos de otra carpeta; no se borró nada más.");
    for (const llave of llaves) {
      const r = await traer(firmarBucket(cfg, "DELETE", llave, undefined, opts.ahora), { method: "DELETE" });
      if (!r.ok && r.status !== 404) throw new Error(`R2 no dejó borrar un archivo (${r.status}).`);
      borrados++;
    }
    token = /<IsTruncated>true<\/IsTruncated>/.test(texto) ? /<NextContinuationToken>([\s\S]*?)<\/NextContinuationToken>/.exec(texto)?.[1] : undefined;
    if (!token) return borrados;
    token = deXml(token);
  }
  throw new Error("La carpeta tiene demasiados archivos; quedó a medias.");
}

// Borra UN archivo (la Galería en la nube). Si ya no estaba, no pasa nada.
export async function borrarArchivo(llave: string, opts: OpcionesBorrar = {}): Promise<void> {
  const cfg = opts.cfg === undefined ? configR2() : opts.cfg;
  if (!cfg) throw new Error("R2 sin configurar");
  if (!llave || llave.endsWith("/")) throw new Error("Falta el archivo a borrar.");
  const r = await (opts.traer ?? fetch)(firmarBucket(cfg, "DELETE", llave, undefined, opts.ahora), { method: "DELETE" });
  if (!r.ok && r.status !== 404) throw new Error(`R2 no dejó borrar un archivo (${r.status}).`);
}

const MAX_CLIP = 100 * 1024 * 1024;

// Descarga un archivo (el clip que entrega fal.ai) y lo guarda en R2.
export async function subirDesdeUrl(
  origen: string,
  llave: string,
  tipo: string,
  f: typeof fetch = fetch,
  cfg?: ConfigR2 | null,
): Promise<void> {
  if (!/^https:\/\//i.test(origen)) throw new Error("El origen del clip no es https");
  const bajada = await f(origen);
  if (!bajada.ok) throw new Error(`No se pudo descargar el clip (${bajada.status})`);
  const datos = new Uint8Array(await bajada.arrayBuffer());
  if (datos.byteLength === 0 || datos.byteLength > MAX_CLIP) throw new Error("El clip está vacío o es demasiado grande");
  const url = firmarUrl("PUT", llave, 300, { tipo, bytes: datos.byteLength, cfg });
  const subida = await f(url, { method: "PUT", headers: { "Content-Type": tipo }, body: datos });
  if (!subida.ok) throw new Error(`No se pudo guardar el clip en R2 (${subida.status})`);
}

export type Falla = { ok: false; status: number; error: string };
const falla = (status: number, error: string): Falla => ({ ok: false, status, error });

export const SIN_ALMACEN = "Falta configurar el almacenamiento de videos. Avísale a InnovationTECH.";
const EXTENSION: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const MAX_FOTO = 8 * 1024 * 1024;
const SEGUNDOS_SUBIDA = 300;

// Carpeta de las fotos de un negocio. Las de la prueba gratis van bajo demo/ (R2 las borra a los 30 días).
// (Las de una versión de prueba van bajo pruebas/; ver carpetaEntorno.)
export function carpetaFotos(negocioId: string, plan: Plan): string {
  return `${plan === "prueba" ? "demo/" : ""}${carpetaEntorno()}negocios/${negocioId}/fotos/`;
}
// conservar: tomas de un administrador; se guardan fuera de demo/ aunque el negocio esté en prueba (no vencen).
export function llaveClip(negocioId: string, plan: Plan, trabajoId: string, conservar = false): string {
  return `${plan === "prueba" && !conservar ? "demo/" : ""}${carpetaEntorno()}negocios/${negocioId}/clips/${trabajoId}.mp4`;
}

export type DepsR2 = { store?: AccountStore; now?: number; cfg?: ConfigR2 | null; stripeLive?: boolean };

// El negocio de quien tiene la sesión, si puede usar Studio ahora (plan activo, prueba vigente o plan Gratis).
// Lo que el plan Gratis no trae (galería en la nube, tomas con IA) lo corta cada función, no este permiso.
export async function negocioActivo(
  uid: string,
  deps: DepsR2 = {},
): Promise<{ ok: true; negocio: Negocio; plan: Plan } | Falla> {
  if (!uid) return falla(401, "Inicia sesión para continuar.");
  const store = deps.store ?? firestoreStore();
  const usuario = await store.getUsuario(uid);
  const negocio = usuario ? await store.getNegocio(usuario.negocioId) : null;
  if (!negocio) return falla(403, "Crea tu cuenta para empezar.");
  const ef = estadoEfectivo(negocio, deps.now ?? Date.now(), { stripeLive: deps.stripeLive ?? stripeModoLive() });
  if ((ef.estado !== "activo" && ef.estado !== "prueba" && ef.estado !== "gratis") || !ef.plan) {
    return falla(403, "Tu cuenta no está activa. Elige un plan para seguir creando.");
  }
  if (negocio.duenoUid !== uid && !esProOMas(ef.plan)) return falla(403, "Tu plan actual es para 1 persona. Pide al dueño que pase a Pro.");
  return { ok: true, negocio, plan: ef.plan };
}

// Enlace para que el navegador suba una foto directo a R2 (5 minutos, solo imagen, máx. 8 MB).
export async function pedirSubida(
  uid: string,
  datos: { tipo: unknown; bytes: unknown; sha256: unknown },
  deps: DepsR2 = {},
): Promise<{ ok: true; url: string; imagenKey: string } | Falla> {
  const quien = await negocioActivo(uid, deps);
  if (!quien.ok) return quien;
  if (quien.plan === "gratis") return falla(403, "Las tomas de video con IA no vienen en el plan Gratis. Elige un plan para usarlas.");
  const ext = typeof datos.tipo === "string" ? EXTENSION[datos.tipo] : undefined;
  if (!ext) return falla(400, "La foto debe ser JPG, PNG o WebP.");
  const bytes = datos.bytes;
  if (typeof bytes !== "number" || !Number.isInteger(bytes) || bytes < 1 || bytes > MAX_FOTO) {
    return falla(400, "La foto pesa demasiado. El máximo es 8 MB.");
  }
  if (typeof datos.sha256 !== "string" || !/^[0-9a-f]{64}$/.test(datos.sha256)) return falla(400, "No se pudo preparar la foto. Intenta de nuevo.");
  const cfg = deps.cfg === undefined ? configR2() : deps.cfg;
  if (!cfg) return falla(503, SIN_ALMACEN);
  const imagenKey = `${carpetaFotos(quien.negocio.id, quien.plan)}${datos.sha256}.${ext}`;
  const url = firmarUrl("PUT", imagenKey, SEGUNDOS_SUBIDA, {
    tipo: datos.tipo as string,
    bytes,
    cfg,
    ahora: new Date(deps.now ?? Date.now()),
  });
  return { ok: true, url, imagenKey };
}
