// Guion gráfico: el video contado escena por escena, para que la persona lo apruebe ANTES de gastar tomas con IA.
// Sale de lo que el Director ya planeó (la acción «armar») y de cómo quedaría el video. Solo reglas, con pruebas.
import type { Accion } from "./director";
import type { Clip } from "./linea-tiempo";
import { MAX_ORDEN } from "./orden";

// plano: qué se ve, en español y en una frase (lo escribe el Director). toma: esa escena gasta una toma con IA.
export type Escena = { n: number; plano: string; texto: string; toma: boolean };

// null: la orden no arma un video (un cambio suelto no lleva guion gráfico)
export function guionGrafico(acciones: Accion[], clips: Pick<Clip, "caption" | "tipo">[]): Escena[] | null {
  const armar = acciones.find((a) => a.tipo === "armar");
  if (!armar || armar.tipo !== "armar") return null;
  const escenas = clips.slice(0, armar.clips).map((c, i) => ({ n: i + 1, plano: (armar.planos?.[i] ?? "").trim(), texto: (c.caption ?? "").trim(), toma: c.tipo === "toma" }));
  return escenas.length ? escenas : null;
}

const cuantas = (n: number) => (n === 1 ? "1 escena" : `${n} escenas`);
const conToma = (escenas: Escena[]) => escenas.filter((e) => e.toma).length;

// Lo que queda escrito en el chat de NOVA (Markdown): una línea por escena
export function textoGuionGrafico(escenas: Escena[]): string {
  const lineas = escenas.map((e) => {
    const partes = [e.plano ? `**${e.plano.replace(/[.\s]+$/, "")}.**` : "", e.texto ? `Texto: «${e.texto}»` : "", e.toma ? "*Toma con IA*" : "Imagen"];
    return `${e.n}. ${partes.filter(Boolean).join(" · ")}`;
  });
  return `**Guion gráfico** (${cuantas(escenas.length)})\n\n${lineas.join("\n")}`;
}

// Lo que NOVA dice en voz alta: corto, sin leer todas las escenas
export function resumenGuionGrafico(escenas: Escena[]): string {
  const t = conToma(escenas);
  return `Te dejé el guion gráfico en pantalla: ${cuantas(escenas.length)}${t ? `, ${t} con toma con IA` : ""}.`;
}

// ---------- Cambiar una escena antes de aprobar ----------
// El guion gráfico todavía no es el video: si la persona pide un cambio («la escena 2, que sea un robot»), el Director
// no tiene qué editar. Se le vuelve a pedir el video completo, con el pedido original y el cambio encima.
const VIDEO_NUEVO = /\b(otro|nuevo)\s+video\b|\bvideo\s+(nuevo|diferente|distinto)\b|\b(arma|crea|haz|hazme|genera)\w*\s+(un|otro)\s+video\b/i;
export const esCambioAlGuion = (orden: string): boolean => !VIDEO_NUEVO.test(orden);

export function ordenConCambio(original: string, cambio: string): string {
  const extra = ` Antes de armarlo, la persona pidió este cambio al guion gráfico: ${cambio.trim()}`;
  return `${original.trim().slice(0, Math.max(0, MAX_ORDEN - extra.length))}${extra}`.slice(0, MAX_ORDEN);
}
