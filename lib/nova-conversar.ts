// NOVA en vivo, modo «Conversar»: plática de manos libres. La persona habla, al callarse su mensaje se envía
// solo, NOVA contesta en voz alta y vuelve a escuchar. Aquí van los tiempos y las piezas puras (para probarlas en Node).

export const SILENCIO_MS = 900; // callada este tiempo después de decir algo: el mensaje se envía solo
export const SIN_OIR_MS = 60_000; // sin oír nada en todo este tiempo: la conversación se termina sola
export const MIN_PARA_DECIR = 40; // letras mínimas para que NOVA empiece a hablar antes de terminar de escribir

export type FaseConversar = "escucha" | "piensa" | "habla";

// Lo que se lleva dicho en este turno: lo ya firme más lo que el dictado todavía está afinando
export function textoDictado(firmes: string[], parcial = ""): string {
  return [...firmes, parcial]
    .map((t) => (t || "").trim())
    .filter(Boolean)
    .join(" ")
    .replace(/\s+/g, " ");
}

// Del texto que va llegando de la IA: las primeras oraciones completas que ya suman `min` letras, para decirlas
// sin esperar el resto (así la voz empieza antes). null = todavía no hay una oración completa de ese tamaño.
// Una oración está completa cuando después de su punto ya llegó un espacio: «3.5» o «etc.» al final no cortan.
// `corte`: hasta qué letra del texto llega lo que se dijo (para decir después solo lo que falta).
export function listoParaDecir(texto: string, min: number = MIN_PARA_DECIR): { decir: string; resto: string; corte: number } | null {
  const fin = /[.!?…]+["»”)]*(?=\s)/g;
  let m: RegExpExecArray | null;
  while ((m = fin.exec(texto))) {
    const corte = m.index + m[0].length;
    const decir = texto.slice(0, corte).trim();
    if (decir.length >= min) return { decir, resto: texto.slice(corte).trim(), corte };
  }
  return null;
}

// ¿Se envía ya? Solo si la persona dijo algo y lleva callada el tiempo de silencio
export function tocaEnviar(texto: string, msCallada: number, silencio: number = SILENCIO_MS): boolean {
  return texto.trim().length > 0 && msCallada >= silencio;
}

// ---------- Pausa: NOVA deja de escuchar y de hablar, pero la plática sigue abierta hasta tocar «Seguir» ----------

// ¿Se abre el micrófono? Solo con la plática activa, sin pausa y si no se está escuchando ya
export const puedeEscuchar = (o: { activo: boolean; pausada: boolean; escuchando: boolean }): boolean => o.activo && !o.pausada && !o.escuchando;

// ¿NOVA contesta en voz alta? En pausa no: lo que escriba queda en pantalla
export const puedeHablar = (o: { activo: boolean; pausada: boolean }): boolean => o.activo && !o.pausada;

// ¿Se termina sola por no oír nada? Nunca en pausa (la persona pidió ese silencio)
export const terminaPorSilencio = (o: { pausada: boolean; escuchando: boolean; dicho: string; msSinOir: number }): boolean =>
  !o.pausada && o.escuchando && !o.dicho && o.msSinOir > SIN_OIR_MS;
