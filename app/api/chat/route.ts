import { jsonError } from "@/lib/replicate";
import { clavePropiaCF, getCreds, refund } from "@/lib/cf-auth";
import { cuentasActivas, jsonAcceso, requireAccess } from "@/lib/account";
import { elegirVelocidad, instruccionesNova, limpiarCuenta, limpiarMarca, modeloCloudflare } from "@/lib/nova";
import { limpiarSeccion } from "@/lib/nova-flotante";
import { compactar, MAX_ULTIMO } from "@/lib/nova-memoria";
import { limpiarEstadoVideo, limpiarVideoNova } from "@/lib/nova-video";

export const maxDuration = 60;

type Msg = { role: "user" | "assistant"; content: string };
type Ev = { response?: unknown; choices?: { delta?: { content?: string } }[]; type?: string; delta?: { text?: unknown } };

// Asistente de marketing en modo conversación: recuerda lo que ya se habló (lib/nova-memoria.ts) y responde
// en tiempo real (se envía el texto a medida que la IA lo escribe).
export async function POST(req: Request) {
  const { messages, brand, provider, model, nova } = await req.json().catch(() => ({}));
  const english = req.headers.get("x-lang") === "en";
  const todos: Msg[] = (Array.isArray(messages) ? messages : [])
    .filter((m: Msg) => (m?.role === "user" || m?.role === "assistant") && typeof m.content === "string" && m.content.trim())
    .map((m: Msg) => ({ role: m.role, content: m.content }));
  if (!todos.length || todos[todos.length - 1].role !== "user") return jsonError("Escribe tu mensaje.");
  const pregunta = todos[todos.length - 1].content.slice(0, MAX_ULTIMO);

  // NOVA: persona, manual de Studio y los datos del plan que manda el navegador (limpios: solo claves conocidas)
  // (Una cuenta falsificada solo engaña a quien la manda: los límites reales los revisa requireAccess.)
  const cuentasOn = cuentasActivas();
  const cuenta = cuentasOn ? limpiarCuenta(nova?.cuenta) : null;
  const atajo = typeof nova?.atajo === "string" ? nova.atajo : undefined;
  // Plática por voz («Conversar»): modelo rápido y respuestas cortas, para contestar cuanto antes
  const conversar = nova?.conversar === true;
  const velocidad = conversar ? "rapida" : elegirVelocidad(pregunta, atajo);
  // Memoria compacta: a la IA viajan los últimos mensajes; la idea principal y lo pedido antes van en las instrucciones.
  // Y del manual, solo la parte que toca (la sección abierta y lo que mencione la pregunta).
  const { idea, antes, recientes: history } = compactar(todos, { conversar });
  const system = instruccionesNova({ english, marca: limpiarMarca(brand), cuenta, cuentasOn, velocidad, seccion: limpiarSeccion(nova?.seccion), conversar, pregunta, idea, antes, foto: nova?.foto === true, logo: nova?.logo === true, video: limpiarVideoNova(nova?.video), crearVideo: nova?.crearVideo === true, videoEstado: limpiarEstadoVideo(nova?.videoEstado) });

  // Guardián: sesión, plan y límite diario, antes de llamar a cualquier proveedor.
  const acceso = await requireAccess(req, {
    herramienta: "asistente",
    contador: "textos",
    clavePropia: provider === "anthropic" ? !!req.headers.get("x-anthropic-key") : clavePropiaCF(req),
    cloudflare: provider !== "anthropic", // solo así cuenta la clave guardada del negocio
  });
  if (!acceso.ok) return jsonAcceso(acceso);

  const enc = new TextEncoder();

  // ---------- Cloudflare Workers AI (gratis) ----------
  if (provider !== "anthropic") {
    const c = getCreds(req, "text", 1, acceso.cfGuardada);
    if ("error" in c) {
      await acceso.devolver();
      return jsonError(c.error, c.status);
    }
    // Rápido para dudas de uso o del plan, creativo para textos; el modelo elegido en Configuración manda
    const { modelo: m, maxTokens } = modeloCloudflare(velocidad, !c.demo && typeof model === "string" ? model : undefined, conversar);
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(c.accountId)}/ai/run/${m}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${c.token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "system", content: system }, ...history], max_tokens: maxTokens, temperature: 0.75, stream: true }),
    });
    if (!res.ok || !res.body) {
      if (c.demo) refund(req, "text");
      await acceso.devolver();
      const data = await res.json().catch(() => ({}));
      return jsonError(data?.errors?.[0]?.message || `Cloudflare respondió ${res.status}`, 502);
    }
    return new Response(sseToText(res.body, (j) => (typeof j?.response === "string" ? j.response : j?.choices?.[0]?.delta?.content || "")), {
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }

  // ---------- Claude de Anthropic (de pago) ----------
  const key = req.headers.get("x-anthropic-key");
  if (!key) {
    await acceso.devolver();
    return jsonError("Falta tu clave de Anthropic. Agrégala en Configuración.", 401);
  }
  const res = await fetch("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: { "x-api-key": key, "anthropic-version": "2023-06-01", "content-type": "application/json" },
    body: JSON.stringify({ model: model || "claude-sonnet-5-5", max_tokens: conversar ? 500 : 2000, system, messages: history, stream: true }),
  });
  if (!res.ok || !res.body) {
    await acceso.devolver();
    const data = await res.json().catch(() => ({}));
    return jsonError(data?.error?.message || `Anthropic respondió ${res.status}`, res.status === 401 ? 401 : 502);
  }
  return new Response(
    sseToText(res.body, (j) => (j?.type === "content_block_delta" && typeof j?.delta?.text === "string" ? j.delta.text : "")),
    { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } }
  );

  // Convierte eventos SSE ("data: {...}") en texto simple
  function sseToText(body: ReadableStream<Uint8Array>, pick: (j: Ev) => string) {
    const dec = new TextDecoder();
    let buf = "";
    return body.pipeThrough(
      new TransformStream<Uint8Array, Uint8Array>({
        transform(chunk, ctrl) {
          buf += dec.decode(chunk, { stream: true });
          const lines = buf.split("\n");
          buf = lines.pop() || "";
          for (const line of lines) {
            const t = line.trim();
            if (!t.startsWith("data:")) continue;
            const payload = t.slice(5).trim();
            if (!payload || payload === "[DONE]") continue;
            try {
              const piece = pick(JSON.parse(payload));
              if (piece) ctrl.enqueue(enc.encode(piece));
            } catch {
              /* línea incompleta */
            }
          }
        },
      })
    );
  }
}
