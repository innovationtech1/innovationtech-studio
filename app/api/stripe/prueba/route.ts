import { errorJson, json, sesionDe, sinSesion } from "@/lib/cuenta-ruta";
import { comprarPrueba } from "@/lib/stripe-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// «Probar por $4.99»: → { url } (un solo pago de Stripe; no es suscripción).
export async function POST(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await comprarPrueba(s.uid, s.email, new URL(req.url).origin);
  return r.ok ? json({ url: r.url }) : errorJson(r);
}
