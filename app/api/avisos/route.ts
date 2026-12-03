import { firestoreStore } from "@/lib/account-store";
import { cuerpoJson, errorJson, json, sesionDe, sinSesion } from "@/lib/cuenta-ruta";
import { desuscribir, suscribir } from "@/lib/avisos-api";
import { clavePublica } from "@/lib/avisos-envio";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// Avisos al teléfono de «Sugerencias y ayuda».
// GET → la llave pública para que el navegador acepte avisos. POST → guardar este aparato. DELETE → quitarlo.
export async function GET(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  return json({ clave: await clavePublica(firestoreStore()) });
}

export async function POST(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await suscribir(firestoreStore(), s, await cuerpoJson(req));
  return r.ok ? json({ ok: true }) : errorJson(r);
}

export async function DELETE(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  await desuscribir(firestoreStore(), s, await cuerpoJson(req));
  return json({ ok: true });
}
