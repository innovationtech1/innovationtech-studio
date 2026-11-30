// «Sugerencias y ayuda»: guardar y leer la conversación de cada negocio con soporte.
// Reglas de privacidad: un negocio solo ve su propia conversación y sus propias imágenes;
// el administrador (STUDIO_ADMIN_EMAILS) ve todas. Al cliente nunca se le muestra el correo del administrador.

import { esCorreoAdmin } from "./account-api";
import { debeResponderNova, limpiarRespuesta, promptSoporte } from "./soporte-nova";
import type { AccountStore } from "./account-store";
import { type HiloSoporte, type MensajeSoporte, MENSAJES_POR_DIA, resumenDe, validarMensaje, validarRespuesta } from "./soporte";

export type Quien = { uid: string; email: string; emailVerified: boolean };
type Falla = { ok: false; status: number; error: string; codigo?: string };

const SIN_NEGOCIO: Falla = { ok: false, status: 403, error: "Necesitas una cuenta de Studio para escribirle a soporte." };
const SIN_PERMISO: Falla = { ok: false, status: 403, error: "No tienes permiso para el panel de administrador." };
const DIA = 24 * 60 * 60 * 1000;
const NOMBRE_SOPORTE = "Soporte";

const hiloNuevo = (negocioId: string): HiloSoporte => ({ negocioId, negocio: "", correo: "", actualizado: 0, ultimo: "", sinLeerSoporte: 0, sinLeerCliente: 0 });

// El cliente manda una idea, una duda o un problema (con una imagen si quiere).
export async function enviarCliente(
  store: AccountStore,
  q: Quien,
  cuerpo: unknown,
  ahora: number = Date.now(),
  id: string = crypto.randomUUID(),
): Promise<{ ok: true; mensaje: MensajeSoporte } | Falla> {
  const usuario = await store.getUsuario(q.uid);
  const negocio = usuario ? await store.getNegocio(usuario.negocioId) : null;
  if (!usuario || !negocio) return SIN_NEGOCIO;
  const v = validarMensaje(cuerpo);
  if (!v.ok) return { ok: false, status: 400, error: v.error };
  const anteriores = await store.soporteMensajes(negocio.id);
  if (anteriores.filter((m) => m.de === "cliente" && m.fecha > ahora - DIA).length >= MENSAJES_POR_DIA)
    return { ok: false, status: 429, error: "Ya enviaste muchos mensajes hoy. Mañana puedes escribir de nuevo.", codigo: "LIMITE" };

  const contexto = Object.keys(v.contexto).length ? v.contexto : undefined;
  const mensaje: MensajeSoporte = { id, negocioId: negocio.id, de: "cliente", autor: q.email, texto: v.texto, tipo: v.tipo, conImagen: !!v.imagen, ...(contexto ? { contexto } : {}), fecha: ahora };
  await store.soporteAgregar(mensaje, v.imagen);
  const h = (await store.soporteHilo(negocio.id)) ?? hiloNuevo(negocio.id);
  await store.soporteGuardarHilo({ ...h, negocio: negocio.nombre, correo: q.email, actualizado: ahora, ultimo: resumenDe(mensaje), sinLeerSoporte: h.sinLeerSoporte + 1 });
  return { ok: true, mensaje };
}

// La conversación del negocio de quien pregunta. Con `leer`, las respuestas quedan como vistas.
export async function hiloCliente(store: AccountStore, q: Quien, o: { leer?: boolean }): Promise<{ ok: true; mensajes: MensajeSoporte[]; sinLeer: number } | Falla> {
  const usuario = await store.getUsuario(q.uid);
  if (!usuario) return SIN_NEGOCIO;
  const mensajes = (await store.soporteMensajes(usuario.negocioId)).map((m) => (m.de === "soporte" ? { ...m, autor: NOMBRE_SOPORTE } : m));
  const h = await store.soporteHilo(usuario.negocioId);
  if (o.leer && h && h.sinLeerCliente > 0) await store.soporteGuardarHilo({ ...h, sinLeerCliente: 0 });
  return { ok: true, mensajes, sinLeer: o.leer ? 0 : (h?.sinLeerCliente ?? 0) };
}

// Cuántas respuestas de soporte no ha visto (consulta barata: un solo documento).
export async function sinLeerDeCliente(store: AccountStore, q: Quien): Promise<number> {
  const usuario = await store.getUsuario(q.uid);
  return usuario ? ((await store.soporteHilo(usuario.negocioId))?.sinLeerCliente ?? 0) : 0;
}

/** La IA de texto: recibe las instrucciones y la conversación, devuelve lo que contestó. */
export type IaSoporte = (p: { system: string; user: string }) => Promise<string>;

/**
 * NOVA contesta el último mensaje del cliente. Devuelve `mensaje: null` cuando no le toca
 * (ya contestó, hay una persona atendiendo, pasó su tope) o cuando la IA falló: el chat sigue
 * funcionando igual y el equipo ve el mensaje.
 */
export async function responderNova(
  store: AccountStore,
  q: Quien,
  ia: IaSoporte,
  manual: string,
  ahora: number = Date.now(),
  id: string = crypto.randomUUID(),
): Promise<{ ok: true; mensaje: MensajeSoporte | null } | Falla> {
  const usuario = await store.getUsuario(q.uid);
  if (!usuario) return SIN_NEGOCIO;
  const mensajes = await store.soporteMensajes(usuario.negocioId);
  if (!debeResponderNova(mensajes, ahora)) return { ok: true, mensaje: null };
  const texto = limpiarRespuesta(await ia(promptSoporte(mensajes, manual)).catch(() => ""));
  if (!texto) return { ok: true, mensaje: null };
  // Mientras la IA pensaba pudo llegar otra respuesta: no se contesta dos veces
  const ahoraHay = await store.soporteMensajes(usuario.negocioId);
  if (ahoraHay[ahoraHay.length - 1]?.de !== "cliente") return { ok: true, mensaje: null };
  const mensaje: MensajeSoporte = { id, negocioId: usuario.negocioId, de: "nova", autor: "NOVA", texto, tipo: "mensaje", conImagen: false, fecha: ahora };
  await store.soporteAgregar(mensaje);
  const h = await store.soporteHilo(usuario.negocioId);
  if (h) await store.soporteGuardarHilo({ ...h, actualizado: ahora, ultimo: `NOVA: ${resumenDe(mensaje)}` });
  return { ok: true, mensaje };
}

// ---------- Administrador ----------

export async function listarHilos(store: AccountStore, q: Quien): Promise<{ ok: true; hilos: HiloSoporte[] } | Falla> {
  if (!esCorreoAdmin(q.email, q.emailVerified)) return SIN_PERMISO;
  return { ok: true, hilos: await store.soporteHilos() };
}

export async function hiloAdmin(store: AccountStore, q: Quien, negocioId: string): Promise<{ ok: true; mensajes: MensajeSoporte[] } | Falla> {
  if (!esCorreoAdmin(q.email, q.emailVerified)) return SIN_PERMISO;
  const h = await store.soporteHilo(negocioId);
  if (h && h.sinLeerSoporte > 0) await store.soporteGuardarHilo({ ...h, sinLeerSoporte: 0 });
  return { ok: true, mensajes: await store.soporteMensajes(negocioId) };
}

export async function responder(
  store: AccountStore,
  q: Quien,
  cuerpo: unknown,
  ahora: number = Date.now(),
  id: string = crypto.randomUUID(),
): Promise<{ ok: true; mensaje: MensajeSoporte } | Falla> {
  if (!esCorreoAdmin(q.email, q.emailVerified)) return SIN_PERMISO;
  const v = validarRespuesta(cuerpo);
  if (!v.ok) return { ok: false, status: 400, error: v.error };
  const negocio = await store.getNegocio(v.negocioId);
  if (!negocio) return { ok: false, status: 404, error: "Ese negocio ya no existe." };
  const mensaje: MensajeSoporte = { id, negocioId: negocio.id, de: "soporte", autor: q.email, texto: v.texto, tipo: "mensaje", conImagen: false, fecha: ahora };
  await store.soporteAgregar(mensaje);
  const h = (await store.soporteHilo(negocio.id)) ?? { ...hiloNuevo(negocio.id), negocio: negocio.nombre };
  await store.soporteGuardarHilo({ ...h, actualizado: ahora, ultimo: `Tú: ${resumenDe(mensaje)}`, sinLeerSoporte: 0, sinLeerCliente: h.sinLeerCliente + 1 });
  return { ok: true, mensaje };
}

/** Elimina para siempre la conversación de un negocio (mensajes, imágenes y resumen). Solo el administrador. */
export async function borrarHilo(store: AccountStore, q: Quien, negocioId: string): Promise<{ ok: true } | Falla> {
  if (!esCorreoAdmin(q.email, q.emailVerified)) return SIN_PERMISO;
  if (!negocioId) return { ok: false, status: 400, error: "Falta cuál conversación." };
  await store.soporteBorrarHilo(negocioId);
  return { ok: true };
}

// La imagen de un mensaje: solo para el negocio que la mandó o para el administrador.
export async function imagenDe(store: AccountStore, q: Quien, id: string): Promise<{ ok: true; imagen: string } | Falla> {
  const NO: Falla = { ok: false, status: 404, error: "Esa imagen ya no está." };
  const x = id ? await store.soporteImagen(id) : null;
  if (!x) return NO;
  if (esCorreoAdmin(q.email, q.emailVerified)) return { ok: true, imagen: x.imagen };
  const usuario = await store.getUsuario(q.uid);
  return usuario && usuario.negocioId === x.negocioId ? { ok: true, imagen: x.imagen } : NO;
}
