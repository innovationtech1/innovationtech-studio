import { cuentasActivas } from "@/lib/account";
import { cuerpoJson, errorJson, json, sesionDe, sinSesion } from "@/lib/cuenta-ruta";
import { guardarMarca, leerMarca } from "@/lib/marca-nube";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

// Mi marca en la nube: el logo, los colores y los datos del negocio, para tenerlos en cualquier aparato.
const SIN_CUENTAS = () => json({ error: "Mi marca en la nube necesita una cuenta de Studio." }, 503);

// GET /api/marca: la marca guardada del negocio (marca: null si aún no hay).
export async function GET(req: Request) {
  if (!cuentasActivas()) return SIN_CUENTAS();
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await leerMarca(s.uid);
  return r.ok ? json({ marca: r.marca, actualizada: r.actualizada, negocio: r.negocioId }) : errorJson(r);
}

// PUT /api/marca { marca }: guarda la marca del negocio.
export async function PUT(req: Request) {
  if (!cuentasActivas()) return SIN_CUENTAS();
  const s = await sesionDe(req);
  if (!s) return sinSesion();
  const r = await guardarMarca(s.uid, await cuerpoJson(req));
  return r.ok ? json({ ok: true, actualizada: r.actualizada, negocio: r.negocioId }) : errorJson(r);
}
