"use client";

import BotonAvisos from "./boton-avisos";
import { useCallback, useEffect, useRef, useState } from "react";
import { ImagePlus, Images, Lightbulb, LifeBuoy, MessageCircle, Send, TriangleAlert, X } from "lucide-react";
import { getLang, tr } from "@/lib/i18n";
import { TEXTO_MAXIMO, TIPOS_SOPORTE, type MensajeSoporte, type TipoSoporte, etiquetaTipo } from "@/lib/soporte";
import { contextoActual, enviarMensaje, imagenParaEnviar, traerConversacion, traerImagen, pedirNova } from "@/lib/soporte-cliente";
import type { Item } from "@/lib/types";
import NovaAvatar from "./nova-avatar";
import { useTamanoMiniaturas } from "./tamano-miniaturas";

const CADA = 15_000; // con el panel abierto se revisa si soporte contestó
const ICONO: Record<TipoSoporte, typeof Lightbulb> = { idea: Lightbulb, problema: TriangleAlert, mensaje: MessageCircle };

const hora = (ms: number) => new Date(ms).toLocaleString(getLang() === "en" ? "en-US" : "es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

// La imagen de un mensaje: se pide al servidor solo cuando el mensaje está en pantalla.
export function ImagenDeMensaje({ id }: { id: string }) {
  const [src, setSrc] = useState("");
  const [fallo, setFallo] = useState(false);
  const [grande, setGrande] = useState(false);
  useEffect(() => {
    let vigente = true;
    void traerImagen(id).then((r) => vigente && (r.ok ? setSrc(r.datos.imagen) : setFallo(true)));
    return () => {
      vigente = false;
    };
  }, [id]);
  if (fallo) return <span className="muted">{tr("La imagen ya no está disponible.")}</span>;
  if (!src) return <span className="sop-imagen cargando" aria-label={tr("Cargando imagen")} />;
  return (
    <>
      <button type="button" className="sop-imagen" onClick={() => setGrande(true)} title={tr("Ver en grande")}>
        <img src={src} alt="" />
      </button>
      {grande && (
        <div className="lightbox" onClick={() => setGrande(false)} role="dialog" aria-modal="true">
          <img src={src} alt="" style={{ maxWidth: "94vw", maxHeight: "90vh", borderRadius: 12 }} />
        </div>
      )}
    </>
  );
}

// «Sugerencias y ayuda»: la conversación privada del negocio con el equipo de InnovationTECH.
// La persona deja ideas, dudas o problemas, con una captura o una imagen de su galería, y soporte contesta aquí.
export default function Soporte({ seccion, app, gallery, onCerrar, onLeido }: { seccion: string; app: string; gallery: Item[]; onCerrar: () => void; onLeido: () => void }) {
  const [mensajes, setMensajes] = useState<MensajeSoporte[] | null>(null);
  const [error, setError] = useState("");
  const [texto, setTexto] = useState("");
  const [tipo, setTipo] = useState<TipoSoporte>("idea");
  const [imagen, setImagen] = useState("");
  const [eligiendo, setEligiendo] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [escribiendo, setEscribiendo] = useState(false); // NOVA está preparando su respuesta
  const fin = useRef<HTMLDivElement>(null);
  const archivo = useRef<HTMLInputElement>(null);
  const miniaturas = useTamanoMiniaturas();
  const fotos = gallery.filter((g) => g.kind === "imagen");

  const cargar = useCallback(async () => {
    const r = await traerConversacion(true);
    if (r.ok) {
      setMensajes((antes) => (antes && antes.length === r.datos.mensajes.length ? antes : r.datos.mensajes));
      onLeido();
    } else {
      setError(r.error);
      setMensajes((antes) => antes ?? []);
    }
  }, [onLeido]);

  useEffect(() => {
    void cargar();
    const id = setInterval(() => document.visibilityState === "visible" && void cargar(), CADA);
    return () => clearInterval(id);
  }, [cargar]);
  // Al llegar algo nuevo, la conversación baja hasta el final
  const cuantos = (mensajes?.length ?? 0) + (escribiendo ? 1 : 0);
  useEffect(() => {
    fin.current?.scrollIntoView({ block: "end" });
  }, [cuantos]);
  useEffect(() => {
    const alTeclear = (e: KeyboardEvent) => e.key === "Escape" && onCerrar();
    window.addEventListener("keydown", alTeclear);
    return () => window.removeEventListener("keydown", alTeclear);
  }, [onCerrar]);

  async function adjuntar(origen: File | string) {
    setError("");
    const lista = await imagenParaEnviar(origen);
    if (lista) {
      setImagen(lista);
      setEligiendo(false);
    } else setError(tr("No pude preparar esa imagen. Prueba con otra."));
  }

  async function enviar() {
    if (enviando || (!texto.trim() && !imagen)) return;
    setEnviando(true);
    setError("");
    const r = await enviarMensaje({ texto, tipo, ...(imagen ? { imagen } : {}), contexto: contextoActual(seccion, app, getLang()) });
    setEnviando(false);
    if (!r.ok) return setError(r.error);
    setMensajes((m) => [...(m ?? []), r.datos.mensaje]);
    setTexto("");
    setImagen("");
    // NOVA contesta al momento; si no puede, el mensaje ya quedó guardado para el equipo
    setEscribiendo(true);
    const n = await pedirNova();
    setEscribiendo(false);
    const respuesta = n.ok ? n.datos.mensaje : null;
    if (respuesta) setMensajes((m) => ((m ?? []).some((x) => x.id === respuesta.id) ? m : [...(m ?? []), respuesta]));
  }

  return (
    <>
      <div className="nova-velo" onClick={onCerrar} aria-hidden />
      <aside className="nova-panel sop-panel" role="dialog" aria-modal="true" aria-label={tr("Sugerencias y ayuda")}>
        <div className="card">
          <div className="card-head">
            <strong className="sop-titulo">
              <LifeBuoy size={18} aria-hidden /> Sugerencias y ayuda
            </strong>
            <button className="btn ghost small" onClick={onCerrar} aria-label={tr("Cerrar")}>
              <X size={16} aria-hidden />
            </button>
          </div>

          <div className="guiado-nova">
            <NovaAvatar estado="hablando" tamano={40} />
            <p>Cuéntanos tus ideas para mejorar Studio o qué no te funcionó. Puedes mandar una captura. NOVA te contesta al momento y el equipo de InnovationTECH lo revisa.</p>
          </div>

          <div className="sop-lista" aria-live="polite">
            {mensajes === null && <p className="muted">Cargando tu conversación…</p>}
            {mensajes?.length === 0 && !error && <p className="muted">Todavía no has escrito nada. Tu primera idea puede ser la siguiente mejora.</p>}
            {mensajes?.map((m) => {
              const Icono = ICONO[m.tipo];
              return (
                <div key={m.id} className={`sop-msg ${m.de}`}>
                  <span className="sop-meta">
                    {m.de === "soporte" ? (
                      <strong>InnovationTECH</strong>
                    ) : m.de === "nova" ? (
                      <strong>NOVA</strong>
                    ) : (
                      <>
                        <Icono size={13} aria-hidden /> {etiquetaTipo(m.tipo)}
                      </>
                    )}
                    <span data-no-translate> · {hora(m.fecha)}</span>
                  </span>
                  {m.conImagen && <ImagenDeMensaje id={m.id} />}
                  {m.texto && <p data-no-translate>{m.texto}</p>}
                </div>
              );
            })}
            {escribiendo && (
              <p className="sop-msg nova sop-escribiendo" role="status">
                NOVA está escribiendo…
              </p>
            )}
            <div ref={fin} />
          </div>

          {error && (
            <p className="error" role="alert">
              {error}
            </p>
          )}

          <div className="seg sop-tipos" role="radiogroup" aria-label={tr("Qué quieres contarnos")}>
            {TIPOS_SOPORTE.map((t) => {
              const Icono = ICONO[t];
              return (
                <button key={t} role="radio" aria-checked={tipo === t} className={tipo === t ? "active" : ""} onClick={() => setTipo(t)}>
                  <Icono size={15} aria-hidden /> {etiquetaTipo(t)}
                </button>
              );
            })}
          </div>

          <textarea
            rows={3}
            value={texto}
            maxLength={TEXTO_MAXIMO}
            placeholder={tr(tipo === "problema" ? "¿Qué estabas haciendo y qué pasó?" : tipo === "idea" ? "¿Qué te gustaría que Studio hiciera?" : "Escribe tu mensaje…")}
            aria-label={tr("Tu mensaje")}
            onChange={(e) => setTexto(e.target.value)}
          />

          {imagen && (
            <div className="sop-adjunta">
              <img src={imagen} alt="" />
              <button className="btn ghost small" onClick={() => setImagen("")}>
                Quitar imagen
              </button>
            </div>
          )}
          {eligiendo && (
            <>
              {fotos.length > 0 && miniaturas.selector}
              <div className="picker a-medida" style={miniaturas.columnas}>
                {fotos.length === 0 && <span className="muted">Tu galería está vacía.</span>}
                {fotos.slice(0, 60).map((g, k) => (
                  <button key={g.id ?? k} className="pick-item" onClick={() => void adjuntar(g.url)} title={g.prompt}>
                    <img src={g.url} alt="" loading="lazy" />
                  </button>
                ))}
              </div>
            </>
          )}

          <div className="actions sop-acciones">
            <input
              ref={archivo}
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void adjuntar(f);
              }}
            />
            <button className="btn ghost small" onClick={() => archivo.current?.click()}>
              <ImagePlus size={16} aria-hidden /> Captura o foto
            </button>
            <button className="btn ghost small" onClick={() => setEligiendo((v) => !v)}>
              <Images size={16} aria-hidden /> De mi galería
            </button>
            <button className="btn" disabled={enviando || (!texto.trim() && !imagen)} onClick={() => void enviar()}>
              <Send size={16} aria-hidden /> {enviando ? "Enviando…" : "Enviar"}
            </button>
          </div>
          <BotonAvisos para="cliente" />
          <p className="hint">Lo que escribas y las imágenes que mandes aquí las lee el equipo de InnovationTECH para ayudarte, y NOVA lee el texto para contestarte. Tus otros chats con NOVA no se envían.</p>
        </div>
      </aside>
    </>
  );
}
