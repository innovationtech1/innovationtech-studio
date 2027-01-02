"use client";

// La ventana de «¿Seguro?» de Studio (lib/confirmar.ts). Va montada una sola vez, en toda la app.
// Las preguntas se atienden de una en una. Esc o tocar fuera = no; Enter = el botón que tiene el foco.

import { useEffect, useRef, useState } from "react";
import { botonesDe, conectarConfirmar, type PedidoConfirmar } from "@/lib/confirmar";

export default function ConfirmarHost() {
  const [fila, setFila] = useState<PedidoConfirmar[]>([]);
  const actual = fila[0];
  const noRef = useRef<HTMLButtonElement>(null);
  const siRef = useRef<HTMLButtonElement>(null);
  useEffect(() => conectarConfirmar((p) => setFila((f) => [...f, p])), []);
  const botones = actual ? botonesDe(actual.texto, actual) : null;
  const responder = (si: boolean) => {
    if (!actual) return;
    actual.responder(si);
    setFila((f) => f.slice(1));
  };
  useEffect(() => {
    if (!actual) return;
    // Lo que borra algo empieza con el foco en «Cancelar»: un Enter de más no borra nada
    (botones?.peligro ? noRef : siRef).current?.focus();
    const tecla = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      responder(false);
    };
    window.addEventListener("keydown", tecla, true);
    return () => window.removeEventListener("keydown", tecla, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [actual]);
  if (!actual || !botones) return null;
  return (
    <div className="confirmar-fondo" onClick={() => responder(false)}>
      <div className="confirmar-caja" role="alertdialog" aria-modal="true" aria-describedby="confirmar-texto" onClick={(e) => e.stopPropagation()}>
        <p id="confirmar-texto">{actual.texto}</p>
        <div className="confirmar-botones">
          <button ref={noRef} type="button" className="btn ghost" onClick={() => responder(false)}>
            {botones.cancelar}
          </button>
          <button ref={siRef} type="button" className={`btn${botones.peligro ? " confirmar-peligro" : ""}`} onClick={() => responder(true)}>
            {botones.aceptar}
          </button>
        </div>
      </div>
    </div>
  );
}
