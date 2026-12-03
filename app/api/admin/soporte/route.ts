import { firestoreStore } from "@/lib/account-store";
import { cuerpoJson, errorJson, json, sesionDe, sinSesion } from "@/lib/cuenta-ruta";
import { borrarHilo, hiloAdmin, listarHilos, responder } from "@/lib/soporte-api";
import { avisar } from "@/lib/avisos-envio";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Panel del administrador: todas las conversaciones de «Sugerencias y ayuda».
// Sin parámetros → la lista. ?negocio=ID → los mensajes de ese negocio (y quedan como leídos).
export async function GET(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const negocio = new URL(req.url).searchParams.get("negocio");
  if (negocio) {
    const r = await hiloAdmin(firestoreStore(), s, negocio);
    return r.ok ? json({ mensajes: r.mensajes }) : errorJson(r);
  }
  const r = await listarHilos(firestoreStore(), s);
  return r.ok ? json({ hilos: r.hilos }) : errorJson(r);
}

// Responderle a un negocio.
export async function POST(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const store = firestoreStore();
  const r = await responder(store, s, await cuerpoJson(req));
  // Aviso al teléfono del negocio: «InnovationTECH te respondió»
  if (r.ok) await avisar(store, r.mensaje, "");
  return r.ok ? json({ mensaje: r.mensaje }) : errorJson(r);
}

// Eliminar para siempre la conversación de un negocio (?negocio=ID).
export async function DELETE(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await borrarHilo(firestoreStore(), s, new URL(req.url).searchParams.get("negocio") ?? "");
  return r.ok ? json({ ok: true }) : errorJson(r);
}
