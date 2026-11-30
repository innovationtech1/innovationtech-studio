import { firestoreStore } from "@/lib/account-store";
import { errorJson, json, sesionDe, sinSesion } from "@/lib/cuenta-ruta";
import { imagenDe } from "@/lib/soporte-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// La imagen de un mensaje de soporte: solo para el negocio que la mandó o para el administrador.
export async function GET(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await imagenDe(firestoreStore(), s, new URL(req.url).searchParams.get("id") ?? "");
  return r.ok ? json({ imagen: r.imagen }) : errorJson(r);
}
