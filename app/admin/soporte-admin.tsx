"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TEXTO_MAXIMO, type HiloSoporte, type MensajeSoporte, etiquetaTipo } from "@/lib/soporte";
import { ImagenDeMensaje } from "../soporte";
import BotonAvisos from "../boton-avisos";

const CADA = 20_000; // la lista se revisa sola: así se ve casi en vivo cuando alguien escribe

async function pedir(url: string, init?: RequestInit): Promise<{ ok: boolean; datos: Record<string, unknown> }> {
  try {
    const r = await fetch(url, init);
    return { ok: r.ok, datos: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  } catch {
    return { ok: false, datos: { error: "No pudimos conectar. Revisa tu internet e inténtalo otra vez." } };
  }
}

const fecha = (ms: number) => new Date(ms).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });

// Panel del administrador: lo que escriben los negocios en «Sugerencias y ayuda», y la respuesta.
export default function SoporteAdmin() {
  const [hilos, setHilos] = useState<HiloSoporte[] | null>(null);
  const [abierto, setAbierto] = useState("");
  const [mensajes, setMensajes] = useState<MensajeSoporte[]>([]);
  const [texto, setTexto] = useState("");
  const [error, setError] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [porBorrar, setPorBorrar] = useState(false); // se pidió eliminar: falta confirmar
  const fin = useRef<HTMLDivElement>(null);
  const abiertoRef = useRef(abierto);
  abiertoRef.current = abierto;

  const cargarHilos = useCallback(async () => {
    const r = await pedir("/api/admin/soporte");
    if (r.ok) setHilos(r.datos.hilos as HiloSoporte[]);
    else setError(String(r.datos.error ?? "No se pudo leer."));
  }, []);
  const cargarMensajes = useCallback(async (negocioId: string) => {
    const r = await pedir(`/api/admin/soporte?negocio=${encodeURIComponent(negocioId)}`);
    if (r.ok && abiertoRef.current === negocioId) setMensajes(r.datos.mensajes as MensajeSoporte[]);
  }, []);

  useEffect(() => {
    void cargarHilos();
    const id = setInterval(() => {
      if (document.visibilityState !== "visible") return;
      void cargarHilos();
      if (abiertoRef.current) void cargarMensajes(abiertoRef.current);
    }, CADA);
    return () => clearInterval(id);
  }, [cargarHilos, cargarMensajes]);
  const cuantos = mensajes.length;
  useEffect(() => {
    fin.current?.scrollIntoView({ block: "nearest" });
  }, [cuantos]);

  function abrir(negocioId: string) {
    const nuevo = abierto === negocioId ? "" : negocioId;
    setAbierto(nuevo);
    setMensajes([]);
    setTexto("");
    setError("");
    setPorBorrar(false);
    if (nuevo) {
      abiertoRef.current = nuevo;
      void cargarMensajes(nuevo).then(cargarHilos); // al abrirla queda como leída
    }
  }

  async function responder() {
    if (!abierto || !texto.trim() || enviando) return;
    setEnviando(true);
    setError("");
    const r = await pedir("/api/admin/soporte", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ negocioId: abierto, texto }) });
    setEnviando(false);
    if (!r.ok) return setError(String(r.datos.error ?? "No se pudo enviar."));
    setMensajes((m) => [...m, r.datos.mensaje as MensajeSoporte]);
    setTexto("");
    void cargarHilos();
  }

  async function eliminar() {
    if (!abierto || enviando) return;
    setEnviando(true);
    setError("");
    const r = await pedir(`/api/admin/soporte?negocio=${encodeURIComponent(abierto)}`, { method: "DELETE" });
    setEnviando(false);
    setPorBorrar(false);
    if (!r.ok) return setError(String(r.datos.error ?? "No se pudo eliminar."));
    setAbierto("");
    setMensajes([]);
    void cargarHilos();
  }

  const sinLeer = (hilos ?? []).reduce((s, h) => s + h.sinLeerSoporte, 0);

  return (
    <div className="adm-soporte">
      <p className="adm-vacio">
        Lo que tus clientes y probadores escriben en «Sugerencias y ayuda». Se actualiza solo cada 20 segundos; con los avisos activados, tu teléfono suena aunque Studio esté cerrado.{" "}
        {hilos && (sinLeer > 0 ? <strong className="adm-mal">{sinLeer} sin leer</strong> : <span className="adm-bien">Todo leído.</span>)}
      </p>
      <BotonAvisos para="admin" />
      {hilos?.length === 0 && <p className="adm-vacio">Todavía nadie ha escrito.</p>}
      <ul className="adm-hilos">
        {(hilos ?? []).map((h) => (
          <li key={h.negocioId} className={abierto === h.negocioId ? "abierto" : ""}>
            <button className="adm-hilo" onClick={() => abrir(h.negocioId)} aria-expanded={abierto === h.negocioId}>
              <span>
                <strong>{h.negocio || "Negocio"}</strong> <em>{h.correo}</em>
              </span>
              <span className="adm-hilo-ultimo">{h.ultimo}</span>
              <span className="adm-hilo-fin">
                {h.sinLeerSoporte > 0 && <b className="sop-punto">{h.sinLeerSoporte}</b>}
                <small>{fecha(h.actualizado)}</small>
              </span>
            </button>
            {abierto === h.negocioId && (
              <div className="adm-conversacion">
                <div className="sop-lista">
                  {mensajes.length === 0 && <p className="adm-vacio">Cargando…</p>}
                  {mensajes.map((m) => (
                    <div key={m.id} className={`sop-msg ${m.de === "soporte" ? "cliente" : m.de === "nova" ? "nova" : "soporte"}`}>
                      <span className="sop-meta">
                        {m.de === "soporte" ? <strong>Tú</strong> : m.de === "nova" ? <strong>NOVA</strong> : <>{etiquetaTipo(m.tipo)} · {m.autor}</>} · {fecha(m.fecha)}
                      </span>
                      {m.conImagen && <ImagenDeMensaje id={m.id} />}
                      {m.texto && <p>{m.texto}</p>}
                      {m.contexto && (
                        <small className="sop-contexto">
                          {[m.contexto.seccion && `Sección: ${m.contexto.seccion}`, m.contexto.app && `App: ${m.contexto.app}`, m.contexto.pantalla && `Pantalla: ${m.contexto.pantalla}`, m.contexto.idioma && `Idioma: ${m.contexto.idioma}`]
                            .filter(Boolean)
                            .join(" · ")}
                          {m.contexto.navegador && <span title={m.contexto.navegador}> · {/Android/.test(m.contexto.navegador) ? "Android" : /iPhone|iPad/.test(m.contexto.navegador) ? "iPhone" : "Computadora"}</span>}
                        </small>
                      )}
                    </div>
                  ))}
                  <div ref={fin} />
                </div>
                <textarea rows={3} value={texto} maxLength={TEXTO_MAXIMO} placeholder="Escribe tu respuesta…" aria-label="Tu respuesta" onChange={(e) => setTexto(e.target.value)} />
                <div className="adm-acciones">
                  <button className="btn" disabled={enviando || !texto.trim()} onClick={() => void responder()}>
                    {enviando ? "Enviando…" : "Responder"}
                  </button>
                  {!porBorrar && (
                    <button className="btn ghost adm-borrar" disabled={enviando} onClick={() => setPorBorrar(true)}>
                      Eliminar conversación
                    </button>
                  )}
                </div>
                {porBorrar && (
                  <div className="adm-confirmar" role="alertdialog" aria-label="Confirmar eliminación">
                    <p>
                      ¿Eliminar toda la conversación con <strong>{h.negocio || "este negocio"}</strong>? Se borran sus mensajes e imágenes, también para el cliente, y <strong>no se puede deshacer</strong>. Las ideas que NOVA ya anotó se conservan.
                    </p>
                    <div className="adm-acciones">
                      <button className="btn" disabled={enviando} onClick={() => void eliminar()}>
                        Sí, eliminar
                      </button>
                      <button className="btn ghost" disabled={enviando} onClick={() => setPorBorrar(false)}>
                        Cancelar
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </li>
        ))}
      </ul>
      {error && (
        <p className="adm-error" role="alert">
          {error}
        </p>
      )}
    </div>
  );
}
