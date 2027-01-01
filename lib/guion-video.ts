// El guionista de los videos de NOVA: una llamada aparte, dedicada solo a la voz en off.
// (1 ene 2027: Hector pidió videos de temas distintos y todos decían casi lo mismo: «Bienvenidos a…, su fuente de noticias…»,
// «desde asistentes virtuales hasta robots autónomos», «no te pierdas nuestras noticias diarias». El Director escribía el guion
// de paso, junto con todo lo demás del video, con una sola regla: «natural y entusiasta».)
// Puro: arma las instrucciones y limpia la respuesta; la llamada vive en app/api/text/route.ts (modo "guion_video").
import { limpiarGuion } from "./secuencia";

export const PALABRAS_POR_SEGUNDO = 2.3;
export const MIN_SEGUNDOS_GUION = 8;
export const MAX_SEGUNDOS_GUION = 130;
export const MAX_EVITAR = 600;

// Muletillas que hacían sonar igual a todos los videos: se prohíben en las instrucciones y se revisan en la respuesta
export const MULETILLAS = [
  "bienvenidos a",
  "su fuente de noticias",
  "a pasos agigantados",
  "esta aqui para quedarse",
  "la manera en que vivimos y trabajamos",
  "fascinante mundo",
  "no te pierdas",
  "mantente al tanto",
  "en este video exploraremos",
];
const sinAcentos = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
export const muletillasEn = (guion: string): string[] => MULETILLAS.filter((m) => sinAcentos(guion).includes(m));

// ¿El pedido es para informar o enseñar (noticias, explicación, datos) y no para vender?
const INFORMA = /\b(noticias?|acontecimientos?|novedades|avances?|explica\w*|que es|que son|como funciona\w*|aprend\w*|ensen\w*|tutorial|historia de|datos|curiosidades|tendencias?|resumen|analisis|impacto)\b/;
export const esInformativo = (orden: string): boolean => INFORMA.test(sinAcentos(orden));

export function promptGuionVideo(o: { orden: string; segundos: number; textos?: string[]; marca?: string; ingles: boolean; evitar?: string }): { system: string; user: string } {
  const palabras = Math.round(o.segundos * PALABRAS_POR_SEGUNDO);
  const informa = esInformativo(o.orden);
  const textos = (o.textos ?? []).map((t) => t.trim()).filter(Boolean);
  const system = [
    "Eres guionista profesional de videos cortos verticales (Shorts, Reels, TikTok). Escribes SOLO la voz en off.",
    `Duración: ${o.segundos} segundos. Escribe unas ${palabras} palabras (entre ${Math.round(palabras * 0.85)} y ${Math.round(palabras * 1.1)}).`,
    "",
    "ESTRUCTURA:",
    "1. Gancho (primera frase, máximo 14 palabras): una pregunta, un dato o una afirmación que sorprenda, sobre el TEMA del video. Prohibido empezar saludando, dando la bienvenida, presentando el canal o diciendo «en este video».",
    informa
      ? "2. Desarrollo: tres ideas concretas sobre el tema, en orden lógico. Primero explica el concepto central en palabras sencillas (qué es). Después, por qué importa. Después, qué cambia para quien mira. Cada idea lleva un ejemplo o un detalle específico, no generalidades."
      : "2. Desarrollo: el problema o el deseo de quien mira, qué ofrece la marca y por qué conviene, con detalles concretos del pedido. Nada de generalidades.",
    "3. Cierre (una sola frase): una llamada a la acción que salga del tema (por ejemplo, una pregunta para que comenten, o invitar a suscribirse para seguir el tema). La marca se nombra a lo más una vez en todo el guion, y solo aquí.",
    "",
    "VERACIDAD:",
    "- Usa solo los hechos que vengan en el pedido y lo que es conocimiento establecido. No inventes cifras, fechas, nombres, estudios ni noticias.",
    "- Si el pedido trae datos ya comprobados, el guion se basa en ESOS datos.",
    "- Si algo todavía no existe, es una posibilidad o los expertos no se ponen de acuerdo, dilo así de claro. No lo presentes como un hecho.",
    "- Si no tienes un dato reciente, explica el tema sin fingir que das noticias de hoy.",
    "",
    "ESTILO:",
    "- Frases cortas, para decirse en voz alta. Una idea por frase. Habla de «tú».",
    "- Palabras sencillas y precisas. Cada frase debe decir algo que no se podría decir de cualquier otro tema.",
    `- Prohibido el relleno: «revolucionando», «a pasos agigantados», «está aquí para quedarse», «la manera en que vivimos y trabajamos», «el fascinante mundo de», «no te pierdas», «mantente al tanto», «desde… hasta…», «su fuente de noticias».`,
    "- Los números se escriben como se dicen. Sin siglas sin explicar.",
    "- Solo el texto que se lee: sin título, sin comillas, sin emojis, sin hashtags, sin listas y sin indicaciones de escena ni de música.",
    textos.length ? `\nEl video muestra estas escenas, en este orden; el guion las acompaña sin leerlas tal cual:\n${textos.map((t, i) => `${i + 1}. ${t}`).join("\n")}` : "",
    o.evitar?.trim() ? `\nLos videos anteriores de esta persona empezaron y cerraron así. Este debe empezar y cerrar de forma claramente distinta:\n${o.evitar.trim().slice(0, MAX_EVITAR)}` : "",
    o.marca ? `\nContexto de la marca (para el tono y el cierre; no lo recites):\n${o.marca}` : "",
    o.ingles ? "\nWrite the voice-over in English." : "\nEscribe el guion en español.",
  ]
    .filter((l) => l !== "")
    .join("\n");
  return { system, user: `Pedido del video: ${o.orden}\n\nEscribe el guion.` };
}

// La respuesta ya limpia, o "" si no sirve (muy corta para ser un guion)
export function limpiarGuionVideo(salida: string, segundos: number): string {
  const guion = limpiarGuion(salida);
  const minimo = Math.max(8, Math.round(segundos * PALABRAS_POR_SEGUNDO * 0.4));
  return guion.split(/\s+/).filter(Boolean).length >= minimo ? guion : "";
}

// ---------- Para que cada video empiece y cierre distinto ----------
// Se recuerdan (en el dispositivo) la primera y la última frase de los últimos guiones
export const CLAVE_GUIONES = "reel:guiones-recientes";
const frases = (g: string) => g.split(/(?<=[.!?…])\s+/).map((f) => f.trim()).filter(Boolean);
export function puntasDeGuion(guion: string): string {
  const f = frases(guion);
  if (f.length === 0) return "";
  const corta = (t: string) => (t.length > 110 ? `${t.slice(0, 107)}…` : t);
  return f.length === 1 ? corta(f[0]) : `${corta(f[0])} / ${corta(f[f.length - 1])}`;
}
export function recordarGuion(guardado: string | null, guion: string): string {
  let lista: string[] = [];
  try {
    const v = JSON.parse(guardado ?? "[]");
    if (Array.isArray(v)) lista = v.filter((x): x is string => typeof x === "string");
  } catch {
    /* lo guardado no sirve: se empieza de nuevo */
  }
  const puntas = puntasDeGuion(guion);
  return JSON.stringify(puntas ? [puntas, ...lista.filter((x) => x !== puntas)].slice(0, 3) : lista.slice(0, 3));
}
export function guionesAEvitar(guardado: string | null): string {
  try {
    const v = JSON.parse(guardado ?? "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string").map((x) => `- ${x}`).join("\n").slice(0, MAX_EVITAR) : "";
  } catch {
    return "";
  }
}
