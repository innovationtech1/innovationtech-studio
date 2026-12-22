// Minutos de NOVA en vivo: la plática de voz en tiempo real cuesta por minuto (micrófono y cámara), así que
// cada plan trae una cantidad al mes. Aquí va la cuenta; el cobro lo hace /api/nova-live/minuto.

const MINUTO_MS = 60_000;

// Cuántos minutos faltan por cobrar: el minuto se cobra al empezarlo (el primero, al abrir la plática de voz).
// `activoMs` es el tiempo que NOVA de verdad estuvo escuchando (en pausa no corre); `cobrados`, los ya cobrados.
export function minutosPorCobrar(activoMs: number, cobrados: number): number {
  if (!Number.isFinite(activoMs) || activoMs < 0) return 0;
  return Math.max(0, Math.floor(activoMs / MINUTO_MS) + 1 - Math.max(0, cobrados));
}

// Cuántos minutos completos se puede hablar sin que se cobren (una falla corta del servidor no corta la plática).
export const GRACIA_SIN_COBRAR = 2;

// ¿Hay que cortar la plática? Sí, cuando ya pasaron GRACIA_SIN_COBRAR minutos completos sin poder cobrarlos.
export function sinCobrar(activoMs: number, cobrados: number): boolean {
  return minutosPorCobrar(activoMs, cobrados) > GRACIA_SIN_COBRAR;
}

const VIDA_MAXIMA_MIN = 30; // lo más que dura una conexión con NOVA en vivo
const MARGEN_MIN = 10; // para las pausas y para lo que se escribe antes de hablar, que no gastan minutos

// Cuánto dura el permiso para hablar con NOVA, según los minutos que quedan (null = sin límite, el administrador)
export function vidaDelPermisoMs(quedan: number | null): number {
  return (quedan === null ? VIDA_MAXIMA_MIN : Math.min(VIDA_MAXIMA_MIN, quedan + MARGEN_MIN)) * MINUTO_MS;
}

// «Se acabaron tus minutos…»: lo que se le dice a la persona cuando ya no le quedan, según su plan
export function avisoSinMinutos(plan: "prueba" | "basico" | "pro", tope: number, fecha: string, esDueno: boolean): string {
  if (plan === "prueba") return `Se acabaron los ${tope} minutos de NOVA en vivo de tu prueba. Elige un plan para seguir hablando con ella; mientras, puedes escribirle.`;
  const sigue = `Vuelven el ${fecha}. Mientras, puedes seguir escribiéndole a NOVA.`;
  if (plan === "basico") return `Se acabaron tus ${tope} minutos de NOVA en vivo de este mes. ${esDueno ? "Con el plan Pro tienes más." : "Pídele al dueño de la cuenta que pase a Pro para tener más."} ${sigue}`;
  return `Se acabaron tus ${tope} minutos de NOVA en vivo de este mes. ${sigue}`;
}
