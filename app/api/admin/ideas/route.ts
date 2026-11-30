import { firestoreStore } from "@/lib/account-store";
import { cuerpoJson, errorJson, json, sesionDe, sinSesion } from "@/lib/cuenta-ruta";
import { agruparIdeas, listarIdeas, marcarIdea, type IaTexto } from "@/lib/ideas-api";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

// NOVA agrupa con la misma IA de texto gratis de Cloudflare que usa el resto de Studio
// (las credenciales del servidor). Solo viajan los textos de las ideas, sin nombres ni correos.
const ia: IaTexto = async ({ system, user }) => {
  const cuenta = process.env.CF_ACCOUNT_ID;
  const token = process.env.CF_API_TOKEN;
  if (!cuenta || !token) throw new Error("Falta la IA de texto en el servidor.");
  const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cuenta)}/ai/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: 3000, temperature: 0.1 }),
    signal: AbortSignal.timeout(45_000),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data?.success === false) throw new Error(`Cloudflare respondió ${res.status}`);
  const r = data?.result ?? {};
  const texto = (typeof r.response === "string" && r.response) || r.choices?.[0]?.message?.content || (r.response && typeof r.response === "object" ? JSON.stringify(r.response) : "");
  if (!texto) throw new Error("La IA no devolvió texto.");
  return texto;
};

// «Ideas más pedidas»: la lista, y cuántas ideas nuevas faltan por leer.
export async function GET(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await listarIdeas(firestoreStore(), s);
  return r.ok ? json({ ideas: r.ideas, pendientes: r.pendientes }) : errorJson(r);
}

// { accion: "agrupar" } → NOVA lee las ideas nuevas. { id, estado } → marcar una idea.
export async function POST(req: Request) {
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const cuerpo = (await cuerpoJson(req)) as Record<string, unknown> | null;
  if (cuerpo?.accion === "agrupar") {
    const r = await agruparIdeas(firestoreStore(), s, ia);
    return r.ok ? json({ acomodadas: r.acomodadas, faltan: r.faltan }) : errorJson(r);
  }
  const r = await marcarIdea(firestoreStore(), s, cuerpo);
  return r.ok ? json({ idea: r.idea }) : errorJson(r);
}
