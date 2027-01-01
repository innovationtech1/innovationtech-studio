"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Clapperboard, Download, FolderMinus, FolderOpen, FolderPlus, Trash2 } from "lucide-react";
import CompartirBotones from "./compartir-botones";
import { nombreDeVideo, tituloDeVideo, videosRecientes } from "@/lib/nova-videos";
import { imagenesRecientes } from "@/lib/nova-panel";
import { borrarCarpeta, CLAVE_CARPETAS, crearCarpeta, cuentaPorCarpeta, leerCarpetas, moverVideo, SIN_CARPETA, sinCarpetas, sinHuerfanos, TODOS, videosDeVista, vistaValida, type Carpetas } from "@/lib/nova-carpetas";
import { tr } from "@/lib/i18n";
import type { Item } from "@/lib/types";

// «Tus videos»: el panel de NOVA para ver y manejar los videos creados, sin salir de su pantalla.
// El más nuevo se abre solo en cuanto NOVA lo termina; los demás quedan en la lista de abajo, que se recorre con su barra.
// Carpetas (lib/nova-carpetas.ts): para ordenar los videos por proyecto; se guardan en este aparato.

const MAX = 60; // miniaturas a la vez; el resto está en la Galería

const leer = (): Carpetas => {
  try {
    return leerCarpetas(localStorage.getItem(CLAVE_CARPETAS));
  } catch {
    return sinCarpetas();
  }
};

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
  const todos = useMemo(() => videosRecientes(items, MAX), [items]);
  const total = items.filter((i) => i.kind === "video").length;
  // Carpetas: cuáles hay, en cuál está cada video y cuál se está viendo
  const [carpetas, setCarpetas] = useState<Carpetas>(sinCarpetas);
  const [vistaPedida, setVista] = useState<string>(TODOS);
  const [nueva, setNueva] = useState<string | null>(null); // el nombre que se está escribiendo (null: cerrado)
  const [aviso, setAviso] = useState("");
  const [porVaciar, setPorVaciar] = useState(false); // confirmando «Borrar todos»
  useEffect(() => setCarpetas(leer()), []);
  const guardar = (c: Carpetas) => {
    setCarpetas(c);
    try {
      localStorage.setItem(CLAVE_CARPETAS, JSON.stringify(c));
    } catch {
      // Sin almacenamiento (modo privado): las carpetas duran lo que dure la pestaña
    }
  };
  const vista = vistaValida(carpetas, vistaPedida);
  const videos = videosDeVista(todos, carpetas, vista);
  const cuenta = cuentaPorCarpeta(todos, carpetas);
  const crear = () => {
    const r = crearCarpeta(carpetas, nueva ?? "");
    if ("error" in r) return setAviso(r.error);
    guardar(r.carpetas);
    setVista(r.nombre);
    setNueva(null);
    setAviso("");
  };
  // Borra de la Galería todos los videos que se están viendo (los de la carpeta, o todos)
  const vaciar = () => {
    if (!onBorrar) return;
    const ids = videos.map((v) => v.id!).filter(Boolean);
    for (const id of ids) onBorrar(id);
    guardar(sinHuerfanos(carpetas, todos.map((v) => v.id!).filter((id) => !ids.includes(id))));
    setPorVaciar(false);
  };
  const recientes = imagenesRecientes(items, 6); // lo último que NOVA dibujó, a un toque de la Galería
  const [elegido, setElegido] = useState<string | null>(null);
  const [porBorrar, setPorBorrar] = useState<string | null>(null);
  const nuevo = videos[0]?.id ?? null;
  // Un video recién terminado pasa al frente
  useEffect(() => {
    setElegido(nuevo);
    setPorBorrar(null);
    setPorVaciar(false);
  }, [nuevo]);
  const actual = videos.find((v) => v.id === elegido) ?? videos[0];

  return (
    <aside className="card nova-videos" aria-label="Tus videos">
      {/* El título es también el selector de carpeta, para no gastar otro renglón del panel */}
      <div className="nova-panel-titulo nova-videos-carpetas">
        <Clapperboard size={18} aria-hidden />
        {total > 0 ? (
          <select value={vista} onChange={(e) => (setVista(e.target.value), setPorVaciar(false), setPorBorrar(null))} aria-label={tr("Carpeta")} title={tr("Elige qué carpeta ver")}>
            <option value={TODOS}>{`${tr("Tus videos")} (${total})`}</option>
            {carpetas.nombres.map((n) => (
              <option key={n} value={n} data-no-translate>{`${n} (${cuenta[n] ?? 0})`}</option>
            ))}
            {carpetas.nombres.length > 0 && <option value={SIN_CARPETA}>{tr("Sin carpeta")}</option>}
          </select>
        ) : (
          <b>Tus videos</b>
        )}
        {total > 0 && (
          <button type="button" className="btn ghost small solo-icono" onClick={() => (setNueva(nueva === null ? "" : null), setAviso(""))} title={tr("Crear una carpeta para ordenar tus videos por proyecto")} aria-label={tr("Nueva carpeta")}>
            <FolderPlus size={15} aria-hidden />
          </button>
        )}
        {vista !== TODOS && vista !== SIN_CARPETA && (
          <button type="button" className="btn ghost small solo-icono" onClick={() => guardar(borrarCarpeta(carpetas, vista))} title={tr("Quitar esta carpeta. Sus videos no se borran: quedan sin carpeta.")} aria-label={tr("Quitar carpeta")}>
            <FolderMinus size={15} aria-hidden />
          </button>
        )}
        {onBorrar && videos.length > 1 && (
          <button type="button" className="btn ghost small solo-icono" onClick={() => setPorVaciar(!porVaciar)} title={tr("Borrar de tu Galería todos los videos de esta vista")} aria-label={tr("Borrar todos")}>
            <Trash2 size={15} aria-hidden />
          </button>
        )}
      </div>
      {avance && (
        <div className="nova-videos-avance" role="status" aria-live="polite">
          <span className="nova-conv-punto" aria-hidden />
          <span>{avance.texto}</span>
          {avance.progreso !== undefined && <progress value={avance.progreso} max={1} />}
        </div>
      )}
      {nueva !== null && (
        <form className="nova-videos-nueva" onSubmit={(e) => (e.preventDefault(), crear())}>
          <input value={nueva} onChange={(e) => setNueva(e.target.value)} placeholder={tr("Nombre de la carpeta")} maxLength={40} autoFocus aria-label={tr("Nombre de la carpeta")} />
          <button type="submit" className="btn small">
            {tr("Crear")}
          </button>
        </form>
      )}
      {aviso && (
        <p className="error small" role="alert" style={{ margin: 0 }}>
          {tr(aviso)}
        </p>
      )}
      {porVaciar && (
        <div className="nova-videos-vaciar" role="alertdialog" aria-label={tr("Borrar todos")}>
          <span>{`${tr("¿Borrar de tu Galería estos videos? No se puede deshacer.")} (${videos.length})`}</span>
          <button type="button" className="btn small" onClick={vaciar}>
            {tr("Sí, borrar todos")}
          </button>
          <button type="button" className="btn ghost small" onClick={() => setPorVaciar(false)}>
            No
          </button>
        </div>
      )}
      {!actual ? (
        !avance && <p className="muted small nova-videos-vacio">{total > 0 ? tr("Esta carpeta está vacía. Abre un video y pásalo aquí con el selector que está junto a su nombre.") : "Aquí aparecen los videos que le pidas a NOVA. Dile de qué lo quieres y ella lo arma."}</p>
      ) : (
        <>
          <video key={actual.id} className="nova-videos-pantalla" src={actual.url} controls playsInline preload="metadata" />
          <div className="nova-videos-fila-nombre">
            <p className="nova-videos-nombre" data-no-translate title={tituloDeVideo(actual)}>
              {tituloDeVideo(actual)}
            </p>
            {carpetas.nombres.length > 0 && actual.id && (
              <select className="nova-videos-mover" value={carpetas.de[actual.id] ?? SIN_CARPETA} onChange={(e) => guardar(moverVideo(carpetas, actual.id!, e.target.value || null))} title={tr("Pasar este video a una carpeta")} aria-label={tr("Pasar este video a una carpeta")}>
                <option value={SIN_CARPETA}>{tr("Sin carpeta")}</option>
                {carpetas.nombres.map((n) => (
                  <option key={n} value={n} data-no-translate>
                    {n}
                  </option>
                ))}
              </select>
            )}
          </div>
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
                  <button type="button" className="btn small" onClick={() => (onBorrar(actual.id!), guardar(moverVideo(carpetas, actual.id!, null)), setPorBorrar(null))}>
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
            <div className="nova-videos-lista" onWheel={(e) => { if (e.currentTarget.scrollWidth > e.currentTarget.clientWidth && Math.abs(e.deltaY) > Math.abs(e.deltaX)) e.currentTarget.scrollLeft += e.deltaY; }}>
              {videos.map((v) => (
                <button key={v.id} type="button" className={v.id === actual.id ? "active" : ""} onClick={() => (setElegido(v.id!), setPorBorrar(null))} title={tituloDeVideo(v)} aria-pressed={v.id === actual.id}>
                  <Miniatura url={v.url} />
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

// La miniatura de un video: se abre el video una sola vez (cuando queda a la vista), se le toma una foto pequeña y desde
// entonces se muestra esa foto. Así no hay decenas de videos abiertos (un celular se queda sin memoria) ni se vuelven a
// cargar cada vez que la lista se recorre.
const fotosDeVideo = new Map<string, string>();
export function Miniatura({ url }: { url: string }) {
  const caja = useRef<HTMLSpanElement>(null);
  const [foto, setFoto] = useState(() => fotosDeVideo.get(url) ?? "");
  const [aLaVista, setALaVista] = useState(false);
  const [dejarVideo, setDejarVideo] = useState(false); // no se pudo tomar la foto: el video se queda puesto, sin recargarse
  useEffect(() => setFoto(fotosDeVideo.get(url) ?? ""), [url]);
  useEffect(() => {
    const el = caja.current;
    if (!el || foto) return;
    if (typeof IntersectionObserver === "undefined") return void setALaVista(true);
    const o = new IntersectionObserver((v) => setALaVista(v.some((x) => x.isIntersecting)), { rootMargin: "80px" });
    o.observe(el);
    return () => o.disconnect();
  }, [foto]);
  const tomarFoto = (v: HTMLVideoElement) => {
    try {
      if (!v.videoWidth) throw new Error("sin cuadro");
      const c = document.createElement("canvas");
      c.width = 160;
      c.height = Math.max(1, Math.round((160 * v.videoHeight) / v.videoWidth));
      c.getContext("2d")!.drawImage(v, 0, 0, c.width, c.height);
      const f = c.toDataURL("image/jpeg", 0.7);
      fotosDeVideo.set(url, f);
      setFoto(f);
    } catch {
      setDejarVideo(true);
    }
  };
  return (
    <span ref={caja} style={{ display: "block", width: "100%", height: "100%" }}>
      {foto ? (
        <img src={foto} alt="" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
      ) : (
        (aLaVista || dejarVideo) && <video src={url} muted playsInline preload="auto" tabIndex={-1} onLoadedData={(e) => !dejarVideo && tomarFoto(e.currentTarget)} />
      )}
    </span>
  );
}
