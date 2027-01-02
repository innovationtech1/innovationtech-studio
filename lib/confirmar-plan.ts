import type { PlanPago } from "@/lib/plans";
import { nivelDePlan, type Efectivo, type Negocio } from "./plans";

// ¿Hay que confirmar antes de cambiar de plan? Solo cuando ya paga con tarjeta una suscripción
// viva en este modo de Stripe: el cambio se cobra (o se acredita) al momento, sin pasar por la
// página de pago de Stripe, que es donde normalmente se ve el monto. Función pura: se usa en
// «Elige tu plan» y se prueba sin pantalla.

export type DatosCambio = {
  negocio: {
    origen: Negocio["origen"];
    stripe?: { subscriptionId?: string; status?: string };
    pagadoHasta?: number;
    manualSiguiente?: Negocio["manualSiguiente"];
  };
  efectivo: Pick<Efectivo, "estado" | "plan">;
  precios: { basico: number; pro: number; premium: number };
};

export function confirmacionCambio(
  cuenta: DatosCambio,
  planNuevo: PlanPago,
  ahora = Date.now(),
): { mensaje: string; boton: string } | null {
  const { negocio, efectivo, precios } = cuenta;
  // Primer pago (Stripe muestra el monto), pago a mano, pausado o sin plan (abre el portal o
  // vuelve a pagar): no hace falta preguntar
  if (negocio.origen !== "stripe" || !negocio.stripe?.subscriptionId) return null;
  if (efectivo.estado !== "activo") return null;
  if (efectivo.plan === planNuevo) return null;
  // En la prueba que cubre lo pagado a mano, o con un pago a mano pendiente, el servidor no cambia
  // el plan (pide escribirle al equipo): no se promete un cobro que no va a pasar
  const enPruebaPagada = negocio.stripe?.status === "trialing" && negocio.pagadoHasta !== undefined && negocio.pagadoHasta > ahora;
  if (enPruebaPagada || negocio.manualSiguiente) return null;

  const NOMBRE = { basico: "Básico", pro: "Pro", premium: "Premium" } as const;
  const nuevo = NOMBRE[planNuevo];
  const actual = efectivo.plan === "basico" || efectivo.plan === "pro" || efectivo.plan === "premium" ? NOMBRE[efectivo.plan] : "tu plan";
  if (nivelDePlan(planNuevo) > nivelDePlan(efectivo.plan)) {
    return {
      mensaje: `Vas a pasar al plan ${nuevo} ($${precios[planNuevo]} al mes). Hoy se cobra solo la diferencia por los días que quedan de este mes, con tu tarjeta guardada. No pierdes nada: lo que incluye tu plan ${actual} este mes se te suma a lo de ${nuevo}. ¿Confirmas?`,
      boton: `Sí, cambiar a ${nuevo}`,
    };
  }
  return {
    mensaje: `Vas a pasar al plan ${nuevo} ($${precios[planNuevo]} al mes). Lo que ya pagaste de ${actual} este mes queda como crédito para tus próximos cobros.${planNuevo === "basico" ? " Tu equipo dejará de poder usar Studio." : ""} ¿Confirmas?`,
    boton: `Sí, cambiar a ${nuevo}`,
  };
}

// «8 de diciembre»: la fecha del primer cobro, en la hora de Chicago
const fechaCobro = new Intl.DateTimeFormat("es-MX", { timeZone: "America/Chicago", day: "numeric", month: "long" });

// De pago a mano a tarjeta (mismo plan): hoy no se cobra nada, el primer cobro es cuando termina
// lo pagado a mano. Recibe `cuenta.pasarATarjeta` (null si el servidor no ofrece la opción).
export function confirmacionPasarATarjeta(
  pasarATarjeta: { fecha: number; precio: number } | null,
): { mensaje: string; boton: string } | null {
  if (!pasarATarjeta) return null;
  const { fecha, precio } = pasarATarjeta;
  return {
    mensaje: `Vas a pasar a pago con tarjeta. Hoy no se te cobra nada: tu primer cobro de $${precio} será el ${fechaCobro.format(fecha)}, cuando termina lo que pagaste a mano. ¿Continuar?`,
    boton: "Sí, pasar a tarjeta",
  };
}
