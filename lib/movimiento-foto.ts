// El movimiento gratis de cada foto dentro del video (sin IA): acercarse, alejarse, recorrer y un giro leve.
// Más vivo que el zoom suave de antes, y distinto de una foto a la siguiente para que el video no se vea plano.

export type MovimientoFoto = { z: number; dx: number; dy: number; giro: number }; // zoom, desplazamiento (-1..1) y giro en radianes

type Patron = { z: [number, number]; dx?: [number, number]; dy?: [number, number]; giro?: [number, number] };

const PATRONES: Patron[] = [
  { z: [1.02, 1.26], dy: [0.5, -0.3] }, // se acerca subiendo
  { z: [1.3, 1.06], dx: [-0.7, 0.4] }, // se aleja hacia la derecha
  { z: [1.2, 1.2], dx: [0.95, -0.95] }, // recorre de lado a lado
  { z: [1.08, 1.32], giro: [-0.026, 0.012] }, // se acerca con un giro leve
  { z: [1.2, 1.22], dy: [-0.95, 0.95] }, // recorre de arriba abajo
  { z: [1.32, 1.1], giro: [0.026, -0.008] }, // se aleja enderezándose
];
export const PATRONES_FOTO = PATRONES.length;

const suave = (t: number) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const entre = ([a, b]: [number, number], p: number) => a + (b - a) * p;

// t: avance de la foto (0 a 1). i: su lugar en el video (decide el patrón).
export function movimientoFoto(t: number, i: number): MovimientoFoto {
  const p = suave(Math.max(0, Math.min(1, t)));
  const m = PATRONES[((i % PATRONES.length) + PATRONES.length) % PATRONES.length];
  return { z: entre(m.z, p), dx: m.dx ? entre(m.dx, p) : 0, dy: m.dy ? entre(m.dy, p) : 0, giro: m.giro ? entre(m.giro, p) : 0 };
}
