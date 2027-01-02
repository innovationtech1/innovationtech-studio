import { jsonError } from "@/lib/replicate";
import { cuentasActivas, jsonAcceso, requireAccess } from "@/lib/account";
import { instruccionesNova, limpiarCuenta, limpiarMarca } from "@/lib/nova";
import { limpiarSeccion } from "@/lib/nova-flotante";
import { PARTES_MANUAL } from "@/lib/nova-manual";
import { BIENVENIDA_LIVE, MODELO_LIVE, REGLAS_LIVE, contextoDeConversacion } from "@/lib/nova-live";

export const maxDuration = 30;

// NOVA en vivo (cerebro nuevo, a prueba): entrega un permiso corto para que el navegador hable directo con el
// modelo en tiempo real. La clave de Gemini se queda aquí; el permiso sirve para una sola conversación.
export async function POST(req: Request) {
  const { brand, nova } = await req.json().catch(() => ({}));
  const clave = process.env.GEMINI_API_KEY;
  // Sin clave configurada, el cerebro nuevo no está disponible: el chat sigue con NOVA de siempre
  if (!clave) return jsonError("NOVA en vivo (nuevo) todavía no está configurada en este sitio.", 503);

  // Sin cuentas no hay a quién contarle el uso: el permiso solo se entrega a una persona con sesión y plan
  if (!cuentasActivas()) return jsonError("NOVA en vivo (nuevo) todavía no está configurada en este sitio.", 503);
  // Guardián: sesión y plan, como cualquier mensaje a NOVA (cada conversación en vivo cuenta como un texto).
  // En el plan Gratis abrirla no gasta textos: lo que trae ese plan son los minutos, que cobra /api/nova-live/minuto.
  const acceso = await requireAccess(req, { herramienta: "asistente", contador: "textos", clavePropia: false, cloudflare: true, incluidoEnGratis: true });
  if (!acceso.ok) return jsonAcceso(acceso);

  const ahora = Date.now();
  const res = await fetch("https://generativelanguage.googleapis.com/v1beta/auth_tokens", {
    method: "POST",
    headers: { "x-goog-api-key": clave, "Content-Type": "application/json" },
    body: JSON.stringify({
      uses: 1,
      expireTime: new Date(ahora + 30 * 60_000).toISOString(), // la conversación dura como mucho media hora
      newSessionExpireTime: new Date(ahora + 60_000).toISOString(), // y hay un minuto para empezarla
    }),
  }).catch(() => null);
  const data = res ? await res.json().catch(() => ({})) : {};
  if (!res?.ok || typeof data?.name !== "string") {
    await acceso.devolver();
    // 429: se acabó el cupo gratuito del día. El chat lo dice y sigue con NOVA de siempre.
    return jsonError(res?.status === 429 ? "NOVA en vivo (nuevo) llegó a su tope de hoy. Sigue con «Conversar»." : data?.error?.message || "No pude abrir NOVA en vivo (nuevo).", res?.status === 429 ? 429 : 502);
  }

  const english = req.headers.get("x-lang") === "en";
  const cuentasOn = cuentasActivas();
  const instrucciones = `${instruccionesNova({ english, marca: limpiarMarca(brand), cuenta: cuentasOn ? limpiarCuenta(nova?.cuenta) : null, cuentasOn, velocidad: "rapida", seccion: limpiarSeccion(nova?.seccion), conversar: true, logo: nova?.logo === true })}\n\n${REGLAS_LIVE}${nova?.bienvenida === true ? `\n\n${BIENVENIDA_LIVE}` : ""}

${PARTES_MANUAL.planes}

${PARTES_MANUAL.guardado}${nova?.antes ? `\n\n${contextoDeConversacion(nova.antes)}` : ""}`;
  return Response.json({ token: data.name, modelo: MODELO_LIVE, instrucciones }, { headers: { "cache-control": "no-store" } });
}
