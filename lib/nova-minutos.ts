import type { PlanPago } from "@/lib/plans";
// Minutos de NOVA en vivo: la plática de voz en tiempo real cuesta por minuto (micrófono y cámara), así que
// cada plan trae una cantidad al mes. Aquí va la cuenta; el cobro lo hace /api/nova-live/minuto.

const MINUTO_MS = 60_000;

// Cuántos minutos faltan por cobrar: el minuto se cobra al empezarlo (el primero, al abrir la plática de voz).
// `activoMs` es el tiempo que NOVA de verdad estuvo escuchando (en pausa no corre); `cobrados`, los ya cobrados.
export function minutosPorCobrar(activoMs: number, cobrados: number): number {
  if (!Number.isFinite(activoMs) || activoMs < 0) return 0;
  return Math.max(0, Math.floor(activoMs / MINUTO_MS) + 1 - Math.max(0, cobrados));
}

// «Se acabaron tus minutos…»: lo que se le dice a la persona cuando ya no le quedan, según su plan
export function avisoSinMinutos(plan: "prueba" | "gratis" | PlanPago, tope: number, fecha: string, esDueno: boolean): string {
  if (plan === "prueba") return `Se acabaron los ${tope} minutos de NOVA en vivo de tu prueba. Elige un plan para seguir hablando con ella; mientras, puedes escribirle.`;
  // En Gratis escribirle a NOVA pide la cuenta de Cloudflare del cliente: no se promete que «puede seguir escribiendo»
  if (plan === "gratis") return `Se acabaron tus ${tope} minutos gratis de NOVA en vivo. ${esDueno ? "Prueba Studio completo o elige un plan para seguir hablando con ella." : "Con un plan de pago hay más."}`;
  const sigue = `Vuelven el ${fecha}. Mientras, puedes seguir escribiéndole a NOVA.`;
  if (plan === "basico") return `Se acabaron tus ${tope} minutos de NOVA en vivo de este mes. ${esDueno ? "Con el plan Pro tienes más." : "Pídele al dueño de la cuenta que pase a Pro para tener más."} ${sigue}`;
  return `Se acabaron tus ${tope} minutos de NOVA en vivo de este mes. ${sigue}`;
}
