import { tablasDePlanes, type TablasDePlanes } from "./planes-tabla";
import "server-only";
import { firestoreStore, type AccountStore, type Usuario } from "./account-store";
import { stripeModoLive } from "./stripe-server";
import { cifrarClave, descifrarClave, llaveDeEntorno } from "./cifrado";
import { probarCloudflare, type Check } from "./probar-cloudflare";
import { VERSION_LEGAL } from "./legal";
import { huellaCorreo } from "./huella";
import {
  estadoEfectivo,
  inicioMesSiguienteChicago,
  mesChicago,
  MES_GRATIS,
  pasarATarjetaDisponible,
  type Contador,
  type Efectivo,
  type Herramienta,
  type Negocio,
  type PaqueteId,
  type Saldo, esPlanPago, esProOMas } from "./plans";

// Lo que hacen las rutas /api/cuenta. Son funciones sin Request/Response para poder probarlas;
// las rutas solo verifican la sesión y las envuelven.

// stripeLive: modo de las claves de Stripe (si no se pasa, se mira STRIPE_SECRET_KEY).
export type DepsCuenta = { store?: AccountStore; now?: number; stripeLive?: boolean; secretoHuella?: string };
const modo = (deps: DepsCuenta) => ({ stripeLive: deps.stripeLive ?? stripeModoLive() });

export type Falla = { ok: false; status: number; error: string; codigo?: string };
const falla = (status: number, error: string, codigo?: string): Falla =>
  codigo ? { ok: false, status, error, codigo } : { ok: false, status, error };

const CEROS: Record<Contador, number> = { textos: 0, imagenes: 0, voces: 0, subtitulos: 0, tomas_ia: 0, minutos_nova: 0 };

// Solo cuenta como admin quien confirmó su correo: Firebase deja registrar un correo ajeno sin confirmar.
export function esCorreoAdmin(email: string, emailVerified: boolean): boolean {
  if (!emailVerified) return false;
  const lista = (process.env.STUDIO_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  return lista.includes(email.trim().toLowerCase());
}

export type PersonaEquipo = { uid: string; email: string; esDueno: boolean };

export type EstadoCuenta =
  | { usuario: null; esAdmin: boolean }
  | {
      usuario: Usuario;
      negocio: Negocio;
      efectivo: Efectivo;
      herramientas: Herramienta[];
      limites: Record<Contador, number>;
      uso: Record<Contador, number>; // del mes
      saldo: Saldo; // paquetes comprados (no vencen)
      reinicio: number; // ms: cuando los contadores del mes vuelven a cero
      tomasPorDia: number; // lo más que se puede generar de video con IA en un día
      paquetes: { id: PaqueteId; monto: number; contenido: Saldo }[]; // los que el plan puede comprar
      esAdmin: boolean;
      esDueno: boolean;
      precios: { basico: number; pro: number; premium: number };
      // Qué incluye cada plan (NOVA y lo demás de Studio), ya en tablas: para la pantalla «Planes»
      tablasPlanes: TablasDePlanes;
      // Solo el dueño: puede pasar de pago a mano a tarjeta (fecha = primer cobro, en ms; precio en USD).
      pasarATarjeta: { fecha: number; precio: number } | null;
      // Solo lo ve el dueño. Las invitaciones y la lista de personas solo vienen si se piden
      // (GET /api/cuenta?equipo=1).
      equipo?: { miembros: number; invitaciones?: string[]; personas?: PersonaEquipo[] };
      // Cuenta de Cloudflare propia del negocio (para todos los del negocio). Nunca el token ni el
      // Account ID completo. legible: false si la llave falta o cambió (hay que reconectar).
      iaPropia: { cuentaFin: string; conectada: number; legible: boolean } | null;
    };

// llave: la de cifrado de las claves (si no se pasa, STUDIO_CLAVES_SECRETO; null = no hay).
type ConLlave = { llave?: Buffer | null };
const llaveDe = (deps: ConLlave) => (deps.llave !== undefined ? deps.llave : llaveDeEntorno());

export async function obtenerCuenta(
  uid: string,
  email: string,
  emailVerified: boolean,
  deps: DepsCuenta & ConLlave = {},
  opciones: { equipo?: boolean } = {},
): Promise<EstadoCuenta> {
  const store = deps.store ?? firestoreStore();
  const ahora = deps.now ?? Date.now();
  const esAdmin = esCorreoAdmin(email, emailVerified);

  const usuario = await store.getUsuario(uid);
  if (!usuario) return { usuario: null, esAdmin };
  const negocio = await store.getNegocio(usuario.negocioId);
  if (!negocio) return { usuario: null, esAdmin };

  const cfg = await store.getConfig();
  const efectivo = estadoEfectivo(negocio, ahora, modo(deps));
  const plan = efectivo.plan;
  const uso = await store.getUso(negocio.id, mesChicago(ahora));
  // En Gratis los minutos de NOVA son una sola vez (lib/plans.ts, mesDeUso): se leen de su cuenta aparte
  if (plan === "gratis") uso.minutos_nova = (await store.getUso(negocio.id, MES_GRATIS)).minutos_nova;
  const esDueno = negocio.duenoUid === uid;

  const cuenta: EstadoCuenta = {
    usuario,
    negocio,
    efectivo,
    herramientas: plan ? [...cfg.herramientas[plan]] : [],
    limites: plan ? { ...cfg.limitesMes[plan] } : { ...CEROS },
    uso,
    saldo: { ...negocio.paquetes },
    reinicio: inicioMesSiguienteChicago(ahora),
    tomasPorDia: cfg.videoIa.tomasPorNegocioDia,
    paquetes: efectivo.estado === "activo" && esPlanPago(plan)
      ? (Object.entries(cfg.paquetes) as [PaqueteId, (typeof cfg.paquetes)[PaqueteId]][])
          .filter(([, p]) => p.planes.includes(plan))
          .map(([id, p]) => ({ id, monto: p.monto, contenido: { ...p.contenido } }))
      : [],
    esAdmin,
    esDueno,
    precios: { basico: cfg.precios.basico.monto, pro: cfg.precios.pro.monto, premium: cfg.precios.premium.monto },
    tablasPlanes: tablasDePlanes(cfg),
    pasarATarjeta:
      esDueno &&
      negocio.plan &&
      negocio.pagadoHasta !== undefined &&
      cfg.precios[negocio.plan].stripePriceId && // sin precio de Stripe no se puede pagar con tarjeta
      pasarATarjetaDisponible(negocio, ahora)
        ? { fecha: negocio.pagadoHasta, precio: cfg.precios[negocio.plan].monto }
        : null,
    iaPropia: negocio.iaPropia
      ? {
          cuentaFin: negocio.iaPropia.cuentaFin,
          conectada: negocio.iaPropia.conectada,
          legible: await claveLegible(store, negocio.id, llaveDe(deps)),
        }
      : null,
  };
  if (esDueno) {
    // Las invitaciones pendientes y la lista de personas cuestan lecturas de más: solo cuando las pide «Mi cuenta»
    cuenta.equipo = opciones.equipo
      ? {
          miembros: negocio.miembros.length,
          invitaciones: await store.listarInvitaciones(negocio.id),
          personas: await personasDelEquipo(store, negocio, usuario),
        }
      : { miembros: negocio.miembros.length };
  }
  return cuenta;
}

// ¿La clave guardada se puede descifrar con la llave de hoy? (una lectura de más, solo si hay iaPropia)
async function claveLegible(store: AccountStore, negocioId: string, llave: Buffer | null): Promise<boolean> {
  if (!llave) return false;
  try {
    const doc = await store.leerClaveIA(negocioId);
    return !!doc && descifrarClave(doc, llave) !== null;
  } catch {
    return false;
  }
}

// Personas del negocio para «Mi equipo»: el dueño primero y el resto por correo.
// El dueño ya se leyó (es quien pide la cuenta): no se vuelve a leer.
async function personasDelEquipo(store: AccountStore, negocio: Negocio, dueno: Usuario): Promise<PersonaEquipo[]> {
  const personas = await Promise.all(
    negocio.miembros.map(async (uid): Promise<PersonaEquipo> => {
      const u = uid === dueno.uid ? dueno : await store.getUsuario(uid);
      return { uid, email: u?.email ?? "", esDueno: uid === negocio.duenoUid };
    }),
  );
  return personas.sort((a, b) => Number(b.esDueno) - Number(a.esDueno) || a.email.localeCompare(b.email));
}

export async function crearCuenta(
  uid: string,
  email: string,
  emailVerified: boolean,
  nombreNegocio: string,
  aceptaTerminos: boolean,
  deps: DepsCuenta = {},
): Promise<{ ok: true; usuario: Usuario } | Falla> {
  const store = deps.store ?? firestoreStore();
  const ahora = deps.now ?? Date.now();
  const correo = email.trim().toLowerCase();
  // Las cuentas nuevas (negocio propio o equipo) aceptan los Términos y la Política de privacidad
  // y guardan qué versión aceptaron. Quien ya tenía cuenta no se bloquea.
  const sinTerminos = () =>
    falla(400, "Acepta los Términos de servicio y la Política de privacidad para continuar.", "ACEPTAR_TERMINOS");
  const terminos = { version: VERSION_LEGAL, fecha: ahora };

  // Si ya tiene cuenta, se devuelve la que hay (no se crea otro negocio)
  const existente = await store.getUsuario(uid);
  if (existente) return { ok: true, usuario: existente };

  const cfg = await store.getConfig();

  // ¿Lo invitaron a un negocio con cupo?
  const inv = correo ? await store.getInvitacion(correo) : null;
  if (inv) {
    // Solo un correo confirmado puede ocupar el lugar de una invitación
    if (!emailVerified) {
      return falla(
        403,
        "Confirma tu correo para unirte al equipo. Te enviamos un enlace a tu correo.",
        "VERIFICAR_CORREO",
      );
    }
    if (aceptaTerminos !== true) return sinTerminos();
    // Solo se entra a un equipo de un negocio que hoy es Pro (si bajó a Básico, o está en prueba, no)
    const delEquipo = await store.getNegocio(inv.negocioId);
    const planEquipo = delEquipo ? estadoEfectivo(delEquipo, ahora, modo(deps)).plan : null;
    const esPro = esProOMas(planEquipo);
    const unido = esPro && (await store.unirMiembro(inv.negocioId, uid, planEquipo === "premium" ? cfg.personas.premium : cfg.personas.pro));
    if (unido) {
      const u: Usuario = { uid, email: correo, negocioId: inv.negocioId, rol: "miembro", creado: ahora, terminos };
      const creado = await store.crearUsuario(u);
      if (!creado) {
        const ya = await store.getUsuario(uid);
        // Perdió la carrera: si su usuario es de otro negocio, deshace el lugar que acababa de tomar
        if (ya && ya.negocioId !== inv.negocioId) await store.quitarMiembro(inv.negocioId, uid);
        return { ok: true, usuario: ya ?? u };
      }
      await store.borrarInvitacion(correo);
      return { ok: true, usuario: u };
    }
    // Sin cupo, el negocio ya no es Pro o ya no existe: sigue como persona nueva con su propio negocio
  }

  const nombre = (nombreNegocio ?? "").trim();
  if (nombre.length < 1 || nombre.length > 80) {
    return falla(400, "Escribe el nombre de tu negocio (máximo 80 caracteres).");
  }
  // La cuenta solo se crea con un correo confirmado (evita cuentas infinitas con correos inventados).
  if (!emailVerified) {
    return falla(
      403,
      "Confirma tu correo para empezar. Te enviamos un enlace a tu correo.",
      "VERIFICAR_CORREO",
    );
  }
  if (aceptaTerminos !== true) return sinTerminos();
  // Ya no hay prueba gratis (1 ene 2027): la cuenta nueva entra al plan Gratis y la prueba se paga una vez
  // (lib/stripe-api.ts, comprarPrueba). Por eso nace con la prueba ya vencida.
  // Id fijo por persona: un doble clic no puede producir dos negocios
  const idNegocio = `n_${uid}`;
  await store.crearNegocio(
    {
    nombre,
    duenoUid: uid,
    miembros: [uid],
    plan: "pro",
    estado: "prueba",
    pruebaHasta: ahora, // siempre: sin esto la prueba no vencería nunca
    origen: null,
    creado: ahora,
    actualizado: ahora,
    },
    idNegocio,
  );
  const u: Usuario = { uid, email: correo, negocioId: idNegocio, rol: "dueno", creado: ahora, terminos };
  const creado = await store.crearUsuario(u);
  if (!creado) return { ok: true, usuario: (await store.getUsuario(uid)) ?? u };
  return { ok: true, usuario: u };
}

const CORREO = /^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/;

export async function invitar(
  uid: string,
  email: string,
  deps: DepsCuenta = {},
): Promise<{ ok: true; email: string } | Falla> {
  const store = deps.store ?? firestoreStore();
  const ahora = deps.now ?? Date.now();

  const usuario = await store.getUsuario(uid);
  const negocio = usuario ? await store.getNegocio(usuario.negocioId) : null;
  if (!usuario || !negocio) return falla(403, "Crea tu cuenta para empezar.");
  if (negocio.duenoUid !== uid) return falla(403, "Solo el dueño del negocio puede invitar.");
  const planDelNegocio = estadoEfectivo(negocio, ahora, modo(deps)).plan;
  if (!esProOMas(planDelNegocio)) return falla(403, "Invitar a tu equipo es del plan Pro.");

  const correo = String(email ?? "").trim().toLowerCase();
  if (!CORREO.test(correo) || correo.length > 254) return falla(400, "Escribe un correo válido.");

  const cfg = await store.getConfig();
  const pendientes = await store.listarInvitaciones(negocio.id);
  if (pendientes.includes(correo) || (await store.getInvitacion(correo))) {
    return falla(400, "Esa persona ya está en tu equipo o ya tiene una invitación.");
  }
  const existente = await store.usuarioPorEmail(correo);
  if (existente) {
    return existente.negocioId === negocio.id
      ? falla(400, "Esa persona ya está en tu equipo o ya tiene una invitación.")
      : falla(400, "Esa persona ya tiene su propia cuenta en Studio.");
  }
  const topePersonas = planDelNegocio === "premium" ? cfg.personas.premium : cfg.personas.pro;
  if (negocio.miembros.length + pendientes.length >= topePersonas) {
    return falla(400, `Tu plan permite hasta ${topePersonas} personas.`);
  }

  await store.crearInvitacion(correo, { negocioId: negocio.id, invitadoPor: uid, creado: ahora });
  return { ok: true, email: correo };
}

export async function quitarMiembro(
  uid: string,
  miembroUid: string,
  deps: DepsCuenta = {},
): Promise<{ ok: true } | Falla> {
  const store = deps.store ?? firestoreStore();

  const usuario = await store.getUsuario(uid);
  const negocio = usuario ? await store.getNegocio(usuario.negocioId) : null;
  if (!usuario || !negocio) return falla(403, "Crea tu cuenta para empezar.");
  if (negocio.duenoUid !== uid) return falla(403, "Solo el dueño del negocio puede quitar personas.");
  if (miembroUid === uid) return falla(400, "No puedes quitarte a ti mismo del equipo.");
  // Solo gente de este negocio: nunca se toca a nadie de otro
  if (!negocio.miembros.includes(miembroUid)) return falla(404, "Esa persona no está en tu equipo.");

  await store.quitarMiembro(negocio.id, miembroUid);
  return { ok: true };
}

export async function cancelarInvitacion(
  uid: string,
  email: string,
  deps: DepsCuenta = {},
): Promise<{ ok: true } | Falla> {
  const store = deps.store ?? firestoreStore();

  const usuario = await store.getUsuario(uid);
  const negocio = usuario ? await store.getNegocio(usuario.negocioId) : null;
  if (!usuario || !negocio) return falla(403, "Crea tu cuenta para empezar.");
  if (negocio.duenoUid !== uid) return falla(403, "Solo el dueño del negocio puede cancelar invitaciones.");

  const correo = String(email ?? "").trim().toLowerCase();
  const inv = correo ? await store.getInvitacion(correo) : null;
  // Solo invitaciones de este negocio
  if (!inv || inv.negocioId !== negocio.id) return falla(404, "No encontramos esa invitación.");

  await store.borrarInvitacion(correo);
  return { ok: true };
}

// ---------- Clave de Cloudflare del negocio (solo el dueño) ----------

const SIN_LLAVE = "Falta configurar el guardado seguro de claves. Avísale a InnovationTECH.";

// Prueba la clave con la misma revisión de /api/cf-test y, si pasa, la guarda cifrada aparte.
// En el negocio solo quedan los últimos 4 del Account ID y la fecha. Nunca se devuelve el token.
export async function conectarClaveIA(
  uid: string,
  datos: { accountId: unknown; token: unknown },
  deps: DepsCuenta & ConLlave & { probar?: typeof probarCloudflare } = {},
): Promise<{ ok: true; cuentaFin: string } | (Falla & { checks?: Check[] })> {
  const store = deps.store ?? firestoreStore();
  const ahora = deps.now ?? Date.now();

  const usuario = await store.getUsuario(uid);
  const negocio = usuario ? await store.getNegocio(usuario.negocioId) : null;
  if (!usuario || !negocio) return falla(403, "Crea tu cuenta para empezar.");
  if (negocio.duenoUid !== uid) return falla(403, "Solo el dueño del negocio puede conectar la cuenta de Cloudflare.");

  const llave = llaveDe(deps);
  if (!llave) return falla(503, SIN_LLAVE);

  if (typeof datos.accountId !== "string" || typeof datos.token !== "string") {
    return falla(400, "Escribe tu Account ID y tu token de Cloudflare.");
  }
  const accountId = datos.accountId.trim();
  const token = datos.token.trim();
  if (!accountId || !token || accountId.length > 100 || token.length > 500) {
    return falla(400, "Escribe tu Account ID y tu token de Cloudflare.");
  }

  const prueba = await (deps.probar ?? probarCloudflare)(accountId, token);
  if (!prueba.ok) return { ...falla(400, "La clave no pasó la prueba."), checks: prueba.checks };

  const cuentaFin = accountId.slice(-4);
  await store.guardarClaveIA(negocio.id, cifrarClave({ accountId, token }, llave));
  await store.modificarNegocio(negocio.id, () => ({ iaPropia: { cuentaFin, conectada: ahora }, actualizado: ahora }));
  return { ok: true, cuentaFin };
}

// Borra la clave cifrada y lo visible en el negocio. Responde ok aunque no hubiera nada conectado.
export async function desconectarClaveIA(uid: string, deps: DepsCuenta = {}): Promise<{ ok: true } | Falla> {
  const store = deps.store ?? firestoreStore();
  const ahora = deps.now ?? Date.now();

  const usuario = await store.getUsuario(uid);
  const negocio = usuario ? await store.getNegocio(usuario.negocioId) : null;
  if (!usuario || !negocio) return falla(403, "Crea tu cuenta para empezar.");
  if (negocio.duenoUid !== uid) return falla(403, "Solo el dueño del negocio puede desconectar la cuenta de Cloudflare.");

  await store.borrarClaveIA(negocio.id);
  await store.modificarNegocio(negocio.id, (n) => (n.iaPropia ? { iaPropia: null, actualizado: ahora } : null));
  return { ok: true };
}
