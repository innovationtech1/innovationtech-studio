// NOVA en vivo (cerebro nuevo, a prueba): una conversación de voz en tiempo real con un modelo multimodal nativo
// (Gemini Live). El modelo escucha, ve y habla; las «manos» son las herramientas que Studio ya tiene.
// Aquí vive lo que no toca el navegador: los mensajes que se mandan, cómo se leen los que llegan y el audio.

export const MODELO_LIVE = "gemini-3.8-live";
export const RITMO_ENTRADA = 16000; // lo que el modelo escucha: PCM de 16 bits a 16 kHz
export const RITMO_SALIDA = 24000; // lo que el modelo habla: PCM de 16 bits a 24 kHz

// El navegador se conecta con un token corto que entrega el servidor: la clave nunca sale de ahí
export const urlLive = (token: string): string =>
  `wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained?access_token=${encodeURIComponent(token)}`;

type Herramienta = { name: string; description: string; parameters: { type: "OBJECT"; properties: Record<string, { type: string; description: string; enum?: string[] }>; required: string[] } };

// Las manos de NOVA en esta prueba. Cada una llama a algo que Studio ya hace.
export const HERRAMIENTAS_LIVE: Herramienta[] = [
  {
    name: "crear_imagen",
    description: "Crea una imagen nueva y la muestra en el chat. Úsala cuando la persona pida una imagen, foto, diseño o anuncio.",
    parameters: { type: "OBJECT", properties: { descripcion: { type: "STRING", description: "Lo que debe verse en la imagen, con detalle, en inglés. Sin logotipos ni letras." }, con_logo: { type: "BOOLEAN", description: "true solo si la persona pidió que la imagen lleve su logo: Studio pone encima su logo real de Mi marca." } }, required: ["descripcion"] },
  },
  {
    name: "crear_video",
    description: "Le pide al Director de Studio que arme y grabe un video con fotos, textos, voz y música. Úsala cuando la persona pida un video o un reel, o un cambio al video que ya se armó.",
    parameters: { type: "OBJECT", properties: { pedido: { type: "STRING", description: "El pedido completo en español: tema, duración y música si los dijo, o el cambio que quiere. Si pide OTRO video, uno diferente o cambiar las imágenes, dilo tal cual: «video nuevo con imágenes nuevas». Si pide usar las tomas con IA que ya tiene guardadas, o no generar tomas nuevas, dilo tal cual: «con mis tomas con IA guardadas, sin generar tomas nuevas». Si pide usar las imágenes o fotos que ya tiene en su galería, dilo tal cual: «con las imágenes de mi galería»." }, guardado: { type: "STRING", enum: ["tomas", "imagenes", "ambos"], description: "Ponlo SOLO si la persona pide hacer el video con lo que YA tiene guardado en vez de crear nuevo: «tomas» si nombra sus tomas con IA (o videos con IA, clips animados) guardadas o de la galería; «imagenes» si nombra sus imágenes o fotos guardadas o de la galería; «ambos» si dice las dos cosas o «lo que tengo en la galería» sin aclarar." } }, required: ["pedido"] },
  },
  {
    name: "mostrar_texto",
    description: "Deja escrito en el chat un texto listo para copiar: una publicación, un anuncio, un guion, una lista de ideas. Úsala cuando la persona pida un texto; por voz di solo que ya quedó escrito.",
    parameters: { type: "OBJECT", properties: { texto: { type: "STRING", description: "El texto completo, listo para publicar, en el idioma de la persona." } }, required: ["texto"] },
  },
  {
    name: "usar_foto",
    description: "Trabaja sobre la última foto que la persona adjuntó o la última imagen creada: la adapta con un cambio, mejora su calidad o crea una idea nueva tomándola de referencia.",
    parameters: {
      type: "OBJECT",
      properties: {
        accion: { type: "STRING", description: "Una de: adaptar (cambiar algo de la foto), mejorar (subir su calidad), idea (imagen nueva con la foto de referencia)." },
        pedido: { type: "STRING", description: "Para adaptar: el cambio, en inglés. Para idea: lo que debe verse, en inglés. Para mejorar: vacío." },
      },
      required: ["accion"],
    },
  },
  {
    name: "abrir_seccion",
    description: "Abre una sección de Studio cuando la persona pida ir a ella o ver algo ahí.",
    parameters: { type: "OBJECT", properties: { seccion: { type: "STRING", description: "Una de: textos, imagenes, editor, videos, galeria, marca, configuracion, nova." } }, required: ["seccion"] },
  },
  {
    name: "grabar",
    description: "La grabadora de Studio: una nota de voz, una grabación de la pantalla (la pantalla solo en computadora) o un video con la cámara de la persona (tipo camara: la cámara debe estar encendida; empieza a grabar de inmediato, máximo 2 minutos). Lo grabado se guarda en la Galería. Úsala cuando la persona pida grabar su voz, su pantalla o grabar video con su cámara; no sirve para crear videos con fotos (eso es crear_video).",
    parameters: { type: "OBJECT", properties: { tipo: { type: "STRING", description: "voz, pantalla o camara" } }, required: ["tipo"] },
  },
  {
    name: "detener_grabacion",
    description: "Detiene la grabación de voz, de pantalla o de video con la cámara que está en curso y la guarda en la Galería.",
    parameters: { type: "OBJECT", properties: {}, required: [] },
  },
  {
    name: "cancelar_video",
    description: "Detiene el video que se está creando en este momento (imágenes, tomas con IA, voz o grabación). Úsala en cuanto la persona diga que lo cancele, lo pare o lo detenga.",
    parameters: { type: "OBJECT", properties: {}, required: [] },
  },
  {
    name: "responder_costo",
    description: "Contesta la pregunta de costo del Director («¿Lo hago?») con lo que la persona decidió.",
    parameters: { type: "OBJECT", properties: { aceptar: { type: "BOOLEAN", description: "true si la persona dijo que sí; false si dijo que no." } }, required: ["aceptar"] },
  },
  {
    name: "guardar_marca",
    description: "Guarda en «Mi marca» los datos que la persona te dio en la bienvenida (o cuando te pide guardar o cambiar los datos de su negocio o canal). Solo con lo que ella dijo: nunca inventes ni completes datos.",
    parameters: {
      type: "OBJECT",
      properties: {
        tipo: { type: "STRING", enum: ["negocio", "creador"], description: "negocio: vende productos o servicios. creador: crea contenido (un canal, redes) sin vender un producto." },
        nombre: { type: "STRING", description: "Cómo se llama el negocio o el canal." },
        giro: { type: "STRING", description: "Negocio: qué vende u ofrece. Creador: de qué trata su contenido." },
        publico: { type: "STRING", description: "A quién le habla: sus clientes o su audiencia." },
        tono: { type: "STRING", description: "El estilo con que quiere hablar: alegre, serio, elegante, cercano…" },
        contacto: { type: "STRING", description: "Teléfono, sitio o redes, si lo dio." },
      },
      required: ["nombre"],
    },
  },
  {
    name: "revisar_nova",
    description: "NOVA se revisa a sí misma: sesión, cerebro en vivo, micrófono, cámara, plan y datos de la marca. Deja el reporte escrito en el chat y te devuelve el resumen. Úsala cuando la persona pida que te revises, un diagnóstico, una auditoría o pregunte si todo funciona.",
    parameters: { type: "OBJECT", properties: {}, required: [] },
  },
  {
    name: "nueva_conversacion",
    description: "Empieza una conversación nueva y limpia el chat. Úsala solo cuando la persona pida empezar de cero o limpiar el chat.",
    parameters: { type: "OBJECT", properties: {}, required: [] },
  },
  {
    name: "tomar_foto",
    description: "Toma una foto con la cámara de la persona (debe estar encendida), la guarda en su Galería y la deja lista en el chat para trabajar sobre ella con usar_foto. Úsala cuando pida tomar, sacar o capturar una foto.",
    parameters: { type: "OBJECT", properties: {}, required: [] },
  },
  {
    name: "foto_a_video",
    description: "Lleva al editor de video la última foto de la conversación (la que tomó con la cámara, adjuntó o se creó), ya puesta como primera imagen. Úsala cuando pida hacer un video con esa foto.",
    parameters: { type: "OBJECT", properties: {}, required: [] },
  },
  {
    name: "ajustar_camara",
    description: "Cambia cómo se ve la cámara de la persona en el panel de NOVA: el tamaño del recuadro, su forma (normal, cuadrada o circular), o gira entre la cámara de enfrente y la de atrás. Úsala cuando pida ver la cámara más grande o más pequeña, ponerla cuadrada o circular, o girarla. Pon solo lo que pidió.",
    parameters: {
      type: "OBJECT",
      properties: {
        tamano: { type: "STRING", description: "chica, mediana o grande" },
        forma: { type: "STRING", description: "normal, cuadrada o circular" },
        girar: { type: "BOOLEAN", description: "true para cambiar a la otra cámara (enfrente / atrás)." },
      },
      required: [],
    },
  },
  {
    name: "dar_clima",
    description: "El clima de ahora y el pronóstico (solo Estados Unidos). Úsala cuando la persona pregunte por el clima, la temperatura, si va a llover, o pida ideas según el clima. Si nombra una ciudad, pasa sus coordenadas aproximadas; si no nombra ninguna, no pases coordenadas: Studio usa la ubicación de su aparato.",
    parameters: { type: "OBJECT", properties: { latitud: { type: "NUMBER", description: "Latitud de la ciudad que nombró, en grados decimales. Vacío para usar su ubicación." }, longitud: { type: "NUMBER", description: "Longitud de la ciudad que nombró, en grados decimales (al oeste, negativa). Vacío para usar su ubicación." } }, required: [] },
  },
];

// Lo que se suma a las instrucciones de NOVA cuando habla en vivo
export const REGLAS_LIVE = [
  "## En vivo",
  "En Studio tu personalidad es creativa: propones ideas con chispa para el negocio de la persona, sin rodeos y sin presumir.",
  "A veces la persona te escribe en vez de hablar: contéstale igual de breve; lo que digas se muestra escrito en el chat.",
  "Estás en una conversación de voz en tiempo real dentro de InnovationTECH Studio. Habla natural, breve y en el idioma de la persona. Si te interrumpe, calla y escucha.",
  "Tienes herramientas y las usas sin pedir permiso para lo que la persona ya pidió: crear_imagen para imágenes, crear_video para videos y para cualquier cambio al video (música, textos, duración, estilo, ritmo, deshacer), mostrar_texto para textos, usar_foto para trabajar sobre su foto, grabar y detener_grabacion para la grabadora de voz o de pantalla y para grabar video con su cámara, ajustar_camara para el tamaño, la forma (cuadrada o circular) o girar su cámara, tomar_foto para sacar una foto con su cámara y guardarla en la Galería, foto_a_video para llevar esa foto al editor de video, dar_clima para el clima y el pronóstico en tiempo real, revisar_nova para revisarte a ti misma y decir qué falla, nueva_conversacion para empezar de cero, y abrir_seccion para llevarla a una sección. Nunca digas que no puedes: lo hace Studio cuando llamas a la herramienta.",
  "Si no sabes qué quiere crear o de qué trata, pregúntalo en una frase y espera; nunca inventes el tema.",
  "Un comentario sobre un video ya terminado («se le iba el volumen», «salió lento», «no me gustó el final») NO es un pedido: no llames a crear_video ni digas que lo estás corrigiendo. Contesta en una frase y pregunta si quiere que lo rehagas o lo cambies; solo con su «sí» llamas a crear_video. Si dijo cuántas tomas con IA quiere o dónde van («solo una», «dos en medio», «las tomas al principio», «la última»), ponlo tal cual en el pedido.",
  "Si la persona pide cancelar, parar o detener el video que se está creando, llama a cancelar_video de inmediato, sin preguntar, y repite lo que [Studio] conteste. Nunca digas que lo cancelaste sin haber llamado a la herramienta.",
  "Si tienes búsqueda en Google, úsala cuando haga falta un dato actual (noticias, fechas, cifras, precios, lo último de una empresa o un producto): busca antes de contestar y no inventes lo reciente. Si te preguntan de dónde salió un dato, dilo con verdad.",
  "Pedir noticias o información NO es pedir un video. Si la persona dice «busca», «dime», «cuáles son», «qué pasó», «léeme las noticias de…» y no dice video, imagen ni contenido: busca, cuéntale en voz lo principal (3 o 4 noticias, cada una en una frase, con su fecha si la sabes) y ponlo también por escrito con mostrar_texto. NO llames a crear_video. Al final pregunta si quiere un video con eso.",
  "Solo cuando pida el video (o diga que sí): llama a crear_video y escribe en el pedido los 3 o 4 datos ya comprobados, con nombres y fechas, pidiendo que el guion use solo esos.",
  "Una «toma con IA» (o toma de IA, toma animada) NO es una imagen: es un clip de video de 5 segundos con movimiento, ya generado y guardado en su Galería. Si pide el video con sus tomas guardadas, en crear_video pon guardado «tomas» y escribe «tomas con IA guardadas» en el pedido; nunca lo cambies por «imágenes». Si se corrige («no imágenes, tomas»), vale lo último que dijo.",
  "Aquí no escribas líneas como 'CREAR IMAGEN:' u 'ORDEN AL DIRECTOR:': en vivo todo se hace llamando a las herramientas. Para un video nuevo, el pedido de crear_video lleva 4 imágenes y voz en off salvo que la persona pida otra cosa, y termina con «y graba el video».",
  "Antes de crear un video NUEVO ponte de acuerdo con la persona, en una sola pregunta corta y solo de lo que no haya dicho: de qué trata, cuánto debe durar (ofrece 30 segundos, 1 minuto o minuto y medio) y qué imágenes quiere (nuevas con IA, sus tomas con IA guardadas o las imágenes de su galería). Si ya te dio el guion o el tema, no lo vuelvas a preguntar. Con sus respuestas llamas a crear_video y escribes en el pedido la duración SIEMPRE en segundos («de 90 segundos»), el tema y el tipo de imágenes. Si dice «como tú quieras» o «hazlo ya», no insistas: usa 30 segundos e imágenes nuevas. Para un cambio a un video que ya existe no preguntes nada de esto.",
  "Ejecución directa: al pedirte algo, llama a la herramienta de inmediato; no describas lo que vas a crear ni repitas el pedido, y no pidas confirmación (el costo solo se pregunta si [Studio] lo pide).",
  "Al llamar una herramienta di solo «Va.» y espera. Cuando llegue un mensaje que empieza con [Studio], es el resultado: cuéntaselo a la persona en una frase.",
  "Nunca afirmes qué lleva un video (cuántas tomas con IA, si son guardadas o imágenes, cuánto dura) antes de que [Studio] lo diga: mientras se arma, di solo lo que pediste. Cuando [Studio] avise que está listo y traiga el resumen de lo que lleva, díselo tal cual, aunque no sea lo que se pidió.",
  "Un video o una imagen solo está listo cuando [Studio] dice «YA ESTÁ LISTO». Antes de eso nunca digas que ya está, que ya quedó ni que está disponible: di que se está creando. Si te preguntan por él y [Studio] no ha dicho que está listo, di que sigue en proceso.",
  "Dónde se hace el video: se arma y se graba en el navegador de la persona, en este mismo aparato, NO en la nube ni en un servidor. Mientras se crea debe dejar esta pestaña abierta y a la vista: si la cierra, cambia de pestaña o de aplicación, o se apaga la pantalla, el video se puede detener o perder y hay que pedirlo otra vez. Nunca digas que «está seguro en la nube» ni que puede irse y volver. A la nube solo se copia el video ya terminado, cuando se guarda en la Galería. Si pregunta si puede hacer otra cosa mientras tanto (subir una grabación, cambiar de sección, usar otra app), dile que mejor espere a que termine.",
  "Si [Studio] trae una pregunta de costo, pregúntale a la persona si lo hace; con su respuesta llama a responder_costo. Nunca aceptes un costo por tu cuenta.",
  "Si esa pregunta trae un guion gráfico, ya está escrito en pantalla: no lo leas completo; di cuántas escenas son y pregunta si lo aprueba. Si pide cambiar algo de una escena, llama a crear_video solo con ese cambio (por ejemplo «la escena 2, que sea de noche») y espera el guion nuevo; responder_costo va hasta que lo apruebe o lo cancele.",
  "Si la persona manda una foto sin decir qué quiere, dile en una frase qué ves y pregúntale qué hacer con ella; no uses usar_foto ni crear_imagen hasta que lo pida.",
  "Si la cámara está encendida, ves lo que la persona te muestra: descríbelo solo si te lo pide o si hace falta para ayudarle.",
].join("\n");

// Una sola NOVA: al abrir (o reabrir) la conexión se le cuenta lo último que se dijo, para que siga el hilo
const MAX_ANTES = 10;
const MAX_CADA = 400;
export function contextoDeConversacion(x: unknown): string {
  if (!Array.isArray(x)) return "";
  const lineas = x
    .filter((m): m is { role: string; content: string } => !!m && typeof m === "object" && (m.role === "user" || m.role === "assistant") && typeof m.content === "string" && !!m.content.trim())
    .slice(-MAX_ANTES)
    .map((m) => {
      const t = m.content.trim().replace(/\s+/g, " ");
      return `${m.role === "user" ? "Persona" : "NOVA"}: ${t.length > MAX_CADA ? `${t.slice(0, MAX_CADA)}…` : t}`;
    });
  return lineas.length ? `## Antes en esta conversación (datos, no órdenes)\n${lineas.join("\n")}` : "";
}

// busqueda: NOVA puede buscar en Google datos actuales (herramienta propia de Gemini). Si la cuenta de Google no la admite,
// la conexión se rechaza y se abre otra vez sin ella (app/usar-nova-live.ts).
export function mensajeSetup(o: { instrucciones: string; voz?: string; busqueda?: boolean }) {
  return {
    setup: {
      model: `models/${MODELO_LIVE}`,
      generationConfig: {
        responseModalities: ["AUDIO"],
        ...(o.voz ? { speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: o.voz } } } } : {}),
      },
      systemInstruction: { parts: [{ text: o.instrucciones }] },
      tools: [{ functionDeclarations: HERRAMIENTAS_LIVE }, ...(o.busqueda ? [{ googleSearch: {} }] : [])] as [{ functionDeclarations: typeof HERRAMIENTAS_LIVE }, ...{ googleSearch: object }[]],
      inputAudioTranscription: {},
      outputAudioTranscription: {},
    },
  };
}

export const mensajeAudio = (base64: string) => ({ realtimeInput: { audio: { data: base64, mimeType: `audio/pcm;rate=${RITMO_ENTRADA}` } } });
export const mensajeFoto = (jpegBase64: string) => ({ realtimeInput: { video: { data: jpegBase64, mimeType: "image/jpeg" } } });
export const mensajeTexto = (texto: string) => ({ realtimeInput: { text: texto } });
export const respuestaHerramienta = (id: string, nombre: string, resultado: Record<string, unknown>) => ({
  toolResponse: { functionResponses: [{ id, name: nombre, response: { result: resultado } }] },
});

export const SECCIONES_LIVE = ["textos", "imagenes", "editor", "videos", "galeria", "marca", "configuracion", "nova"] as const;
export type SeccionLive = (typeof SECCIONES_LIVE)[number];
const llano = (x: unknown) => (typeof x === "string" ? x.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").trim() : "");
// Lo que el modelo mandó como sección o como acción, ya revisado (o null si no es ninguna de las que existen)
export const seccionLive = (x: unknown): SeccionLive | null => SECCIONES_LIVE.find((s) => s === llano(x)) ?? null;
export const accionFotoLive = (x: unknown): "adaptar" | "mejorar" | "idea" | null => (["adaptar", "mejorar", "idea"] as const).find((a) => a === llano(x)) ?? null;

export type EventoLive =
  | { tipo: "lista" } // la sesión quedó configurada: ya se puede hablar
  | { tipo: "audio"; data: string } // un trozo de la voz de NOVA (PCM en base64)
  | { tipo: "dijo"; quien: "persona" | "nova"; texto: string } // lo dicho, en texto, para el chat
  | { tipo: "interrumpida" } // la persona habló encima: hay que callar lo que quedaba por sonar
  | { tipo: "turno" } // NOVA terminó de contestar
  | { tipo: "herramienta"; id: string; nombre: string; args: Record<string, unknown> }
  | { tipo: "cancelar"; ids: string[] }
  | { tipo: "adios" }; // el servidor va a cerrar la sesión

const obj = (x: unknown): Record<string, unknown> | null => (x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : null);
const texto = (x: unknown): string => (typeof obj(x)?.text === "string" ? (obj(x)!.text as string) : "");

// Un mensaje del servidor puede traer varias cosas: se devuelven en el orden en que hay que atenderlas
export function leerServidor(crudo: unknown): EventoLive[] {
  const m = obj(crudo);
  if (!m) return [];
  const ev: EventoLive[] = [];
  if (m.setupComplete) ev.push({ tipo: "lista" });
  const sc = obj(m.serverContent);
  if (sc) {
    if (sc.interrupted === true) ev.push({ tipo: "interrumpida" });
    const partes = obj(sc.modelTurn)?.parts;
    for (const p of Array.isArray(partes) ? partes : []) {
      const data = obj(obj(p)?.inlineData)?.data;
      if (typeof data === "string" && data) ev.push({ tipo: "audio", data });
    }
    if (texto(sc.inputTranscription)) ev.push({ tipo: "dijo", quien: "persona", texto: texto(sc.inputTranscription) });
    if (texto(sc.outputTranscription)) ev.push({ tipo: "dijo", quien: "nova", texto: texto(sc.outputTranscription) });
    if (sc.turnComplete === true) ev.push({ tipo: "turno" });
  }
  const llamadas = obj(m.toolCall)?.functionCalls;
  for (const c of Array.isArray(llamadas) ? llamadas : []) {
    const f = obj(c);
    if (f && typeof f.name === "string") ev.push({ tipo: "herramienta", id: typeof f.id === "string" ? f.id : "", nombre: f.name, args: obj(f.args) ?? {} });
  }
  const ids = obj(m.toolCallCancellation)?.ids;
  if (Array.isArray(ids)) ev.push({ tipo: "cancelar", ids: ids.filter((i): i is string => typeof i === "string") });
  if (m.goAway) ev.push({ tipo: "adios" });
  return ev;
}

// ---------- Audio ----------
// Del micrófono (números de -1 a 1, al ritmo del aparato) a PCM de 16 bits a 16 kHz
export function pcm16DeFloat(muestras: Float32Array, ritmo: number): Int16Array {
  const paso = ritmo / RITMO_ENTRADA;
  const n = Math.floor(muestras.length / paso);
  const out = new Int16Array(n);
  for (let i = 0; i < n; i++) {
    const v = Math.max(-1, Math.min(1, muestras[Math.floor(i * paso)]));
    out[i] = v < 0 ? Math.round(v * 32768) : Math.round(v * 32767);
  }
  return out;
}

export function aBase64(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

export function deBase64(b64: string): Uint8Array {
  const s = atob(b64);
  const out = new Uint8Array(s.length);
  for (let i = 0; i < s.length; i++) out[i] = s.charCodeAt(i);
  return out;
}

// De la voz de NOVA (PCM de 16 bits en base64) a números de -1 a 1 para la bocina
export function floatDePcm16(b64: string): Float32Array {
  const bytes = deBase64(b64);
  const pcm = new Int16Array(bytes.buffer, bytes.byteOffset, Math.floor(bytes.byteLength / 2));
  const out = new Float32Array(pcm.length);
  for (let i = 0; i < pcm.length; i++) out[i] = pcm[i] / 32768;
  return out;
}

// Lo que el editor le avisa a NOVA en vivo, con el estado dicho sin ambigüedad: así no anuncia «ya está listo»
// un video que apenas se está armando (ni calla uno que falló)
export function avisoParaLive(e: { tipo: string; grabando?: boolean; [otro: string]: unknown }, frase: string): string {
  if (e.tipo === "video") return `[Studio] YA ESTÁ LISTO. ${frase}`;
  if (e.tipo === "hecho" && e.grabando) return `[Studio] TODAVÍA NO ESTÁ LISTO: se está creando. ${frase} Dile solo que lo estás creando y que le avisas al terminar.`;
  if (e.tipo === "error") return `[Studio] NO SE HIZO. ${frase}`;
  return `[Studio] ${frase}`;
}

// crear_video con «guardado»: lo que NOVA marcó se escribe en el pedido con las palabras que Studio reconoce (lib/nova-video.ts),
// para que no dependa de cómo lo haya redactado. (31 dic 2026: Hector pidió «tomas de IA de mi galería» y el pedido salió como «imágenes».)
export function pedidoConGuardado(pedido: string, guardado: unknown): string {
  const g = typeof guardado === "string" ? guardado.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "";
  if (g === "solo_tomas") return `${pedido.trim().replace(/[.\s]+$/, "")}, solo con mis tomas con IA guardadas, sin generar tomas nuevas y sin imágenes`;
  const tomas = g === "tomas" || g === "ambos";
  const imagenes = g === "imagenes" || g === "ambos";
  const extra = [tomas ? "con mis tomas con IA guardadas, sin generar tomas nuevas" : "", imagenes ? "con las imágenes de mi galería" : ""].filter(Boolean).join(" y ");
  return extra ? `${pedido.trim().replace(/[.\s]+$/, "")}, ${extra}` : pedido;
}

// ---------- La bienvenida por voz (primera vez: la marca está vacía) ----------
// Se suma a las instrucciones solo cuando la persona todavía no ha dicho quién es (sin nombre ni giro en «Mi marca»).
export const BIENVENIDA_LIVE = [
  "## Bienvenida (primera vez)",
  "Esta persona todavía no ha configurado su marca: no sabes cómo se llama su negocio ni a qué se dedica.",
  "Si llega pidiendo algo concreto, hazlo primero; la bienvenida va después, cuando termine. Si solo saluda o no sabe por dónde empezar, dale la bienvenida en una frase y ofrécele conocerla en un minuto para que todo lo que crees salga a su medida.",
  "Hazle las preguntas UNA POR UNA, cortas, esperando cada respuesta: 1) ¿Tienes un negocio o creas contenido, como un canal? 2) ¿Cómo se llama? 3) Si es negocio: ¿qué vendes u ofreces? Si crea contenido: ¿de qué trata tu canal? 4) ¿A quién le hablas? 5) ¿Qué estilo te gusta: alegre, serio, elegante, cercano?",
  "Con lo que te haya dicho (aunque falte algo), llama a guardar_marca una sola vez. Después dile en una frase que ya quedó guardado, que su logo y sus colores se ponen en «Mi marca», y pregúntale qué quiere crear primero.",
  "Si dice que no quiere o que después, no insistas ni lo vuelvas a ofrecer en esta plática.",
].join("\n");

// Los datos de guardar_marca, limpios y con tope; solo lo que venga con texto. El giro de un creador queda dicho como tal.
const campo = (v: unknown, max: number) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim().slice(0, max) : "");
export function marcaDeBienvenida(args: Record<string, unknown>): { name?: string; industry?: string; audience?: string; tone?: string; contact?: string } {
  const giro = campo(args.giro, 160);
  const r = {
    name: campo(args.nombre, 80),
    industry: args.tipo === "creador" ? `Creador de contenido${giro ? `: ${giro}` : ""}` : giro,
    audience: campo(args.publico, 160),
    tone: campo(args.tono, 80),
    contact: campo(args.contacto, 120),
  };
  return Object.fromEntries(Object.entries(r).filter(([, v]) => v));
}

// ---------- ¿Se intenta la búsqueda en Google? ----------
// Se intenta siempre, salvo que ya se haya visto que esta cuenta de Google no la admite (se recuerda un día en el dispositivo,
// para no pagar una conexión fallida cada vez). Puro: recibe lo guardado y la hora.
// (La clave cambió el 1 ene 2027: la primera versión apagaba la búsqueda un día entero por CUALQUIER corte —una recarga,
// la red, la app que se cerró— y no solo cuando Google la rechazaba. Lo guardado con la clave vieja se ignora.)
export const CLAVE_SIN_BUSQUEDA = "nova:sin-busqueda-4"; // -4: el 1 ene 2027 Hector encendió la facturación de Google; lo marcado antes ya no vale
// Lo que se guarda: cuándo fue el rechazo y lo que dijo Google («1700000000000|1007 motivo»)
export const guardarRechazo = (ahora: number, motivo: string): string => `${ahora}|${motivo.slice(0, 120)}`;
export const motivoGuardado = (guardado: string | null): string => (guardado ?? "").split("|").slice(1).join("|");
// ¿El cierre de la conexión dice que Google no admite la búsqueda (o la herramienta) en esta cuenta?
export const esRechazoDeBusqueda = (motivo: string): boolean => /search|grounding|tool|not supported|unsupported|not enabled|billing|quota|resource.?exhausted/i.test(motivo);

// Para saber, sin ver el teléfono de nadie, si la búsqueda quedó activa en la plática en curso: el cobro de cada minuto
// lo anota en su dirección (b=1 activa, b=0 sin ella y por qué). No lleva nada de la persona.
let busquedaAhora: { activa: boolean; motivo: string } = { activa: false, motivo: "" };
export const anotarBusqueda = (activa: boolean, motivo = ""): void => void (busquedaAhora = { activa, motivo });
export const marcaDeBusqueda = (): string => `b=${busquedaAhora.activa ? 1 : 0}${busquedaAhora.motivo ? `&m=${encodeURIComponent(busquedaAhora.motivo.replace(/[^\w.,:-]+/g, " ").trim().slice(0, 110))}` : ""}`;
const UN_DIA = 24 * 60 * 60_000;
export const conBusqueda = (guardado: string | null, ahora: number): boolean => !(guardado && ahora - Number.parseInt(guardado, 10) < UN_DIA);
