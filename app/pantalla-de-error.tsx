"use client";
import { useEffect } from "react";
import { CLAVE_RECARGA, esPorVersionNueva, tocaRecargar } from "@/lib/version-nueva";

// Lo que se ve cuando una pantalla falla: en español, con botón para recargar. Si fue porque Studio se actualizó,
// se recarga sola (tu proyecto está guardado en el dispositivo).
export default function PantallaDeError({ error, reset }: { error: Error & { digest?: string }; reset?: () => void }) {
  const version = esPorVersionNueva(error);
  useEffect(() => {
    if (!version) return;
    try {
      if (!tocaRecargar(sessionStorage.getItem(CLAVE_RECARGA), Date.now())) return;
      sessionStorage.setItem(CLAVE_RECARGA, String(Date.now()));
    } catch {
      /* sin almacenamiento: se recarga de todos modos */
    }
    location.reload();
  }, [version]);
  const boton = { padding: "12px 20px", borderRadius: 12, border: "1px solid rgba(255,255,255,.25)", background: "#e11d48", color: "#fff", fontWeight: 700, fontSize: 16, cursor: "pointer" } as const;
  return (
    <main style={{ minHeight: "100dvh", display: "grid", placeItems: "center", padding: 24, background: "#0b1026", color: "#fff", textAlign: "center", fontFamily: "system-ui, sans-serif" }}>
      <div style={{ maxWidth: 420, display: "grid", gap: 14, justifyItems: "center" }}>
        <h1 style={{ margin: 0, fontSize: 22 }}>{version ? "Studio se actualizó" : "Algo falló en esta pantalla"}</h1>
        <p style={{ margin: 0, opacity: 0.85, lineHeight: 1.5 }}>
          {version ? "Hay una versión nueva. La página se recarga sola; tu proyecto está guardado en este dispositivo." : "Recarga la página para seguir. Tu proyecto está guardado en este dispositivo."}
        </p>
        <button type="button" style={boton} onClick={() => location.reload()}>
          Recargar
        </button>
        {!version && reset && (
          <button type="button" style={{ ...boton, background: "transparent" }} onClick={reset}>
            Intentar de nuevo
          </button>
        )}
      </div>
    </main>
  );
}
