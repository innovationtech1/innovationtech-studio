// La revisión de un video antes de crearlo: lo que un editor con oficio le vería a simple vista.
// Son reglas, no IA: es gratis, instantánea y no inventa. La usan la tarjeta «NOVA revisó tu video» del Editor
// avanzado (antes de «Crear reel») y NOVA en el chat, para opinar con base en lo que de verdad tiene el video.
// Módulo puro (sin React ni DOM). Ninguna función modifica lo que recibe.

import { duracionClip, duracionTotal, presente } from "./linea-tiempo";
import type { Estado } from "./director";

// texto: lo que se le dice a la persona. hazlo: la etiqueta del botón. orden: lo que se le manda al Director.
export type Hallazgo = { id: string; texto: string; hazlo: string; orden: string };

export const MAX_HALLAZGOS = 5;
export const TEXTO_LARGO = 60; // letras: más que eso no se alcanza a leer en pantalla
export const FOTO_LARGA = 10; // segundos: una foto fija más tiempo aburre
export const VIDEO_CORTO = 8; // segundos, con el cierre
export const VIDEO_LARGO = 60;
export const MUSICA_ALTA = 0.5; // con voz, de ahí para arriba la tapa

export function revisarVideo(estado: Estado): Hallazgo[] {
  const { clips, ajustes: a } = estado;
  const visibles = clips.filter(presente);
  if (!visibles.length) return [];
  const h: Hallazgo[] = [];
  const total = Math.round(duracionTotal(clips));

  // 1. Lo que rompe el video
  clips.forEach((c, i) => {
    if (!presente(c)) h.push({ id: `vacio-${i + 1}`, texto: `El clip ${i + 1} no tiene foto: no va a salir en el video.`, hazlo: `Borrar el clip ${i + 1}`, orden: `Borra el clip ${i + 1}` });
  });
  // 2. Lo que más cambia el resultado
  if (!a.cta.trim()) h.push({ id: "sin-cta", texto: "No tiene llamado a la acción al final: dile a la gente qué hacer.", hazlo: "Poner llamado a la acción", orden: "Ponle un llamado a la acción al final" });
  if (!a.hayVoz) {
    if (a.guion.trim()) h.push({ id: "voz-sin-generar", texto: "Tiene guion, pero la voz todavía no está generada.", hazlo: "Generar la voz", orden: "Genera la voz del guion" });
    else h.push({ id: "sin-voz", texto: "No tiene voz ni guion: con voz, la gente se queda más tiempo.", hazlo: "Escribir guion y voz", orden: "Escribe un guion corto para este video y ponle voz" });
  } else if (!a.subtitulos) {
    h.push({ id: "sin-subtitulos", texto: "Tiene voz pero no subtítulos: mucha gente ve los videos sin sonido.", hazlo: "Poner subtítulos", orden: "Ponle subtítulos" });
  }
  if (!a.musica) h.push({ id: "sin-musica", texto: "No tiene música de fondo.", hazlo: "Poner música", orden: "Ponle música de fondo" });
  else if (a.hayVoz && a.volumen > MUSICA_ALTA) h.push({ id: "musica-alta", texto: "La música está alta y puede tapar la voz.", hazlo: "Bajar la música", orden: "Baja la música para que se oiga la voz" });
  // 3. Detalles de cada clip
  clips.forEach((c, i) => {
    if (!presente(c)) return;
    if (c.caption.trim().length > TEXTO_LARGO) h.push({ id: `texto-largo-${i + 1}`, texto: `El texto del clip ${i + 1} es largo y no se alcanza a leer.`, hazlo: `Acortar el texto del clip ${i + 1}`, orden: `Acorta el texto del clip ${i + 1}` });
    if (c.tipo === "foto" && duracionClip(c) > FOTO_LARGA) h.push({ id: `foto-larga-${i + 1}`, texto: `El clip ${i + 1} dura ${Math.round(duracionClip(c))} segundos: una foto fija tanto tiempo aburre.`, hazlo: `Acortar el clip ${i + 1}`, orden: `Que el clip ${i + 1} dure 6 segundos` });
  });
  // 4. El video completo
  if (visibles.length === 1) h.push({ id: "un-clip", texto: "Solo tiene un clip: con 3 o 4 se ve más dinámico.", hazlo: "Agregar clips", orden: "Agrega 2 clips" });
  if (total < VIDEO_CORTO) h.push({ id: "muy-corto", texto: `Dura solo ${total} segundos: casi no da tiempo de entenderlo.`, hazlo: "Alargarlo", orden: "Que dure 15 segundos" });
  else if (total > VIDEO_LARGO) h.push({ id: "muy-largo", texto: `Dura ${total} segundos: para un reel funciona mejor de 15 a 45.`, hazlo: "Acortarlo", orden: "Que dure 40 segundos" });
  if (!a.hayVoz && !visibles.some((c) => c.caption.trim())) h.push({ id: "sin-textos", texto: "Ningún clip tiene texto en pantalla y tampoco hay voz: no se entiende el mensaje.", hazlo: "Poner textos", orden: "Ponle un texto corto a cada clip" });

  return h.slice(0, MAX_HALLAZGOS);
}

// Para saber si la revisión ya se le mostró a la persona con esta misma lista (no insistir con lo mismo)
export const firmaDe = (hallazgos: Hallazgo[]): string => hallazgos.map((x) => x.id).join(",");
