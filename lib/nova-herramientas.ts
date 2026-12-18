// Una sola caja de herramientas para NOVA. El cerebro en vivo (lib/nova-live.ts) las llama directo; el modelo de
// respaldo (el que contesta cuando el cerebro en vivo no está disponible, en «Otra respuesta» y en «Conversar»)
// no sabe llamar funciones, así que las pide con una línea al final de su respuesta:
//   USAR HERRAMIENTA: dar_clima {"latitud": 29.42, "longitud": -98.49}
// El chat quita esa línea, ejecuta la MISMA herramienta que usa el cerebro en vivo y le devuelve el resultado en un
// mensaje [Studio] para que conteste. Así una herramienta nueva se declara una sola vez (en HERRAMIENTAS_LIVE).
// Imágenes, fotos y video siguen con sus etiquetas de siempre («CREAR IMAGEN:», «ORDEN AL DIRECTOR:»…).
import { HERRAMIENTAS_LIVE } from "./nova-live";

export const ETIQUETA_HERRAMIENTA = "USAR HERRAMIENTA:";

const plano = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// Las que el respaldo puede pedir, y con qué preguntas se le recuerdan (para no cargar sus instrucciones de más).
// resultado: true = lo que devuelve hay que contárselo a la persona (segunda vuelta); false = ya se ve en pantalla.
export const HERRAMIENTAS_RESPALDO: Record<string, { cuando: RegExp; resultado: boolean }> = {
  dar_clima: { cuando: /\b(clima|temperatura|llov\w*|lluvi\w*|llueve|pronostico|frio|calor|grados|weather|rain\w*|forecast|temperature)\b/, resultado: true },
  revisar_nova: { cuando: /\b(revisate|revisa tu estado|diagnostico|auditoria|autoanalisis|todo funciona|check yourself|self.?check|diagnos\w+)\b/, resultado: false },
  nueva_conversacion: { cuando: /\b(nueva conversacion|empezar de cero|empecemos de cero|limpia\w* el chat|borra\w* el chat|new conversation|start over|clear the chat)\b/, resultado: false },
  abrir_seccion: { cuando: /\b(abre|abrir|abreme|llevame|ve a|ir a|open|go to|take me to)\b/, resultado: false },
};

// Las herramientas que tocan a esta pregunta
export function herramientasPara(pregunta: string | undefined): string[] {
  const t = plano(pregunta ?? "");
  return t ? Object.keys(HERRAMIENTAS_RESPALDO).filter((n) => HERRAMIENTAS_RESPALDO[n].cuando.test(t)) : [];
}

// Lo que se suma a las instrucciones del respaldo cuando la pregunta toca alguna herramienta ("" si ninguna)
export function reglaHerramientas(pregunta: string | undefined): string {
  const nombres = herramientasPara(pregunta);
  if (!nombres.length) return "";
  const lineas = nombres.flatMap((n) => {
    const h = HERRAMIENTAS_LIVE.find((x) => x.name === n);
    if (!h) return [];
    const campos = Object.entries(h.parameters.properties).map(([k, v]) => `"${k}" (${v.description})`);
    return [`- ${n}: ${h.description}${campos.length ? ` Datos: ${campos.join("; ")}` : " Sin datos: {}."}`];
  });
  return [
    "\n## Herramientas de Studio",
    `Para esto tienes herramientas. Para usar una, termina tu respuesta con UNA sola línea así: ${ETIQUETA_HERRAMIENTA} nombre {"dato": valor} (JSON válido en una línea; {} si no lleva datos). Antes de esa línea escribe solo «Va.». Nunca inventes el resultado ni digas que no puedes: Studio la ejecuta y te manda el resultado en un mensaje que empieza con [Studio]; con eso le contestas a la persona. En un mensaje [Studio] no vuelvas a usar la herramienta.`,
    ...lineas,
  ].join("\n");
}

const LINEA = /^[ \t*_>`-]*USAR HERRAMIENTA:?[*_`]*[ \t]*([a-z_]+)\b[ \t]*(.*)$/im;
const LINEAS = /^[ \t*_>`-]*USAR HERRAMIENTA:?.*(?:\r?\n|$)/gim;

// La herramienta que pide la respuesta, o null (solo cuentan las que el respaldo puede pedir)
export function herramientaPedida(texto: string): { nombre: string; args: Record<string, unknown> } | null {
  const m = texto.match(LINEA);
  if (!m || !(m[1] in HERRAMIENTAS_RESPALDO)) return null;
  let args: Record<string, unknown> = {};
  try {
    const json = m[2].match(/\{.*\}/)?.[0];
    const v = json ? JSON.parse(json) : {};
    if (v && typeof v === "object" && !Array.isArray(v)) args = v as Record<string, unknown>;
  } catch {
    // JSON mal escrito: la herramienta se usa sin datos (el clima cae a la ubicación del aparato)
  }
  return { nombre: m[1], args };
}

// La respuesta sin la línea de la herramienta. Mientras el texto va llegando también quita la etiqueta a medias
// («USAR HERRA»), para que nunca se alcance a ver ni a leer en voz alta.
export function sinHerramienta(texto: string): string {
  const limpio = texto.replace(LINEAS, "");
  const corte = limpio.lastIndexOf("\n") + 1;
  const ultima = limpio.slice(corte).replace(/^[ \t*_>`-]+/, "");
  const aMedias = ultima.length >= 4 && ultima === ultima.toUpperCase() && ETIQUETA_HERRAMIENTA.startsWith(ultima);
  return (aMedias ? limpio.slice(0, corte) : limpio).trim();
}

// El mensaje con el que Studio le devuelve el resultado al respaldo (viaja como mensaje de la persona, no se ve en el chat)
export const MAX_RESULTADO = 2500;
export function mensajeResultado(nombre: string, resultado: Record<string, unknown>): string {
  const datos = JSON.stringify(resultado).slice(0, MAX_RESULTADO);
  return `[Studio] Resultado de ${nombre}: ${datos}\nCon esto contéstale a la persona lo que preguntó, breve y en su idioma. No uses la herramienta otra vez ni menciones este mensaje.`;
}
