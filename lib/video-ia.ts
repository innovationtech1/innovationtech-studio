import "server-only";
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto";
import { cuentasActivas, requireAccess } from "./account";
import { esCorreoAdmin } from "./account-api";
import { firestoreStore, type AccountStore } from "./account-store";
import { promptDeMovimiento } from "./movimientos";
import {
  cancelarFal,
  entradaDeModelo,
  enviarAFal,
  esRechazoFal,
  estadoFal,
  falConfigurado,
  resultadoFal,
  verificarFirmaFal,
  videoDe,
  type EntradaFal,
  type ResultadoCancelar,
} from "./fal";
import {
  costoTomaCentavos,
  diaChicago,
  modeloDePlan,
  normalizarMovimiento,
  prioridadToma,
  puedeUsar,
  type PlanesConfig,
} from "./plans";
import { carpetaEntorno, configR2, firmarUrl, llaveClip, negocioActivo, SIN_ALMACEN, subirDesdeUrl } from "./r2";
import type { SesionVerificada } from "./verify-token";
import { clipVencido, firestoreVideoStore, type EstadoTrabajo, type TrabajoVideo, type VideoStore } from "./video-store";

// Video con IA: cada toma de 5 s es un trabajo que pasa por una fila con prioridad, se manda a fal.ai,
// y fal avisa por webhook cuando termina. Aquí están las cuatro piezas: crear, despachar, aviso y consultar.
// Son funciones sin Response para poder probarlas; las rutas /api/video-ia solo las envuelven.

export const EN_PAUSA = "Los videos con IA están en pausa por ahora. Puedes generar el video con animación.";
const SEGUNDOS_ENLACE = 3600;
const SEGUNDOS_FOTO_FAL = 6 * 3600; // enlace de la foto que se manda a fal: puede tardar en empezar
const MS_CANDADO = 30_000;
const CANDADO = "despacho_video";
const MAX_TOMAS = 4;
const MAX_CONSULTA = 10;
// Forma de los ids de trabajo (randomUUID) y de su secreto (24 bytes en hex): lo demás ni se busca.
const ID_TRABAJO = /^[0-9a-f-]{36}$/;
const SECRETO = /^[0-9a-f]{48}$/;

export type FalDeps = {
  enviar(modelo: string, input: EntradaFal, webhook: string): Promise<{ requestId: string; statusUrl: string; responseUrl: string }>;
  estado(statusUrl: string): Promise<string>;
  resultado(responseUrl: string): Promise<{ videoUrl: string } | null>;
  // Quita el trabajo de la cola de fal (ver cancelarFal). Nunca lanza.
  cancelar(statusUrl: string): Promise<ResultadoCancelar>;
  verificar(headers: Headers, cuerpo: string, ahora: number): Promise<boolean>;
};
export type R2Deps = {
  firmar(metodo: "GET" | "PUT", llave: string, segundos: number): string;
  subir(origen: string, llave: string, tipo: string): Promise<void>;
};

export type DepsVideo = {
  store?: AccountStore;
  videos?: VideoStore;
  now?: number;
  verify?: (token: string) => Promise<SesionVerificada>;
  stripeLive?: boolean;
  fal?: FalDeps;
  r2?: R2Deps | null; // null = almacenamiento sin configurar
  encendido?: boolean; // si no se pasa: VIDEO_IA distinto de "off" y hay FAL_KEY
  base?: string; // dirección pública de Studio, para el aviso de fal
};

export type Falla = { ok: false; status: number; error: string; codigo?: string };
const falla = (status: number, error: string, codigo?: string): Falla =>
  codigo ? { ok: false, status, error, codigo } : { ok: false, status, error };

// ¿Está encendida la IA de video? VIDEO_IA=off la apaga al instante; sin FAL_KEY tampoco hay.
export function videoIaEncendido(env: Record<string, string | undefined> = process.env): boolean {
  return (env.VIDEO_IA ?? "").trim().toLowerCase() !== "off" && !!(env.FAL_KEY ?? "").trim();
}

const limpiaUrl = (v: string | undefined) => (v ?? "").trim().replace(/\/+$/, "") || undefined;

// Dirección pública del sitio principal según Netlify (o STUDIO_URL si se define).
export function baseDeEntorno(env: Record<string, string | undefined> = process.env): string | undefined {
  return limpiaUrl(env.STUDIO_URL) ?? limpiaUrl(env.URL);
}

// Dirección a la que fal debe mandar el aviso: la MISMA versión del sitio que recibió el pedido
// (una versión de prueba tiene sus propios datos; si el aviso llegara al sitio principal se perdería).
// Solo se acepta el host del pedido si es de este sitio de Netlify; si no, se usa el sitio principal.
export function baseDePedido(req: Request, env: Record<string, string | undefined> = process.env): string {
  const fija = limpiaUrl(env.STUDIO_URL);
  if (fija) return fija;
  const principal = limpiaUrl(env.URL);
  if (!principal) return new URL(req.url).origin;
  const hostPrincipal = new URL(principal).host;
  const sitio = env.SITE_NAME ?? (/^([a-z0-9-]+)\.netlify\.app$/i.exec(hostPrincipal)?.[1] ?? "");
  const deEsteSitio = (host: string) =>
    host === hostPrincipal || (!!sitio && /^[a-z0-9-]+--[a-z0-9-]+\.netlify\.app$/.test(host) && host.endsWith(`--${sitio}.netlify.app`));
  // El host público puede venir en cualquiera de estos tres lugares, según cómo Netlify pase el pedido
  const candidatos = [req.headers.get("x-forwarded-host"), req.headers.get("host"), new URL(req.url).host];
  const host = candidatos.map((h) => (h ?? "").trim().toLowerCase()).find(deEsteSitio);
  return host ? `https://${host}` : principal;
}

type Mundo = {
  store: AccountStore;
  videos: VideoStore;
  ahora: number;
  fal: FalDeps;
  r2: R2Deps | null;
  encendido: boolean;
  base: string | undefined;
};

function mundoDe(deps: DepsVideo): Mundo {
  const cfgR2 = deps.r2 === undefined ? configR2() : null;
  return {
    store: deps.store ?? firestoreStore(),
    videos: deps.videos ?? firestoreVideoStore(),
    ahora: deps.now ?? Date.now(),
    fal: deps.fal ?? {
      enviar: (modelo, input, webhook) => enviarAFal(modelo, input, webhook),
      estado: (u) => estadoFal(u),
      resultado: (u) => resultadoFal(u),
      cancelar: (u) => cancelarFal(u),
      verificar: (h, c, ahora) => verificarFirmaFal(h, c, ahora),
    },
    r2:
      deps.r2 !== undefined
        ? deps.r2
        : cfgR2
          ? { firmar: (m, llave, s) => firmarUrl(m, llave, s, { cfg: cfgR2 }), subir: (o, llave, tipo) => subirDesdeUrl(o, llave, tipo, fetch, cfgR2) }
          : null,
    encendido: deps.encendido ?? (videoIaEncendido() && falConfigurado()),
    base: deps.base ?? baseDeEntorno(),
  };
}

// VIDEO_IA_TOPE_CENTAVOS (opcional): fija el tope de gasto del día de ESTA publicación, por encima del
// guardado en el panel. Cada versión (producción y pruebas) tiene su propio gasto y su propio tope, pero
// la cuenta de fal es la misma: así la versión de prueba puede tener un tope más bajo.
function topeDeEntorno(env: Record<string, string | undefined> = process.env): number | null {
  const v = (env.VIDEO_IA_TOPE_CENTAVOS ?? "").trim();
  if (!v) return null;
  const n = /^\d+$/.test(v) ? Number(v) : NaN;
  return Number.isSafeInteger(n) && n <= 100_000 ? n : null;
}
export function topeDiario(cfg: PlanesConfig, env: Record<string, string | undefined> = process.env): number {
  return topeDeEntorno(env) ?? cfg.videoIa.topeDiarioCentavos;
}

// Tope de gasto del día para una toma: la prueba (prioridad 3) se detiene antes, al umbral del demo.
function topeDe(cfg: PlanesConfig, prioridad: number): number {
  const tope = topeDiario(cfg);
  return prioridad === 3 ? Math.floor(tope * cfg.videoIa.umbralDemo) : tope;
}

// Mensaje corto para el registro: nunca claves, secretos ni enlaces firmados.
const motivo = (e: unknown) => (e instanceof Error ? e.message : "error").replace(/https?:\/\/\S+/g, "[enlace]").slice(0, 160);

const sha256 = (s: string) => createHash("sha256").update(s, "utf8").digest("hex");

// Llave del caché: el negocio + la foto (su SHA-256) + el movimiento + el modelo.
// variacion: sube con cada «Rehacer» para que la misma foto y movimiento den un clip nuevo.
// Sin variación (o con 0) la llave es la de siempre: los clips ya generados siguen sirviendo.
export function llaveCache(negocioId: string, fotoSha: string, movimiento: string, modelo: string, variacion = 0): string {
  const partes = [negocioId, fotoSha, normalizarMovimiento(movimiento), modelo];
  if (variacion > 0) partes.push(`variacion:${variacion}`);
  return sha256(partes.join("\n"));
}

// La foto debe ser del propio negocio (subida con /api/video-ia/subida). Devuelve su SHA-256 o null.
// Solo se aceptan las llaves de ESTA versión del sitio (producción o pruebas/; ver carpetaEntorno en r2.ts).
function fotoDelNegocio(imagenKey: string, negocioId: string): string | null {
  const e = carpetaEntorno().replace(/\//g, "\\/");
  const m = new RegExp(`^(?:demo\\/)?${e}negocios\\/([^/]+)\\/fotos\\/([0-9a-f]{64})\\.(?:jpg|png|webp)$`).exec(imagenKey);
  return m && m[1] === negocioId ? m[2] : null;
}
// Las fotos de demo/ son de la prueba gratis y R2 las borra a los 30 días: un plan de pago las sube de nuevo.
const FOTO_DE_PRUEBA = "Esa foto se subió durante tu prueba gratis. Súbela de nuevo.";

// descripcion: qué muestra la foto (tema, texto y descripción de la imagen), para poder elegir esta toma después por su contenido
type TomaPedida = { imagenKey: string; movimiento: string; variacion: number; descripcion?: string };
export const MAX_DESCRIPCION_TOMA = 300;
export function tomasValidas(v: unknown): TomaPedida[] | null {
  if (!Array.isArray(v) || v.length < 1 || v.length > MAX_TOMAS) return null;
  const r: TomaPedida[] = [];
  for (const t of v) {
    if (!t || typeof t !== "object") return null;
    const { imagenKey, movimiento, variacion = 0, descripcion } = t as Record<string, unknown>;
    if (typeof imagenKey !== "string" || typeof movimiento !== "string" || imagenKey.length > 300) return null;
    if (typeof variacion !== "number" || !Number.isInteger(variacion) || variacion < 0 || variacion > 99) return null;
    const d = typeof descripcion === "string" ? descripcion.replace(/\s+/g, " ").trim().slice(0, MAX_DESCRIPCION_TOMA) : "";
    r.push({ imagenKey, movimiento: normalizarMovimiento(movimiento), variacion, ...(d ? { descripcion: d } : {}) });
  }
  return r;
}

// vencido: estaba lista, pero su clip de demo/ ya se borró (R2 los borra a los 30 días)
export type TrabajoPublico = { id: string; estado: EstadoTrabajo; lugar?: number; clipUrl?: string; desdeCache?: boolean; vencido?: boolean };

// Crea las tomas con IA de un video (de 1 a 4). Las que ya están en caché se entregan listas sin descontar.
export async function crearVideo(
  req: Request,
  datos: { tomas: unknown },
  deps: DepsVideo = {},
): Promise<{ ok: true; trabajos: { id: string; estado: EstadoTrabajo }[] } | Falla> {
  if (!cuentasActivas()) return falla(503, "Los videos con IA necesitan una cuenta de Studio.");
  const m = mundoDe(deps);
  if (!m.encendido) return falla(503, EN_PAUSA);
  if (!m.r2) return falla(503, SIN_ALMACEN);

  // Sesión y negocio (sin descontar todavía: primero hay que ver qué ya está en caché)
  const token = /^Bearer\s+(\S+)\s*$/i.exec(req.headers.get("authorization") ?? "")?.[1];
  let uid = "";
  let conservar = false; // las tomas de un administrador no vencen (su clip va fuera de demo/)
  try {
    if (token) {
      const s = await (deps.verify ?? (await import("./verify-token")).verifyIdToken)(token);
      uid = s.uid;
      conservar = esCorreoAdmin(s.email, s.emailVerified);
    }
  } catch {
    uid = "";
  }
  const quien = await negocioActivo(uid, { store: m.store, now: m.ahora, stripeLive: deps.stripeLive });
  if (!quien.ok) return quien;
  const { negocio, plan } = quien;
  const cfg = await m.store.getConfig();
  if (!puedeUsar(cfg, plan, "video_ia")) return falla(403, "Tu plan no incluye videos con IA.", "PLAN");

  const tomas = tomasValidas(datos.tomas);
  if (!tomas) return falla(400, "Elige de 1 a 4 fotos para las tomas con IA.");
  const nivel = modeloDePlan(plan);
  const modelo = cfg.videoIa.modelos[nivel].id;
  // En el caché cuenta también la resolución: el clip de la prueba (480P) no sirve para un plan de pago
  const modeloCache = `${modelo}@${cfg.videoIa.modelos[nivel].resolucion ?? ""}`;
  const llaves: string[] = [];
  const porLlave = new Map<string, TomaPedida>(); // la misma foto con el mismo movimiento es UNA toma
  for (const toma of tomas) {
    const fotoSha = fotoDelNegocio(toma.imagenKey, negocio.id);
    if (!fotoSha) return falla(403, "Esa foto no es de tu cuenta. Súbela de nuevo.");
    if (plan !== "prueba" && toma.imagenKey.startsWith("demo/")) return falla(403, FOTO_DE_PRUEBA, "FOTO_PRUEBA");
    const cacheLlave = llaveCache(negocio.id, fotoSha, toma.movimiento, modeloCache, toma.variacion);
    llaves.push(cacheLlave);
    if (!porLlave.has(cacheLlave)) porLlave.set(cacheLlave, toma);
  }

  // Sin cobros dobles: mientras se revisa y se cobra un pedido de este negocio, no entra otro
  // (dos toques seguidos, dos pestañas o un reintento por mala señal).
  const candado = `crear-video:${negocio.id}`;
  const ficha = await m.videos.tomarCandado(candado, 30_000, m.ahora);
  if (!ficha) {
    return falla(409, "Ya estamos preparando tus tomas. Espera unos segundos y vuelve a intentar.", "OCUPADO");
  }
  const idDe = new Map<string, string>(); // llave → trabajo que la atiende
  let trabajos: TrabajoVideo[] = [];
  let nuevas = 0;
  try {
    const preparadas: { toma: TomaPedida; cacheLlave: string; clipKey: string | null; clipCreado?: number }[] = [];
    for (const [cacheLlave, toma] of porLlave) {
      const enCache = await m.videos.getCache(cacheLlave, m.ahora);
      // Si esa misma toma ya va en camino, se usa esa: no se crea ni se cobra otra
      const enCurso = enCache ? null : await m.videos.trabajoEnCurso(cacheLlave);
      if (enCurso) idDe.set(cacheLlave, enCurso.id);
      else preparadas.push({ toma, cacheLlave, clipKey: enCache?.clipKey ?? null, clipCreado: enCache?.creado });
    }

    // Cuota: solo las tomas nuevas. El guardián revisa sesión, plan y descuenta del mes o del saldo.
    nuevas = preparadas.filter((p) => !p.clipKey).length;
    // Límite por cliente y por día: un solo cliente no se gasta lo de todos. Se revisa antes de cobrar.
    // Un contador por negocio y por día (una sola lectura); se vuelve a revisar al crear, en la misma operación.
    const hoy = diaChicago(m.ahora);
    const limite = cfg.videoIa.tomasPorNegocioDia;
    const fallaLimite = (deHoy: number) => {
      const quedan = Math.max(0, limite - deHoy);
      return falla(
        429,
        quedan > 0
          ? `Hoy puedes generar ${quedan} ${quedan === 1 ? "toma" : "tomas"} más con IA (el límite es de ${limite} al día). Mañana puedes seguir.`
          : `Llegaste al límite de hoy: ${limite} tomas con IA. Mañana puedes seguir; tus créditos no se pierden.`,
        "LIMITE_DIA",
      );
    };
    if (nuevas > 0) {
      const deHoy = await m.videos.tomasDelDia(negocio.id, hoy);
      if (deHoy + nuevas > limite) return fallaLimite(deHoy);
    }
    let delMes = 0;
    let mes = "";
    let devolver = async () => {};
    if (nuevas > 0) {
      const acceso = await requireAccess(
        req,
        { herramienta: "video_ia", contador: "tomas_ia", unidades: nuevas, clavePropia: false },
        { store: m.store, verify: deps.verify, now: m.ahora, stripeLive: deps.stripeLive },
      );
      if (!acceso.ok) return falla(acceso.status, acceso.mensaje, acceso.codigo);
      delMes = acceso.reserva?.delMes ?? 0;
      mes = acceso.mes ?? "";
      devolver = acceso.devolver;
    }

    const costo = costoTomaCentavos(cfg, nivel);
    trabajos = preparadas.map((p, i) => {
      const base = {
        id: randomUUID(),
        negocioId: negocio.id,
        uid,
        plan,
        nivel,
        modelo,
        imagenKey: p.toma.imagenKey,
        movimiento: p.toma.movimiento,
        ...(p.toma.descripcion ? { descripcion: p.toma.descripcion } : {}),
        intentos: 0,
        creado: m.ahora + i, // respeta el orden en que se pidieron
        actualizado: m.ahora,
        secreto: randomBytes(24).toString("hex"),
        cacheLlave: p.cacheLlave,
        ...(conservar ? { conservar: true } : {}),
      };
      idDe.set(p.cacheLlave, base.id);
      if (p.clipKey) {
        return {
          ...base,
          prioridad: prioridadToma(plan, false),
          estado: "listo",
          clipKey: p.clipKey,
          clipCreado: p.clipCreado, // vence con el clip original, no con esta toma
          desdeCache: true,
          costoCentavos: 0,
          reserva: { mes: "", delMes: 0, delSaldo: 0 },
        };
      }
      // Cada toma recuerda de dónde salió (primero lo del mes, luego el saldo) para devolverla si falla
      const usaSaldo = delMes <= 0;
      if (!usaSaldo) delMes -= 1;
      return {
        ...base,
        prioridad: prioridadToma(plan, usaSaldo),
        estado: "en_fila",
        costoCentavos: costo,
        reserva: { mes, delMes: usaSaldo ? 0 : 1, delSaldo: usaSaldo ? 1 : 0 },
      };
    });
    let creado: "ok" | "limite";
    try {
      creado = await m.videos.crearTrabajos(trabajos, nuevas > 0 ? { negocioId: negocio.id, dia: hoy, nuevas, limite } : undefined);
    } catch (e) {
      await devolver(); // no quedó ningún trabajo: lo descontado regresa
      throw e;
    }
    if (creado === "limite") {
      await devolver();
      trabajos = [];
      return fallaLimite(await m.videos.tomasDelDia(negocio.id, hoy));
    }
  } finally {
    await m.videos.soltarCandado(candado, ficha).catch(() => {});
  }
  // Los trabajos ya existen: pase lo que pase con el despacho, el navegador recibe sus ids
  const estados = new Map<string, string>(trabajos.map((t) => [t.id, t.estado]));
  try {
    if (nuevas > 0) await despacharCon(m);
    for (const t of await m.videos.listarTrabajos([...new Set(idDe.values())])) estados.set(t.id, t.estado);
  } catch (e) {
    console.error(`Video con IA: el despacho al crear falló (${motivo(e)}).`);
  }
  // Una respuesta por cada toma pedida, en su orden (las repetidas comparten trabajo)
  const salida = llaves.map((l) => idDe.get(l)!).map((id) => ({ id, estado: (estados.get(id) ?? "en_fila") as TrabajoVideo["estado"] }));
  return { ok: true, trabajos: salida };
}

// Manda a fal los trabajos que esperan turno, respetando prioridad, simultáneos y tope de gasto del día.
// También revisa los atorados. Se llama al crear, al recibir un aviso, al consultar y cada 5 min de respaldo.
export async function despachar(deps: DepsVideo = {}): Promise<{ enviados: number }> {
  return despacharCon(mundoDe(deps));
}

async function despacharCon(m: Mundo, cfgLeida?: PlanesConfig): Promise<{ enviados: number }> {
  // Sin cuentas no hay tomas con IA: no se toca la base de datos (el respaldo corre cada 5 min)
  if (!cuentasActivas()) return { enviados: 0 };
  if (!m.encendido || !m.r2) return { enviados: 0 };
  const ficha = await m.videos.tomarCandado(CANDADO, MS_CANDADO, m.ahora);
  if (!ficha) return { enviados: 0 };
  let enviados = 0;
  try {
    const cfg = cfgLeida ?? (await m.store.getConfig());
    const v = cfg.videoIa;
    await revisarAtorados(m, cfg);
    if (!m.base) {
      console.error("Video con IA: falta la dirección pública de Studio (URL o STUDIO_URL); los trabajos se quedan en fila.");
      return { enviados: 0 };
    }
    const libres = v.simultaneos - (await m.videos.contarEnviados());
    if (libres <= 0) return { enviados: 0 };
    const dia = diaChicago(m.ahora);
    // El gasto del día se lee una vez y se lleva aquí; la transacción de marcarEnviado lo vuelve a revisar.
    let gasto = await m.videos.getGasto(dia);
    for (const t of await m.videos.trabajosEnFila(libres + 3)) {
      if (enviados >= libres) break;
      // El modelo y el precio son los de hoy (si el administrador los cambió, el trabajo en fila los toma)
      const costo = costoTomaCentavos(cfg, t.nivel);
      const tope = topeDe(cfg, t.prioridad);
      if (gasto + costo > tope) break; // no cabe hoy: los que siguen tampoco (van detrás en la fila)
      const envio = randomUUID(); // ficha de ESTE envío: va en el enlace del aviso
      const r = await m.videos.marcarEnviado(t.id, { costo, dia, tope, simultaneos: v.simultaneos, ahora: m.ahora, envio });
      if (r === "lleno" || r === "tope") break;
      if (r !== "ok") continue; // ya lo tomó otro despacho
      gasto += costo;
      const enviado: TrabajoVideo = { ...t, estado: "enviado", envio };
      let e: Awaited<ReturnType<FalDeps["enviar"]>>;
      try {
        // Si falla aquí (antes de llamar a fal), no se mandó nada: como un rechazo claro
        const imagen = m.r2.firmar("GET", t.imagenKey, SEGUNDOS_FOTO_FAL);
        const webhook = `${m.base}/api/video-ia/aviso?t=${encodeURIComponent(t.id)}&s=${t.secreto}&e=${envio}`;
        const mod = v.modelos[t.nivel];
        const entrada = entradaDeModelo(mod, imagen, promptDeMovimiento(t.movimiento), v.segundosToma);
        try {
          e = await m.fal.enviar(mod.id, entrada, webhook);
        } catch (err) {
          if (esRechazoFal(err)) throw err;
          // Dudoso (tiempo agotado, sin red, 5xx, 429): fal pudo haberlo aceptado. Se queda «enviado» sin id
          // (el aviso igual se acepta) y lo resuelven los atorados; nunca se manda otra vez a ciegas.
          console.error(`Video con IA: no se supo si fal.ai recibió el trabajo ${t.id} (${motivo(err)}); se espera su aviso.`);
          enviados += 1;
          continue;
        }
      } catch (err) {
        // fal dijo que no con certeza (o ni se llegó a mandar): no lo corre ni lo cobra; vuelve a la fila
        console.error(`Video con IA: no se pudo enviar el trabajo ${t.id} (${motivo(err)}).`);
        if (await reintentarOFallar(m, cfg, enviado, undefined, motivo(err), NO_COBRADO)) gasto -= costo;
        continue;
      }
      // fal ya lo aceptó: pase lo que pase al guardar, NUNCA vuelve a la fila
      enviados += 1;
      const datos = { falRequestId: e.requestId, statusUrl: e.statusUrl, responseUrl: e.responseUrl };
      // Solo se guarda si sigue siendo este envío (si un aviso de error ya lo regresó a la fila, no se pisa el siguiente)
      try {
        await m.videos.guardarEnvio(t.id, envio, datos);
      } catch {
        try {
          await m.videos.guardarEnvio(t.id, envio, datos);
        } catch (err) {
          console.error(`Video con IA: fal.ai aceptó el trabajo ${t.id} pero no se pudo guardar el envío (${motivo(err)}); se espera su aviso.`);
        }
      }
    }
    return { enviados };
  } finally {
    await m.videos.soltarCandado(CANDADO, ficha);
  }
}

// Un envío que falló: vuelve a la fila si le quedan intentos; si no, falla y se devuelve la toma al cliente.
// devolverGasto: su costo sale del gasto del día. SOLO cuando fal confirmó que no lo corrió (rechazo claro,
// cancelado en su cola o terminó con error); si fal pudo haberlo cobrado, el gasto se queda y no se reintenta.
// Devuelve false si otro ya lo había resuelto.
type ComoFalla = { devolverGasto: boolean; puedeReintentar: boolean };
const NO_COBRADO: ComoFalla = { devolverGasto: true, puedeReintentar: true };
const QUIZA_COBRADO: ComoFalla = { devolverGasto: false, puedeReintentar: false };

async function reintentarOFallar(
  m: Mundo,
  cfg: PlanesConfig,
  t: TrabajoVideo,
  requestId?: string,
  error?: string,
  como: ComoFalla = NO_COBRADO,
): Promise<boolean> {
  const intentos = t.intentos + 1;
  const reintenta = como.puedeReintentar && intentos < cfg.videoIa.maxIntentos;
  // Al volver a la fila cambia el secreto: el enlace de aviso del envío anterior deja de servir
  const cambios: Partial<TrabajoVideo> = { estado: reintenta ? "en_fila" : "fallo", intentos, actualizado: m.ahora, error };
  if (reintenta) cambios.secreto = randomBytes(24).toString("hex");
  // Solo si sigue siendo el MISMO envío (t.envio): lo de un envío anterior no cierra el vigente
  const cambio = await m.videos.terminarTrabajo(t.id, cambios, { requestId, envio: t.envio, devolverGasto: como.devolverGasto });
  if (cambio && !reintenta && t.reserva.delMes + t.reserva.delSaldo > 0) {
    try {
      await m.store.devolverUso(t.negocioId, t.reserva.mes, "tomas_ia", { delMes: t.reserva.delMes, delSaldo: t.reserva.delSaldo });
    } catch (e) {
      // El trabajo ya quedó en fallo: hay que devolver la toma a mano (sin datos secretos en el registro)
      console.error(
        `Video con IA: el trabajo ${t.id} falló pero no se pudo devolver la toma al negocio ${t.negocioId} (mes ${t.reserva.mes}, del mes ${t.reserva.delMes}, del saldo ${t.reserva.delSaldo}): ${motivo(e)}. Devuélvela a mano.`,
      );
      throw e;
    }
    // Se devolvió: deja de contar para el límite del día en que se pidió
    await m.videos.restarTomaDelDia(t.negocioId, diaChicago(t.creado)).catch((e) =>
      console.error(`Video con IA: no se pudo bajar el contador del día del trabajo ${t.id} (${motivo(e)}).`),
    );
  }
  return cambio;
}

// El clip ya está en fal: se copia a R2 y el trabajo queda listo (y en caché). Lanza si R2 falla.
async function completar(m: Mundo, t: TrabajoVideo, videoUrl: string, requestId?: string): Promise<void> {
  if (!m.r2) throw new Error("R2 sin configurar");
  const clipKey = llaveClip(t.negocioId, t.plan, t.id, t.conservar === true);
  await m.r2.subir(videoUrl, clipKey, "video/mp4");
  if (await m.videos.terminarTrabajo(t.id, { estado: "listo", clipKey, clipCreado: m.ahora, actualizado: m.ahora }, { requestId, envio: t.envio })) {
    await m.videos.guardarCache(t.cacheLlave, clipKey, m.ahora);
  }
}

// Enviados hace más de N minutos sin aviso. Regla de oro: una toma solo se vuelve a mandar a fal cuando
// fal confirmó que la quitó de su cola (no la corre ni la cobra). Si no se sabe, se espera; pasado el
// límite duro (3 × N minutos) se da por perdida SIN bajar el gasto del día, y el cliente recupera su toma.
const MAX_ENVIADOS = 50;
async function revisarAtorados(m: Mundo, cfg: PlanesConfig): Promise<void> {
  const minutos = cfg.videoIa.minutosAtorado;
  const limite = m.ahora - minutos * 60_000;
  const duro = m.ahora - 3 * minutos * 60_000;
  for (const t of await m.videos.trabajosEnviados(MAX_ENVIADOS)) {
    const desde = t.enviado ?? t.actualizado;
    if (desde > limite) continue;
    try {
      await resolverAtorado(m, cfg, t, desde <= duro);
    } catch (e) {
      console.error(`Video con IA: no se pudo revisar el trabajo atorado ${t.id} (${motivo(e)}).`);
    }
  }
}

async function resolverAtorado(m: Mundo, cfg: PlanesConfig, t: TrabajoVideo, pasoElLimite: boolean): Promise<void> {
  const minutos = cfg.videoIa.minutosAtorado;
  const darPorPerdida = () =>
    reintentarOFallar(m, cfg, t, t.falRequestId, `fal.ai no entregó la toma en ${3 * minutos} minutos`, QUIZA_COBRADO);
  // Trae el clip ya terminado y lo copia a R2. false si todavía no se pudo (se intenta en la siguiente vuelta).
  const traer = async (): Promise<boolean> => {
    if (!t.responseUrl) return false;
    try {
      const video = await m.fal.resultado(t.responseUrl);
      if (!video) return false;
      await completar(m, t, video.videoUrl, t.falRequestId);
      return true;
    } catch (e) {
      console.error(`Video con IA: no se pudo traer el clip del trabajo ${t.id} (${motivo(e)}).`);
      return false;
    }
  };

  // Sin URL de estado (no se supo si fal lo aceptó): solo queda esperar el aviso
  if (!t.statusUrl) {
    if (pasoElLimite) await darPorPerdida();
    return;
  }
  let estado = "";
  try {
    estado = await m.fal.estado(t.statusUrl);
  } catch (e) {
    console.error(`Video con IA: fal.ai no respondió por el trabajo ${t.id} (${motivo(e)}).`);
  }
  if (estado === "COMPLETED") {
    if (!(await traer()) && pasoElLimite) await darPorPerdida();
    return;
  }
  if (estado === "IN_QUEUE") {
    const c = await m.fal.cancelar(t.statusUrl);
    if (c === "cancelado") {
      // Confirmado: salió de la cola de fal sin correr. Vuelve a la fila (o falla) y su costo sale del gasto.
      await reintentarOFallar(m, cfg, t, t.falRequestId, `fal.ai no la empezó en ${minutos} minutos`, NO_COBRADO);
      return;
    }
    if (c === "terminado") {
      if (!(await traer()) && pasoElLimite) await darPorPerdida();
      return;
    }
    if (pasoElLimite) await darPorPerdida();
    return;
  }
  // Generándose, estado raro o fal sin responder: nunca se reenvía. Al límite duro se cancela y se da por perdida.
  if (!pasoElLimite) return;
  const c = await m.fal.cancelar(t.statusUrl);
  if (c === "terminado" && (await traer())) return;
  await darPorPerdida();
}

const igual = (a: string, b: string) => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

// El aviso (webhook) de fal al terminar una toma. 401 sin firma válida; 404 si el trabajo o su secreto
// no coinciden; 500 si no se pudo guardar el clip (fal reintenta); en lo demás 200, también si es repetido.
export async function procesarAviso(url: URL, headers: Headers, cuerpo: string, deps: DepsVideo = {}): Promise<{ status: number }> {
  const m = mundoDe(deps);
  const id = url.searchParams.get("t") ?? "";
  const secreto = url.searchParams.get("s") ?? "";
  // Ficha del envío (los avisos de envíos hechos antes de existir la ficha no la traen)
  const envio = url.searchParams.get("e") ?? undefined;
  // Primero lo que no cuesta: la forma del id, del secreto y de la ficha; luego la firma de fal; solo entonces Firestore
  if (!ID_TRABAJO.test(id) || !SECRETO.test(secreto) || (envio !== undefined && !ID_TRABAJO.test(envio))) return { status: 404 };
  if (!(await m.fal.verificar(headers, cuerpo, m.ahora))) return { status: 401 };
  const t = await m.videos.getTrabajo(id);
  if (!t || !igual(secreto, t.secreto)) return { status: 404 };

  let aviso: { request_id?: unknown; status?: unknown; payload?: unknown; error?: unknown; payload_error?: unknown };
  try {
    aviso = JSON.parse(cuerpo) as typeof aviso;
  } catch {
    return { status: 200 };
  }
  const requestId = typeof aviso.request_id === "string" ? aviso.request_id : (headers.get("x-fal-webhook-request-id") ?? undefined);
  // Repetido, de un envío viejo o de un trabajo ya resuelto: nada que hacer
  if (t.estado !== "enviado" || t.envio !== envio || (t.falRequestId && requestId !== t.falRequestId)) return { status: 200 };

  const video = aviso.status === "OK" ? videoDe(aviso.payload) : null;
  if (video) {
    try {
      await completar(m, t, video.videoUrl, requestId);
    } catch (e) {
      console.error(`Video con IA: no se pudo guardar el clip del trabajo ${t.id} (${motivo(e)}).`);
      return { status: 500 };
    }
  } else {
    const dicho = typeof aviso.error === "string" ? aviso.error : typeof aviso.payload_error === "string" ? aviso.payload_error : "";
    await reintentarOFallar(m, await m.store.getConfig(), t, requestId, motivo(new Error(dicho || "fal.ai terminó sin entregar el video")));
  }
  // Se liberó un lugar: que salga el siguiente de la fila
  try {
    await despacharCon(m);
  } catch (e) {
    console.error(`Video con IA: el despacho después del aviso falló (${motivo(e)}).`);
  }
  return { status: 200 };
}

// Estado de las tomas de un video, para quien es del negocio. Se consulta cada 10-30 s mientras se
// espera: cada lectura de Firestore cuenta (el plan gratis se comparte con NOVA). Normalmente lee el
// usuario, la configuración y las tomas; la fila y el gasto solo si alguna espera turno. Solo empuja la
// fila si una de mis tomas lleva demasiado sin aviso, o espera turno hace más de un minuto y hoy hay cupo;
// y como mucho una vez por minuto entre todos.
const CANDADO_CONSULTA = "despacho_consulta";
const MS_CONSULTA = 60_000;
const MAX_LUGAR = 50;
export async function consultar(
  uid: string,
  ids: string[],
  deps: DepsVideo = {},
): Promise<{ ok: true; trabajos: TrabajoPublico[]; topeHoy: boolean } | Falla> {
  if (!uid) return falla(401, "Inicia sesión para continuar.");
  if (ids.length < 1 || ids.length > MAX_CONSULTA || ids.some((i) => typeof i !== "string" || !i || i.length > 80)) {
    return falla(400, "Consulta no válida.");
  }
  // Ids que no tienen la forma de los nuestros se ignoran, sin tocar Firestore
  ids = ids.filter((i) => ID_TRABAJO.test(i));
  if (ids.length === 0) return { ok: true, trabajos: [], topeHoy: false };
  const m = mundoDe(deps);
  const usuario = await m.store.getUsuario(uid);
  if (!usuario) return falla(403, "Crea tu cuenta para empezar.");
  const mios = (await m.videos.listarTrabajos(ids)).filter((t) => t.negocioId === usuario.negocioId);
  const enFila = mios.some((t) => t.estado === "en_fila");
  const generando = mios.some((t) => t.estado === "enviado");
  const cfg = enFila || generando ? await m.store.getConfig() : null;
  // Primero el tope de hoy (si alguna espera turno): decide si vale la pena empujar la fila
  let topeHoy = false;
  if (cfg && enFila) {
    const gasto = await m.videos.getGasto(diaChicago(m.ahora));
    topeHoy = mios.some((t) => t.estado === "en_fila" && gasto + costoTomaCentavos(cfg, t.nivel) > topeDe(cfg, t.prioridad));
  }
  if (cfg) {
    const viejo = m.ahora - cfg.videoIa.minutosAtorado * 60_000;
    const atorada = mios.some((t) => t.estado === "enviado" && (t.enviado ?? t.actualizado) <= viejo);
    // Una que espera turno hace más de un minuto con cupo hoy: sin respaldo (versión de prueba) nadie más la empuja
    const esperando = !topeHoy && mios.some((t) => t.estado === "en_fila" && t.actualizado <= m.ahora - MS_CONSULTA);
    // Al tope de hoy no se empuja nada desde aquí (sale mañana; el respaldo y los avisos siguen)
    if (!topeHoy && (atorada || esperando)) {
      try {
        // Este candado no se suelta: vence solo al minuto, así frena a todos los servidores
        if (await m.videos.tomarCandado(CANDADO_CONSULTA, MS_CONSULTA, m.ahora)) await despacharCon(m, cfg);
      } catch (e) {
        console.error(`Video con IA: el despacho al consultar falló (${motivo(e)}).`);
      }
      // Lo que cambió se ve en la siguiente consulta (no se vuelven a leer mis tomas)
    }
  }
  // El lugar en la fila solo si hoy hay cupo (al tope basta con decirlo; leer la fila cuesta)
  const fila = enFila && !topeHoy ? await m.videos.trabajosEnFila(MAX_LUGAR) : [];
  const trabajos = mios.map((t): TrabajoPublico => {
    const r: TrabajoPublico = { id: t.id, estado: t.estado };
    if (t.estado === "en_fila" && !topeHoy) r.lugar = fila.findIndex((f) => f.id === t.id) + 1 || fila.length + 1;
    if (t.estado === "listo" && t.clipKey && clipVencido(t.clipKey, t.clipCreado ?? t.actualizado, m.ahora)) r.vencido = true;
    else if (t.estado === "listo" && t.clipKey && m.r2) r.clipUrl = m.r2.firmar("GET", t.clipKey, SEGUNDOS_ENLACE);
    if (t.desdeCache) r.desdeCache = true;
    return r;
  });
  return { ok: true, trabajos, topeHoy };
}

// «Mis tomas con IA»: las tomas listas del negocio, traídas de la nube (R2), de la más nueva a la más vieja.
// Sirven en cualquier aparato y dirección: no dependen de la Galería del navegador.
// vence: solo las de la prueba gratis (R2 borra demo/ a los 30 días). vencidas: cuántas ya se borraron.
// porGuardar: clips de un administrador que faltan por pasar a la carpeta permanente (la pantalla vuelve a consultar).
export type TomaMia = { id: string; fecha: number; movimiento: string; clipUrl: string; vence?: number; descripcion?: string };
const MAX_LEER_TOMAS = 1000;
const MAX_MIS_TOMAS = 200;
const RESCATES_POR_CONSULTA = 3;
const VIDA_R2_DEMO_MS = 30 * 24 * 60 * 60 * 1000;

export async function misTomas(
  sesion: SesionVerificada,
  deps: DepsVideo = {},
): Promise<{ ok: true; tomas: TomaMia[]; vencidas: number; porGuardar: number } | Falla> {
  if (!cuentasActivas()) return falla(503, "Los videos con IA necesitan una cuenta de Studio.");
  const m = mundoDe(deps);
  if (!m.r2) return falla(503, SIN_ALMACEN);
  const usuario = await m.store.getUsuario(sesion.uid);
  if (!usuario) return falla(403, "Crea tu cuenta para empezar.");
  const listas = (await m.videos.trabajosDeNegocio(usuario.negocioId, MAX_LEER_TOMAS)).filter((t) => t.estado === "listo" && t.clipKey);
  // Las copias del caché comparten clip: un grupo por clip, representado por la toma original (la más vieja)
  const grupos = new Map<string, TrabajoVideo[]>();
  for (const t of listas) grupos.set(t.clipKey!, [...(grupos.get(t.clipKey!) ?? []), t]);
  const fechaDe = (t: TrabajoVideo) => t.clipCreado ?? t.actualizado;
  let vencidas = 0;
  let vigentes: { clipKey: string; original: TrabajoVideo; todas: TrabajoVideo[] }[] = [];
  for (const [clipKey, todas] of grupos) {
    const original = todas.reduce((a, b) => (b.creado < a.creado ? b : a));
    if (clipVencido(clipKey, fechaDe(original), m.ahora)) vencidas += 1;
    else vigentes.push({ clipKey, original, todas });
  }
  vigentes.sort((a, b) => fechaDe(b.original) - fechaDe(a.original) || a.original.id.localeCompare(b.original.id));

  // Un administrador no pierde lo que ya pagó: sus clips de demo/ pasan a la carpeta permanente, pocos por consulta
  let porGuardar = 0;
  if (esCorreoAdmin(sesion.email, sesion.emailVerified)) {
    const enDemo = vigentes.filter((g) => g.clipKey.startsWith("demo/"));
    let fallaron = 0;
    for (const g of enDemo.slice(0, RESCATES_POR_CONSULTA)) {
      const nueva = g.clipKey.slice("demo/".length);
      try {
        await m.r2.subir(m.r2.firmar("GET", g.clipKey, 300), nueva, "video/mp4");
        await m.videos.moverClip(g.todas.map((t) => t.id), nueva);
        for (const llave of new Set(g.todas.map((t) => t.cacheLlave))) await m.videos.guardarCache(llave, nueva, fechaDe(g.original));
        g.clipKey = nueva;
      } catch (e) {
        fallaron += 1;
        console.error(`Video con IA: no se pudo pasar el clip de la toma ${g.original.id} a la carpeta permanente (${motivo(e)}).`);
      }
    }
    // Si algo falló no se pide repetir (evita un bucle); la próxima visita lo intenta otra vez
    porGuardar = fallaron ? 0 : Math.max(0, enDemo.length - RESCATES_POR_CONSULTA);
  }
  vigentes = vigentes.slice(0, MAX_MIS_TOMAS);
  const tomas = vigentes.map((g): TomaMia => {
    const r: TomaMia = { id: g.original.id, fecha: fechaDe(g.original), movimiento: g.original.movimiento, clipUrl: m.r2!.firmar("GET", g.clipKey, SEGUNDOS_ENLACE) };
    if (g.clipKey.startsWith("demo/")) r.vence = fechaDe(g.original) + VIDA_R2_DEMO_MS;
    const descripcion = g.original.descripcion || g.todas.find((t) => t.descripcion)?.descripcion;
    if (descripcion) r.descripcion = descripcion;
    return r;
  });
  return { ok: true, tomas, vencidas, porGuardar };
}

// Resumen para el panel de administrador: gasto de hoy, cómo va la fila y los últimos fallos con su motivo.
export async function resumenVideo(
  adminEmail: string,
  emailVerified: boolean,
  deps: DepsVideo = {},
): Promise<
  | {
      ok: true;
      encendido: boolean;
      gastoHoyCentavos: number;
      topeCentavos: number; // el que manda hoy
      topeGuardadoCentavos: number; // el del panel
      topeDeEntorno: boolean; // true si VIDEO_IA_TOPE_CENTAVOS manda sobre el del panel
      tomasPorNegocioDia: number;
      enProceso: number;
      enFila: number;
      fallos: { fecha: number; negocio: string; motivo: string }[];
    }
  | Falla
> {
  if (!esCorreoAdmin(adminEmail, emailVerified)) return falla(403, "No tienes permiso para el panel de administrador.", "NO_ADMIN");
  const m = mundoDe(deps);
  const cfg = await m.store.getConfig();
  const SEMANA = 7 * 24 * 60 * 60 * 1000;
  const [gasto, enProceso, enFila, recientes] = await Promise.all([
    m.videos.getGasto(diaChicago(m.ahora)),
    m.videos.contarEnviados(),
    m.videos.contarEnFila(),
    m.videos.trabajosDesde(m.ahora - SEMANA, 200),
  ]);
  const fallidos = recientes.filter((t) => t.estado === "fallo").slice(0, 10);
  const nombres = new Map<string, string>();
  for (const id of new Set(fallidos.map((t) => t.negocioId))) nombres.set(id, (await m.store.getNegocio(id))?.nombre ?? id);
  return {
    ok: true,
    encendido: m.encendido && !!m.r2,
    gastoHoyCentavos: gasto,
    topeCentavos: topeDiario(cfg),
    topeGuardadoCentavos: cfg.videoIa.topeDiarioCentavos,
    topeDeEntorno: topeDeEntorno() !== null,
    tomasPorNegocioDia: cfg.videoIa.tomasPorNegocioDia,
    enProceso,
    enFila,
    fallos: fallidos.map((t) => ({ fecha: t.actualizado, negocio: nombres.get(t.negocioId) ?? t.negocioId, motivo: t.error ?? "Sin detalle" })),
  };
}

// El administrador cambia el tope de gasto del día (centavos) y el límite de tomas por cliente al día.
export async function ajustarVideo(
  adminEmail: string,
  emailVerified: boolean,
  cuerpo: unknown,
  deps: DepsVideo = {},
): Promise<{ ok: true; topeCentavos: number; tomasPorNegocioDia: number } | Falla> {
  if (!esCorreoAdmin(adminEmail, emailVerified)) return falla(403, "No tienes permiso para el panel de administrador.", "NO_ADMIN");
  const c = (cuerpo ?? {}) as { topeDiarioCentavos?: unknown; tomasPorNegocioDia?: unknown };
  const entero = (v: unknown, min: number, max: number) => typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;
  // De $1 a $1,000 al día; de 1 a 500 tomas por cliente
  if (!entero(c.topeDiarioCentavos, 100, 100_000)) return falla(400, "El tope del día va de $1 a $1,000.");
  if (!entero(c.tomasPorNegocioDia, 1, 500)) return falla(400, "El límite por cliente va de 1 a 500 tomas al día.");
  const m = mundoDe(deps);
  const cfg = await m.store.getConfig();
  const videoIa = { ...cfg.videoIa, topeDiarioCentavos: c.topeDiarioCentavos as number, tomasPorNegocioDia: c.tomasPorNegocioDia as number };
  await m.store.guardarConfig({ videoIa });
  // El tope que manda (si VIDEO_IA_TOPE_CENTAVOS está puesta, es el de esa variable)
  return { ok: true, topeCentavos: topeDiario({ ...cfg, videoIa }), tomasPorNegocioDia: videoIa.tomasPorNegocioDia };
}
