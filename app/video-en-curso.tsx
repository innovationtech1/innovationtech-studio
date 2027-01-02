"use client";

// El video que NOVA está haciendo sola, visto desde la pantalla donde se pidió («Crear video con NOVA» o «Secuencia de
// fotos»): en qué va, el video terminado con su descarga, o el error con «Intentar otra vez». El editor trabaja oculto
// y avisa por lib/puente-guiado.ts. `n` sube con cada pedido; en 0 no se muestra nada.

import { useEffect, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { tr } from "@/lib/i18n";
import { escucharGuiado } from "@/lib/puente-guiado";

type Estado = { estado: "trabajando"; texto: string; progreso?: number } | { estado: "listo"; url: string; nombre: string; segundos: number } | { estado: "fallo"; texto: string };

export default function VideoEnCurso({ n, onEditor, onReintentar }: { n: number; onEditor: () => void; onReintentar: () => void }) {
  const [h, setH] = useState<Estado | null>(null);
  useEffect(() => setH(n > 0 ? { estado: "trabajando", texto: tr("Empezando tu video…") } : null), [n]);
  useEffect(
    () =>
      escucharGuiado((e) =>
        setH((a) => {
          if (!a || a.estado !== "trabajando") return a; // solo mientras se espera este video
          if (e.tipo === "avance") return { estado: "trabajando", texto: e.texto, ...(e.progreso !== undefined ? { progreso: e.progreso } : {}) };
          if (e.tipo === "video") return { estado: "listo", url: e.url, nombre: e.nombre, segundos: e.segundos };
          return { estado: "fallo", texto: e.texto };
        }),
      ),
    [],
  );
  if (!h) return null;
  if (h.estado === "trabajando")
    return (
      <div className="guiado-haciendo" role="status" aria-live="polite">
        <p>
          <Loader2 size={16} className="spin" aria-hidden /> <strong>{h.texto}</strong>
        </p>
        <div className="guiado-avance" aria-hidden>
          <span style={{ width: `${Math.round((h.progreso ?? 0) * 100)}%` }} className={h.progreso === undefined ? "sin-medida" : ""} />
        </div>
        <p className="muted">Escribo el guion, grabo la voz y armo el video. No cierres esta pestaña; tarda uno o dos minutos.</p>
      </div>
    );
  if (h.estado === "listo")
    return (
      <div className="guiado-resultado">
        <p>
          <strong>Tu video está listo.</strong> <span data-no-translate>({h.segundos} s)</span> También quedó guardado en «Tus videos».
        </p>
        <video src={h.url} controls playsInline />
        <div className="actions">
          <a className="btn" href={h.url} download={h.nombre}>
            <Download size={16} aria-hidden /> Descargar video
          </a>
          <button className="btn ghost" onClick={onEditor}>
            Mejorar este video
          </button>
        </div>
      </div>
    );
  return (
    <div className="guiado-resultado">
      <p className="error" role="alert">
        {h.texto}
      </p>
      <div className="actions">
        <button className="btn" onClick={onReintentar}>
          Intentar otra vez
        </button>
        <button className="btn ghost" onClick={onEditor}>
          Abrirlo en «Mejorar mi video»
        </button>
      </div>
    </div>
  );
}
