// El puente entre el Editor avanzado de Videos y el chat de NOVA: viven en partes distintas de la pantalla y así
// NOVA puede ver el video que se está armando y pasarle órdenes al Director, sin que uno conozca al otro.
// El editor se registra al abrirse; sin editor abierto no hay nada que leer ni quien reciba órdenes.

import type { Estado } from "./director";
import { revisarVideo, type Hallazgo } from "./revision-video";

// ordenar devuelve false si no pudo tomar la orden (el editor está ocupado con otra cosa)
// responder: contesta «sí» o «no» a lo que el Director preguntó (un gasto). false = no había nada pendiente
type Conexion = { leer: () => Estado | null; ordenar: (orden: string) => boolean | void; responder?: (si: boolean) => boolean; cancelar?: () => boolean };
let conexion: Conexion | null = null;

// El Editor avanzado se conecta: cómo leer su proyecto ahora mismo y cómo mandarle una orden a su Director.
// Devuelve cómo desconectarse (al cerrarse); cerrar un editor viejo no desconecta a uno más nuevo.
export function conectarVideo(leer: () => Estado | null, ordenar: (orden: string) => boolean | void, responder?: (si: boolean) => boolean, cancelar?: () => boolean): () => void {
  const mia: Conexion = { leer, ordenar, responder, cancelar };
  conexion = mia;
  entregarGuardada(mia);
  return () => {
    if (conexion === mia) conexion = null;
  };
}

// ---------- NOVA pide un video desde otra pantalla: el editor se abre en segundo plano ----------
// La página dice cómo abrir el Editor avanzado sin cambiar de pestaña. Con eso, una orden sin editor abierto no se
// pierde: se guarda (solo la última), se pide el editor y se le entrega en cuanto se conecta.
export const ESPERA_EDITOR = { cada: 300, tope: 15000 }; // ms entre intentos y lo más que se espera a que la tome
let pedirEditor: (() => void) | null = null;
let guardada: string | null = null;

export function alPedirEditor(cb: () => void): () => void {
  pedirEditor = cb;
  return () => {
    if (pedirEditor === cb) pedirEditor = null;
  };
}

// El editor recién abierto puede estar cargando su proyecto: se reintenta hasta que tome la orden
function entregarGuardada(a: Conexion) {
  if (guardada === null) return;
  const desde = Date.now();
  const intento = () => {
    const orden = guardada;
    if (orden === null || conexion !== a) return; // ya se entregó, llegó otro editor o este se cerró
    if (a.ordenar(orden) !== false) return void (guardada = null);
    if (Date.now() - desde >= ESPERA_EDITOR.tope) {
      guardada = null;
      return avisarDirector({ tipo: "error", texto: "No pude abrir el editor de video. Inténtalo de nuevo." });
    }
    setTimeout(intento, ESPERA_EDITOR.cada);
  };
  setTimeout(intento, 0);
}

// El video que está abierto en el editor, con lo que la revisión le encuentra; null si no hay editor
export function proyectoAbierto(): { estado: Estado; hallazgos: Hallazgo[] } | null {
  const estado = conexion?.leer() ?? null;
  return estado ? { estado, hallazgos: revisarVideo(estado) } : null;
}

// Le pasa una orden al Director del editor abierto. false = no había a quién dársela, venía vacía o no la tomó
export function ordenarAlDirector(orden: string): boolean {
  const limpia = orden.trim();
  if (!limpia) return false;
  if (conexion) return conexion.ordenar(limpia) !== false;
  if (!pedirEditor) return false;
  guardada = limpia;
  pedirEditor();
  return true;
}

// Contesta por la persona (de viva voz) a lo que el Director preguntó antes de gastar
export const responderAlDirector = (si: boolean): boolean => conexion?.responder?.(si) ?? false;

// «Cancela el video» dicho a NOVA mientras se está creando: el editor deja de trabajar en él. false = no había nada en curso.
// También suelta la orden que esperaba a que abriera el editor.
export function cancelarAlDirector(): boolean {
  const habia = guardada !== null;
  guardada = null;
  return (conexion?.cancelar?.() ?? false) || habia;
}

// ---------- De vuelta: lo que el Director hizo, para que NOVA lo diga ----------
// hecho: aplicó la orden (o explicó por qué no). costo: pregunta antes de gastar. error: algo falló. cancelado: se dijo que no.
// video: el video quedó grabado (texto = su título, url = dónde verlo en esta visita, nombre = el del archivo).
// guion y resumen: con una pregunta de costo puede ir el guion gráfico (lib/guion-grafico.ts): el texto para el chat y la frase para decirlo
export type AvisoDirector = { tipo: "hecho" | "costo" | "error" | "cancelado"; texto: string; grabando?: boolean; guion?: string; resumen?: string } | { tipo: "video"; texto: string; url: string; nombre: string; resumen?: string }
  // avance: en qué va el trabajo mientras se arma y graba (texto = el paso; progreso = 0 a 1 al grabar). No es un mensaje.
  | { tipo: "avance"; texto: string; progreso?: number };

const oyentes = new Set<(e: AvisoDirector) => void>();
export function escucharDirector(cb: (e: AvisoDirector) => void): () => void {
  oyentes.add(cb);
  return () => void oyentes.delete(cb);
}
export function avisarDirector(e: AvisoDirector): void {
  oyentes.forEach((cb) => cb(e));
}

// ---------- Ejecución directa ----------
// Lo que la persona eligió en los ajustes de NOVA: crear sin detenerse a preguntar el costo de imágenes y voz.
// Las tomas con IA (cuestan dinero aparte) se preguntan siempre: esa regla vive en lib/nova-video.ts.
let directa = true;
export const ponerDirecta = (v: boolean): void => void (directa = v);
export const esDirecta = (): boolean => directa;
