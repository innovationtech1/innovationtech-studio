// «NOVA ve tu video»: en el Editor avanzado, NOVA recibe el estado del video que la persona está armando y lo que
// la revisión le encontró (lib/revision-video.ts). Puede opinar con base real y pasarle órdenes al Director con
// una línea al final de su respuesta (como «CREAR IMAGEN:»). Quien cambia el video siempre es el Director.
// Solo reglas, sin pantalla ni red, para poder probarlas.

import { SEGUNDOS_TOMA, duracionClip, duracionTotal, presente } from "./linea-tiempo";
import type { Estado } from "./director";
import { MAX_ORDEN } from "./orden";
import type { Hallazgo } from "./revision-video";

export const MAX_VIDEO_NOVA = 1500; // letras del estado del video que viajan a NOVA
const MAX_BOTONES = 3;
const ETIQUETA = "ORDEN AL DIRECTOR:";

export const esEditorDeVideo = (seccion?: string | null): boolean => !!seccion?.startsWith("Videos → Editor avanzado");

const recorte = (t: string, max: number) => (t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t);

// El video en pocas líneas: lo que alguien vería al abrir el editor. Nunca viajan las fotos, solo sus datos.
export function textoProyecto(estado: Estado, hallazgos: Hallazgo[]): string {
  const { clips, ajustes: a } = estado;
  const clip = (i: number) => {
    const c = clips[i];
    if (!presente(c)) return `Clip ${i + 1}: vacío (sin foto).`;
    const tipo = c.tipo === "toma" ? `toma con IA, ${SEGUNDOS_TOMA} s` : c.tipo === "video" ? `video propio, ${Math.round(duracionClip(c))} s` : `foto, ${Math.round(duracionClip(c))} s`;
    const texto = c.caption.trim() ? `texto «${recorte(c.caption.trim(), 50)}»` : "sin texto";
    return `Clip ${i + 1}: ${tipo}, ${texto}.`;
  };
  const cabeza = [
    `Formato ${a.formato}. Dura ${Math.round(duracionTotal(clips))} s en total. Clips: ${clips.length}.`,
    `Tema: ${a.tema.trim() ? recorte(a.tema.trim(), 80) : "sin escribir"}.`,
  ];
  const pie = [
    `Guion: ${a.guion.trim() ? "sí" : "no"}. Voz: ${a.hayVoz ? "sí, ya generada" : "no"}. Subtítulos: ${a.subtitulos ? "sí" : "no"}.`,
    `Música: ${a.musica ? `sí (${a.estilo || "sin estilo"}, volumen ${Math.round(a.volumen * 100)} %)` : "no"}.`,
    `Llamado a la acción: ${a.cta.trim() ? `«${recorte(a.cta.trim(), 60)}»` : "no"}. Negocio en el cierre: ${a.negocio.trim() || "no"}.`,
    !clips.some(presente)
      ? "El video todavía no tiene fotos ni videos: primero hay que agregarlos."
      : hallazgos.length
        ? `Lo que la revisión encontró:\n${hallazgos.map((h) => `- ${h.texto}`).join("\n")}`
        : "La revisión no encontró nada que corregir.",
  ];
  // Los clips entran mientras quepan: la cabeza y el pie nunca se sacrifican
  const fijo = [...cabeza, ...pie].join("\n").length + 1;
  const lineas: string[] = [];
  let usado = fijo;
  for (let i = 0; i < clips.length; i++) {
    const l = clip(i);
    if (usado + l.length + 1 + 40 > MAX_VIDEO_NOVA) {
      lineas.push(`(y ${clips.length - i} clips más)`);
      break;
    }
    lineas.push(l);
    usado += l.length + 1;
  }
  return [...cabeza, ...lineas, ...pie].join("\n").slice(0, MAX_VIDEO_NOVA);
}

// Lo que el navegador manda como estado del video: solo texto y con tope (el servidor no confía en el tamaño)
export const limpiarVideoNova = (v: unknown): string => (typeof v === "string" ? v.trim().slice(0, MAX_VIDEO_NOVA) : "");

const LINEA = /^[ \t*_>-]*ORDEN AL DIRECTOR:?[*_]*[ \t]*(.*)$/m;
const LINEAS = /^[ \t*_>-]*ORDEN AL DIRECTOR:?[*_]*[ \t]*.*(?:\r?\n|$)/gm;

// La orden que NOVA le pasa al Director (la primera), o null
export function ordenPedida(texto: string): string | null {
  const m = texto.match(LINEA);
  const orden = (m?.[1] || "").replace(/\*+/g, "").trim().slice(0, MAX_ORDEN);
  return orden.length >= 3 ? orden : null;
}

// La respuesta sin la línea de orden; mientras el texto va llegando, también sin la etiqueta a medias
export function sinOrden(texto: string): string {
  const limpio = texto.replace(LINEAS, "");
  const corte = limpio.lastIndexOf("\n") + 1;
  const ultima = limpio.slice(corte).replace(/^[ \t*_>-]+/, "");
  const aMedias = ultima.length >= 7 && ultima === ultima.toUpperCase() && ETIQUETA.startsWith(ultima);
  return (aMedias ? limpio.slice(0, corte) : limpio).trim();
}

const sinAcentos = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
const REVISION = /\b(revisa\w*|review|check|opinas?|opinion|como va|como quedo|como se ve|que tal|que le falta|le falta|mejorarias|mejoras?|mejorar|profesional|consejos?|feedback)\b/;

// ¿La persona pidió una opinión de su video? (para mostrar los botones «Hazlo» de la revisión)
export const pideRevision = (texto: string): boolean => REVISION.test(sinAcentos(texto));

// Los botones «Hazlo» que van debajo de la respuesta: los hallazgos reales de la revisión, no lo que diga el modelo.
// Solo cuando pidió revisión y NOVA no mandó ya una orden por su cuenta.
export function botonesDeRevision(o: { pregunta: string; respuesta: string; hallazgos: Hallazgo[] }): Hallazgo[] {
  if (!pideRevision(o.pregunta) || ordenPedida(o.respuesta)) return [];
  return o.hallazgos.slice(0, MAX_BOTONES);
}

// Las reglas que NOVA recibe solo cuando la persona tiene un video abierto en el Editor avanzado
export const REGLAS_VIDEO = [
  "## Video abierto",
  "La persona está armando un video en el Editor avanzado y tú lo ves: abajo está su estado y lo que la revisión le encontró. Habla de ESE video; no inventes clips, textos ni problemas que no estén ahí.",
  "Si pide tu opinión o que lo revises, di las 2 o 3 mejoras más importantes de la revisión, en corto y con el número de clip cuando aplique; si la revisión no encontró nada, dilo y sugiere a lo mucho un detalle. La app le muestra un botón «Hazlo» por cada mejora: no escribas pasos.",
  "Si pide un cambio al video (música, duración, textos, voz, subtítulos, orden o borrar clips, formato, llamado a la acción), no expliques cómo: contesta en una frase y termina con una línea 'ORDEN AL DIRECTOR:' seguida del cambio, en español, corto y concreto (por ejemplo: ORDEN AL DIRECTOR: ponle música alegre y baja el volumen). El Director lo aplica y, si gasta imágenes, voz o tomas, le avisa el costo antes.",
  "Una sola orden por respuesta, siempre al final. Nunca digas que ya quedó: el Director lo hace y lo muestra en su caja.",
].join("\n");

// ---------- Voz de ida y vuelta con el Director ----------

const SI = /^(si|claro( que si)?|dale|adelante|hazlo|va|ok(ay)?|confirmo|de acuerdo|yes|sure|do it|go ahead)\b/;
const NO = /^(no|cancela\w*|mejor no|espera|detente|alto|cancel|stop|wait)\b/;

// Cuando el Director preguntó antes de gastar: ¿la persona dijo que sí o que no? Solo cuenta una respuesta corta;
// una frase larga es otra petición y se atiende como tal.
export function respuestaDeConfirmacion(texto: string): "si" | "no" | null {
  const t = sinAcentos(texto).replace(/[^a-z0-9 ]+/g, " ").trim().replace(/\s+/g, " ");
  if (!t || t.split(" ").length > 6) return null;
  if (/^no (se|entiendo|entendi)\b/.test(t)) return null; // una duda no es un «no»
  if (NO.test(t)) return "no";
  if (SI.test(t)) return "si";
  return null;
}

// Lo que NOVA dice (y deja escrito) cuando el Director termina, pregunta o falla
export function fraseDelDirector(e: { tipo: "hecho" | "costo" | "error" | "cancelado"; texto: string }): string {
  const t = e.texto.trim();
  if (e.tipo === "costo") return `${t} ¿Lo hago? Di «sí» o «no».`.trim();
  if (e.tipo === "cancelado") return "Cancelado: el video quedó como estaba.";
  if (e.tipo === "error") return t || "No pude hacer eso con el video.";
  return t || "Listo.";
}
