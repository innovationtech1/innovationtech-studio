// NOVA en vivo: las frases de bienvenida que van cambiando en la pantalla inicial del Asistente,
// cuándo las dice en voz alta por su cuenta y cuántas palabras lleva leídas (para resaltarlas).
// Las frases son fijas (no gastan IA) y su audio se guarda en el aparato: se paga una sola vez por
// frase, voz y aparato. Funciones puras, para poder probarlas en Node.

// La primera es la bienvenida de siempre. Todas describen cosas que Studio ya hace.
export const FRASES_VIVO: readonly string[] = [
  "Soy NOVA. Te ayudo con textos, ideas y con cómo usar Studio. Escribe o toca el micrófono para hablar.",
  "Cuéntame de qué trata tu negocio y te escribo una publicación lista para tus redes.",
  "¿Tienes fotos de tu negocio? Con ellas armamos un video en pocos minutos.",
  "Si no sabes por dónde empezar, toca uno de los botones de abajo y yo te guío.",
  "También puedes hablarme: toca el micrófono y dime lo que necesitas.",
  "Puedo cambiar un texto las veces que quieras, hasta que quede a tu gusto.",
];

export const CAMBIO_FRASE_MS = 8000; // cada cuánto cambia la frase en pantalla
export const ENTRE_VOCES_VIVO_MS = 180_000; // habla sola como máximo una vez cada 3 min
export const INACTIVO_VIVO_MS = 45_000; // y solo si el cliente lleva 45 s sin hacer nada

// La frase que toca (la lista da la vuelta)
export function fraseVivo(i: number): string {
  const n = FRASES_VIVO.length;
  return FRASES_VIVO[((Math.trunc(i) % n) + n) % n];
}

export const palabrasDe = (texto: string): string[] => texto.trim().split(/\s+/).filter(Boolean);

// Cuántas palabras lleva leídas la voz cuando va en `progreso` (0 a 1) del audio.
// Reparte el tiempo según el largo de cada palabra: una palabra cuenta en cuanto la voz la empieza.
export function palabrasLeidas(texto: string, progreso: number): number {
  const palabras = palabrasDe(texto);
  if (!palabras.length || !(progreso > 0)) return 0;
  if (progreso >= 1) return palabras.length;
  const total = palabras.reduce((s, p) => s + p.length + 1, 0);
  let inicio = 0;
  let leidas = 0;
  for (const p of palabras) {
    if (inicio / total > progreso) break;
    leidas++;
    inicio += p.length + 1;
  }
  return leidas;
}

// ¿NOVA dice ahora la frase de bienvenida? Solo con «En vivo» encendido, la bienvenida a la vista,
// después de que el cliente tocó algo (los navegadores no dejan sonar antes) y sin interrumpir nada.
// La primera vez saluda enseguida; después espera 3 min y a que el cliente esté quieto.
export function debeHablarVivo(s: {
  vivo: boolean;
  interactuo: boolean;
  bienvenidaVisible: boolean;
  hablando: boolean;
  ocupado: boolean; // escribiendo, dictando, con texto en la caja o esperando una respuesta
  yaSaludo: boolean;
  desdeUltimaVozMs: number;
  inactivoMs: number;
}): boolean {
  if (!s.vivo || !s.interactuo || !s.bienvenidaVisible || s.hablando || s.ocupado) return false;
  if (!s.yaSaludo) return true;
  return s.desdeUltimaVozMs >= ENTRE_VOCES_VIVO_MS && s.inactivoMs >= INACTIVO_VIVO_MS;
}

// Dónde se guarda en el aparato el audio de una frase fija (una dirección inventada, solo como llave)
export const CACHE_VIVO = "nova-vivo-v1";
export function claveAudioVivo(texto: string, voz: string, lang: string): string {
  let h = 5381;
  for (let i = 0; i < texto.length; i++) h = ((h << 5) + h + texto.charCodeAt(i)) >>> 0;
  return `/__nova-vivo/${encodeURIComponent(lang)}/${encodeURIComponent(voz)}/${h.toString(36)}-${texto.length}`;
}
