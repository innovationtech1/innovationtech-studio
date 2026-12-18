import { cuentasActivas } from "@/lib/account";
import { cuerpoJson, json, sesionDe, sinSesion } from "@/lib/cuenta-ruta";
import { darClima, limpiarCoordenadas } from "@/lib/clima";

export const dynamic = "force-dynamic";
export const maxDuration = 20;

// POST /api/nova/clima { lat, lon }: el clima de ese punto, para que NOVA lo diga (lib/clima.ts).
// No cuesta ni cuenta del plan; con cuentas activas solo se le da a quien tiene sesión, para que no sea un servicio abierto.
export async function POST(req: Request) {
  if (cuentasActivas() && !(await sesionDe(req))) return sinSesion();
  const cuerpo = await cuerpoJson(req);
  const c = limpiarCoordenadas(cuerpo.lat, cuerpo.lon);
  if (!c) return json({ error: "Faltan las coordenadas del lugar." }, 400);
  const r = await darClima(c);
  return r.ok ? json(r) : json({ error: r.error }, r.fueraDeCobertura ? 422 : 502);
}
