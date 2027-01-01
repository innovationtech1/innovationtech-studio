// La barra de uso como «barra de vida» de videojuego: empieza llena y baja conforme se gasta.
// (1 ene 2027: la barra crecía con lo gastado mientras el texto decía «te quedan…»; Hector vio su barra de tomas llena
// —ya había usado las 20 del mes— con 16 de paquete todavía disponibles, y no se entendía.)
// Cuenta lo del mes y lo comprado en paquetes: lo que de verdad se puede usar.
export type Vida = { quedan: number; total: number; delMes: number; pct: number; nivel: "bien" | "medio" | "poco" };

export function barraDeVida(tope: number, usado: number, extra = 0): Vida {
  const delMes = Math.max(0, Math.floor(tope) - Math.max(0, Math.floor(usado)));
  const paquete = Math.max(0, Math.floor(extra));
  const quedan = delMes + paquete;
  const total = Math.max(0, Math.floor(tope)) + paquete;
  const pct = total > 0 ? Math.min(100, Math.max(0, (quedan / total) * 100)) : 0;
  return { quedan, total, delMes, pct, nivel: pct > 50 ? "bien" : pct > 20 ? "medio" : "poco" };
}
