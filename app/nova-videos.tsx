"use client";

import { useEffect, useState } from "react";
import { Clapperboard, Download, FolderOpen, Trash2 } from "lucide-react";
import CompartirBotones from "./compartir-botones";
import { nombreDeVideo, tituloDeVideo, videosRecientes } from "@/lib/nova-videos";
import { imagenesRecientes } from "@/lib/nova-panel";
import type { Item } from "@/lib/types";

// «Tus videos»: el panel de NOVA para ver y manejar los videos creados, sin salir de su pantalla.
// El más nuevo se abre solo en cuanto NOVA lo termina; los demás quedan en la lista de abajo.

const MAX = 6;

export default function NovaVideos({
  items,
  avance,
  onAbrirEditor,
  onGaleria,
  onBorrar,
}: {
  items: Item[]; // la Galería completa: aquí solo se muestran los videos
  avance?: { texto: string; progreso?: number } | null; // el video que NOVA está armando ahora
  onAbrirEditor?: () => void;
  onGaleria?: () => void;
  onBorrar?: (id: string) => void;
}) {
  const videos = videosRecientes(items, MAX);
  const total = items.filter((i) => i.kind === "video").length;
  const recientes = imagenesRecientes(items, 6); // lo último que NOVA dibujó, a un toque de la Galería
  const [elegido, setElegido] = useState<string | null>(null);
  const [porBorrar, setPorBorrar] = useState<string | null>(null);
  const nuevo = videos[0]?.id ?? null;
  // Un video recién terminado pasa al frente
  useEffect(() => {
    setElegido(nuevo);
    setPorBorrar(null);
  }, [nuevo]);
  const actual = videos.find((v) => v.id === elegido) ?? videos[0];

  return (
    <aside className="card nova-videos" aria-label="Tus videos">
      <div className="nova-panel-titulo">
        <Clapperboard size={18} aria-hidden />
        <b>Tus videos</b>
        <span className="muted small" data-no-translate>
          {total}
        </span>
      </div>
      {avance && (
        <div className="nova-videos-avance" role="status" aria-live="polite">
          <span className="nova-conv-punto" aria-hidden />
          <span>{avance.texto}</span>
          {avance.progreso !== undefined && <progress value={avance.progreso} max={1} />}
        </div>
      )}
      {!actual ? (
        !avance && <p className="muted small nova-videos-vacio">Aquí aparecen los videos que le pidas a NOVA. Dile de qué lo quieres y ella lo arma.</p>
      ) : (
        <>
          <video key={actual.id} className="nova-videos-pantalla" src={actual.url} controls playsInline preload="metadata" />
          <p className="nova-videos-nombre" data-no-translate title={tituloDeVideo(actual)}>
            {tituloDeVideo(actual)}
          </p>
          <div className="nova-videos-acciones">
            <a className="btn small" href={actual.url} download={nombreDeVideo(actual)}>
              <Download size={15} aria-hidden /> Descargar
            </a>
            <CompartirBotones src={actual.blob ?? actual.url} nombre={nombreDeVideo(actual)} compacto />
            {onAbrirEditor && (
              <button type="button" className="btn ghost small" onClick={onAbrirEditor}>
                <Clapperboard size={15} aria-hidden /> Editar
              </button>
            )}
            {onBorrar &&
              (porBorrar === actual.id ? (
                <>
                  <button type="button" className="btn small" onClick={() => (onBorrar(actual.id!), setPorBorrar(null))}>
                    Sí, borrar
                  </button>
                  <button type="button" className="btn ghost small" onClick={() => setPorBorrar(null)}>
                    No
                  </button>
                </>
              ) : (
                <button type="button" className="btn ghost small" onClick={() => setPorBorrar(actual.id!)} title="Borrar este video de tu Galería">
                  <Trash2 size={15} aria-hidden /> Borrar
                </button>
              ))}
          </div>
          {videos.length > 1 && (
            <div className="nova-videos-lista">
              {videos.map((v) => (
                <button key={v.id} type="button" className={v.id === actual.id ? "active" : ""} onClick={() => (setElegido(v.id!), setPorBorrar(null))} title={tituloDeVideo(v)} aria-pressed={v.id === actual.id}>
                  <video src={v.url} muted playsInline preload="metadata" tabIndex={-1} />
                </button>
              ))}
            </div>
          )}
        </>
      )}
      {recientes.length > 0 && (
        <div className="nova-recientes">
          <span className="muted small">Imágenes recientes</span>
          <div className="nova-recientes-fila">
            {recientes.map((r) => (
              <button key={r.id ?? r.url} type="button" onClick={onGaleria} title={r.prompt || "Abrir la Galería"} aria-label="Abrir la Galería">
                <img src={r.url} alt="" loading="lazy" />
              </button>
            ))}
          </div>
        </div>
      )}
      {onGaleria && total + recientes.length > 0 && (
        <button type="button" className="btn ghost small nova-videos-todos" onClick={onGaleria}>
          <FolderOpen size={15} aria-hidden /> {total > videos.length ? "Ver todos en la Galería" : "Abrir la Galería"}
        </button>
      )}
    </aside>
  );
}
