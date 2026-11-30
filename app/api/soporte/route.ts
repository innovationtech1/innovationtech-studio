import { firestoreStore } from "@/lib/account-store";
import { cuerpoJson, errorJson, json, sesionDe, sinSesion } from "@/lib/cuenta-ruta";
import { enviarCliente, hiloCliente, sinLeerDeCliente } from "@/lib/soporte-api";
import { avisar } from "@/lib/avisos-envio";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// «Sugerencias y ayuda»: la conversación de mi negocio con soporte.
// ?solo=cuenta → solo cuántas respuestas no he visto (para el aviso). ?leer=1 → las marca como vistas.
export async function GET(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const url = new URL(req.url);
  if (url.searchParams.get("solo") === "cuenta") return json({ sinLeer: await sinLeerDeCliente(firestoreStore(), s) });
  const r = await hiloCliente(firestoreStore(), s, { leer: url.searchParams.get("leer") === "1" });
  return r.ok ? json({ mensajes: r.mensajes, sinLeer: r.sinLeer }) : errorJson(r);
}

// Mandar una idea, una duda o un problema (con una imagen si se quiere).
export async function POST(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const store = firestoreStore();
  const r = await enviarCliente(store, s, await cuerpoJson(req));
  // Aviso al teléfono del administrador (si falla, el mensaje ya quedó guardado igual)
  if (r.ok) await avisar(store, r.mensaje, (await store.soporteHilo(r.mensaje.negocioId))?.negocio || "Un negocio");
  return r.ok ? json({ mensaje: r.mensaje }) : errorJson(r);
}
