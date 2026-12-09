// Una foto adjunta en el chat de NOVA o en Textos: lo que NOVA vio se le pasa a la IA como texto.
// Solo reglas, sin pantalla (app/assistant-chat.tsx y Textos en app/page.tsx).

// Una foto sin texto: la persona solo la muestra. NOVA dice qué ve y pregunta qué hacer (lib/nova.ts); no se le piden
// ideas de publicación en nombre de la persona.
export const PREGUNTA_FOTO = "Mira esta foto.";

const limpia = (d: string | null | undefined) => (typeof d === "string" ? d.replace(/\s+/g, " ").trim() : "");

// El mensaje del chat con la foto: la descripción va al final, entre paréntesis (lib/nova.ts la reconoce)
export function mensajeConFoto(texto: string, descripcion: string | null): string {
  return `${texto.trim() || PREGUNTA_FOTO}\n\n(Foto adjunta: ${limpia(descripcion) || "no se pudo ver"})`;
}

// ¿El mensaje es solo la foto? (la persona no escribió nada: el texto lo puso la app). Con la foto sola NOVA
// nunca gasta una imagen por su cuenta (lib/nova-foto.ts).
export const esFotoSola = (contenido: string): boolean => contenido.startsWith(`${PREGUNTA_FOTO}\n\n(Foto adjunta: `);

// El tema de «Una publicación» con lo que se ve en la foto
export function temaConFoto(tema: string, descripcion: string | null): string {
  const d = limpia(descripcion);
  if (!d) return tema;
  return `${tema.trim() || "Escribe una publicación para esta foto."}\nEn la foto que acompaña la publicación se ve: ${d}.`;
}
