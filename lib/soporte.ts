// «Sugerencias y ayuda»: la conversación privada entre un negocio y el equipo de InnovationTECH.
// La persona deja ideas, dudas o problemas (con una captura si quiere) y soporte le contesta ahí mismo.
// Aquí solo las reglas: qué se acepta y cómo se resume. Guardar y leer está en lib/soporte-api.ts.

export const TIPOS_SOPORTE = ["idea", "problema", "mensaje"] as const;
export type TipoSoporte = (typeof TIPOS_SOPORTE)[number];

export const TEXTO_MAXIMO = 1000;
export const IMAGEN_MAXIMA = 450_000; // caracteres de la imagen ya achicada (unos 330 KB)
export const MENSAJES_POR_DIA = 40;
/** Cuántas veces al día le contesta NOVA a un negocio (tope de gasto). */
export const NOVA_POR_DIA = 30;
/** Si una persona de InnovationTECH contestó, NOVA guarda silencio este tiempo. */
export const PAUSA_POR_PERSONA = 30 * 60_000; // por negocio: de sobra para conversar, corta un envío en bucle

const ETIQUETA: Record<TipoSoporte, string> = { idea: "Idea para mejorar", problema: "Algo no funciona", mensaje: "Mensaje" };
export const etiquetaTipo = (t: TipoSoporte) => ETIQUETA[t];

export type ContextoSoporte = { seccion?: string; pantalla?: string; app?: string; idioma?: string; navegador?: string };

export type MensajeSoporte = {
  id: string;
  negocioId: string;
  de: "cliente" | "soporte" | "nova"; // «nova» = respuesta automática de NOVA
  autor: string; // correo de quien escribió
  texto: string;
  tipo: TipoSoporte;
  conImagen: boolean; // la imagen se guarda aparte y se pide solo al verla
  contexto?: ContextoSoporte;
  fecha: number;
};

// Lo que se ve de cada conversación en la lista del administrador.
export type HiloSoporte = {
  negocioId: string;
  negocio: string; // nombre del negocio
  correo: string; // de quien escribió último del lado del cliente
  actualizado: number;
  ultimo: string;
  sinLeerSoporte: number; // mensajes del cliente que soporte no ha visto
  sinLeerCliente: number; // respuestas que el cliente no ha visto
};

// Texto de una persona: sin espacios de sobra, conservando los saltos de línea.
const limpiarTexto = (t: unknown): string =>
  typeof t === "string"
    ? t
        .replace(/\r/g, "")
        .split("\n")
        .map((l) => l.replace(/[ \t]+/g, " ").trim())
        .join("\n")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
    : "";

const CAMPOS_CONTEXTO: (keyof ContextoSoporte)[] = ["seccion", "pantalla", "app", "idioma", "navegador"];
export function limpiarContexto(x: unknown): ContextoSoporte {
  const s = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  const out: ContextoSoporte = {};
  for (const k of CAMPOS_CONTEXTO) if (typeof s[k] === "string" && s[k]) out[k] = (s[k] as string).slice(0, k === "navegador" ? 160 : 40);
  return out;
}

export type MensajeValido =
  | { ok: true; texto: string; tipo: TipoSoporte; imagen?: string; contexto: ContextoSoporte }
  | { ok: false; error: string };

export function validarMensaje(cuerpo: unknown): MensajeValido {
  const c = (cuerpo && typeof cuerpo === "object" ? cuerpo : {}) as Record<string, unknown>;
  const texto = limpiarTexto(c.texto);
  if (texto.length > TEXTO_MAXIMO) return { ok: false, error: `El mensaje es muy largo. Usa hasta ${TEXTO_MAXIMO} letras.` };
  let imagen: string | undefined;
  if (c.imagen !== undefined && c.imagen !== null && c.imagen !== "") {
    if (typeof c.imagen !== "string" || !/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(c.imagen)) return { ok: false, error: "Esa imagen no se puede enviar. Prueba con otra." };
    if (c.imagen.length > IMAGEN_MAXIMA) return { ok: false, error: "La imagen pesa demasiado. Prueba con otra." };
    imagen = c.imagen;
  }
  if (!texto && !imagen) return { ok: false, error: "Escribe tu mensaje o agrega una imagen." };
  const tipo = (TIPOS_SOPORTE as readonly unknown[]).includes(c.tipo) ? (c.tipo as TipoSoporte) : "mensaje";
  return { ok: true, texto, tipo, imagen, contexto: limpiarContexto(c.contexto) };
}

export function validarRespuesta(cuerpo: unknown): { ok: true; negocioId: string; texto: string } | { ok: false; error: string } {
  const c = (cuerpo && typeof cuerpo === "object" ? cuerpo : {}) as Record<string, unknown>;
  const negocioId = typeof c.negocioId === "string" ? c.negocioId.trim() : "";
  if (!negocioId) return { ok: false, error: "Falta a qué negocio va la respuesta." };
  const texto = limpiarTexto(c.texto);
  if (!texto) return { ok: false, error: "Escribe tu respuesta." };
  if (texto.length > TEXTO_MAXIMO) return { ok: false, error: `La respuesta es muy larga. Usa hasta ${TEXTO_MAXIMO} letras.` };
  return { ok: true, negocioId, texto };
}

export function resumenDe(m: { texto: string; conImagen: boolean }): string {
  const una = m.texto.replace(/\s+/g, " ").trim();
  const corto = una.length > 76 ? `${una.slice(0, 75).trimEnd()}…` : una;
  if (m.conImagen) return corto ? `📷 ${corto}` : "📷 Imagen";
  return corto;
}
