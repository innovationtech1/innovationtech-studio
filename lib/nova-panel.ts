// Lo que el panel de NOVA muestra de un vistazo: qué está haciendo, lo último que creó y cuánto queda del plan.
import { barraDeVida, type Vida } from "./barra-vida";
import { quedanDe } from "./secuencia-pantalla";
import type { Item } from "./types";

// Las imágenes más nuevas de la Galería (los videos tienen su propio lugar en «Tus videos»)
export function imagenesRecientes(items: Item[], max: number): Item[] {
  return items
    .filter((i) => i.kind === "imagen")
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, max);
}

type CuentaUso = { limites: Record<string, number>; uso: Record<string, number>; saldo: Record<string, number | undefined> };
const COSAS: [string, string, string][] = [
  ["imagenes", "imagen", "imágenes"],
  ["voces", "voz", "voces"],
  ["tomas_ia", "toma con IA", "tomas con IA"],
  ["minutos_nova", "min de NOVA en vivo", "min de NOVA en vivo"],
];

// «Te quedan: 12 imágenes · 1 voz · 3 tomas con IA»; null si no hay cuenta o no se conocen sus límites
export function usoDelPlan(c: CuentaUso | null | undefined): string | null {
  const partes = COSAS.flatMap(([k, una, varias]) => {
    const n = quedanDe(c, k);
    return n === undefined ? [] : [`${n} ${n === 1 ? una : varias}`];
  });
  return partes.length ? `Te quedan: ${partes.join(" · ")}` : null;
}

// Para el panel de voz: cada cosa con su «barra de vida» (lib/barra-vida.ts), que baja conforme se gasta.
// Solo lo que la cuenta trae (con cupo del mes o con paquete); [] si no hay cuenta.
export type BarraDeUso = { clave: string; texto: string; pct: number; nivel: Vida["nivel"] };
export function barrasDeUso(c: CuentaUso | null | undefined): BarraDeUso[] {
  if (!c) return [];
  return COSAS.flatMap(([k, una, varias]) => {
    const v = barraDeVida(c.limites[k] ?? 0, c.uso[k] ?? 0, c.saldo[k] ?? 0);
    return v.total > 0 ? [{ clave: k, texto: `${v.quedan} ${v.quedan === 1 ? una : varias}`, pct: v.pct, nivel: v.nivel }] : [];
  });
}

// Lo mismo, pero en renglones para el panel de voz: el título arriba y cada cosa en su propio renglón
export function renglonesDeUso(uso: string | null): string[] {
  if (!uso) return [];
  const [titulo, resto] = uso.split(": ");
  return resto ? [titulo, ...resto.split(" · ")] : [uso];
}

// «Trabajando: Grabando tu reel…» se muestra en dos renglones; las demás frases se quedan en uno
export function renglonesDeEstado(estado: string): string[] {
  const marca = "Trabajando: ";
  return estado.startsWith(marca) ? ["Trabajando", estado.slice(marca.length)] : [estado];
}

// El estado de NOVA en una frase, según lo que de verdad está pasando (primero lo que más importa saber)
export function estadoDelPanel(o: { conectando: boolean; enVoz: boolean; pausa: boolean; hablando: boolean; avance: string | null }): string {
  if (o.conectando) return "Conectando con NOVA…";
  if (o.enVoz && o.pausa) return "En pausa: NOVA no te escucha ni habla.";
  if (o.avance) return `Trabajando: ${o.avance}`;
  if (!o.enVoz) return "Toca «En vivo» y háblale: te escucha, te contesta y crea lo que le pidas.";
  if (o.hablando) return "NOVA está hablando… puedes interrumpirla.";
  return "Te escucho. Pídeme una imagen o un video.";
}
