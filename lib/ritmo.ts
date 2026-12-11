// Ritmo de la música: encontrar el pulso de una canción y acomodar los cambios de foto para que caigan en el golpe.
// Todo se calcula en el dispositivo (sin IA y sin costo).

export type Ritmo = { periodo: number; fase: number; bpm: number }; // segundos entre golpes · segundo del primer golpe

// La música compuesta por la app: se conoce su tempo y arranca en el golpe.
export const ritmoDeBpm = (bpm: number): Ritmo => ({ periodo: 60 / bpm, fase: 0, bpm });

// El golpe más cercano a un instante.
export function tiempoDeGolpe(t: number, r: Ritmo, paso = r.periodo): number {
  return r.fase + Math.round((t - r.fase) / paso) * paso;
}

const BPM_MIN = 70;
const BPM_MAX = 180;
const CLARIDAD_MINIMA = 0.02; // por debajo no hay un pulso que medir

// Qué tan bien explica un periodo (en cuadros) los «ataques» del audio: se doblan todos los cuadros sobre
// un solo pulso; si hay ritmo, los ataques se amontonan en un punto. Devuelve cuánto destaca ese punto y dónde.
function doblar(ataques: Float32Array, periodo: number): { fuerza: number; lugar: number } {
  const B = Math.max(8, Math.round(periodo));
  const cajas = new Float32Array(B);
  for (let i = 0; i < ataques.length; i++) {
    if (ataques[i] === 0) continue;
    cajas[Math.floor(((i % periodo) / periodo) * B) % B] += ataques[i];
  }
  let suma = 0;
  let mejor = 0;
  let donde = 0;
  for (let b = 0; b < B; b++) {
    suma += cajas[b];
    const v = cajas[(b + B - 1) % B] * 0.5 + cajas[b] + cajas[(b + 1) % B] * 0.5; // suavizado
    if (v > mejor) {
      mejor = v;
      donde = b;
    }
  }
  if (!(suma > 0)) return { fuerza: 0, lugar: 0 };
  // Centro del montón, con las cajas vecinas, para afinar dónde cae el golpe
  const a = cajas[(donde + B - 1) % B];
  const c = cajas[(donde + 1) % B];
  const corr = cajas[donde] + a + c > 0 ? (c - a) / (cajas[donde] + a + c) : 0;
  return { fuerza: mejor / ((suma / B) * 2), lugar: (((donde + 0.5 + corr) / B) * periodo + periodo) % periodo };
}

// Los «ataques» del audio (bombo, palmas, rasgueos): subidas bruscas de energía, en cuadros de 5 ms.
function ataquesDe(muestras: Float32Array, n: number, salto: number, fps: number): Float32Array | null {
  const cuadros = Math.floor(n / salto);
  const energia = new Float32Array(cuadros);
  for (let i = 0; i < cuadros; i++) {
    let s = 0;
    for (let k = i * salto, fin = k + salto; k < fin; k++) s += muestras[k] * muestras[k];
    energia[i] = Math.log1p(Math.sqrt(s / salto) * 200);
  }
  const ataques = new Float32Array(cuadros);
  const ventana = Math.round(fps * 0.4);
  let media = 0;
  let pico = 0;
  for (let i = 1; i < cuadros; i++) {
    const sube = Math.max(0, energia[i] - energia[i - 1]);
    media += (sube - media) / Math.min(i, ventana); // media móvil: solo cuenta lo que sobresale
    ataques[i] = Math.max(0, sube - media * 1.5);
    if (ataques[i] > pico) pico = ataques[i];
  }
  // Un sonido parejo (un tono, un zumbido) casi no tiene subidas: no hay nada que medir
  return pico >= 0.05 ? ataques : null;
}

// Cuánto se parece la señal a sí misma corrida `lag` cuadros (0 = nada, 1 = idéntica). El ruido da ~0.
function parecido(x: Float32Array, lag: number, base: number): number {
  const l0 = Math.floor(lag);
  const f = lag - l0;
  let s0 = 0;
  let s1 = 0;
  for (let i = 0, fin = x.length - l0 - 1; i < fin; i++) {
    s0 += x[i] * x[i + l0];
    s1 += x[i] * x[i + l0 + 1];
  }
  return (s0 * (1 - f) + s1 * f) / base;
}

// El tempo que mejor explica los ataques. Se mira el pulso junto con el de dos y cuatro golpes (el compás):
// así un ritmo sincopado (3-3-2, muy común en música latina y pop) no se confunde con otro tempo.
// `claridad`: 0 = sin pulso (ruido), cerca de 1 = pulso muy marcado.
function mejorTempo(ataques: Float32Array, fps: number): { bpm: number; claridad: number } {
  let media = 0;
  for (let i = 0; i < ataques.length; i++) media += ataques[i];
  media /= ataques.length || 1;
  const x = new Float32Array(ataques.length);
  let base = 0;
  for (let i = 0; i < x.length; i++) {
    x[i] = ataques[i] - media;
    base += x[i] * x[i];
  }
  if (!(base > 0)) return { bpm: 0, claridad: 0 };
  let mejor = { puntos: -1, bpm: 0, claridad: 0 };
  for (let bpm = BPM_MIN; bpm <= BPM_MAX; bpm += 0.5) {
    const p = (fps * 60) / bpm;
    const claridad = (parecido(x, p, base) + parecido(x, p * 2, base) + parecido(x, p * 4, base)) / 3;
    const gusto = Math.exp(-0.5 * Math.pow(Math.log2(bpm / 115) / 0.9, 2)); // leve preferencia por tempos comunes
    const puntos = claridad * (0.8 + 0.2 * gusto);
    if (puntos > mejor.puntos) mejor = { puntos, bpm, claridad };
  }
  return mejor;
}

// ¿Dos tempos son el mismo pulso? (El doble o la mitad también caen en el golpe.)
const mismoPulso = (a: number, b: number) => a > 0 && b > 0 && [0.5, 1, 2].some((m) => Math.abs(a - b * m) / a < 0.015);

// Busca el pulso en los primeros `maxSeg` segundos. null si no hay un ritmo claro: el pulso tiene que
// salir igual en la primera mitad, en la segunda y en el total (el ruido y la música sin pulso no repiten).
export function detectarRitmo(muestras: Float32Array, rate: number, maxSeg = 60): Ritmo | null {
  const m = medirRitmo(muestras, rate, maxSeg);
  return m && m.estable && m.claridad >= CLARIDAD_MINIMA ? m.ritmo : null;
}

// El mejor pulso que se encuentre y qué tan claro es (aunque no alcance para confiar en él).
export function medirRitmo(muestras: Float32Array, rate: number, maxSeg = 60): { ritmo: Ritmo; claridad: number; estable: boolean } | null {
  const n = Math.min(muestras.length, Math.round(maxSeg * rate));
  if (n < rate * 8) return null; // muy corto para saber
  const salto = Math.max(1, Math.round(rate / 200));
  const fps = rate / salto;
  const ataques = ataquesDe(muestras, n, salto, fps);
  if (!ataques) return null;
  const todo = mejorTempo(ataques, fps);
  if (!todo.bpm) return null;
  const mitad = Math.floor(ataques.length / 2);
  const estable = mismoPulso(todo.bpm, mejorTempo(ataques.subarray(0, mitad), fps).bpm) && mismoPulso(todo.bpm, mejorTempo(ataques.subarray(mitad), fps).bpm);
  // Afinado fino: un tempo apenas errado se desfasa a lo largo del video
  let fino = { fuerza: 0, bpm: todo.bpm, lugar: 0 };
  for (let bpm = todo.bpm - 0.6; bpm <= todo.bpm + 0.6; bpm += 0.02) {
    const d = doblar(ataques, (fps * 60) / bpm);
    if (d.fuerza > fino.fuerza) fino = { fuerza: d.fuerza, bpm, lugar: d.lugar };
  }
  const bpm = Math.round(fino.bpm * 100) / 100;
  return { ritmo: { periodo: 60 / bpm, fase: fino.lugar / fps, bpm }, claridad: todo.claridad, estable };
}

const cent = (x: number) => Math.round(x * 100) / 100;
// Con tempos muy rápidos se corta cada dos golpes
const pasoDe = (r: Ritmo) => (r.periodo < 0.4 ? r.periodo * 2 : r.periodo);

// Imán al ritmo: la duración que hace que un clip que empieza en `inicio` TERMINE en el golpe más cercano,
// sin salirse del mínimo y el máximo de una foto.
export function duracionAlGolpe(inicio: number, segundos: number, r: Ritmo, limites: { min: number; max: number } = { min: 1.5, max: 15 }): number {
  const paso = pasoDe(r);
  let fin = tiempoDeGolpe(inicio + segundos, r, paso);
  while (fin - inicio < limites.min - 0.005) fin += paso;
  while (fin - inicio > limites.max + 0.005 && fin - paso - inicio >= limites.min - 0.005) fin -= paso;
  return cent(fin - inicio);
}

// En qué segundo empieza el clip `i`, dadas las duraciones de todos
export const inicioDeClip = (segundos: number[], i: number): number => cent(segundos.slice(0, i).reduce((a, b) => a + b, 0));

// Acomoda las duraciones para que cada cambio de foto caiga en un golpe.
// `ajustable[i]` = false para videos y tomas (su duración no se toca; la foto siguiente compensa).
export function cortesAlRitmo(
  segundos: number[],
  ajustable: boolean[],
  r: Ritmo,
  limites: { min: number; max: number } = { min: 1.5, max: 15 },
): { segundos: number[]; cambiadas: number } {
  let t = 0;
  let cambiadas = 0;
  const salida = segundos.map((s, i) => {
    if (!ajustable[i]) {
      t += s;
      return s;
    }
    const nuevo = duracionAlGolpe(t, s, r, limites);
    if (Math.abs(nuevo - s) > 0.005) cambiadas++;
    t += nuevo;
    return nuevo;
  });
  return { segundos: salida, cambiadas };
}
