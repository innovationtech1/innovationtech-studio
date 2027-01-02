"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, MessagesSquare, Search, Trash2 } from "lucide-react";
import { getLang } from "@/lib/i18n";
import { buscar, DIAS_BORRADO, porGrupos, resumenDe, textoDeBorrado, type ConversacionMinima, type DiasBorrado } from "@/lib/conversaciones";

// «Mis conversaciones» de NOVA: ocupa toda la tarjeta del chat. Lista por fecha con buscador, un renglón de lo
// último que se dijo en cada una, y abajo el borrado (una por una, todas, o solas cada tantos días).
export default function MisConversaciones({
  chats,
  actual,
  dias,
  onAbrir,
  onBorrar,
  onBorrarTodas,
  onDias,
  onVolver,
}: {
  chats: ConversacionMinima[];
  actual: string;
  dias: DiasBorrado;
  onAbrir: (id: string) => void;
  onBorrar: (id: string) => void;
  onBorrarTodas: () => void;
  onDias: (d: DiasBorrado) => void;
  onVolver: () => void;
}) {
  const [texto, setTexto] = useState("");
  const [confirmar, setConfirmar] = useState(false);
  const ahora = useMemo(() => Date.now(), []);
  const grupos = useMemo(() => porGrupos(buscar(chats, texto), ahora), [chats, texto, ahora]);
  const hora = new Intl.DateTimeFormat(getLang() === "en" ? "en-US" : "es-MX", { hour: "numeric", minute: "2-digit" });
  const fecha = new Intl.DateTimeFormat(getLang() === "en" ? "en-US" : "es-MX", { day: "numeric", month: "short" });

  return (
    <div className="conv" role="region" aria-label="Mis conversaciones">
      <div className="conv-cabeza">
        <button className="btn ghost small" onClick={onVolver}>
          <ArrowLeft size={16} aria-hidden /> Volver al chat
        </button>
        <h3>
          Mis conversaciones <span className="conv-cuenta" data-no-translate>{chats.length}</span>
        </h3>
      </div>

      <label className="conv-buscar">
        <Search size={16} aria-hidden />
        <input value={texto} onChange={(e) => setTexto(e.target.value)} placeholder="Buscar en tus conversaciones" aria-label="Buscar en tus conversaciones" />
      </label>

      <div className="conv-lista">
        {chats.length === 0 && (
          <div className="conv-vacio">
            <MessagesSquare size={28} aria-hidden />
            <p>Aún no tienes conversaciones guardadas.</p>
          </div>
        )}
        {chats.length > 0 && grupos.length === 0 && <p className="muted conv-sin">No hay conversaciones con ese texto.</p>}
        {grupos.map((g) => (
          <section key={g.grupo}>
            <h4>{g.grupo}</h4>
            {g.items.map((c) => (
              <div key={c.id} className={`conv-fila${c.id === actual ? " actual" : ""}`}>
                <button className="conv-abrir" onClick={() => onAbrir(c.id)}>
                  <span className="conv-titulo" data-no-translate>{c.title}</span>
                  <span className="conv-resumen" data-no-translate>{resumenDe(c) || "—"}</span>
                </button>
                <span className="conv-cuando" data-no-translate>
                  {g.grupo === "Hoy" ? hora.format(c.updated) : fecha.format(c.updated)}
                </span>
                <button className="conv-borrar" title="Borrar conversación" aria-label="Borrar conversación" onClick={() => onBorrar(c.id)}>
                  <Trash2 size={16} aria-hidden />
                </button>
              </div>
            ))}
          </section>
        ))}
      </div>

      <div className="conv-pie">
        <label>
          <span>Borrado automático</span>
          <select value={dias} onChange={(e) => onDias(Number(e.target.value) as DiasBorrado)}>
            {DIAS_BORRADO.map((d) => (
              <option key={d} value={d}>
                {textoDeBorrado(d)}
              </option>
            ))}
          </select>
        </label>
        {chats.length > 0 &&
          (confirmar ? (
            <span className="conv-confirmar">
              <span>¿Borrar todas? No se pueden recuperar.</span>
              <button className="btn small" onClick={() => (setConfirmar(false), onBorrarTodas())}>
                Sí, borrar
              </button>
              <button className="btn ghost small" onClick={() => setConfirmar(false)}>
                No
              </button>
            </span>
          ) : (
            <button className="btn ghost small" onClick={() => setConfirmar(true)}>
              <Trash2 size={15} aria-hidden /> Borrar todas
            </button>
          ))}
      </div>
      <p className="muted small conv-nota">Tus conversaciones se guardan solo en este dispositivo.</p>
    </div>
  );
}
