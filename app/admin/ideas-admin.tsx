"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import type { IdeaVista } from "@/lib/ideas-api";
import type { EstadoIdea } from "@/lib/ideas";

async function pedir(url: string, init?: RequestInit): Promise<{ ok: boolean; datos: Record<string, unknown> }> {
  try {
    const r = await fetch(url, init);
    return { ok: r.ok, datos: (await r.json().catch(() => ({}))) as Record<string, unknown> };
  } catch {
    return { ok: false, datos: { error: "No pudimos conectar. Revisa tu internet e inténtalo otra vez." } };
  }
}
const enviar = (cuerpo: unknown) => pedir("/api/admin/ideas", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) });
const fecha = (ms: number) => new Date(ms).toLocaleString("es-MX", { day: "numeric", month: "short" });
const ETIQUETA: Record<EstadoIdea, string> = { nueva: "", construir: "Para construir", hecha: "Ya está hecha", descartada: "Descartada" };

// Panel del administrador: NOVA junta las ideas que piden lo mismo y tú decides cuál se construye.
export default function IdeasAdmin() {
  const [ideas, setIdeas] = useState<IdeaVista[] | null>(null);
  const [pendientes, setPendientes] = useState(0);
  const [leyendo, setLeyendo] = useState(false);
  const [error, setError] = useState("");
  const [abierta, setAbierta] = useState("");
  const [copiada, setCopiada] = useState("");
  const [verCerradas, setVerCerradas] = useState(false);
  const intento = useRef(false);

  const cargar = useCallback(async () => {
    const r = await pedir("/api/admin/ideas");
    if (!r.ok) return setError(String(r.datos.error ?? "No se pudo leer."));
    setIdeas(r.datos.ideas as IdeaVista[]);
    setPendientes(Number(r.datos.pendientes) || 0);
    return Number(r.datos.pendientes) || 0;
  }, []);

  const agrupar = useCallback(async () => {
    setLeyendo(true);
    setError("");
    const r = await enviar({ accion: "agrupar" });
    if (!r.ok) setError(String(r.datos.error ?? "NOVA no pudo leer las ideas."));
    await cargar();
    setLeyendo(false);
  }, [cargar]);

  // Al abrir el panel: si hay ideas nuevas, NOVA las lee sola (una vez).
  useEffect(() => {
    void cargar().then((faltan) => {
      if (faltan && !intento.current) {
        intento.current = true;
        void agrupar();
      }
    });
  }, [cargar, agrupar]);

  async function marcar(id: string, estado: EstadoIdea) {
    setError("");
    const r = await enviar({ id, estado });
    if (!r.ok) setError(String(r.datos.error ?? "No se pudo guardar."));
    await cargar();
  }
  async function copiar(i: IdeaVista) {
    try {
      await navigator.clipboard.writeText(i.encargo);
      setCopiada(i.id);
      setTimeout(() => setCopiada(""), 2500);
    } catch {
      setError("No pude copiar. Abre «Ver lo que escribieron» y copia el texto a mano.");
    }
  }

  const vivas = (ideas ?? []).filter((i) => i.estado === "nueva" || i.estado === "construir");
  const cerradas = (ideas ?? []).filter((i) => i.estado === "hecha" || i.estado === "descartada");
  const tarjeta = (i: IdeaVista) => (
    <li key={i.id} className={`adm-idea ${i.estado}`}>
      <div className="adm-idea-cab">
        <b className="adm-idea-votos" title="Negocios que la pidieron">{i.negocios}</b>
        <div>
          <strong>{i.titulo}</strong>
          {ETIQUETA[i.estado] && <span className={`adm-idea-estado ${i.estado}`}>{i.porNova ? "NOVA: no es una idea" : ETIQUETA[i.estado]}</span>}
          <p>
            {i.resumen ? `${i.resumen} ` : ""}
            <em>
              {i.negocios === 1 ? "La pidió 1 negocio" : `La pidieron ${i.negocios} negocios`} · {fecha(i.actualizada)}
            </em>
          </p>
        </div>
      </div>
      <div className="adm-acciones">
        {i.estado === "nueva" && (
          <button className="btn" onClick={() => marcar(i.id, "construir")}>
            Construir
          </button>
        )}
        {i.estado === "construir" && (
          <>
            <button className="btn" onClick={() => copiar(i)}>
              {copiada === i.id ? "Copiado ✓" : "Copiar encargo"}
            </button>
            <button className="btn ghost" onClick={() => marcar(i.id, "hecha")}>
              Ya quedó hecha
            </button>
            <button className="btn ghost" onClick={() => marcar(i.id, "nueva")}>
              Quitar de la lista
            </button>
          </>
        )}
        {i.estado === "nueva" && (
          <button className="btn ghost" onClick={() => marcar(i.id, "descartada")}>
            Descartar
          </button>
        )}
        {(i.estado === "hecha" || i.estado === "descartada") && (
          <button className="btn ghost" onClick={() => marcar(i.id, "nueva")}>
            {i.porNova ? "Sí es una idea" : "Regresar a la lista"}
          </button>
        )}
        <button className="btn ghost" aria-expanded={abierta === i.id} onClick={() => setAbierta(abierta === i.id ? "" : i.id)}>
          {abierta === i.id ? "Ocultar" : "Ver lo que escribieron"}
        </button>
      </div>
      {abierta === i.id && (
        <ul className="adm-idea-citas">
          {i.citas.length === 0 && <li>Los mensajes ya no están (la cuenta se borró).</li>}
          {i.citas.map((c, n) => (
            <li key={n}>
              <em>
                {c.negocio} · {fecha(c.fecha)}
              </em>
              {c.texto}
            </li>
          ))}
        </ul>
      )}
    </li>
  );

  return (
    <div className="adm-ideas">
      <p className="adm-vacio">
        NOVA lee las ideas que dejan en «Sugerencias y ayuda», aparta lo que no es una idea (saludos, pruebas) y junta las que piden lo mismo. El número es cuántos negocios la pidieron. Marca «Construir» en la que quieras, toca «Copiar encargo» y pégalo en tu chat con Claude para que la construya.
      </p>
      {leyendo && <p className="adm-vacio" role="status">NOVA está leyendo las ideas nuevas…</p>}
      {!leyendo && pendientes > 0 && (
        <p className="adm-vacio">
          <strong className="adm-mal">{pendientes === 1 ? "Hay 1 idea nueva sin leer." : `Hay ${pendientes} ideas nuevas sin leer.`}</strong>{" "}
          <button className="btn ghost" onClick={agrupar}>
            Leerlas ahora
          </button>
        </p>
      )}
      {error && <p className="adm-mal" role="alert">{error}</p>}
      {!ideas && !error && <p className="adm-vacio">Cargando…</p>}
      {ideas && vivas.length === 0 && !leyendo && pendientes === 0 && <p className="adm-vacio">Todavía no hay ideas. Cuando un probador elija «Idea para mejorar» y escriba, aparecerá aquí.</p>}
      <ul className="adm-idea-lista">{vivas.map(tarjeta)}</ul>
      {cerradas.length > 0 && (
        <>
          <button className="btn ghost" aria-expanded={verCerradas} onClick={() => setVerCerradas(!verCerradas)}>
            {verCerradas ? "Ocultar hechas y descartadas" : `Ver hechas y descartadas (${cerradas.length})`}
          </button>
          {verCerradas && <ul className="adm-idea-lista">{cerradas.map(tarjeta)}</ul>}
        </>
      )}
    </div>
  );
}
