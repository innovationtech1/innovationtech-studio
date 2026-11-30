import { firestoreStore } from "@/lib/account-store";
import { errorJson, json, sesionDe, sinSesion } from "@/lib/cuenta-ruta";
import { iaTexto } from "@/lib/ia-servidor";
import { MANUAL_STUDIO } from "@/lib/nova";
import { responderNova } from "@/lib/soporte-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 30;

const ia = iaTexto({ maxTokens: 350, temperatura: 0.4, espera: 20_000 });

// NOVA contesta el último mensaje de mi conversación (la app lo pide justo después de enviar).
// { mensaje: null } cuando no le toca o la IA no pudo: el equipo ve el mensaje igual.
export async function POST(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await responderNova(firestoreStore(), s, ia, MANUAL_STUDIO);
  return r.ok ? json({ mensaje: r.mensaje }) : errorJson(r);
}
