// El manual de Studio (cómo se usa la app, desde la pantalla del cliente), guardado por partes.
// NOVA no necesita el manual entero en cada mensaje: recibe la parte de la sección donde está la persona y las
// que mencione su pregunta. Ante la duda, el manual completo (se prefiere gastar de más a contestar mal).
// Funciones puras (sin pantalla ni red) para poder probarlas.

import { MAX_TOMAS } from "./linea-tiempo";
import { DEFAULT_CONFIG } from "./plans";
import { textoDePlanes } from "./planes-tabla";

export type ParteManual = "inicio" | "textos" | "imagenes" | "editor" | "videos" | "compartir" | "galeria" | "planes" | "fallas" | "guardado";

// En este orden se arma el manual completo y se entregan las partes
const ORDEN: ParteManual[] = ["inicio", "textos", "imagenes", "editor", "videos", "compartir", "galeria", "planes", "fallas", "guardado"];

export const PARTES_MANUAL: Record<ParteManual, string> = {
  inicio: `Studio tiene estas secciones en el menú: Textos, Imágenes, Editor, Videos, Galería, Mi marca y Configuración. «Mi cuenta» muestra el plan, lo usado del mes, los paquetes y los pagos; junto a ella, «Planes» muestra en tablas qué incluye cada plan. El botón «English / Español» de arriba cambia el idioma de la app.`,

  textos: `TEXTOS
- Asistente: este chat. Recuerda la conversación; toca «Hazlo más corto», «Más formal», «Dame 3 variantes» u «Otra respuesta» para ajustar. Botones de cada respuesta: Copiar, Escuchar, Llevar al editor (elige una frase para tu diseño) y Crear la imagen. Adjunta una foto y NOVA la analiza; puede adaptarla, mejorar su calidad o crear una idea nueva con ella (1 imagen cada una).
- Una publicación: escribe el tema, elige la red social y genera el texto listo para publicar; desde ahí se puede pasar a imagen o a video. Debajo, «Publicar» comparte el texto solo o junto con una imagen o video (subido o de la Galería).
- Calendario de 30 días: arma un mes de ideas de contenido; cada día se puede llevar a imagen, al editor o a un reel.`,

  imagenes: `IMÁGENES
- Imagen con IA: en «¿Qué imagen quieres?» dila con tus palabras, escrita o dictada; la IA escribe la descripción, elige formato y cantidad y pregunta antes de crear («Deshacer orden» revierte el último cambio). También se puede escribir la descripción a mano y usar tus fotos (opcional). Cada imagen gasta 1 del contador «Imágenes» y se guarda en la Galería. En cada imagen creada: Descargar, Editar, Quitar fondo, Forma y «Animar en video» (la lleva a un clip del Creador de Reels).
- Carrusel para Instagram: crea varias diapositivas con texto; cada una se puede abrir en el Editor.
- «Recortar, quitar fondo y borrar»: gratis, en tu dispositivo. Quita el fondo, recorta con figuras o borra zonas; se descarga en PNG transparente.`,

  editor: `EDITOR
Diseña sobre una imagen: textos, logo, formas y recortes. Usa los colores y el logo de Mi marca. Al terminar: Descargar, Compartir, Guardar en Drive o guardar en la Galería.
- «Editar con IA»: con una foto abierta, toca el botón y escribe en la barra de arriba de la foto qué quitar, cambiar o extender, o «mejora la calidad». Compara y toca «Usar esta»; «Deshacer» regresa la anterior. Gasta 1 imagen; «Edición fina» (respeta más los detalles) gasta 2.`,

  videos: `VIDEOS
Dos entradas: «Crear video con NOVA» (por fases, lo más fácil) y «Secuencia de fotos»; el editor se abre con «Mejorar mi video».
«Crear video con NOVA»: 1) subir de 2 a 8 fotos en orden; 2) decir de qué trata y el formato; 3) escribir qué se ve en cada foto y marcar «Animar con IA» si se quiere (usa tomas); 4) «Armar mi video» las manda al editor, donde «Video de NOVA» escribe el guion y graba la voz.

EDITOR AVANZADO (Creador de Reels)
1. Director con IA: escribe o dicta lo que quieres («Hazme un video de 30 segundos de mi promoción de esta semana») y la IA arma el video; luego pídele cambios ahí mismo («Pon todos los textos arriba y grandes»). Si algo gasta tomas, primero pide confirmación; «Deshacer orden» revierte la última orden.
2. Clips: la línea de tiempo. Toca un clip para ponerle foto o video, texto en pantalla, posición y tamaño del texto, transición, efecto de sonido y duración. Se pueden mover, duplicar y borrar; hay Deshacer y Rehacer.
3. Fotos con IA: en un clip con foto, elige cómo se mueve y toca «Animar esta foto ahora (1 toma)». Máximo ${MAX_TOMAS} fotos con IA por video. «Rehacer (1 toma)» la vuelve a hacer; cambiar la foto o el movimiento borra la animación.
4. Marca y cierre (nombre y llamada a la acción), Voz en off (opcional, toca ▶ para escuchar voces), Música de fondo gratis y formato: Vertical 9:16 (Reels, TikTok, Historias), Cuadrado 1:1 o Horizontal 16:9.
5. «Vista previa» lo muestra sin gastar nada. «Crear reel» lo graba en el navegador. «Generar con IA» anima las fotos marcadas que falten (usa tomas) y graba el video. Si cambias la voz, «Actualizar video» no gasta tomas.
6. Al terminar: Descargar video, Compartir, Guardar en Drive y elegir la portada. Se guarda en la Galería.
«Empezar nuevo» borra el tema, los clips y el guion actuales.

ESTADOS DE UN VIDEO CON IA
- «Subiendo… 42%»: se está subiendo la foto.
- «Vista previa lista»: ya se puede ver.
- «En fila, lugar 3»: espera su turno; no hay que hacer nada.
- «Toma 1 de 3 · Generando…»: la IA está creando la toma (tarda unos minutos).
- «Listo» o «Listo al instante»: terminado.
- «Hoy ya no hay cupo; tu video se genera mañana»: se llegó al tope del día; sale solo al día siguiente, se puede cerrar la app.
- «No se pudo generar la toma, te devolvimos tu crédito»: falló y no se cobró; se puede intentar otra vez.
Si sales mientras se generan, al volver toca «Generar con IA» y se retoman sin cobrar de nuevo.`,

  compartir: `COMPARTIR Y GUARDAR
- Compartir: abre el menú del teléfono o la computadora para mandarlo a Instagram, WhatsApp, etc. Si el navegador no puede, el archivo se descarga para subirlo a mano; el texto para publicar se copia para pegarlo en la descripción.
- Guardar en Drive: sube el archivo a tu Google Drive (Google pide permiso la primera vez).`,

  galeria: `GALERÍA, MI MARCA Y CONFIGURACIÓN
- Galería: todo lo que creas aparece solo; se guarda en este aparato (otro teléfono no lo ve). En cada elemento: Editar, Descargar, Compartir, Guardar en Drive y Eliminar.
- Mi marca: nombre, logo (ideal PNG sin fondo), colores, contacto y estilo. La IA lo usa en textos, imágenes y videos.
- Configuración: «Configuración avanzada» con los proveedores, claves y modelos de IA (normalmente no hay que tocarla).`,

  planes: textoDePlanes(DEFAULT_CONFIG),

  fallas: `SI ALGO FALLA
- «Este navegador no puede grabar video»: usa Chrome, Edge o Safari actualizados.
- Guardar en Drive no abre: abre Studio en Chrome o Safari; si sigue, descarga y sube a mano.
- «Falta el archivo de este video en este dispositivo»: el video se agregó en otro aparato; pon otro en ese clip.
- Llegó al límite del mes: espera a que se reinicien los contadores o compra un paquete en Mi cuenta (mejorar a Pro solo si su plan es Prueba o Básico).
- «Esta herramienta es del plan Pro»: en Prueba o Básico, toca «Mejorar a Pro».
- La IA no respondió o tardó: toca «Intentar otra vez» u «Otra respuesta».
- Algo más: recargar la página suele arreglarlo; si no, escribe al equipo de InnovationTECH.`,

  // Solo viaja cuando preguntan por esto (como la de planes): el manual de siempre no crece
  guardado: `SI LA GALERÍA NO GUARDA O SE BORRA
Cuando la Galería dice «No se pudo guardar en la galería» o «Algunos archivos de tu nube no se pudieron copiar a este dispositivo», o un video se detiene antes de guardarse, aunque al disco le sobra espacio: casi siempre el navegador le está dando muy poco espacio a Studio. No se pierde nada: lo guardado sigue en la nube de su cuenta. Qué revisar, en este orden: (1) Que no sea una ventana de incógnito o de invitado: usar una ventana normal. (2) En Chrome, el ajuste «Borrar los datos que los sitios guardaron en tu dispositivo al cerrar todas las ventanas» (en inglés «Delete data sites have saved to your device when you close all windows»): con él encendido Studio solo puede guardar unos 300 MB, y además al cerrar el navegador se borra la galería del aparato y hay que iniciar sesión otra vez (esa es la pista). Se cambia en Configuración → Privacidad y seguridad → Configuración de sitios → Datos de sitios en el dispositivo, o escribiendo chrome://settings/content/siteData en la barra de direcciones: elegir «Permitir que los sitios guarden datos en tu dispositivo», o dejarlo y agregar studio.innovationtechone.com a los sitios que siempre pueden guardar datos. Después recargar Studio: la Galería vuelve a bajar todo de la nube. Edge y otros navegadores tienen un ajuste parecido en Privacidad. (3) Si sigue igual, abrir Studio en otro navegador para comparar. Nunca le digas que borre los datos del sitio: perdería lo que solo está en ese aparato.`,
};

// El manual completo no lleva la tabla de planes (lo alarga mucho): esa parte solo viaja cuando preguntan por planes
export const MANUAL_STUDIO = ORDEN.filter((p) => p !== "planes" && p !== "guardado").map((p) => PARTES_MANUAL[p]).join("\n\n");

// Cómo se llama cada parte en la pantalla (para el índice de lo que no va)
const NOMBRE: Record<Exclude<ParteManual, "inicio">, string> = {
  textos: "Textos",
  imagenes: "Imágenes",
  editor: "Editor",
  videos: "Videos",
  compartir: "Compartir y guardar",
  galeria: "Galería, Mi marca y Configuración",
  planes: "Planes y lo que incluye NOVA",
  fallas: "Si algo falla",
  guardado: "Si la Galería no guarda o se borra",
};

// La sección donde está la persona (lib/nova-flotante.ts: «Videos → Editor avanzado», «Mi marca»…) → su parte
const POR_SECCION: [string, ParteManual][] = [
  ["Textos", "textos"],
  ["Imágenes", "imagenes"],
  ["Videos", "videos"],
  ["Editor", "editor"],
  ["Galería", "galeria"],
  ["Mi marca", "galeria"],
  ["Configuración", "galeria"],
];

// Palabras de la pregunta (en minúsculas y sin acentos, español e inglés) que piden una parte.
// Siempre palabras completas o su inicio: «contexto» no es «texto» y «postre» no es «post».
const CLAVES: Record<Exclude<ParteManual, "inicio">, RegExp> = {
  textos: /\b(textos?|publicacion(es)?|posts?|calendario|calendar|copy|captions?)\b/,
  imagenes: /\b(imagen(es)?|images?|carrusel(es)?|carousels?|fondos?|background|recort\w*|crop\w*|foto de producto)\b/,
  editor: /\b(editor|logos?|disen\w*|design\w*|editar con ia|edit with ai)\b/,
  videos: /\b(videos?|reels?|clips?|musica|music|voz|voces|voice\w*|subtitulos?|subtitles?|tomas?|guion(es)?|script|director|secuencia|animar?\w*|animate)\b/,
  compartir: /\b(compart\w*|share|drive|descarg\w*|download\w*|instagram|whatsapp|facebook|tiktok|youtube)\b/,
  galeria: /\b(galeria|gallery|mi marca|brand|logos?|configuracion|settings|colores|colors)\b/,
  planes: /\b(plan(es|s)?|precios?|cuesta\w*|cuanto vale|costos?|basico|suscripci\w*|incluye\w*|minutos?|pricing|prices?|subscription|included?|minutes?)\b/,
  fallas: /\b(error(es)?|fall[ao]\w*|no funciona|no sirve|no puedo|no me deja|no abre|no carga|no sale|limites?|limits?|tarda\w*|not working|doesn'?t work|can'?t|cannot)\b/,
  guardado: /(no se pudo guardar|no se pudieron copiar|no (me |se )?guarda\w*|se (me )?borr\w*|almacenamiento|sin espacio|poco espacio|disco lleno|incognito|datos del sitio|cerrar (el navegador|chrome)|couldn'?t save|could not be copied|storage|incognito|site data)/,
};

// Duda de uso: en la plática por voz, solo entonces vale la pena mandar la parte de la sección abierta
const DUDA_DE_USO = /\b(como|donde|por que|que significa|para que sirve|how|where|why|what does)\b/;

const normal = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

const deSeccion = (seccion?: string | null): ParteManual | null => POR_SECCION.find(([inicio]) => seccion?.startsWith(inicio))?.[1] ?? null;

const dePregunta = (pregunta?: string): ParteManual[] => {
  const t = normal(pregunta || "");
  return ORDEN.filter((p) => p !== "inicio" && CLAVES[p].test(t));
};

const enOrden = (partes: Iterable<ParteManual>): ParteManual[] => {
  const s = new Set(partes);
  return ORDEN.filter((p) => s.has(p));
};

// Qué partes del manual hacen falta. "todo": no se sabe de qué habla (sin sección reconocida y sin palabra clave).
export function partesPara(o: { seccion?: string | null; pregunta?: string }): ParteManual[] | "todo" {
  const seccion = deSeccion(o.seccion);
  const pregunta = dePregunta(o.pregunta);
  if (!seccion && !pregunta.length) return "todo";
  return enOrden(["inicio", ...(seccion ? [seccion] : []), ...pregunta]);
}

function conIndice(partes: ParteManual[]): string {
  const faltan = ORDEN.filter((p): p is Exclude<ParteManual, "inicio"> => p !== "inicio" && p !== "planes" && p !== "guardado" && !partes.includes(p)).map((p) => NOMBRE[p]);
  const texto = partes.map((p) => PARTES_MANUAL[p]).join("\n\n");
  if (!faltan.length) return texto;
  return `${texto}\n\nNo tienes aquí el detalle de: ${faltan.join(", ")}. Si te preguntan por una de ellas, di lo que sabes del inicio y pídele que abra esa sección y te pregunte ahí, sin inventar pasos.`;
}

// El texto del manual que va en las instrucciones de NOVA.
// minimo (plática por voz): nunca va completo. El inicio + lo que pida la pregunta; la parte de la sección abierta
// solo si es una duda de uso o un problema.
export function manualPara(o: { seccion?: string | null; pregunta?: string; minimo?: boolean }): string {
  if (o.minimo) {
    const pregunta = dePregunta(o.pregunta);
    const seccion = deSeccion(o.seccion);
    const usaSeccion = seccion && (pregunta.includes("fallas") || DUDA_DE_USO.test(normal(o.pregunta || "")));
    const partes = enOrden(["inicio", ...pregunta, ...(usaSeccion ? [seccion] : [])]);
    return partes.length === 1 ? PARTES_MANUAL.inicio : conIndice(partes);
  }
  const partes = partesPara(o);
  return partes === "todo" ? MANUAL_STUDIO : conIndice(partes);
}
