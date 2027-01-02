// «NOVA ve tu video»: en el Editor avanzado, NOVA recibe el estado del video que la persona está armando y lo que
// la revisión le encontró (lib/revision-video.ts). Puede opinar con base real y pasarle órdenes al Director con
// una línea al final de su respuesta (como «CREAR IMAGEN:»). Quien cambia el video siempre es el Director.
// Solo reglas, sin pantalla ni red, para poder probarlas.

import { CIERRE, SEGUNDOS_TOMA, duracionClip, duracionTotal, presente } from "./linea-tiempo";
import type { Clip } from "./linea-tiempo";
import { MAX_CLIPS, MAX_FOTO_DIRECTOR, MIN_FOTO_DIRECTOR, clipsPara } from "./director";
import type { Accion, Estado, Pendiente } from "./director";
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

// La etiqueta vale al inicio de la línea o después de «Va.» en la misma línea (así la escribe a veces el modelo),
// en mayúsculas o no. Siempre con sus dos puntos: una frase que solo nombra al Director no es una orden.
const LINEA = /[ \t*_>-]*\bORDEN AL DIRECTOR:[*_]*[ \t]*(.*)$/im;
const LINEAS = /[ \t*_>-]*\bORDEN AL DIRECTOR:.*$/gim;

// La orden que NOVA le pasa al Director (la primera), o null
export function ordenPedida(texto: string): string | null {
  const m = texto.match(LINEA);
  const orden = (m?.[1] || "").replace(/\*+/g, "").trim().slice(0, MAX_ORDEN);
  return orden.length >= 3 ? orden : null;
}

// La respuesta sin la línea de orden; mientras el texto va llegando, también sin la etiqueta a medias
export function sinOrden(texto: string): string {
  const limpio = texto.replace(LINEAS, "").replace(/\n{2,}/g, "\n");
  // La etiqueta a medias al final («ORDEN AL DIR»), venga sola o después de «Va.»
  for (let k = ETIQUETA.length; k >= 7; k--) if (limpio.endsWith(ETIQUETA.slice(0, k))) return limpio.slice(0, -k).trim();
  return limpio.trim();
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
  "También van como orden: que las fotos cambien al ritmo de la música, un estilo de transiciones (rápido, suave o dinámico), grabar el video («crea el video») y deshacer lo último («deshaz»).",
  "Ejecución directa: contesta solo «Va.» y la orden; no describas lo que se va a hacer ni repitas lo que pidió.",
  "Una sola orden por respuesta, siempre al final. Nunca digas que ya quedó: el Director lo hace y avisa aquí mismo.",
].join("\n");

// La regla corta para cuando la persona pide un video desde cualquier pantalla y todavía no hay uno armado
export const REGLAS_VIDEO_NUEVO = [
  "## Crear un video desde aquí",
  "Puedes crear videos sin que la persona cambie de pantalla. Si pide un video o un reel, hazlo sin describir el video, sin explicar pasos y sin preguntar de más: contesta solo «Va.» y termina con 'ORDEN AL DIRECTOR:' en su propia línea, con el pedido completo en español (tema, duración y música si los dijo), con 4 imágenes y voz en off salvo que pida otra cosa, y que acabe en «y graba el video» (ejemplo: ORDEN AL DIRECTOR: arma un video de 30 segundos de la promo 2x1 con 4 imágenes, voz en off y música alegre, y graba el video).",
  "Si no dijo cuánto debe durar, pregúntaselo antes (30 segundos, 1 minuto o minuto y medio) y no mandes la orden; cuando lo diga, ponlo en la orden en segundos.",
  "El video se arma en el navegador de la persona, no en la nube: que no cierre ni cambie de pestaña mientras se crea.",
  "Si pide usar sus tomas con IA o imágenes guardadas, ponlo en la orden: «con mis tomas con IA guardadas» o «con las imágenes de mi galería».",
  "Usa solo lo que la persona dijo: si no dijo de qué trata el video, pregúntaselo y no mandes la orden; nunca inventes el tema.",
  "El video terminado aparece solo en el panel «Tus videos».",
].join("\n");

const VIDEO = /\b(videos?|reels?|clips?|musica|music|cancion|subtitulos?|subtitles?|voz en off|guion|transici\w+|ritmo|rhythm|graba\w*|deshaz\w*|deshacer|undo)\b/;

// ¿El mensaje trata de un video? (fuera del editor, solo entonces viajan las reglas de video: «NOVA eficiente»)
export const hablaDeVideo = (texto: string): boolean => VIDEO.test(sinAcentos(texto));

const DESHACER = /^(deshaz\w*|deshacer|undo|regresa\w*( \w+)? como estaba|vuelve como estaba)\b/;

// «Deshaz»: se atiende sin IA. Solo una orden corta que empieza por ahí; una frase larga es otra petición.
export function esDeshacer(orden: string): boolean {
  const t = sinAcentos(orden).replace(/[^a-z0-9 ]+/g, " ").trim().replace(/\s+/g, " ");
  return !!t && t.split(" ").length <= 5 && DESHACER.test(t);
}

// Lo que viaja a NOVA sobre el video, según dónde está la persona y de qué habla.
// enCurso: hay un pedido de video a medias en esta conversación (el Director acaba de contestar o preguntar).
export function videoParaNova(o: { seccion?: string | null; pregunta: string; enCurso: boolean; proyecto: { estado: Estado; hallazgos: Hallazgo[] } | null }): { video?: string; crearVideo?: true } {
  const estado = () => textoProyecto(o.proyecto!.estado, o.proyecto!.hallazgos);
  if (esEditorDeVideo(o.seccion)) return o.proyecto ? { video: estado() } : {};
  if (!o.enCurso && !hablaDeVideo(o.pregunta)) return {};
  return o.proyecto?.estado.clips.some(presente) ? { video: estado() } : { crearVideo: true };
}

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

// ---------- El resumen honesto del video terminado ----------
// Lo que el video lleva DE VERDAD, contado de sus clips: para que NOVA no diga «usé solo tus tomas» si salieron imágenes.
// (31 dic 2026: NOVA decía que usaba solo tomas guardadas y el video salía con puras imágenes.)
// sinToma: tomas con IA que no se pudieron traer al grabar (ahí se ve la foto con zoom): no cuentan como tomas.
// noGeneradas: tomas con IA que se pidieron y el servicio no pudo generar (no se cobran): esas escenas van como imagen.
export function resumenDeVideo(clips: Clip[], o: { guardadas: ReadonlySet<string>; sinToma?: number; noGeneradas?: number }): string {
  const lista = clips.filter(presente);
  const tomas = lista.filter((c) => c.tipo === "toma");
  const fallidas = Math.min(tomas.length, o.sinToma ?? 0);
  // Las que no llegaron no se cuentan como tomas (no se sabe cuáles fueron: se descuentan primero de las guardadas)
  const marcadas = tomas.filter((c) => c.trabajoId && o.guardadas.has(c.trabajoId)).length;
  const deGuardadas = Math.max(0, marcadas - fallidas);
  const nuevas = Math.max(0, tomas.length - marcadas - Math.max(0, fallidas - marcadas));
  const fotos = lista.filter((c) => c.tipo === "foto").length + fallidas;
  const videos = lista.filter((c) => c.tipo === "video").length;
  const n = (k: number, uno: string, varios: string) => `${k} ${k === 1 ? uno : varios}`;
  const partes = [
    deGuardadas ? n(deGuardadas, "toma con IA guardada", "tomas con IA guardadas") : "",
    nuevas ? n(nuevas, "toma con IA nueva", "tomas con IA nuevas") : "",
    fotos ? n(fotos, "imagen", "imágenes") : "",
    videos ? n(videos, "video tuyo", "videos tuyos") : "",
  ].filter(Boolean);
  const lleva = partes.length > 1 ? `${partes.slice(0, -1).join(", ")} y ${partes[partes.length - 1]}` : partes[0] ?? "";
  const sin = tomas.length - fallidas === 0 && !fallidas ? " No lleva tomas con IA." : fallidas ? ` ${n(fallidas, "toma no se pudo traer y quedó", "tomas no se pudieron traer y quedaron")} como imagen.` : "";
  const ng = o.noGeneradas ?? 0;
  const fallo = ng ? ` ${n(ng, "toma con IA no se pudo generar y no se cobró: esa escena quedó", "tomas con IA no se pudieron generar y no se cobraron: esas escenas quedaron")} como imagen.` : "";
  return `Dura ${Math.round(duracionTotal(lista))} segundos${lleva ? ` y lleva ${lleva}` : ""}.${ng ? "" : sin}${fallo}`;
}

// Lo que NOVA dice (y deja escrito) cuando el Director termina, pregunta o falla
export function fraseDelDirector(e: { tipo: "hecho" | "costo" | "error" | "cancelado" | "video"; texto: string; url?: string; resumen?: string }): string {
  const t = e.texto.trim();
  if (e.tipo === "video") return `Listo: tu video está en «Tus videos» y en tu Galería.${e.resumen ? ` ${e.resumen}` : ""}`;
  // Con guion gráfico: se aprueba el plan completo, o se pide cambiar una escena, antes de gastar
  if (e.tipo === "costo" && e.resumen) return `${e.resumen} ${t} ¿Lo apruebas? Di «sí», «no» o qué escena cambiar.`.replace(/\s+/g, " ").trim();
  if (e.tipo === "costo") return `${t} ¿Lo hago? Di «sí» o «no».`.trim();
  if (e.tipo === "cancelado") return e.texto || "Cancelado: el video quedó como estaba.";
  if (e.tipo === "error") return t || "No pude hacer eso con el video.";
  return t || "Listo.";
}


// ---------- El estado real del video (para que NOVA nunca lo invente) ----------
// nada: no hay video en proceso. pedido: el Director ya tiene la orden. costo: espera un «sí» o un «no».
// trabajando: se está grabando. listo: ya está en el chat y en la Galería. error: el último no se pudo terminar.
export type EstadoVideoNova = "nada" | "pedido" | "costo" | "trabajando" | "listo" | "error";
const ESTADOS: EstadoVideoNova[] = ["nada", "pedido", "costo", "trabajando", "listo", "error"];
export const limpiarEstadoVideo = (x: unknown): EstadoVideoNova | undefined => ESTADOS.find((e) => e === x);

export function estadoTrasAviso(e: { tipo: "hecho" | "costo" | "error" | "cancelado" | "video"; texto: string; grabando?: boolean }): EstadoVideoNova {
  if (e.tipo === "costo") return "costo";
  if (e.tipo === "video") return "listo";
  if (e.tipo === "error") return "error";
  return e.tipo === "hecho" && e.grabando ? "trabajando" : "nada";
}

const PREGUNTA = /\b(donde esta|donde quedo|quiero ver|no veo|no lo veo|no la veo|a la espera|sigo esperando|estoy esperando|que esperas|ya esta|ya quedo|cuanto falta|vista previa|ensename|muestrame|mostrarme)\b/;
const PEDIR = /\b(haz\w*|crea\w*|arma\w*|genera\w*|ponle|quita\w*|cambia\w*)\b/;

// ¿Pregunta por el video que espera (dónde está, quiere verlo, cuánto falta)? Eso se contesta con el estado real, sin IA.
export function preguntaPorElVideo(texto: string): boolean {
  const t = sinAcentos(texto);
  return t.split(/\s+/).filter(Boolean).length <= 14 && PREGUNTA.test(t) && !PEDIR.test(t);
}

const DICHO: Record<EstadoVideoNova, string> = {
  nada: "Todavía no hay ningún video en proceso. Dime de qué lo quieres y lo armo.",
  pedido: "Tu pedido ya lo tiene el Director. En cuanto conteste te aviso aquí mismo.",
  costo: "El Director espera tu respuesta.",
  trabajando: "Sigo grabando tu video. Aparece aquí mismo en cuanto termine; deja la app abierta.",
  listo: "Tu video está aquí arriba, en esta conversación, y también en tu Galería.",
  error: "El último video no se pudo terminar. Pídemelo otra vez y lo intento de nuevo.",
};

// Lo que NOVA contesta cuando preguntan por el video: sale del estado real. fraseCosto: la última pregunta del Director.
export const respuestaDeEstado = (estado: EstadoVideoNova, fraseCosto = ""): string => (estado === "costo" && fraseCosto ? `${DICHO.costo} ${fraseCosto}` : DICHO[estado]);

const PARA_NOVA: Record<EstadoVideoNova, string> = {
  nada: "no hay ningún video en proceso",
  pedido: "el Director ya tiene el pedido y aún no contesta",
  costo: "el Director espera que la persona diga «sí» o «no» al costo",
  trabajando: "se está grabando; aparecerá solo en este chat al terminar",
  listo: "el último video ya está en este chat y en la Galería",
  error: "el último video no se pudo terminar",
};

// Va en las instrucciones cuando la plática trata de un video
export const reglaDeEstado = (estado: EstadoVideoNova): string =>
  `Estado real del video ahora: ${PARA_NOVA[estado]}. Nunca digas que un video está listo, en proceso, generándose o por mostrarse si este estado no lo dice; tú no puedes mostrar videos ni vistas previas: aparecen solos en el chat.`;

// ---------- Ejecución directa ----------
// ¿Hay que detenerse a preguntar antes de gastar? Lo pedido a NOVA con ejecución directa se hace de una vez cuando
// solo usa imágenes y voz del plan; las tomas con IA se preguntan siempre, y la caja del Director en el editor también.
export function hayQueConfirmar(gasto: { imagenes: number; voces: number; tomas: number }, o: { deNova: boolean; directa: boolean }): boolean {
  if (gasto.imagenes + gasto.voces + gasto.tomas === 0) return false;
  return !(o.deNova && o.directa && gasto.tomas === 0);
}

// Lo que NOVA pide siempre termina en un video grabado: la persona solo ve el panel de NOVA, así que una orden
// que arma o cambia el video sin pedir «grábalo» la dejaría esperando para siempre. Lo escrito en el editor no se toca.
export function conGrabacion(pendientes: Pendiente[], o: { deNova: boolean; hayFotos: boolean }): Pendiente[] {
  if (!o.deNova) return pendientes;
  if (pendientes.some((p) => p.tipo === "crear_video" || p.tipo === "generar_ia" || p.tipo === "vista_previa")) return pendientes;
  if (!o.hayFotos && !pendientes.some((p) => p.tipo === "imagen")) return pendientes;
  return [...pendientes, { tipo: "crear_video" }];
}

// ---------- La narración de los videos de NOVA: va siempre (salvo «sin voz»), hecha de lo pedido y a la medida ----------
const SIN_VOZ = /\b(sin|without|no)\s+(la\s+|una\s+|a\s+)?(voz|narraci[oó]n|narrador|locuci[oó]n|voice-?\s?over|voice|narration)|\bno\s+(le\s+|lo\s+)?(pongas|quiero|lleve|uses|agregues)\s+(la\s+|una\s+)?(voz|narraci[oó]n)/i;
export const pideSinVoz = (orden: string) => SIN_VOZ.test(orden);

const PALABRAS_POR_SEGUNDO = 2.3; // el mismo ritmo que se le pide al Director
const palabras = (t: string) => t.trim().split(/\s+/).filter(Boolean);

// Deja el guion en lo que la voz alcanza a decir en esos segundos: oraciones completas; si ni la primera cabe, se corta
export function recortarGuion(guion: string, segundos: number): string {
  const tope = Math.max(6, Math.round(segundos * PALABRAS_POR_SEGUNDO));
  if (palabras(guion).length <= tope) return guion.trim();
  const oraciones = guion.match(/[^.!?…]+[.!?…]+|[^.!?…]+$/g)?.map((o) => o.trim()).filter(Boolean) ?? [];
  const dentro: string[] = [];
  let n = 0;
  for (const o of oraciones) {
    const k = palabras(o).length;
    if (n + k > tope) break;
    dentro.push(o);
    n += k;
  }
  if (dentro.length) return dentro.join(" ");
  return `${palabras(guion).slice(0, tope).join(" ").replace(/[,;:.]+$/, "")}.`;
}

// El video que arma NOVA lleva narración aunque el Director no la escriba (sale de sus textos y su cierre),
// no la lleva si la persona dijo «sin voz», y nunca es más larga que el video
export function guionDeNova(acciones: Accion[], orden: string): Accion[] {
  const sinVoz = pideSinVoz(orden);
  return acciones.map((a) => {
    if (a.tipo !== "armar") return a;
    if (sinVoz) return { ...a, guion: "" };
    const respaldo = [...a.textos, a.cta].map((t) => t.trim().replace(/[.!?…]+$/, "")).filter(Boolean).map((t) => `${t}.`).join(" ");
    return { ...a, guion: recortarGuion(a.guion.trim() || respaldo, a.clips * a.segundosPorFoto) };
  });
}

// ---------- «Usa mis tomas guardadas» ----------
// (31 dic 2026: Hector le pidió a NOVA un video «solo con las tomas de IA guardadas, no generes ninguna nueva» y salieron puras imágenes.)
const GUARDADAS = /\btomas?\b[^.]{0,60}\b(guardad\w+|almacenad\w+|galeria|que ya (tengo|tienes|existen|estan|hay|hice|cree)|ya (generad|cread|hech)\w+|existentes)\b|\b(no|sin)\s+(generes|generar|crees|crear|gastes|gastar|uses|usar)\s+(ninguna\s+|mas\s+|mis\s+)?(tomas?\s+)?(nuevas?|tomas?)\b|\bmis tomas con ia\b|\b(saved|stored|existing)\s+(ai\s+)?(takes|shots|clips)\b/;
export const pideTomasGuardadas = (orden: string): boolean => GUARDADAS.test(sinAcentos(orden));

// «Con las imágenes de mi galería», «con lo que ya tengo guardado», «no crees imágenes nuevas»
const DE_GALERIA = /\b(imagen(es)?|fotos?|contenido|material|lo que)\b[^.]{0,50}\b(galeria|guardad\w+|almacenad\w+|que ya (tengo|tienes|existen|estan|hay|hice|cree)|ya (generad|cread|hech)\w+|existentes)\b|\b(usa\w*|utiliza\w*|agarra\w*|saca\w*|con)\b(?:(?!\btomas?\b)[^.]){0,40}\b(de|en) (mi|la|tu) galeria\b|\b(no|sin)\s+(generes|generar|crees|crear)\s+(ninguna\s+|mas\s+)?(imagen(es)?|fotos?|nada)\s+nuev\w+|\b(saved|existing|gallery)\s+(images|photos|pictures)\b/;
export const pideDeGaleria = (orden: string): boolean => DE_GALERIA.test(sinAcentos(orden));

// «Solo tomas», «únicamente tomas con IA», «no imágenes, quiero tomas»: el video va solo con tomas guardadas («no imágenes nuevas» es otra cosa)
const SOLO_TOMAS = /\b(solo|solamente|unicamente|exclusivamente|puras?|nada mas)\b[^.]{0,40}\btomas?\b|\btomas?\b[^.]{0,60}\b(unicamente|solamente|exclusivamente|nada mas)\b|\btomas?\b[\s\S]{0,80}\b(unicamente|exclusivamente)\b|\b(no|sin)\s+(quiero\s+|uses\s+|usar\s+|pongas\s+|metas\s+)?imagenes\b(?!\s+nuev)/;
export const pideSoloTomas = (orden: string): boolean => SOLO_TOMAS.test(sinAcentos(orden));

// Lo que la persona DIJO (sus propias palabras, no el resumen que hace NOVA): ¿pidió hacer el video con lo que ya tiene guardado?
// (31 dic 2026: Hector decía «mis tomas de IA de la galería» y NOVA en vivo lo pasaba como «imágenes»: el video salía sin tomas.)
const MIS_TOMAS = /\bmis tomas\b|\btomas?\b[^.]{0,30}\b(generad|cread|hech)\w+/;
export function guardadoSegunLoDicho(dicho: string): "solo_tomas" | "tomas" | "imagenes" | "ambos" | null {
  const t = sinAcentos(dicho);
  const tomas = pideTomasGuardadas(dicho) || MIS_TOMAS.test(t);
  const solo = pideSoloTomas(dicho);
  // Con tomas pedidas, las imágenes solo cuentan si se piden JUNTAS («mis imágenes y mis tomas», «tomas y también fotos»):
  // decir «imágenes… bueno, tomas» es corregirse, no pedir las dos cosas
  const juntas = /\b(imagen(es)?|fotos?)\b[^.]{0,40}\b(y|e|tambien|mas|junto)\b[^.]{0,25}\btomas?\b|\btomas?\b[^.]{0,40}\b(y|e|tambien|mas|junto)\b[^.]{0,25}\b(imagen(es)?|fotos?)\b/.test(t);
  const galeria = pideDeGaleria(dicho) && !solo && (!tomas || juntas);
  if (tomas) return solo ? "solo_tomas" : galeria ? "ambos" : "tomas";
  return galeria ? "imagenes" : null;
}

// Un video SOLO de tomas: cada toma dura 5 s fijos, así que con los mismos clips que un video de fotos saldría mucho más corto
// (31 dic 2026: Hector pidió un minuto y salieron 23 s: 4 tomas + cierre). Se ponen los clips que hagan falta para
// llegar a la duración pedida (hasta el máximo de clips). Los textos en pantalla se reparten; lo demás se repite del más cercano.
type Armar = Extract<Accion, { tipo: "armar" }>;
export function alargarParaTomas(a: Armar): Armar {
  return conMasClips(a, Math.min(MAX_CLIPS, Math.max(a.clips, Math.ceil((a.clips * a.segundosPorFoto) / SEGUNDOS_TOMA))));
}
function conMasClips(a: Armar, clips: number): Armar {
  if (clips <= a.clips) return a;
  const origen = (j: number) => Math.min(a.clips - 1, Math.floor((j * a.clips) / clips)); // de qué clip original sale el clip j
  const inicio = (i: number) => Math.floor((i * clips) / a.clips); // dónde cae el clip original i
  const repetir = (l: string[] | undefined) => (l ? Array.from({ length: clips }, (_, j) => l[origen(j)] ?? "") : undefined);
  const textos = Array.from({ length: clips }, () => "");
  a.textos.forEach((t, i) => i < a.clips && (textos[inicio(i)] = t));
  const planos = repetir(a.planos);
  const movimientos = repetir(a.movimientos);
  return { ...a, clips, textos, imagenes: repetir(a.imagenes)!, ...(planos ? { planos } : {}), ...(movimientos ? { movimientos } : {}) };
}

// ---------- «Un video de un minuto y medio» ----------
// (1 ene 2027: Hector pidió a NOVA un video de minuto y medio y salió de 23 s: el Director puso 4 clips y se llenaron de tomas de 5 s.)
// La duración que la persona dijo, en segundos (entre 5 y 120), o null si no dijo ninguna.
const NUMEROS: Record<string, number> = { un: 1, una: 1, uno: 1, dos: 2 };
export function segundosPedidos(texto: string): number | null {
  const t = sinAcentos(texto);
  const acotar = (s: number) => Math.min(120, Math.max(5, Math.round(s)));
  let m: RegExpExecArray | null;
  if ((m = /\b(\d):([0-5]\d)\b/.exec(t))) return acotar(Number(m[1]) * 60 + Number(m[2]));
  if (/\bmedio minuto\b/.test(t)) return 30;
  // «un minuto y medio», «un minuto 30», «minuto con 45 segundos». Con varias («entre un minuto y un minuto y medio») vale la más larga.
  const MINUTOS = /\b(?:(\d{1,2}|un|una|uno|dos)\s+)?minutos?(\s+y\s+medio)?(?:\s+(?:y\s+|con\s+)?(?:(\d{1,2})\s+segundos?|(15|20|30|40|45|50|treinta|quince)\b))?/g;
  let mayor = 0;
  while ((m = MINUTOS.exec(t))) {
    // «minutos de NOVA», «minutos con NOVA»: no es la duración de un video
    if (/^\s+(de|con)\s+nova\b/.test(t.slice(m.index + m[0].length))) continue;
    const min = m[1] ? (NUMEROS[m[1]] ?? Number(m[1])) : 1;
    const extra = m[3] ? Number(m[3]) : m[4] ? ({ treinta: 30, quince: 15 } as Record<string, number>)[m[4]] ?? Number(m[4]) : 0;
    mayor = Math.max(mayor, min * 60 + (m[2] ? 30 : 0) + extra);
  }
  if (mayor) return acotar(mayor);
  if ((m = /\b(\d{1,3})\s*(?:s|seg|segs|segundos?)\b/.exec(t))) return acotar(Number(m[1]));
  return null;
}
// Si NOVA resumió el pedido sin la duración pero la persona sí la dijo, se le agrega (como con las tomas)
export function pedidoConDuracion(pedido: string, dicho: string): string {
  if (segundosPedidos(pedido)) return pedido;
  // De lo dicho solo cuenta lo que pide; «el anterior duró 23 segundos» o «me lo hizo de 43» cuentan lo que pasó, no lo que quiere
  const pide = dicho
    .split(/[.?!\n]+/)
    .filter((frase) => !/\b(duro|hizo|salio|quedo|fue|duraba|tardo)\b/.test(sinAcentos(frase)))
    .join(". ");
  const s = segundosPedidos(pide);
  return s ? `${pedido.trim().replace(/[.\s]+$/, "")}, de ${s} segundos` : pedido;
}
// Cuánto debe durar el video al decidir cuántas tomas de 5 s caben: lo que la persona dijo o, si no dijo, lo que dura leer el guion
export function duracionObjetivo(pedida: number | null, guion: string): number | null {
  const palabras = guion.trim() ? guion.trim().split(/\s+/).length : 0;
  const deGuion = palabras >= 12 ? Math.min(120, Math.round(palabras / 1.9)) : 0;
  const s = Math.max(pedida ?? 0, deGuion);
  return s > 0 ? s : null;
}
// Lo que se le agrega a la orden para el Director: la cuenta ya hecha, para que no la haga él
export function conPistaDeDuracion(orden: string): string {
  const s = segundosPedidos(orden);
  if (!s) return orden;
  return `${orden.trim()} (Duración pedida: ${s} segundos. Si armas el video usa "clips": ${clipsPara(s)} y un guion de unas ${Math.round(s * 1.9)} palabras.)`;
}
// Y si aun así armó menos clips de los que hacen falta, se completan (los textos se reparten; lo demás se repite del más cercano)
export function conDuracionPedida(acciones: Accion[], orden: string): Accion[] {
  const s = segundosPedidos(orden);
  if (!s) return acciones;
  return acciones.map((a) => {
    if (a.tipo !== "armar" || a.soloTomas) return a;
    const r = conMasClips(a, clipsPara(s));
    const cada = Math.round(((s - CIERRE) / r.clips) * 10) / 10;
    return { ...r, segundosPorFoto: Math.min(MAX_FOTO_DIRECTOR, Math.max(MIN_FOTO_DIRECTOR, cada)) };
  });
}
// Cuántas tomas guardadas (5 s fijos cada una) caben en un video de esa duración sin que las fotos tengan que pasar de 12 s
export function tomasQueCaben(clips: number, segundos: number | null): number {
  if (!segundos || clips <= 0) return Infinity;
  const FOTO_LARGA = 12;
  return Math.max(0, Math.min(clips, Math.floor((FOTO_LARGA * clips - (segundos - CIERRE)) / (FOTO_LARGA - SEGUNDOS_TOMA))));
}

// Si la persona lo pidió así, el video se arma con lo que ya tiene guardado aunque el Director no lo haya marcado;
// con tomas guardadas nunca se piden tomas nuevas
export function conTomasGuardadas(acciones: Accion[], orden: string): Accion[] {
  const tomas = pideTomasGuardadas(orden);
  const solo = tomas && pideSoloTomas(orden); // solo tomas: nada de imágenes de la galería; si faltan, las tomas se repiten
  const galeria = pideDeGaleria(orden) && !solo;
  if (!tomas && !galeria) return acciones;
  return acciones
    .filter((a) => !tomas || (a.tipo !== "generar_ia" && a.tipo !== "animar"))
    .map((a) => {
      if (a.tipo !== "armar") return a;
      const r = { ...a, ...(tomas ? { tomasGuardadas: true, conIa: false } : {}), ...(galeria ? { deGaleria: true } : {}), ...(solo ? { soloTomas: true } : {}) };
      if (solo) delete r.deGaleria;
      return solo ? alargarParaTomas(r) : r;
    });
}

// ---------- «Solo una toma con IA, la última» ----------
// (1 ene 2027: Hector pidió «solamente imágenes y solo la última toma con IA, una sola» y el video salió con 4 tomas: 80 ¢ en vez de 20.)
const CUANTAS: Record<string, number> = { un: 1, una: 1, uno: 1, "1": 1, dos: 2, "2": 2, tres: 3, "3": 3, cuatro: 4, "4": 4 };
const N_TOMAS = /\b(una?|uno|1|dos|2|tres|3|cuatro|4)\s+(?:sola\s+|unica\s+|solas\s+)?tomas?\b|\btomas?\b[^.]{0,12}\b(una|1)\s+sola\b/;
const ULTIMA_CON_IA = /\b(la\s+)?ultima\s+(imagen|foto|toma|escena)\b[^.]{0,50}\b(con ia|con inteligencia artificial|animad\w+|con movimiento)\b|\b(solo|solamente|unicamente)\s+la\s+ultima\s+(imagen|foto|toma|escena)\b/;
// Dónde van: se busca cerca de la palabra «toma(s)», para no confundir «al final suscríbete» con la posición de las tomas
const CERCA = "[^.]{0,45}";
const AL_FINAL = new RegExp(`\\btomas?\\b${CERCA}\\b(al final|al ultimo|para cerrar|de cierre|en el cierre|ultim\\w+)\\b|\\b(al final|al ultimo|para cerrar|ultim\\w+)\\b${CERCA}\\btomas?\\b`);
const EN_MEDIO = new RegExp(`\\btomas?\\b${CERCA}\\b(en medio|a la mitad|a mitad|en el centro|intermedi\\w+)\\b|\\b(en medio|a la mitad|a mitad|en el centro)\\b${CERCA}\\btomas?\\b`);
const AL_INICIO = new RegExp(`\\btomas?\\b${CERCA}\\b(al principio|al inicio|al comienzo|primero|para abrir|de apertura|primer\\w+)\\b|\\b(al principio|al inicio|al comienzo|primero|primer\\w+)\\b${CERCA}\\btomas?\\b`);
export type DondeTomas = "inicio" | "medio" | "final";
export function tomasPedidas(texto: string): { cuantas: number | null; donde: DondeTomas | null } | null {
  const t = sinAcentos(texto);
  if (pideTomasGuardadas(texto)) return null; // habla de las guardadas, no de cuántas generar
  const m = N_TOMAS.exec(t);
  const ultima = ULTIMA_CON_IA.test(t);
  const donde: DondeTomas | null = ultima || AL_FINAL.test(t) ? "final" : EN_MEDIO.test(t) ? "medio" : AL_INICIO.test(t) ? "inicio" : null;
  if (!m && !ultima && !donde) return null;
  return { cuantas: m ? (CUANTAS[m[1] ?? m[2]] ?? 1) : ultima ? 1 : null, donde };
}
export function conLimiteDeTomas(acciones: Accion[], orden: string): Accion[] {
  const p = tomasPedidas(orden);
  if (!p) return acciones;
  return acciones.map((a) => (a.tipo === "armar" && !a.tomasGuardadas ? { ...a, conIa: true, ...(p.cuantas ? { tomasMax: p.cuantas } : {}), ...(p.donde ? { tomasDonde: p.donde } : {}) } : a));
}
// El video no planea más tomas con IA de las que le quedan a la cuenta. (Una cuenta de prueba trae 2: sin esto su primer
// video «con IA» planeaba 4, dos fallaban y la primera impresión era un error.) Sin saldo, el video va con imágenes y se dice.
export const TOMAS_AL_ARMAR = 4;
export function conSaldoDeTomas(acciones: Accion[], saldo: number | undefined): { acciones: Accion[]; aviso: string } {
  if (typeof saldo !== "number" || !acciones.some((a) => a.tipo === "armar" && a.conIa)) return { acciones, aviso: "" };
  if (saldo <= 0) {
    return {
      acciones: acciones.filter((a) => a.tipo !== "generar_ia").map((a) => (a.tipo === "armar" && a.conIa ? { ...a, conIa: false } : a)),
      aviso: "Ya no te quedan tomas con IA este mes: el video va con imágenes en movimiento.",
    };
  }
  return { acciones: acciones.map((a) => (a.tipo === "armar" && a.conIa ? { ...a, tomasMax: Math.min(a.tomasMax ?? TOMAS_AL_ARMAR, saldo) } : a)), aviso: "" };
}

// Lo que la persona dijo de viva voz manda: si NOVA no lo puso en el pedido, se agrega con palabras que Studio reconoce
export function pedidoConTomas(pedido: string, dicho: string): string {
  const p = tomasPedidas(dicho);
  if (!p || tomasPedidas(pedido)) return pedido;
  const donde = p.donde === "final" ? " al final" : p.donde === "medio" ? " en medio" : p.donde === "inicio" ? " al principio" : "";
  return `${pedido.trim().replace(/[.\s]+$/, "")}, ${p.cuantas ? `solo ${p.cuantas} ${p.cuantas === 1 ? "toma" : "tomas"} con IA` : "las tomas con IA"}${donde}`;
}

// Los videos que arma NOVA aprovechan solos las tomas guardadas que vayan con el video (lib/guardados.ts), sin gastar tomas
export const conTomasSiSirven = (acciones: Accion[]): Accion[] => acciones.map((a) => (a.tipo === "armar" && !a.tomasGuardadas && !a.deGaleria ? { ...a, tomasSiSirven: true } : a));

// Al Director se le recuerda escribir el guion cuando arma un video nuevo para NOVA
const RECORDATORIO_VOZ = "(si armas un video nuevo, escribe el guion para la voz en off, del largo del video)";
export function ordenConVoz(orden: string): string {
  if (pideSinVoz(orden)) return orden;
  const junta = `${orden} ${RECORDATORIO_VOZ}`;
  return junta.length <= MAX_ORDEN ? junta : orden;
}
