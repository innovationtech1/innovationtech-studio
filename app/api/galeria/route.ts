import { cuentasActivas } from "@/lib/account";
import { cuerpoJson, errorJson, json, sesionDe, sinSesion } from "@/lib/cuenta-ruta";
import { confirmarSubidaGaleria, listarGaleria, pedirSubidaGaleria, quitarDeGaleria } from "@/lib/galeria-nube";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

// Galería en la nube: la copia de las imágenes y videos de cada persona, para verlos en cualquier aparato.
const SIN_CUENTAS = () => json({ error: "La Galería en la nube necesita una cuenta de Studio." }, 503);

// GET /api/galeria: lo que hay en la nube, lo que se quitó y el espacio del negocio.
export async function GET(req: Request) {
  if (!cuentasActivas()) return SIN_CUENTAS();
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await listarGaleria(s.uid);
  return r.ok ? json({ elementos: r.elementos, quitados: r.quitados, uso: r.uso, planPago: r.planPago }) : errorJson(r);
}

// POST /api/galeria: pide el enlace para subir un elemento.
export async function POST(req: Request) {
  if (!cuentasActivas()) return SIN_CUENTAS();
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await pedirSubidaGaleria(s.uid, await cuerpoJson(req));
  if (!r.ok) return errorJson(r);
  const { ok: _ok, ...resto } = r;
  return json(resto);
}

// PUT /api/galeria: el archivo ya terminó de subir.
export async function PUT(req: Request) {
  if (!cuentasActivas()) return SIN_CUENTAS();
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await confirmarSubidaGaleria(s.uid, (await cuerpoJson(req)).id);
  return r.ok ? json({ uso: r.uso }) : errorJson(r);
}

// DELETE /api/galeria: quita elementos de la nube ({ ids: [...] }).
export async function DELETE(req: Request) {
  if (!cuentasActivas()) return SIN_CUENTAS();
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await quitarDeGaleria(s.uid, (await cuerpoJson(req)).ids);
  return r.ok ? json({ quitados: r.quitados, uso: r.uso }) : errorJson(r);
}
