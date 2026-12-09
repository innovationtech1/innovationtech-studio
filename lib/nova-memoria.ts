// La memoria de NOVA en una conversación, compacta: a la IA no viaja toda la plática, sino
// los últimos mensajes, la idea principal (lo primero que pidió la persona) y un resumen corto de lo que pidió después.
// Sin llamadas a la IA: son recortes con reglas, así que no suman costo ni tiempo.
// Funciones puras (sin pantalla ni red) para poder probarlas.

export type MsgIA = { role: "user" | "assistant"; content: string };

export const RECIENTES = 8; // mensajes que viajan completos (o casi) en el chat escrito
export const RECIENTES_CONVERSAR = 6; // en la plática por voz
export const MAX_ULTIMO = 8000; // letras de cada uno de los dos últimos mensajes (la pieza de NOVA y lo que la persona pide sobre ella)
export const MAX_ANTERIOR = 2000; // letras de cada uno de los otros recientes
export const MAX_IDEA = 300;
export const MAX_LINEA = 140; // cada petición anterior, en el resumen
export const MAX_LINEAS = 8;
export const MAX_ENTRADA = 200; // de una plática más larga solo se mira lo último (y su primer mensaje, para la idea)

// Un texto en una línea y con tope: junta espacios y, si se pasa, corta sin partir una palabra y marca el corte con «…»
export function recortar(texto: string, max: number): string {
  const t = texto.replace(/\s+/g, " ").trim();
  if (t.length <= max) return t;
  const corte = t.slice(0, max);
  const espacio = corte.lastIndexOf(" ");
  return `${(espacio > 0 ? corte.slice(0, espacio) : corte).trimEnd()}…`;
}

// idea: lo primero que pidió la persona (solo si ya no va entre los recientes). antes: sus peticiones que ya no van,
// de la más vieja a la más nueva. recientes: lo que viaja a la IA como conversación; empieza siempre por la persona.
export function compactar(mensajes: MsgIA[], o: { conversar?: boolean } = {}): { idea: string | null; antes: string[]; recientes: MsgIA[] } {
  const primero = mensajes.find((m) => m.role === "user");
  const entrada = mensajes.slice(-MAX_ENTRADA);
  let desde = Math.max(0, entrada.length - (o.conversar ? RECIENTES_CONVERSAR : RECIENTES));
  while (desde < entrada.length && entrada[desde].role !== "user") desde++;
  const ultimo = entrada.length - 1;
  const recientes = entrada
    .slice(desde)
    // Los dos últimos van completos: lo que la persona acaba de pedir y la pieza de NOVA sobre la que lo pide
    .map((m, i) => ({ role: m.role, content: desde + i >= ultimo - 1 ? m.content.slice(0, MAX_ULTIMO) : m.content.length > MAX_ANTERIOR ? recortar(m.content, MAX_ANTERIOR) : m.content }));

  const fuera = entrada.slice(0, desde);
  if (!fuera.length || !primero) return { idea: null, antes: [], recientes };
  const antes = fuera
    .filter((m) => m.role === "user" && m !== primero)
    .slice(-MAX_LINEAS)
    .map((m) => recortar(m.content, MAX_LINEA));
  return { idea: recortar(primero.content, MAX_IDEA), antes, recientes };
}
