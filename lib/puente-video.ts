// El puente entre el Editor avanzado de Videos y el chat de NOVA: viven en partes distintas de la pantalla y así
// NOVA puede ver el video que se está armando y pasarle órdenes al Director, sin que uno conozca al otro.
// El editor se registra al abrirse; sin editor abierto no hay nada que leer ni quien reciba órdenes.

import type { Estado } from "./director";
import { revisarVideo, type Hallazgo } from "./revision-video";

// ordenar devuelve false si no pudo tomar la orden (el editor está ocupado con otra cosa)
// responder: contesta «sí» o «no» a lo que el Director preguntó (un gasto). false = no había nada pendiente
type Conexion = { leer: () => Estado | null; ordenar: (orden: string) => boolean | void; responder?: (si: boolean) => boolean };
let conexion: Conexion | null = null;

// El Editor avanzado se conecta: cómo leer su proyecto ahora mismo y cómo mandarle una orden a su Director.
// Devuelve cómo desconectarse (al cerrarse); cerrar un editor viejo no desconecta a uno más nuevo.
export function conectarVideo(leer: () => Estado | null, ordenar: (orden: string) => boolean | void, responder?: (si: boolean) => boolean): () => void {
  const mia: Conexion = { leer, ordenar, responder };
  conexion = mia;
  return () => {
    if (conexion === mia) conexion = null;
  };
}

// El video que está abierto en el editor, con lo que la revisión le encuentra; null si no hay editor
export function proyectoAbierto(): { estado: Estado; hallazgos: Hallazgo[] } | null {
  const estado = conexion?.leer() ?? null;
  return estado ? { estado, hallazgos: revisarVideo(estado) } : null;
}

// Le pasa una orden al Director del editor abierto. false = no había a quién dársela, venía vacía o no la tomó
export function ordenarAlDirector(orden: string): boolean {
  const limpia = orden.trim();
  if (!conexion || !limpia) return false;
  return conexion.ordenar(limpia) !== false;
}

// Contesta por la persona (de viva voz) a lo que el Director preguntó antes de gastar
export const responderAlDirector = (si: boolean): boolean => conexion?.responder?.(si) ?? false;

// ---------- De vuelta: lo que el Director hizo, para que NOVA lo diga ----------
// hecho: aplicó la orden (o explicó por qué no). costo: pregunta antes de gastar. error: algo falló. cancelado: se dijo que no.
export type AvisoDirector = { tipo: "hecho" | "costo" | "error" | "cancelado"; texto: string };

const oyentes = new Set<(e: AvisoDirector) => void>();
export function escucharDirector(cb: (e: AvisoDirector) => void): () => void {
  oyentes.add(cb);
  return () => void oyentes.delete(cb);
}
export const avisarDirector = (e: AvisoDirector): void => oyentes.forEach((cb) => cb(e));
