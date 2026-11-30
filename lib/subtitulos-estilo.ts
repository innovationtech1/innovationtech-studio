// Subtítulos de la voz: estilos y lugar en la pantalla. Solo reglas (los dibuja lib/captions.ts → drawCue).

import type { CaptionMode } from "./captions";

export const ESTILOS_SUB = ["resaltado", "color", "aparece", "clasico"] as const;
export type EstiloSub = (typeof ESTILOS_SUB)[number];
export const POSICIONES_SUB = ["abajo", "centro", "arriba"] as const;
export type PosSub = (typeof POSICIONES_SUB)[number];

const AJUSTES: Record<EstiloSub, { mode: CaptionMode; uppercase: boolean }> = {
  resaltado: { mode: "karaoke", uppercase: true }, // caja de color en la palabra que se dice
  color: { mode: "color", uppercase: true }, // la palabra que se dice cambia de color
  aparece: { mode: "words", uppercase: true }, // las palabras aparecen una por una
  clasico: { mode: "plain", uppercase: false }, // la frase completa, sin animación
};
export const ajustesDeEstilo = (e: EstiloSub) => AJUSTES[e];

const NOMBRE_ESTILO: Record<EstiloSub, string> = { resaltado: "Resaltado", color: "Color", aparece: "Una por una", clasico: "Clásico" };
const NOMBRE_POS: Record<PosSub, string> = { abajo: "Abajo", centro: "Centro", arriba: "Arriba" };
export const nombreEstiloSub = (e: EstiloSub) => NOMBRE_ESTILO[e];
export const nombrePosSub = (p: PosSub) => NOMBRE_POS[p];

export const limpiarEstiloSub = (v: unknown): EstiloSub => ((ESTILOS_SUB as readonly unknown[]).includes(v) ? (v as EstiloSub) : "resaltado");
export const limpiarPosSub = (v: unknown): PosSub => ((POSICIONES_SUB as readonly unknown[]).includes(v) ? (v as PosSub) : "abajo");

// Centro vertical del subtítulo, como fracción del alto del video. Arriba deja libre la zona del logo.
export function centroDeSub(pos: PosSub, vertical: boolean): number {
  if (pos === "centro") return 0.5;
  if (pos === "arriba") return vertical ? 0.2 : 0.22;
  return vertical ? 0.86 : 0.85;
}
