import { firestoreStore } from "@/lib/account-store";
import { cuerpoJson, errorJson, json, sesionDe, sinSesion } from "@/lib/cuenta-ruta";
import { agruparIdeas, listarIdeas, marcarIdea } from "@/lib/ideas-api";
import { iaTexto } from "@/lib/ia-servidor";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 60;

// NOVA agrupa con la IA de texto del servidor. Solo viajan los textos de las ideas, sin nombres ni correos.
const ia = iaTexto({ maxTokens: 3000, temperatura: 0.1 });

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
