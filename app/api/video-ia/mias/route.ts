import { errorJson, json, sesionDe, sinSesion } from "@/lib/cuenta-ruta";
import { misTomas } from "@/lib/video-ia";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// «Mis tomas con IA»: las tomas listas del negocio, guardadas en la nube. GET /api/video-ia/mias
export async function GET(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await misTomas(s);
  return r.ok ? json({ tomas: r.tomas, vencidas: r.vencidas, porGuardar: r.porGuardar }) : errorJson(r);
}
