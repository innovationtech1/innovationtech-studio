// Avisos al teléfono o a la computadora (notificaciones) de «Sugerencias y ayuda»:
// suenan aunque Studio esté cerrado. Aquí van solo las reglas, sin red ni base de datos.
import { etiquetaTipo, type MensajeSoporte } from "./soporte";

/** Un aparato que aceptó recibir avisos. */
export type Suscripcion = {
  id: string; // huella de `endpoint`
  uid: string;
  correo: string;
  negocioId: string;
  endpoint: string;
  p256dh: string;
  auth: string;
  creada: number;
};

/** Cuántos aparatos se guardan por persona (se quedan los más nuevos). */
export const MAX_APARATOS = 5;
const CUERPO_MAXIMO = 140;

const LLAVE = /^[A-Za-z0-9_\-+/=]{16,200}$/;
// El servidor solo manda avisos a los servicios de los navegadores (Chrome/Android, Firefox, Edge/Windows y Safari/iPhone).
const SERVICIOS = /(^|\.)(fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/i;

export function validarSuscripcion(cuerpo: unknown): { ok: true; endpoint: string; p256dh: string; auth: string } | { ok: false; error: string } {
  const NO = { ok: false as const, error: "Este aparato no pudo activar los avisos. Inténtalo de nuevo." };
  const c = (cuerpo ?? {}) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
  if (typeof c.endpoint !== "string" || c.endpoint.length > 1000) return NO;
  let url: URL;
  try {
    url = new URL(c.endpoint);
  } catch {
    return NO;
  }
  if (url.protocol !== "https:" || !SERVICIOS.test(url.hostname)) return NO;
  const p256dh = c.keys?.p256dh;
  const auth = c.keys?.auth;
  if (typeof p256dh !== "string" || typeof auth !== "string" || !LLAVE.test(p256dh) || !LLAVE.test(auth)) return NO;
  return { ok: true, endpoint: url.toString(), p256dh, auth };
}

export type Aviso = { titulo: string; cuerpo: string; url: string; etiqueta: string };

/** Lo que dice la notificación de un mensaje del chat. */
export function avisoDeMensaje(m: MensajeSoporte, negocio: string): Aviso {
  const texto = m.texto.replace(/\s+/g, " ").trim();
  const cuerpo = texto ? (texto.length > CUERPO_MAXIMO ? `${texto.slice(0, CUERPO_MAXIMO - 1)}…` : texto) : m.conImagen ? "Mandó una imagen." : "Mensaje nuevo.";
  if (m.de === "soporte") return { titulo: "InnovationTECH te respondió", cuerpo, url: "/?soporte=1", etiqueta: "soporte" };
  return { titulo: `${etiquetaTipo(m.tipo)} · ${negocio}`, cuerpo, url: "/admin", etiqueta: `soporte-${m.negocioId}` };
}
