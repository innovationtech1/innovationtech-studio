// Avisos de «Sugerencias y ayuda»: guardar los aparatos que aceptaron y mandarles la notificación.
// El envío real (web-push) llega por parámetro para poder probar todo sin red.
import { createHash } from "node:crypto";
import type { AccountStore } from "./account-store";
import { esCorreoAdmin } from "./account-api";
import { MAX_APARATOS, avisoDeMensaje, validarSuscripcion, type Suscripcion } from "./avisos";
import type { MensajeSoporte } from "./soporte";
import type { Quien } from "./soporte-api";

type Falla = { ok: false; status: number; error: string };
export type ClavesPush = { publica: string; privada: string };
/** Manda una notificación a un aparato. Devuelve el código que respondió el servicio (201 = entregada). */
export type Mandar = (s: Suscripcion, carga: string) => Promise<number>;

const huella = (endpoint: string) => createHash("sha256").update(endpoint).digest("hex").slice(0, 40);

/** Las llaves con las que el servidor firma los avisos: se crean solas la primera vez y se guardan. */
export async function clavesPush(store: AccountStore, generar: () => ClavesPush): Promise<ClavesPush> {
  return (await store.pushClaves()) ?? (await store.pushGuardarClaves(generar()));
}

export async function suscribir(store: AccountStore, q: Quien, cuerpo: unknown, ahora: number = Date.now()): Promise<{ ok: true } | Falla> {
  const usuario = await store.getUsuario(q.uid);
  if (!usuario) return { ok: false, status: 403, error: "Necesitas una cuenta de Studio para activar los avisos." };
  const v = validarSuscripcion(cuerpo);
  if (!v.ok) return { ok: false, status: 400, error: v.error };
  await store.pushGuardar({ id: huella(v.endpoint), uid: q.uid, correo: q.email, negocioId: usuario.negocioId, endpoint: v.endpoint, p256dh: v.p256dh, auth: v.auth, creada: ahora });
  const mios = (await store.pushDeUsuario(q.uid)).sort((a, b) => b.creada - a.creada);
  if (mios.length > MAX_APARATOS) await store.pushBorrar(mios.slice(MAX_APARATOS).map((s) => s.id));
  return { ok: true };
}

export async function desuscribir(store: AccountStore, q: Quien, cuerpo: unknown): Promise<{ ok: true }> {
  const endpoint = (cuerpo as { endpoint?: unknown } | null)?.endpoint;
  if (typeof endpoint === "string") {
    const id = huella(endpoint);
    if ((await store.pushDeUsuario(q.uid)).some((s) => s.id === id)) await store.pushBorrar([id]);
  }
  return { ok: true };
}

/**
 * Avisa de un mensaje nuevo del chat: lo del cliente va a los administradores; la respuesta
 * de soporte, a los aparatos de ese negocio. Nunca lanza error: un aviso que falla no debe
 * impedir que el mensaje se guarde. Devuelve cuántos se entregaron.
 */
export async function avisarPorMensaje(store: AccountStore, mandar: Mandar, m: MensajeSoporte, negocio: string): Promise<number> {
  try {
    const destinos = m.de === "soporte" ? await store.pushDeNegocio(m.negocioId) : (await store.pushTodas()).filter((s) => esCorreoAdmin(s.correo, true));
    if (!destinos.length) return 0;
    const carga = JSON.stringify(avisoDeMensaje(m, negocio));
    const codigos = await Promise.all(destinos.map((s) => mandar(s, carga).catch(() => 0)));
    const muertos = destinos.filter((_, i) => codigos[i] === 404 || codigos[i] === 410).map((s) => s.id);
    if (muertos.length) await store.pushBorrar(muertos);
    return codigos.filter((c) => c >= 200 && c < 300).length;
  } catch {
    return 0;
  }
}
