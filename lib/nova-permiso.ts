import "server-only";
import { formatoFecha } from "./account";
import type { AccountStore } from "./account-store";
import { avisoSinMinutos, vidaDelPermisoMs } from "./nova-minutos";
import { cantidadSegura, inicioMesSiguienteChicago, limiteMes, mesChicago, type Negocio, type Plan } from "./plans";

// Antes de entregar el permiso de NOVA en vivo, el servidor mira cuántos minutos le quedan al negocio (los del mes
// más el saldo). Solo mira: el cobro, minuto a minuto, lo hace /api/nova-live/minuto. Así, con los minutos en
// cero no se abre otra plática, aunque el navegador no lo respete.
export async function permisoDeMinutos(
  store: AccountStore,
  negocio: Negocio,
  plan: Plan,
  uid: string,
  ahora: number,
): Promise<{ ok: true; vidaMs: number } | { ok: false; mensaje: string }> {
  const [cfg, uso] = await Promise.all([store.getConfig(), store.getUso(negocio.id, mesChicago(ahora))]);
  const tope = limiteMes(cfg, plan, "minutos_nova");
  const quedan = Math.max(0, tope - uso.minutos_nova) + cantidadSegura(negocio.paquetes?.minutos_nova);
  if (quedan > 0) return { ok: true, vidaMs: vidaDelPermisoMs(quedan) };
  return { ok: false, mensaje: avisoSinMinutos(plan, tope, formatoFecha.format(inicioMesSiguienteChicago(ahora)), negocio.duenoUid === uid) };
}
