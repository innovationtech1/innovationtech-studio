// Sugerencias de NOVA cuando el cliente lleva un rato sin hacer nada en el Asistente.
// Salen de una lista local (no gastan IA): usan el plan del cliente y el nombre de su negocio.
// Funciones puras para poder probarlas.

import type { CuentaNova } from "./nova";

// mensaje: lo que se le manda a NOVA; atajo: el que elige el modelo en /api/chat (como los atajos de inicio)
export type Sugerencia = { id: string; texto: string; mensaje: string; atajo?: string };

// 45 s sin actividad y como máximo una sugerencia cada 3 min
export const INACTIVO_MS = 45_000;
export const ENTRE_SUGERENCIAS_MS = 180_000;

// Cuánto le queda de un contador (lo del mes + saldo de paquetes); undefined si su plan no lo tiene.
function quedan(c: CuentaNova, k: string): number | undefined {
  const limite = c.limites[k];
  const saldo = c.saldo[k] ?? 0;
  if (limite === undefined && !saldo) return undefined;
  return Math.max(0, (limite ?? 0) - (c.uso[k] ?? 0)) + saldo;
}

// Viernes, sábado o domingo en San Antonio (hora de Chicago)
function esFinDeSemana(ahora: Date): boolean {
  const dia = new Intl.DateTimeFormat("en-US", { timeZone: "America/Chicago", weekday: "short" }).format(ahora);
  return dia === "Fri" || dia === "Sat" || dia === "Sun";
}

export function SUGERENCIAS(c: CuentaNova | null, marca: string, ahora: Date = new Date()): Sugerencia[] {
  const negocio = marca.trim().slice(0, 60) || "mi negocio";
  const lista: Sugerencia[] = [];

  // Primero las que dependen del plan o del día (son las más útiles en este momento)
  if (c) {
    const tomas = quedan(c, "tomas_ia");
    if (tomas !== undefined && tomas > 0) {
      lista.push({
        id: "reel-ia",
        texto: "Tienes tomas de video con IA disponibles. ¿Armamos un reel?",
        mensaje: "Dame una idea de reel con video con IA para mi negocio: las tomas y el texto de cada una",
        atajo: "comercial",
      });
    }
    const textos = quedan(c, "textos");
    const limite = c.limites.textos ?? 0;
    if (textos !== undefined && textos > 0 && (textos <= 20 || textos <= limite * 0.1)) {
      lista.push({
        id: "textos-pocos",
        texto: `Te quedan ${textos} textos este mes: aprovecha uno en tu mejor post.`,
        mensaje: "Escribe el mejor post posible para mi negocio esta semana, uno que venda",
        atajo: "ideas",
      });
    }
  }
  if (esFinDeSemana(ahora)) {
    lista.push({
      id: "fin-de-semana",
      texto: "Llega el fin de semana: ¿un post para invitar a tus clientes?",
      mensaje: `Escribe un post para el fin de semana que invite a los clientes de ${negocio}`,
      atajo: "ideas",
    });
  }

  // Ideas generales (sirven para cualquier plan, y también sin datos del plan)
  lista.push(
    {
      id: "ideas-semana",
      texto: "¿Te armo las ideas de publicaciones de esta semana?",
      mensaje: "Dame 5 ideas de publicaciones para esta semana para mi negocio",
      atajo: "ideas",
    },
    {
      id: "presentar",
      texto: "Un post que presente tu negocio a clientes nuevos.",
      mensaje: `Escribe un post que presente ${negocio} a clientes nuevos`,
      atajo: "ideas",
    },
    {
      id: "promocion",
      texto: "¿Escribimos una promoción con llamada a la acción?",
      mensaje: "Escribe una promoción corta para las redes de mi negocio con llamada a la acción",
      atajo: "comercial",
    },
    {
      id: "guion-reel",
      texto: "Un guion de reel de 30 segundos para tu producto estrella.",
      mensaje: `Crea el guion de un reel de 30 segundos para el producto estrella de ${negocio}`,
      atajo: "comercial",
    },
    {
      id: "perfil",
      texto: "¿Mejoramos la descripción de tu perfil?",
      mensaje: `Escribe la descripción del perfil de Instagram de ${negocio}`,
    },
    {
      id: "resena",
      texto: "Te ayudo a responder con amabilidad la reseña de un cliente.",
      mensaje: "Ayúdame a responder con amabilidad la reseña de un cliente",
    },
    {
      id: "hashtags",
      texto: "Hashtags para tu próxima publicación.",
      mensaje: "Dame 10 hashtags para la próxima publicación de mi negocio",
      atajo: "ideas",
    },
    {
      id: "historias",
      texto: "Ideas para tus historias de hoy.",
      mensaje: "Dame 3 ideas de historias de Instagram para hoy para mi negocio",
      atajo: "ideas",
    },
  );
  return lista;
}

// La primera que no ha visto; cuando ya vio todas, vuelve a empezar.
export function siguienteSugerencia(lista: Sugerencia[], vistas: string[]): Sugerencia | null {
  return lista.find((s) => !vistas.includes(s.id)) ?? lista[0] ?? null;
}

export function debeSugerir(s: {
  inactivoMs: number;
  desdeUltimaMs: number;
  escribiendo: boolean;
  transmitiendo: boolean;
  visible: boolean;
  textoEnCaja: boolean;
}): boolean {
  if (s.escribiendo || s.transmitiendo || !s.visible || s.textoEnCaja) return false;
  return s.inactivoMs >= INACTIVO_MS && s.desdeUltimaMs >= ENTRE_SUGERENCIAS_MS;
}

// Las ideas de imagen de una respuesta: las líneas «PROMPT DE IMAGEN: …» (máximo 3).
export const MAX_IDEAS_IMAGEN = 3;
export function ideasDeImagen(texto: string): string[] {
  const out: string[] = [];
  for (const m of texto.matchAll(/^[ \t*_>-]*PROMPT DE IMAGEN:?[*_]*[ \t]*(.*)$/gim)) {
    const idea = m[1].replace(/\*+/g, "").trim();
    if (idea) out.push(idea);
    if (out.length === MAX_IDEAS_IMAGEN) break;
  }
  return out;
}

// El texto de la respuesta sin las líneas de ideas de imagen (para mostrar, copiar y leer).
export const sinIdeasDeImagen = (texto: string) => texto.replace(/^[ \t*_>-]*PROMPT DE IMAGEN:?.*(?:\r?\n|$)/gim, "").trim();

// Mientras llega la respuesta: además quita la última línea si empieza con «PROMPT» (una idea de imagen
// a medio llegar, como «PROMPT DE IMA…»), para que no se vea y luego desaparezca.
export const sinIdeaAMedias = (texto: string) => sinIdeasDeImagen(texto.replace(/(^|\n)[ \t*_>-]*P(?:R(?:O(?:M(?:P(?:T.*)?)?)?)?)?$/i, "$1"));

// ---------- Imagen creada dentro del chat ----------
// Cuando la persona le pide a NOVA crear una imagen, NOVA agrega al final una línea «CREAR IMAGEN: …» con la
// descripción. El chat quita esa línea de lo que se muestra y se lee, y crea la imagen ahí mismo.
const ETIQUETA_CREAR = "CREAR IMAGEN:";

// La etiqueta vale al inicio de la línea (con mayúsculas o sin ellas) o, en MAYÚSCULAS, después de «Va.» en la misma
// línea y con los tropiezos que el modelo comete («CREATAR IMAGEN:», «CREAR UNA IMAGEN:»). La prosa normal no cuenta.
const AL_INICIO = /^[ \t*_>-]*CREAR IMAGEN:?[*_]*[ \t]*(.*)$/im;
const EN_LINEA = /[ \t*_>-]*\bCREA[A-ZÁ]{0,4} (?:(?:LA|UNA) )?IMAGEN:[*_]*[ \t]*(.*)$/m;

// La descripción de la imagen que hay que crear, o null si la respuesta no pide ninguna (solo la primera cuenta)
export function imagenPedida(texto: string): string | null {
  const m = texto.match(AL_INICIO) ?? texto.match(EN_LINEA);
  const pedido = m ? m[1].replace(/\*+/g, "").trim() : "";
  return pedido.length >= 3 ? pedido.slice(0, 600) : null;
}

// La respuesta sin la línea «CREAR IMAGEN: …». Mientras el texto va llegando, también quita la línea a medias
// («CREAR IMA»), para que la etiqueta nunca se alcance a ver ni a leer en voz alta.
export function sinCrearImagen(texto: string): string {
  const limpio = texto.replace(/^[ \t*_>-]*CREAR IMAGEN:?.*(?:\r?\n|$)/gim, "").replace(new RegExp(EN_LINEA.source.replace("(.*)$", ".*$"), "gm"), "");
  const corte = limpio.lastIndexOf("\n") + 1;
  const ultima = limpio.slice(corte).replace(/^[ \t*_>-]+/, "");
  const aMedias = ultima.length >= 4 && ETIQUETA_CREAR.startsWith(ultima.toUpperCase()) && ultima === ultima.toUpperCase();
  if (aMedias) return limpio.slice(0, corte).trim();
  for (let n = ETIQUETA_CREAR.length; n >= 7; n--) if (limpio.endsWith(ETIQUETA_CREAR.slice(0, n))) return limpio.slice(0, -n).trim();
  return limpio.trim();
}
