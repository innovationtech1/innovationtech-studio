import type { PlanPago } from "@/lib/plans";
import "server-only";
import { FieldPath, FieldValue } from "firebase-admin/firestore";
import { colecciones } from "./colecciones";
import type { Cifrado } from "./cifrado";
import type { HiloSoporte, MensajeSoporte } from "./soporte";
import { quitarNegocio, type Idea } from "./ideas";
import type { Suscripcion } from "./avisos";
import { db } from "./firebase-server";
import {
  CAMPOS_BORRABLES,
  cantidadSegura,
  mezclarConfig,
  repartirReserva,
  sumarSaldo,
  type CambiosNegocio,
  type Contador,
  type Negocio,
  type PaqueteConfig,
  type PaqueteId,
  type PlanesConfig,
  type Saldo,
} from "./plans";

// Dónde se guardan las cuentas, los negocios y los contadores de uso.
// La interfaz permite cambiar Firestore por una versión falsa en las pruebas.

export type Usuario = {
  uid: string;
  email: string;
  negocioId: string;
  rol: "dueno" | "miembro";
  creado: number; // milisegundos
  // Versión de los Términos y la Política de privacidad (lib/legal.ts) que aceptó al crear su cuenta.
  // Las cuentas creadas antes de esto no la tienen.
  terminos?: { version: string; fecha: number };
};

export type Uso = Record<Contador, number>;

export interface AccountStore {
  getUsuario(uid: string): Promise<Usuario | null>;
  getNegocio(id: string): Promise<Negocio | null>;
  getConfig(): Promise<PlanesConfig>;
  // Reserva `unidades`: primero del contador del mes (hasta el tope) y lo que falte del saldo de
  // paquetes del negocio, todo en una sola transacción. Devuelve de dónde salió cada parte,
  // o null si no alcanza (o si el negocio no existe) y no cambia nada.
  reservarUso(negocioId: string, mes: string, c: Contador, unidades: number, tope: number): Promise<Reserva | null>;
  // Regresa cada parte a su lugar (por ejemplo, si la IA falló). El contador nunca baja de 0.
  devolverUso(negocioId: string, mes: string, c: Contador, r: Reserva): Promise<void>;

  // Cuentas y equipo. Los correos siempre se guardan y se buscan en minúsculas.
  // Con `id` crea el negocio con ese id solo si no existe (devuelve null si ya existía).
  crearNegocio(n: Omit<Negocio, "id">, id?: string): Promise<Negocio | null>;
  usuarioPorEmail(email: string): Promise<Usuario | null>;
  // Crea el usuario solo si no existe. Devuelve false si ya existía (no lo pisa).
  crearUsuario(u: Usuario): Promise<boolean>;
  getInvitacion(email: string): Promise<Invitacion | null>;
  crearInvitacion(email: string, inv: Invitacion): Promise<void>;
  borrarInvitacion(email: string): Promise<void>;
  listarInvitaciones(negocioId: string): Promise<string[]>;
  // Agrega a `uid` a los miembros (sin repetirlo). Si pasas `max` y el negocio ya está lleno, devuelve false.
  unirMiembro(negocioId: string, uid: string, max?: number): Promise<boolean>;
  // Saca a `uid` de los miembros y borra su usuario (para que pueda crear su propio negocio),
  // pero solo si ese usuario pertenece a este negocio; si no, deja su usuario intacto.
  quitarMiembro(negocioId: string, uid: string): Promise<void>;
  // Contadores del mes (AAAA-MM; ceros si todavía no hay).
  getUso(negocioId: string, mes: string): Promise<Uso>;

  // Panel del administrador
  // Todos los negocios, del más nuevo al más viejo (son pocas decenas: sin paginar).
  listarNegocios(): Promise<Negocio[]>;
  // Cambia solo los campos dados (el id no se toca).
  actualizarNegocio(id: string, cambios: Partial<Negocio>): Promise<void>;
  registrarPagoManual(p: PagoManual): Promise<void>;
  // Pagos a mano de un negocio, del más reciente al más viejo.
  listarPagosManuales(negocioId: string): Promise<PagoManual[]>;
  // Historial de paquetes agregados o quitados a mano. Del más reciente al más viejo.
  registrarMovimiento(m: MovimientoPaquete): Promise<void>;
  listarMovimientos(negocioId: string): Promise<MovimientoPaquete[]>;

  // Stripe
  // Mezcla `parcial` con la configuración guardada (no borra lo que no venga).
  guardarConfig(parcial: ConfigParcial): Promise<void>;
  // El negocio que tiene ese cliente de Stripe (stripe.customerId), o null.
  negocioPorCustomer(customerId: string): Promise<Negocio | null>;
  // Lee el negocio y guarda lo que devuelva `fn` sin que otra petición se meta en medio.
  // Si `fn` devuelve null no guarda nada. Con `eventoId` (aviso de Stripe) la marca de «ya procesado»
  // se guarda en la MISMA transacción que el cambio: o se guardan los dos o ninguno. Así un aviso
  // repetido no se aplica dos veces y uno que falló a medias sí se aplica en el reintento.
  // Devuelve "duplicado" si ese aviso ya estaba marcado y "no_existe" si no hay negocio.
  modificarNegocio(
    id: string,
    // null en un campo borrable (p. ej. manualSiguiente) lo borra (ver CAMPOS_BORRABLES)
    fn: (n: Negocio) => CambiosNegocio | null,
    opciones?: { eventoId?: string },
  ): Promise<ResultadoModificar>;

  // Clave de Cloudflare del negocio, ya cifrada (ver lib/cifrado.ts). Un documento por negocio.
  guardarClaveIA(negocioId: string, x: Cifrado): Promise<void>;
  leerClaveIA(negocioId: string): Promise<Cifrado | null>;
  borrarClaveIA(negocioId: string): Promise<void>;

  // ---------- Borrar cuenta (lib/borrar-cuenta.ts) ----------
  // Borra el negocio y lo que cuelga de él: contadores de uso, invitaciones y la clave de Cloudflare.
  // Los pagos a mano y los movimientos de paquetes NO se borran (se conservan por ley).
  borrarNegocio(negocioId: string): Promise<void>;
  // Borra el usuario solo si pertenece a ese negocio.
  borrarUsuario(uid: string, negocioId: string): Promise<void>;
  // Anotación de una cuenta borrada (sin nombre ni correo) para el administrador.
  anotarBorrado(b: CuentaBorrada): Promise<void>;
  listarBorrados(): Promise<CuentaBorrada[]>; // del más reciente al más viejo
  // Huella del correo de quien ya usó su prueba gratis y borró su cuenta (no es el correo).
  guardarHuella(huella: string, fecha: number): Promise<void>;
  tieneHuella(huella: string): Promise<boolean>;

  // ---------- Sugerencias y ayuda (lib/soporte-api.ts) ----------
  // La imagen (data URL) se guarda aparte del mensaje: solo se lee cuando alguien la abre.
  soporteAgregar(m: MensajeSoporte, imagen?: string): Promise<void>;
  soporteMensajes(negocioId: string): Promise<MensajeSoporte[]>; // del más viejo al más nuevo
  soporteImagen(id: string): Promise<{ negocioId: string; imagen: string } | null>;
  soporteHilo(negocioId: string): Promise<HiloSoporte | null>;
  soporteGuardarHilo(h: HiloSoporte): Promise<void>;
  soporteHilos(): Promise<HiloSoporte[]>; // el más reciente primero
  soporteBorrarHilo(negocioId: string): Promise<void>; // mensajes, imágenes y resumen de ese negocio
  soporteIdeasEscritas(): Promise<MensajeSoporte[]>; // todos los mensajes de tipo «idea» de los clientes

  // ---------- Ideas más pedidas (lib/ideas-api.ts) ----------
  ideasListar(): Promise<Idea[]>;
  ideasGuardar(ideas: Idea[]): Promise<void>; // crea o reemplaza cada una
  ideasBorrar(ids: string[]): Promise<void>;

  // ---------- Avisos al teléfono (lib/avisos-api.ts) ----------
  pushGuardar(s: Suscripcion): Promise<void>;
  pushDeUsuario(uid: string): Promise<Suscripcion[]>;
  pushDeNegocio(negocioId: string): Promise<Suscripcion[]>;
  pushTodas(): Promise<Suscripcion[]>;
  pushBorrar(ids: string[]): Promise<void>;
  pushClaves(): Promise<{ publica: string; privada: string } | null>;
  /** Guarda las llaves solo si no había; devuelve las que quedaron. */
  pushGuardarClaves(c: { publica: string; privada: string }): Promise<{ publica: string; privada: string }>;
}

export type CuentaBorrada = {
  negocioId: string;
  fecha: number;
  customerId?: string; // para encontrar sus pagos en Stripe
  personas: number; // cuántas personas tenía el negocio
  pendientes: string[]; // lo que no se pudo borrar solo y hay que revisar a mano
};

// De dónde salió lo reservado: del contador del mes o del saldo de paquetes.
export type Reserva = { delMes: number; delSaldo: number };

export type MovimientoPaquete = {
  id: string;
  negocioId: string;
  tipo: "agregar" | "quitar";
  paquete?: PaqueteId;
  cantidades: Saldo;
  metodo?: PagoManual["metodo"];
  nota?: string;
  registradoPor: string; // correo del administrador
  fecha: number; // ms
};

export type ResultadoModificar = "ok" | "duplicado" | "no_existe";

// Configuración parcial para guardarConfig: cada precio puede venir incompleto.
export type ConfigParcial = Omit<Partial<PlanesConfig>, "precios" | "paquetes"> & {
  precios?: Partial<Record<PlanPago, Partial<PlanesConfig["precios"]["basico"]>>>;
  paquetes?: Partial<Record<PaqueteId, Partial<PaqueteConfig>>>;
};

export type PagoManual = {
  id: string;
  negocioId: string;
  plan: PlanPago;
  monto: number;
  metodo: "efectivo" | "zelle" | "cashapp" | "otro";
  hasta: number; // hasta cuándo quedó pagado (ms)
  nota?: string;
  registradoPor: string; // correo del administrador
  fecha: number; // cuándo se registró (ms)
};

export type Invitacion = { negocioId: string; invitadoPor: string; creado: number };

// Los nombres de las colecciones están en lib/colecciones.ts (con el prefijo configurable).

export const idUso = (negocioId: string, mes: string) => `${negocioId}_${mes}`;

// Lo que se manda a Firestore en un update: no acepta undefined (se quitan, también dentro de
// stripe), y null en un campo borrable (CAMPOS_BORRABLES) se convierte en FieldValue.delete().
// La base en memoria hace lo mismo con aplicarCambios.
export function datosParaFirestore(c: CambiosNegocio): Record<string, unknown> {
  const fuera = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));
  const limpio = fuera(c);
  if (c.stripe) limpio.stripe = fuera(c.stripe);
  for (const k of CAMPOS_BORRABLES) if (limpio[k] === null) limpio[k] = FieldValue.delete();
  return limpio;
}

const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);

// La configuración de planes casi no cambia y se lee en cada pedido: se guarda en memoria 60 s
// (en cada servidor por separado) para cuidar las lecturas gratis de Firestore.
export const CONFIG_DURA = 60_000;
let configCache: { coleccion: string; hasta: number; valor: PlanesConfig } | null = null;

// Devuelve la configuración guardada en memoria si tiene menos de 60 s; si no, la lee con `leer`.
// Se separa de Firestore para poder probarla.
export async function configConCache(
  coleccion: string,
  leer: () => Promise<PlanesConfig>,
  ahora = Date.now(),
): Promise<PlanesConfig> {
  if (configCache && configCache.coleccion === coleccion && ahora < configCache.hasta) {
    return structuredClone(configCache.valor);
  }
  const valor = await leer();
  configCache = { coleccion, hasta: ahora + CONFIG_DURA, valor };
  return structuredClone(valor);
}
export function olvidarConfig() {
  configCache = null;
}

// Implementación real con Firestore. No toca Firestore hasta que se usa un método.
export function firestoreStore(): AccountStore {
  const C = colecciones();
  const COL_USUARIOS = C.usuarios;
  const COL_NEGOCIOS = C.negocios;
  const COL_USO = C.uso;
  const COL_INVITACIONES = C.invitaciones;
  const COL_CONFIG = C.config;
  const COL_PAGOS_MANUALES = C.pagosManuales;
  const COL_STRIPE_EVENTOS = C.stripeEventos;
  const COL_MOVIMIENTOS = C.movimientosPaquetes;
  const COL_CLAVES_IA = C.clavesIa;
  return {
    async getUsuario(uid) {
      const s = await db().collection(COL_USUARIOS).doc(uid).get();
      return s.exists ? ({ ...(s.data() as Omit<Usuario, "uid">), uid: s.id } as Usuario) : null;
    },

    async getNegocio(id) {
      const s = await db().collection(COL_NEGOCIOS).doc(id).get();
      return s.exists ? ({ ...(s.data() as Omit<Negocio, "id">), id: s.id } as Negocio) : null;
    },

    async getConfig() {
      return configConCache(COL_CONFIG, async () => {
        const s = await db().collection(COL_CONFIG).doc("planes").get();
        return mezclarConfig(s.exists ? (s.data() as Partial<PlanesConfig>) : null);
      });
    },

    async reservarUso(negocioId, mes, c, unidades, tope) {
      const refUso = db().collection(COL_USO).doc(idUso(negocioId, mes));
      const refNegocio = db().collection(COL_NEGOCIOS).doc(negocioId);
      // Transacción: se leen el contador y el saldo, y se guardan juntos o no se guarda nada
      return db().runTransaction(async (t): Promise<Reserva | null> => {
        // En una transacción se lee todo antes de escribir.
        // Para cuidar las lecturas gratis, el negocio (su saldo) solo se lee si lo del mes no alcanza.
        const u = await t.get(refUso);
        const usado = numero(u.data()?.[c]);
        const soloMes = repartirReserva(usado, tope, 0, unidades);
        if (soloMes) {
          t.set(refUso, { [c]: usado + soloMes.delMes }, { merge: true });
          return soloMes;
        }
        const n = await t.get(refNegocio);
        if (!n.exists) return null;
        const paquetes = (n.data() as Negocio).paquetes;
        const r = repartirReserva(usado, tope, cantidadSegura(paquetes?.[c]), unidades);
        if (!r) return null;
        if (r.delMes > 0) t.set(refUso, { [c]: usado + r.delMes }, { merge: true });
        if (r.delSaldo > 0) t.update(refNegocio, { paquetes: sumarSaldo(paquetes, { [c]: r.delSaldo }, -1) });
        return r;
      });
    },

    async devolverUso(negocioId, mes, c, r) {
      const refUso = db().collection(COL_USO).doc(idUso(negocioId, mes));
      const refNegocio = db().collection(COL_NEGOCIOS).doc(negocioId);
      await db().runTransaction(async (t) => {
        // Se lee todo antes de escribir, y solo lo que hay que regresar (mes, saldo o los dos)
        const [u, n] = await Promise.all([r.delMes > 0 ? t.get(refUso) : null, r.delSaldo > 0 ? t.get(refNegocio) : null]);
        if (u?.exists) {
          t.update(refUso, { [c]: Math.max(0, numero(u.data()?.[c]) - r.delMes) }); // nunca debajo de 0
        }
        if (n?.exists) {
          t.update(refNegocio, { paquetes: sumarSaldo((n.data() as Negocio).paquetes, { [c]: r.delSaldo }, 1) });
        }
      });
    },

    async crearNegocio(n, id) {
      const col = db().collection(COL_NEGOCIOS);
      const ref = id ? col.doc(id) : col.doc();
      if (!id) {
        await ref.set(n);
        return { ...n, id: ref.id };
      }
      try {
        // create() falla si ya existe: un doble clic no produce dos negocios
        await ref.create(n);
        return { ...n, id: ref.id };
      } catch (e) {
        if ((e as { code?: unknown }).code === 6) return null; // ALREADY_EXISTS
        throw e;
      }
    },

    async usuarioPorEmail(email) {
      const q = await db()
        .collection(COL_USUARIOS)
        .where("email", "==", email.toLowerCase())
        .limit(1)
        .get();
      const d = q.docs[0];
      return d ? ({ ...(d.data() as Omit<Usuario, "uid">), uid: d.id } as Usuario) : null;
    },

    async crearUsuario(u) {
      const { uid, ...datos } = u;
      try {
        // create() falla si el documento ya existe: dos peticiones a la vez no duplican
        await db().collection(COL_USUARIOS).doc(uid).create({ ...datos, email: datos.email.toLowerCase() });
        return true;
      } catch (e) {
        if ((e as { code?: unknown }).code === 6) return false; // ALREADY_EXISTS
        throw e;
      }
    },

    async getInvitacion(email) {
      const s = await db().collection(COL_INVITACIONES).doc(email.toLowerCase()).get();
      return s.exists ? (s.data() as Invitacion) : null;
    },

    async crearInvitacion(email, inv) {
      await db().collection(COL_INVITACIONES).doc(email.toLowerCase()).set(inv);
    },

    async borrarInvitacion(email) {
      await db().collection(COL_INVITACIONES).doc(email.toLowerCase()).delete();
    },

    async listarInvitaciones(negocioId) {
      const q = await db().collection(COL_INVITACIONES).where("negocioId", "==", negocioId).get();
      return q.docs.map((d) => d.id).sort();
    },

    async unirMiembro(negocioId, uid, max) {
      const ref = db().collection(COL_NEGOCIOS).doc(negocioId);
      return db().runTransaction(async (t) => {
        const s = await t.get(ref);
        if (!s.exists) return false;
        const miembros = ((s.data() as Negocio).miembros ?? []) as string[];
        if (miembros.includes(uid)) return true;
        if (max !== undefined && miembros.length >= max) return false;
        t.update(ref, { miembros: [...miembros, uid], actualizado: Date.now() });
        return true;
      });
    },

    async quitarMiembro(negocioId, uid) {
      const refN = db().collection(COL_NEGOCIOS).doc(negocioId);
      const refU = db().collection(COL_USUARIOS).doc(uid);
      await db().runTransaction(async (t) => {
        const u = await t.get(refU);
        t.update(refN, { miembros: FieldValue.arrayRemove(uid), actualizado: Date.now() });
        // Solo se borra el usuario si de verdad es de este negocio
        if (u.exists && u.data()?.negocioId === negocioId) t.delete(refU);
      });
    },

    async getUso(negocioId, mes) {
      const s = await db().collection(COL_USO).doc(idUso(negocioId, mes)).get();
      const d = s.data() ?? {};
      return {
        textos: numero(d.textos),
        imagenes: numero(d.imagenes),
        voces: numero(d.voces),
        subtitulos: numero(d.subtitulos),
        tomas_ia: numero(d.tomas_ia),
        minutos_nova: numero(d.minutos_nova),
      };
    },

    async listarNegocios() {
      const q = await db().collection(COL_NEGOCIOS).get();
      return q.docs
        .map((d) => ({ ...(d.data() as Omit<Negocio, "id">), id: d.id }) as Negocio)
        .sort((a, b) => b.creado - a.creado);
    },

    async actualizarNegocio(id, cambios) {
      const { id: _id, ...datos } = cambios; // el id nunca se guarda dentro del documento
      void _id;
      await db().collection(COL_NEGOCIOS).doc(id).update(datos);
    },

    async registrarPagoManual(p) {
      const { id, ...datos } = p;
      // Firestore no acepta valores undefined
      const limpio = Object.fromEntries(Object.entries(datos).filter(([, v]) => v !== undefined));
      await db().collection(COL_PAGOS_MANUALES).doc(id).set(limpio);
    },

    async listarPagosManuales(negocioId) {
      const q = await db().collection(COL_PAGOS_MANUALES).where("negocioId", "==", negocioId).get();
      return q.docs
        .map((d) => ({ ...(d.data() as Omit<PagoManual, "id">), id: d.id }) as PagoManual)
        .sort((a, b) => b.fecha - a.fecha);
    },

    async registrarMovimiento(m) {
      const { id, ...datos } = m;
      // Firestore no acepta valores undefined
      const limpio = Object.fromEntries(Object.entries(datos).filter(([, v]) => v !== undefined));
      await db().collection(COL_MOVIMIENTOS).doc(id).set(limpio);
    },

    async listarMovimientos(negocioId) {
      const q = await db().collection(COL_MOVIMIENTOS).where("negocioId", "==", negocioId).get();
      return q.docs
        .map((d) => ({ ...(d.data() as Omit<MovimientoPaquete, "id">), id: d.id }) as MovimientoPaquete)
        .sort((a, b) => b.fecha - a.fecha);
    },

    async guardarConfig(parcial) {
      // merge: true mezcla también los mapas de adentro (precios.basico, etc.)
      await db().collection(COL_CONFIG).doc("planes").set(parcial, { merge: true });
      olvidarConfig(); // la próxima lectura trae lo recién guardado
    },

    async negocioPorCustomer(customerId) {
      const q = await db().collection(COL_NEGOCIOS).where("stripe.customerId", "==", customerId).limit(1).get();
      const d = q.docs[0];
      return d ? ({ ...(d.data() as Omit<Negocio, "id">), id: d.id } as Negocio) : null;
    },

    async modificarNegocio(id, fn, opciones) {
      const ref = db().collection(COL_NEGOCIOS).doc(id);
      const eventoId = opciones?.eventoId;
      const refEvento = eventoId ? db().collection(COL_STRIPE_EVENTOS).doc(eventoId) : null;
      return db().runTransaction(async (t): Promise<ResultadoModificar> => {
        // En una transacción se lee todo antes de escribir
        const [s, e] = await Promise.all([t.get(ref), refEvento ? t.get(refEvento) : Promise.resolve(null)]);
        if (e?.exists) return "duplicado";
        if (!s.exists) return "no_existe";
        const cambios = fn({ ...(s.data() as Omit<Negocio, "id">), id: s.id } as Negocio);
        // La marca y el cambio se confirman juntos (create() falla si otra entrega ya la puso)
        if (refEvento) t.create(refEvento, { fecha: Date.now(), negocioId: id });
        if (cambios) {
          const { id: _id, ...datos } = cambios; // el id nunca se guarda dentro del documento
          void _id;
          t.update(ref, datosParaFirestore(datos));
        }
        return "ok";
      });
    },

    async guardarClaveIA(negocioId, x) {
      await db().collection(COL_CLAVES_IA).doc(negocioId).set(x); // reemplaza la anterior
    },

    async leerClaveIA(negocioId) {
      const s = await db().collection(COL_CLAVES_IA).doc(negocioId).get();
      return s.exists ? (s.data() as Cifrado) : null;
    },

    async borrarClaveIA(negocioId) {
      await db().collection(COL_CLAVES_IA).doc(negocioId).delete();
    },

    async borrarNegocio(negocioId) {
      // Los contadores se llaman «<negocio>_<AAAA-MM>»: se buscan por ese rango de nombre
      const usos = await db()
        .collection(COL_USO)
        .where(FieldPath.documentId(), ">=", `${negocioId}_`)
        .where(FieldPath.documentId(), "<", `${negocioId}_\uf8ff`)
        .get();
      const invs = await db().collection(COL_INVITACIONES).where("negocioId", "==", negocioId).get();
      const lote = db().batch();
      for (const d of [...usos.docs, ...invs.docs]) lote.delete(d.ref);
      lote.delete(db().collection(COL_CLAVES_IA).doc(negocioId));
      lote.delete(db().collection(COL_NEGOCIOS).doc(negocioId));
      // Su conversación con soporte (mensajes, imágenes y resumen) se va con la cuenta
      const msgs = await db().collection(C.soporteMensajes).where("negocioId", "==", negocioId).get();
      const imgs = await db().collection(C.soporteImagenes).where("negocioId", "==", negocioId).get();
      for (const d of [...msgs.docs, ...imgs.docs]) lote.delete(d.ref);
      lote.delete(db().collection(C.soporteHilos).doc(negocioId));
// Los aparatos que recibían avisos de este negocio
      const aparatos = await db().collection(C.pushAparatos).where("negocioId", "==", negocioId).get();
      for (const d of aparatos.docs) lote.delete(d.ref);
            // Y sus apoyos en «Ideas más pedidas»; una idea que solo pidió este negocio desaparece
      const ideas = (await db().collection(C.ideas).get()).docs.map((d) => ({ ...(d.data() as Omit<Idea, "id">), id: d.id }) as Idea);
      const tocadas = ideas.filter((i) => i.apoyos?.some((x) => x.negocioId === negocioId));
      const quedan = new Map(quitarNegocio(tocadas, negocioId).map((i) => [i.id, i]));
      for (const i of tocadas) {
        const ref = db().collection(C.ideas).doc(i.id);
        const q = quedan.get(i.id);
        if (q) lote.update(ref, { apoyos: q.apoyos });
        else lote.delete(ref);
      }
      await lote.commit();
    },

    async borrarUsuario(uid, negocioId) {
      const ref = db().collection(COL_USUARIOS).doc(uid);
      await db().runTransaction(async (t) => {
        const u = await t.get(ref);
        if (u.exists && u.data()?.negocioId === negocioId) t.delete(ref);
      });
    },

    async soporteAgregar(m, imagen) {
      const { id, ...datos } = m;
      const limpio = Object.fromEntries(Object.entries(datos).filter(([, v]) => v !== undefined));
      const lote = db().batch();
      lote.set(db().collection(C.soporteMensajes).doc(id), limpio);
      if (imagen) lote.set(db().collection(C.soporteImagenes).doc(id), { negocioId: m.negocioId, imagen, fecha: m.fecha });
      await lote.commit();
    },

    async soporteMensajes(negocioId) {
      const q = await db().collection(C.soporteMensajes).where("negocioId", "==", negocioId).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<MensajeSoporte, "id">), id: d.id }) as MensajeSoporte).sort((a, b) => a.fecha - b.fecha);
    },

    async soporteImagen(id) {
      const d = await db().collection(C.soporteImagenes).doc(id).get();
      const x = d.data() as { negocioId?: string; imagen?: string } | undefined;
      return x?.negocioId && x.imagen ? { negocioId: x.negocioId, imagen: x.imagen } : null;
    },

    async soporteHilo(negocioId) {
      const d = await db().collection(C.soporteHilos).doc(negocioId).get();
      return d.exists ? ({ ...(d.data() as Omit<HiloSoporte, "negocioId">), negocioId } as HiloSoporte) : null;
    },

    async soporteGuardarHilo(h) {
      const { negocioId, ...datos } = h;
      await db().collection(C.soporteHilos).doc(negocioId).set(datos);
    },

    async soporteHilos() {
      const q = await db().collection(C.soporteHilos).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<HiloSoporte, "negocioId">), negocioId: d.id }) as HiloSoporte).sort((a, b) => b.actualizado - a.actualizado);
    },

async soporteBorrarHilo(negocioId) {
      const msgs = await db().collection(C.soporteMensajes).where("negocioId", "==", negocioId).get();
      const imgs = await db().collection(C.soporteImagenes).where("negocioId", "==", negocioId).get();
      const refs = [...msgs.docs, ...imgs.docs].map((d) => d.ref);
      refs.push(db().collection(C.soporteHilos).doc(negocioId));
      for (let i = 0; i < refs.length; i += 400) {
        const lote = db().batch();
        for (const r of refs.slice(i, i + 400)) lote.delete(r);
        await lote.commit();
      }
    },

        async soporteIdeasEscritas() {
      const q = await db().collection(C.soporteMensajes).where("tipo", "==", "idea").get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<MensajeSoporte, "id">), id: d.id }) as MensajeSoporte).filter((m) => m.de === "cliente").sort((x, y) => x.fecha - y.fecha);
    },

    async ideasListar() {
      const q = await db().collection(C.ideas).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<Idea, "id">), id: d.id }) as Idea);
    },

    async ideasGuardar(ideas) {
      for (let i = 0; i < ideas.length; i += 400) {
        const lote = db().batch();
        for (const { id, ...datos } of ideas.slice(i, i + 400)) lote.set(db().collection(C.ideas).doc(id), datos);
        await lote.commit();
      }
    },

    async ideasBorrar(ids) {
      for (let i = 0; i < ids.length; i += 400) {
        const lote = db().batch();
        for (const id of ids.slice(i, i + 400)) lote.delete(db().collection(C.ideas).doc(id));
        await lote.commit();
      }
    },

    async pushGuardar(x) {
      const { id, ...datos } = x;
      await db().collection(C.pushAparatos).doc(id).set(datos);
    },

    async pushDeUsuario(uid) {
      const q = await db().collection(C.pushAparatos).where("uid", "==", uid).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<Suscripcion, "id">), id: d.id }) as Suscripcion);
    },

    async pushDeNegocio(negocioId) {
      const q = await db().collection(C.pushAparatos).where("negocioId", "==", negocioId).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<Suscripcion, "id">), id: d.id }) as Suscripcion);
    },

    async pushTodas() {
      const q = await db().collection(C.pushAparatos).get();
      return q.docs.map((d) => ({ ...(d.data() as Omit<Suscripcion, "id">), id: d.id }) as Suscripcion);
    },

    async pushBorrar(ids) {
      const lote = db().batch();
      for (const id of ids) lote.delete(db().collection(C.pushAparatos).doc(id));
      await lote.commit();
    },

    async pushClaves() {
      const x = (await db().collection(C.secretos).doc("avisos").get()).data() as { publica?: string; privada?: string } | undefined;
      return x?.publica && x.privada ? { publica: x.publica, privada: x.privada } : null;
    },

    async pushGuardarClaves(c) {
      const ref = db().collection(C.secretos).doc("avisos");
      return db().runTransaction(async (t) => {
        const x = (await t.get(ref)).data() as { publica?: string; privada?: string } | undefined;
        if (x?.publica && x.privada) return { publica: x.publica, privada: x.privada };
        t.set(ref, c);
        return c;
      });
    },

    async anotarBorrado(b) {
      const limpio = Object.fromEntries(Object.entries(b).filter(([, v]) => v !== undefined));
      await db().collection(C.cuentasBorradas).doc(`${b.negocioId}_${b.fecha}`).set(limpio);
    },

    async listarBorrados() {
      const q = await db().collection(C.cuentasBorradas).get();
      return q.docs.map((d) => d.data() as CuentaBorrada).sort((a, b) => b.fecha - a.fecha);
    },

    async guardarHuella(huella, fecha) {
      await db().collection(C.huellasPrueba).doc(huella).set({ fecha });
    },

    async tieneHuella(huella) {
      return (await db().collection(C.huellasPrueba).doc(huella).get()).exists;
    },
  };
}
