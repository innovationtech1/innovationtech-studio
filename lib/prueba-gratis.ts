// Duración de la prueba gratis de una cuenta nueva. Sin servidor ni pantalla: lo usan el panel de
// administrador, la ruta que lo guarda y la pantalla «sin plan», y se prueba solo.

// Las únicas duraciones que ofrece el panel (en días)
export const DIAS_PRUEBA = [7, 15, 30] as const;
export type DiasPrueba = (typeof DIAS_PRUEBA)[number];

const MINUTOS_DIA = 1440;

export const esDiasPrueba = (v: unknown): v is DiasPrueba => (DIAS_PRUEBA as readonly unknown[]).includes(v);

export const minutosDePrueba = (dias: DiasPrueba): number => dias * MINUTOS_DIA;

// Los minutos guardados en la configuración, como una de las opciones del panel; null si no coincide
// con ninguna (por ejemplo los 10 minutos de fábrica).
export function diasDePrueba(minutos: number): DiasPrueba | null {
  return DIAS_PRUEBA.find((d) => minutosDePrueba(d) === minutos) ?? null;
}

// Al terminar la prueba la cuenta pasa sola al plan Gratis (lib/plans.ts): se avisa una vez, sin bloquear nada.
export const AVISO_PASO_A_GRATIS = "Tu prueba terminó y tu cuenta pasó al plan Gratis. Los editores siguen abiertos; para crear con IA conecta tu cuenta de Cloudflare o elige un plan.";
// En la app de Google Play no se invita a contratar (lib/app-play.ts): el mismo aviso, sin «elige un plan»
export const AVISO_PASO_A_GRATIS_PLAY = "Tu prueba terminó y tu cuenta pasó al plan Gratis. Los editores siguen abiertos; para crear con IA conecta tu cuenta de Cloudflare.";
// Para mostrar ese aviso una sola vez por negocio en cada aparato
export const claveAvisoGratis = (negocioId: string) => `its-aviso-gratis-${negocioId}`;

// En la app de Google Play no se venden planes: a quien se le acabó la prueba no se le invita a elegir
// ni a comprar, solo se le dice qué pasó (lib/app-play.ts).
export const TITULO_SIN_PLAN_PLAY = "Tu prueba terminó";
export const TEXTO_SIN_PLAN_PLAY = "Esta cuenta no tiene un plan activo. Desde esta app no se contratan ni se cambian planes.";

// Lo que falta de la prueba, dicho como lo diría una persona: días mientras falten días, horas el último día
// y minutos:segundos la última hora (ahí sí conviene ver correr el reloj).
export function restoDePrueba(ms: number, english: boolean): string {
  const s = Math.max(0, Math.ceil(ms / 1000));
  let cuanto: string;
  let uno = false;
  if (s > 86400) cuanto = `${Math.ceil(s / 86400)} ${english ? "days" : "días"}`;
  else if (s >= 3600) {
    const h = Math.floor(s / 3600);
    cuanto = `${h} h ${Math.floor((s % 3600) / 60)} min`;
    uno = h === 1;
  } else cuanto = `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
  return english ? `${cuanto} left` : `${uno ? "te queda" : "te quedan"} ${cuanto}`;
}
