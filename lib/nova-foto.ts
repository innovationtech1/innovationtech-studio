// «NOVA usa tu foto»: con una foto en la conversación, NOVA puede adaptarla, mejorar su calidad o crear una idea
// nueva con ella de referencia. NOVA sigue siendo un modelo de texto: pide la acción con una línea al final de su
// respuesta (como «CREAR IMAGEN:») y el chat la ejecuta con la foto real (app/assistant-chat.tsx).
// Solo reglas, sin pantalla ni red, para poder probarlas.

import { sinCrearImagen, imagenPedida } from "./nova-sugerencias";
import { sinHerramienta } from "./nova-herramientas";

export type AccionFoto = { tipo: "editar"; pedido: string } | { tipo: "mejorar" } | { tipo: "idea"; prompt: string };

const MAX_PEDIDO = 600;
const ETIQUETAS = ["EDITAR FOTO:", "MEJORAR FOTO", "IDEA CON FOTO:"];
// Una línea de acción: puede traer adornos de Markdown al inicio; «MEJORAR FOTO» va sola en su línea
const LINEA = /^[ \t*_>-]*(?:(EDITAR FOTO|IDEA CON FOTO):?[*_]*[ \t]*(.*)|(MEJORAR FOTO)[ \t*_.:]*)$/m;
const LINEAS = new RegExp(LINEA.source.replace(/\$$/, "(?:\\r?\\n|$)"), "gm");

// La primera acción que pide la respuesta, o null (una frase que solo menciona las palabras no cuenta)
export function accionDeFoto(texto: string): AccionFoto | null {
  for (const linea of texto.split(/\r?\n/)) {
    const m = linea.match(LINEA);
    if (!m) continue;
    if (m[3]) return { tipo: "mejorar" };
    const dicho = (m[2] || "").replace(/\*+/g, "").trim().slice(0, MAX_PEDIDO);
    if (dicho.length < 3) continue;
    return m[1] === "EDITAR FOTO" ? { tipo: "editar", pedido: dicho } : { tipo: "idea", prompt: dicho };
  }
  return null;
}

// La respuesta sin líneas de acción (ni «CREAR IMAGEN:»). Mientras el texto va llegando también quita la etiqueta
// a medias («EDITAR FO»), para que nunca se alcance a ver ni a leer en voz alta.
export function sinAcciones(texto: string): string {
  // También la línea «USAR HERRAMIENTA: …» del modelo de respaldo (lib/nova-herramientas.ts)
  const limpio = sinHerramienta(sinCrearImagen(texto).replace(LINEAS, ""));
  const corte = limpio.lastIndexOf("\n") + 1;
  const ultima = limpio.slice(corte).replace(/^[ \t*_>-]+/, "");
  const aMedias = ultima.length >= 4 && ultima === ultima.toUpperCase() && ETIQUETAS.some((e) => e.startsWith(ultima));
  return (aMedias ? limpio.slice(0, corte) : limpio).trim();
}

// Lo que se le manda al editor para «Mejorar calidad» (lib/editar-ia.ts lo reconoce como mejora)
export const PEDIDO_MEJORAR = "Mejora la calidad";

// Los tres botones que aparecen cuando la persona mandó una foto y NOVA todavía no hizo nada con ella.
// Sin mensaje: la acción se ejecuta directo. Con mensaje: se le pide a NOVA, que decide el detalle con el contexto.
export const OPCIONES_FOTO: { id: "adaptar" | "mejorar" | "idea"; etiqueta: string; mensaje?: string }[] = [
  { id: "adaptar", etiqueta: "Adaptarla", mensaje: "Adapta mi foto para lo que estamos haciendo" },
  { id: "mejorar", etiqueta: "Mejorar calidad" },
  { id: "idea", etiqueta: "Idea nueva", mensaje: "Crea una idea nueva basada en mi foto" },
];

// ¿Se muestran los botones? Solo después de un mensaje con foto, cuando NOVA ya terminó, hay foto completa
// con la cual trabajar y la respuesta no pidió ya una acción ni una imagen.
export function ofrecerOpciones(o: { mensajeTraeFoto: boolean; respuesta: string; escribiendo: boolean; hayReferencia: boolean }): boolean {
  if (!o.mensajeTraeFoto || o.escribiendo || !o.hayReferencia || !o.respuesta.trim()) return false;
  return !accionDeFoto(o.respuesta) && !imagenPedida(o.respuesta);
}

// Con una acción y sin foto completa (la app se recargó) no se ejecuta nada: se pide adjuntarla otra vez
// fotoSola: la persona mandó la foto sin escribir nada. Ahí nunca se ejecuta, aunque el modelo lo pida: se le
// muestran las opciones y decide ella (candado: no se gasta una imagen que nadie pidió).
export function queHacer(accion: AccionFoto | null, hayReferencia: boolean, fotoSola = false): "ejecutar" | "pedir-foto" | "ofrecer" | "nada" {
  if (!accion) return "nada";
  if (fotoSola) return "ofrecer";
  return hayReferencia ? "ejecutar" : "pedir-foto";
}

// Cómo se avisa cuando la edición no salió. Una foto que ya tiene buena calidad no es un error que reintentar.
export function avisoDeEdicion(codigo: string | undefined, error: string | undefined): { texto: string; reintentar: boolean } {
  if (codigo === "YA_BUENA") return { texto: error || "Tu foto ya tiene buena calidad: mejorarla no cambiaría nada.", reintentar: false };
  return { texto: error || "No pude editar la foto en este momento.", reintentar: true };
}

// Las reglas que NOVA recibe solo cuando hay una foto de referencia en la conversación
export const REGLAS_FOTO = [
  "## Foto de referencia",
  "La persona tiene una foto en esta conversación y tú puedes trabajar con ella de verdad (con el archivo, no solo con su descripción). Lo que se ve está en «(Foto adjunta: …)». Primero entiende el concepto: qué producto, escena o logotipo es, qué transmite y qué le falta para lo que la persona quiere lograr.",
  "Puedes hacer tres cosas con la foto; cada una gasta 1 imagen del plan:",
  "- Adaptarla (cambiar el fondo, quitar o agregar algo, darle un ambiente, hacerla vertical): termina con una línea 'EDITAR FOTO:' seguida del cambio, en español y concreto. Lo que no pidas cambiar se conserva: es la forma de mantener el producto o el logotipo tal cual.",
  "- Mejorar su calidad (más nítida y grande, sin cambiar lo que se ve): termina con la línea 'MEJORAR FOTO'.",
  "- Crear una idea nueva basada en ella (otra escena con el mismo producto y estilo): termina con una línea 'IDEA CON FOTO:' seguida de la descripción de la imagen nueva en inglés, en una sola línea y con detalle.",
  "Si el mensaje ya dice qué quiere (por ejemplo «hazla navideña», «se ve borrosa», «dame otra idea con esto»), hazlo de una vez con la acción que corresponde. Si solo mandó la foto o no queda claro, no ejecutes ninguna hasta que la persona lo pida: di en una o dos frases qué ves y qué le mejorarías, y pregunta qué quiere hacer; la app le muestra las tres opciones.",
  "Cuando actúes, no repitas lo que pidió ni describas lo que vas a hacer: escribe solo «Va.» y la línea de acción.",
  "Solo una línea de acción por respuesta, siempre al final. Para una imagen que no tiene que ver con la foto, usa 'CREAR IMAGEN:' como siempre. Si pide un cambio a lo que acabas de hacer, usa otra vez 'EDITAR FOTO:' (trabaja sobre la última imagen). Nunca digas que ya quedó: la app la crea y la muestra.",
].join("\n");

// Ejecución directa: cuando NOVA crea o edita una imagen, lo que queda escrito en el chat es una confirmación corta,
// sin importar lo que el modelo haya escrito antes de la línea de acción (no repite el pedido ni describe el proceso).
export function textoAlActuar(_respuesta: string, que: "crear" | "editar"): string {
  return que === "editar" ? "Va, trabajo en tu foto." : "Va, la estoy creando.";
}
