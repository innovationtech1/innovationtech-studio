import { cuentasActivas, jsonAcceso, requireAccess } from "@/lib/account";
import { esCorreoAdmin } from "@/lib/account-api";
import { verifyIdToken } from "@/lib/verify-token";

export const maxDuration = 15;

// Cobra un minuto de NOVA en vivo (plática de voz) al plan de la persona. El navegador lo llama al empezar
// cada minuto; cuando ya no quedan, responde 429 y la plática de voz termina (se le puede seguir escribiendo).
// La plática cuesta por minuto en la cuenta de InnovationTECH: la clave propia de Cloudflare no la cubre.
export async function POST(req: Request) {
  // Sin cuentas no hay plan al cual contarle
  if (!cuentasActivas()) return Response.json({ ok: true, contado: false }, { headers: { "cache-control": "no-store" } });
  // El administrador prueba sin gastar minutos de su plan
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();
  if (token) {
    const quien = await verifyIdToken(token).catch(() => null);
    if (quien && esCorreoAdmin(quien.email, quien.emailVerified)) return Response.json({ ok: true, contado: false }, { headers: { "cache-control": "no-store" } });
  }
  const acceso = await requireAccess(req, { herramienta: "asistente", contador: "minutos_nova", clavePropia: false });
  if (!acceso.ok) return jsonAcceso(acceso);
  return Response.json({ ok: true, contado: acceso.contado }, { headers: { "cache-control": "no-store" } });
}
