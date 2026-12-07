// Movimientos para animar una foto con IA: los más usados en video publicitario, listos para tocar,
// y un «Sorpréndeme» que arma una combinación especial al azar. Módulo puro.
// El texto es lo que se le pide a la IA; queda escrito en el campo «Movimiento» y se puede editar.

// en: lo mismo en inglés, que es lo que se le manda al modelo (lo obedece mejor que el español).
export type Movimiento = { id: string; nombre: string; texto: string; en: string };

// Con ritmo y decisión: «despacio» y «lentamente» hacían que las tomas se vieran lentas (7 dic 2026).
export const MOVIMIENTOS: Movimiento[] = [
  {
    id: "acercar",
    nombre: "Acercar",
    texto: "La cámara avanza hacia el sujeto con un movimiento fluido y decidido, estilo comercial",
    en: "Smooth, confident dolly-in toward the subject at a steady pace, commercial style, sharp focus, realistic motion",
  },
  {
    id: "alejar",
    nombre: "Alejar",
    texto: "La cámara se aleja con un movimiento fluido y revela toda la escena",
    en: "Smooth dolly-out at a steady pace that reveals the whole scene, sharp details, realistic motion",
  },
  {
    id: "paneo-der",
    nombre: "Paneo derecha",
    texto: "La cámara recorre la escena de izquierda a derecha con ritmo constante",
    en: "Camera pans from left to right across the scene at a steady, dynamic pace, smooth motion",
  },
  {
    id: "paneo-izq",
    nombre: "Paneo izquierda",
    texto: "La cámara recorre la escena de derecha a izquierda con ritmo constante",
    en: "Camera pans from right to left across the scene at a steady, dynamic pace, smooth motion",
  },
  {
    id: "orbita",
    nombre: "Girar alrededor",
    texto: "La cámara gira alrededor del sujeto en un solo movimiento continuo que muestra su volumen y sus detalles",
    en: "Camera orbits around the subject in one continuous smooth move, clear parallax, showing its volume and details",
  },
  {
    id: "subir",
    nombre: "Subir",
    texto: "La cámara sube como en una grúa y muestra la escena desde arriba",
    en: "Crane shot: the camera rises smoothly and shows the scene from above",
  },
  {
    id: "bajar",
    nombre: "Bajar",
    texto: "La cámara baja desde arriba como en una grúa hasta quedar frente al sujeto",
    en: "Crane shot: the camera descends smoothly from above until it faces the subject",
  },
  {
    id: "detalle",
    nombre: "Primer plano",
    texto: "Acercamiento a los detalles con ritmo constante, fondo desenfocado y mucha textura",
    en: "Macro push-in on the details at a steady pace, shallow depth of field, blurred background, rich texture",
  },
  {
    id: "lenta",
    nombre: "Cámara lenta",
    texto: "Movimiento natural en cámara lenta, elegante y fluido, con la cámara casi quieta",
    en: "Elegant slow-motion shot, natural fluid movement of the subject, camera almost still",
  },
  {
    id: "mano",
    nombre: "Cámara en mano",
    texto: "Cámara en mano con un movimiento natural y vivo, como grabado en el momento",
    en: "Handheld camera with natural, lively movement, as if filmed in the moment",
  },
  {
    id: "vida",
    nombre: "Dar vida",
    texto: "La cámara casi no se mueve; la escena cobra vida con movimientos claros y naturales del sujeto y del ambiente",
    en: "Camera nearly static; the scene comes alive with clear, natural movement of the subject and the surroundings",
  },
  {
    id: "dramatico",
    nombre: "Dramático",
    texto: "Acercamiento rápido y dramático al sujeto, con energía y fondo en movimiento",
    en: "Fast, dramatic push-in on the subject, high energy, background in motion",
  },
];

// Los textos de antes: los videos ya armados los traen guardados, y también se mandan en inglés.
const TEXTOS_ANTERIORES: Record<string, string> = {
  acercar: "La cámara se acerca despacio al sujeto, con movimiento suave y cinematográfico",
  alejar: "La cámara se aleja despacio y revela toda la escena, con movimiento suave",
  "paneo-der": "La cámara recorre la escena lentamente de izquierda a derecha",
  "paneo-izq": "La cámara recorre la escena lentamente de derecha a izquierda",
  orbita: "La cámara gira lentamente alrededor del sujeto, mostrando su volumen y sus detalles",
  subir: "La cámara sube despacio como en una grúa y muestra la escena desde arriba",
  bajar: "La cámara baja despacio desde arriba hasta quedar frente al sujeto",
  detalle: "Acercamiento lento a los detalles, con el fondo desenfocado y mucha textura",
  mano: "Cámara en mano con un movimiento ligero y natural, como grabado en el momento",
  vida: "La cámara casi no se mueve; la escena cobra vida con movimientos sutiles y naturales del sujeto y del ambiente",
};

// Para «Sorpréndeme»: una cámara + un ambiente + una luz. Cada lista va en español (lo que se ve)
// y en inglés (lo que recibe el modelo), en el mismo orden.
const CAMARAS = [
  "La cámara avanza hacia el sujeto con un movimiento fluido",
  "La cámara gira alrededor del sujeto en un movimiento continuo",
  "La cámara se aleja y revela toda la escena",
  "La cámara sube como en una grúa",
  "La cámara recorre la escena de lado con ritmo constante",
  "Acercamiento a los detalles con el fondo desenfocado",
  "La cámara flota hacia adelante con suavidad",
  "Movimiento en cámara lenta con la cámara casi quieta",
];
const CAMARAS_EN = [
  "Smooth dolly-in toward the subject",
  "Camera orbits around the subject in one continuous move",
  "Camera pulls back and reveals the whole scene",
  "Crane shot, the camera rises smoothly",
  "Camera tracks sideways across the scene at a steady pace",
  "Macro push-in on the details with a blurred background",
  "Camera floats gently forward",
  "Slow-motion shot with the camera almost still",
];
const AMBIENTES = [
  "mientras sube vapor suave",
  "con partículas de luz flotando en el aire",
  "con una brisa ligera que mueve todo suavemente",
  "con destellos que recorren la superficie",
  "mientras caen pequeñas chispas doradas",
  "con humo ligero que se mueve al fondo",
  "con el fondo cobrando vida en un movimiento sutil",
  "con reflejos que brillan y cambian",
];
const AMBIENTES_EN = [
  "while soft steam rises",
  "with particles of light floating in the air",
  "with a light breeze gently moving everything",
  "with glints of light sweeping across the surface",
  "while small golden sparks fall",
  "with light smoke drifting in the background",
  "with the background coming alive in subtle motion",
  "with reflections that shine and shift",
];
const LUCES = [
  "luz dorada de atardecer",
  "rayos de luz cálida que entran de lado",
  "luz de cine con contraste suave",
  "brillo de neón al fondo",
  "luz natural brillante y limpia",
  "ambiente cálido y acogedor",
];
const LUCES_EN = [
  "golden sunset light",
  "warm rays of light coming in from the side",
  "cinematic lighting with soft contrast",
  "neon glow in the background",
  "bright, clean natural light",
  "warm and cozy atmosphere",
];
const CIERRE = "Estilo cinematográfico, movimiento fluido y realista.";
const CIERRE_EN = "Cinematic style, fluid and realistic motion.";

// Como llega al servidor: en minúsculas y con espacios sencillos (igual que normalizarMovimiento)
const plano = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

// Lo que se le manda al modelo: si el movimiento es uno de los de la lista (los de hoy o los de antes)
// o un «Sorpréndeme», va en inglés; si el cliente escribió el suyo, va tal cual.
export function promptDeMovimiento(texto: string): string {
  const t = plano(texto);
  if (!t) return "";
  for (const m of MOVIMIENTOS) {
    const antes = TEXTOS_ANTERIORES[m.id];
    if (t === plano(m.texto) || (antes && t === plano(antes))) return m.en;
  }
  const cierre = `. ${plano(CIERRE)}`;
  if (t.endsWith(cierre)) {
    const cuerpo = t.slice(0, -cierre.length);
    for (let c = 0; c < CAMARAS.length; c++) {
      const cam = `${plano(CAMARAS[c])}, `;
      if (!cuerpo.startsWith(cam)) continue;
      const resto = cuerpo.slice(cam.length);
      for (let a = 0; a < AMBIENTES.length; a++) {
        const amb = `${plano(AMBIENTES[a])}, `;
        if (!resto.startsWith(amb)) continue;
        const l = LUCES.findIndex((luz) => plano(luz) === resto.slice(amb.length));
        if (l >= 0) return `${CAMARAS_EN[c]}, ${AMBIENTES_EN[a]}, ${LUCES_EN[l]}. ${CIERRE_EN}`;
      }
    }
  }
  return texto.trim();
}

// Una combinación especial, distinta de la que ya está puesta. `azar` se puede fijar para probar.
export function movimientoAlAzar(actual = "", azar: () => number = Math.random): string {
  const elegir = <T,>(lista: T[], salto = 0) => lista[(Math.min(lista.length - 1, Math.floor(azar() * lista.length)) + salto) % lista.length];
  for (let salto = 0; salto < CAMARAS.length; salto++) {
    const t = `${elegir(CAMARAS, salto)}, ${elegir(AMBIENTES)}, ${elegir(LUCES)}. ${CIERRE}`;
    if (t !== actual.trim()) return t;
  }
  return MOVIMIENTOS[0].texto;
}
