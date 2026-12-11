// Estilos de montaje: preajustes de transición de un toque para todo el video, en vez de elegir clip por clip.
// Solo cambian la transición y su velocidad; no tocan fotos, textos ni duraciones. Módulo puro (con pruebas).

import type { Clip } from "./linea-tiempo";
import type { DuracionTransicion, Transicion } from "./reel-transicion";

export type IdEstilo = "rapido" | "suave" | "dinamico";

// transiciones: se reparten en ese orden y se repiten. velocidad: "normal" es la de siempre (sin marca en el clip)
export type EstiloMontaje = { id: IdEstilo; nombre: string; ayuda: string; transiciones: Transicion[]; velocidad: DuracionTransicion };

export const ESTILOS_MONTAJE: EstiloMontaje[] = [
  { id: "rapido", nombre: "Rápido", ayuda: "Cortes secos y golpes cortos: para música movida y promociones.", transiciones: ["corte", "corte", "zoom-rapido", "corte", "destello"], velocidad: "rapida" },
  { id: "suave", nombre: "Suave", ayuda: "Fundidos lentos: para un tono elegante o emotivo.", transiciones: ["fundido"], velocidad: "lenta" },
  { id: "dinamico", nombre: "Dinámico", ayuda: "Movimiento variado sin repetir: para que se vea producido.", transiciones: ["deslizar", "zoom", "empujar-arriba", "barrido", "giro", "circulo"], velocidad: "normal" },
];

const estiloDe = (id: IdEstilo) => ESTILOS_MONTAJE.find((e) => e.id === id);

// Pone el estilo en todos los clips. Devuelve la misma lista si el estilo no existe.
export function aplicarEstilo(clips: Clip[], id: IdEstilo): Clip[] {
  const e = estiloDe(id);
  if (!e) return clips;
  return clips.map((c, i) => {
    const n: Clip = { ...c, transicion: e.transiciones[i % e.transiciones.length] };
    if (e.velocidad === "normal") delete n.transicionDur;
    else n.transicionDur = e.velocidad;
    return n;
  });
}

// Qué estilo tiene puesto el video tal cual (para marcar el botón); null si se cambió algo a mano o no hay clips
export function estiloActual(clips: Clip[]): IdEstilo | null {
  if (!clips.length) return null;
  const e = ESTILOS_MONTAJE.find((x) =>
    clips.every((c, i) => (c.transicion ?? "fundido") === x.transiciones[i % x.transiciones.length] && (c.transicionDur ?? "normal") === x.velocidad),
  );
  return e?.id ?? null;
}
