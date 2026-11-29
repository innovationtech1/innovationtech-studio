"use client";

import { type CSSProperties, type ReactNode, useEffect, useState } from "react";
import { TAMANOS_GALERIA, type TamanoGaleria, anchoMinimo, limpiarTamano } from "@/lib/galeria-vista";

const LLAVE = "its-draft:galeria:tamano";
const AVISO = "its:tamano-miniaturas";

// Tamaño de las miniaturas (Chico · Mediano · Grande): un solo ajuste para la Galería y para todas
// las listas donde se elige una foto o un video. Al cambiarlo en un lugar, cambia en todos.
export function useTamanoMiniaturas(): { tamano: TamanoGaleria; columnas: CSSProperties; selector: ReactNode } {
  const [tamano, setTamano] = useState<TamanoGaleria>("mediano");

  useEffect(() => {
    try {
      const guardado = localStorage.getItem(LLAVE);
      if (guardado !== null) setTamano(limpiarTamano(JSON.parse(guardado)));
    } catch {
      /* sin almacenamiento: se queda en mediano */
    }
    const alCambiar = (e: Event) => setTamano(limpiarTamano((e as CustomEvent).detail));
    window.addEventListener(AVISO, alCambiar);
    return () => window.removeEventListener(AVISO, alCambiar);
  }, []);

  const elegir = (t: TamanoGaleria) => {
    try {
      localStorage.setItem(LLAVE, JSON.stringify(t));
    } catch {
      /* sin almacenamiento: vale mientras la app esté abierta */
    }
    window.dispatchEvent(new CustomEvent(AVISO, { detail: t }));
  };

  return {
    tamano,
    columnas: { gridTemplateColumns: `repeat(auto-fill, minmax(${anchoMinimo(tamano)}px, 1fr))` },
    selector: (
      <div className="gal-tamano" role="radiogroup" aria-label="Tamaño de las miniaturas">
        <span className="muted">Tamaño</span>
        {TAMANOS_GALERIA.map((t) => (
          <button type="button" key={t} role="radio" aria-checked={tamano === t} className={tamano === t ? "active" : ""} onClick={() => elegir(t)}>
            {t === "chico" ? "Chico" : t === "mediano" ? "Mediano" : "Grande"}
          </button>
        ))}
      </div>
    ),
  };
}
