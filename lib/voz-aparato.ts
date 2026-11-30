// La voz del propio teléfono o computadora (gratis y al instante) para que NOVA lea sus instrucciones.
// Aquí solo las reglas: qué voz elegir y cómo dejar el texto para que se oiga bien.

export type VozDisponible = { lang: string; name: string; localService?: boolean };

const ORDEN: Record<"es" | "en", string[]> = {
  es: ["es-mx", "es-us", "es-419", "es-"], // primero las latinas
  en: ["en-us", "en-"],
};

export function elegirVozAparato<V extends VozDisponible>(voces: V[], idioma: "es" | "en"): V | null {
  const norma = (l: string) => l.toLowerCase().replace("_", "-");
  for (const prefijo of ORDEN[idioma]) {
    const candidatas = voces.filter((v) => norma(v.lang).startsWith(prefijo));
    if (candidatas.length) return candidatas.find((v) => v.localService) ?? candidatas[0];
  }
  return null;
}

// Sin comillas angulares, emojis ni puntos suspensivos (el aparato los lee raro o hace pausas largas).
export function textoParaLeer(t: string): string {
  return t
    .replace(/[«»"]/g, "")
    .replace(/…/g, ".")
    .replace(/[\p{Extended_Pictographic}️]/gu, "")
    .replace(/\s+/g, " ")
    .trim();
}
