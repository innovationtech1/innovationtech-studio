"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Check, CloudDownload, Download, RefreshCw } from "lucide-react";
import { locale } from "@/lib/i18n";
import { misTomas, type TomaMia } from "@/lib/video-ia-cliente";
import VideoVivo from "./video-vivo";

// «Mis tomas con IA»: las tomas animadas de la cuenta, traídas de la nube. A diferencia de la Galería
// (que vive en este aparato), aparecen en cualquier aparato y dirección con solo iniciar sesión.
const MS_RECARGA = 30 * 60 * 1000; // los enlaces duran 1 hora: pasada media hora se piden de nuevo
const MAX_VUELTAS = 12; // un administrador con clips por pasar a la carpeta permanente: se repite la consulta

const fechaCorta = (ms: number) => new Date(ms).toLocaleDateString(locale(), { day: "numeric", month: "short", year: "numeric" });

export default function MisTomas({ visible, onGuardar }: { visible: boolean; onGuardar: (blob: Blob, prompt: string) => Promise<void> | void }) {
  const [tomas, setTomas] = useState<TomaMia[] | null>(null);
  const [vencidas, setVencidas] = useState(0);
  const [cargando, setCargando] = useState(false);
  const [error, setError] = useState("");
  const [ocupada, setOcupada] = useState("");
  const [guardadas, setGuardadas] = useState<Set<string>>(new Set());
  const [abierta, setAbierta] = useState<TomaMia | null>(null);
  const ultima = useRef(0);
  const enCurso = useRef(false);

  const cargar = useCallback(async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setCargando(true);
    setError("");
    try {
      for (let vuelta = 0; vuelta < MAX_VUELTAS; vuelta++) {
        const r = await misTomas();
        setTomas(r.tomas);
        setVencidas(r.vencidas);
        ultima.current = Date.now();
        if (r.porGuardar <= 0) break;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "No se pudieron cargar tus tomas. Intenta de nuevo.");
    } finally {
      enCurso.current = false;
      setCargando(false);
    }
  }, []);

  useEffect(() => {
    if (visible && Date.now() - ultima.current > MS_RECARGA) void cargar();
  }, [visible, cargar]);

  const bajar = async (t: TomaMia): Promise<Blob> => {
    const res = await fetch(t.clipUrl, { cache: "no-store" }); // sin caché: la miniatura ya la pidió sin permiso de lectura y esa copia no sirve aquí
    if (!res.ok) throw new Error("sin archivo");
    return res.blob();
  };

  const guardar = async (t: TomaMia) => {
    setOcupada(t.id);
    setError("");
    try {
      await onGuardar(await bajar(t), `Toma con IA: ${t.movimiento}`.slice(0, 200));
      setGuardadas((g) => new Set(g).add(t.id));
    } catch {
      setError("No se pudo guardar la toma en este aparato. Toca «Actualizar» e intenta de nuevo.");
    } finally {
      setOcupada("");
    }
  };

  const descargar = async (t: TomaMia) => {
    setOcupada(t.id);
    try {
      const url = URL.createObjectURL(await bajar(t));
      const a = document.createElement("a");
      a.href = url;
      a.download = "innovationtech-toma-ia.mp4";
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch {
      // Si el navegador no deja bajarla así, se abre el video para guardarlo desde ahí
      window.open(t.clipUrl, "_blank", "noopener");
    } finally {
      setOcupada("");
    }
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>Mis tomas con IA</h2>
        <button className="btn small ghost" disabled={cargando} onClick={() => void cargar()}>
          <RefreshCw size={15} aria-hidden /> Actualizar
        </button>
      </div>
      <p className="hint">Tus tomas animadas quedan guardadas en la nube, en tu cuenta. Las ves desde cualquier aparato con solo iniciar sesión.</p>
      {error && <div className="error">{error}</div>}
      {cargando && !tomas && <div className="notice">Cargando tus tomas…</div>}
      {tomas && tomas.length === 0 && <div className="notice">Aún no tienes tomas con IA. Cuando animes una foto, aparecerá aquí.</div>}
      {vencidas > 0 && (
        <p className="muted" style={{ fontSize: 13 }}>
          Tomas de la prueba que ya vencieron (se borran a los 30 días): {vencidas}
        </p>
      )}

      {tomas && tomas.length > 0 && (
        <div className="gallery-grid">
          {tomas.map((t) => (
            <div className="gallery-item" key={t.id}>
              <button className="gallery-thumb" onClick={() => setAbierta(t)} aria-label="Ver en grande">
                <VideoVivo src={t.clipUrl} />
                <span className="badge-video">Toma con IA</span>
              </button>
              <div className="gallery-meta">
                <span className="muted">{fechaCorta(t.fecha)}</span>
                <div className="gallery-actions">
                  <button title="Descargar" disabled={ocupada === t.id} onClick={() => void descargar(t)}>
                    <Download size={17} aria-hidden />
                  </button>
                  <button title="Guardar en mi Galería" disabled={ocupada === t.id || guardadas.has(t.id)} onClick={() => void guardar(t)}>
                    {guardadas.has(t.id) ? <Check size={17} aria-hidden /> : <CloudDownload size={17} aria-hidden />}
                  </button>
                </div>
              </div>
              {t.vence && (
                <span className="muted" style={{ fontSize: 11, padding: "0 8px 6px" }}>
                  Prueba: se borra el {fechaCorta(t.vence)}
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {abierta && (
        <div className="lightbox" onClick={() => setAbierta(null)}>
          <div className="lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <video src={abierta.clipUrl} controls autoPlay playsInline />
            <p className="muted">{abierta.movimiento}</p>
            <div className="actions">
              <button className="btn ghost small" disabled={ocupada === abierta.id} onClick={() => void descargar(abierta)}>
                <Download size={16} aria-hidden /> Descargar
              </button>
              <button className="btn small" disabled={ocupada === abierta.id || guardadas.has(abierta.id)} onClick={() => void guardar(abierta)}>
                <CloudDownload size={16} aria-hidden /> {guardadas.has(abierta.id) ? "Guardada en tu Galería" : "Guardar en mi Galería"}
              </button>
              <button className="btn ghost small" onClick={() => setAbierta(null)}>Cerrar</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
