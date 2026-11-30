"use client";

import { Bell, BellOff, BellRing } from "lucide-react";
import { useEffect, useState } from "react";
import { activarAvisos, apagarAvisos, estadoAvisos, type EstadoAvisos } from "@/lib/avisos-cliente";

// Botón para recibir avisos en este aparato aunque Studio esté cerrado.
// `para`: el cliente (le avisa cuando le responden) o el administrador (le avisa cuando alguien escribe).
export default function BotonAvisos({ para }: { para: "cliente" | "admin" }) {
  const [estado, setEstado] = useState<EstadoAvisos | "cargando">("cargando");
  const [ocupado, setOcupado] = useState(false);
  const [fallo, setFallo] = useState(false);

  useEffect(() => {
    let vigente = true;
    void estadoAvisos().then((e) => vigente && setEstado(e));
    return () => {
      vigente = false;
    };
  }, []);

  async function activar() {
    setOcupado(true);
    setFallo(false);
    const r = await activarAvisos();
    if (r === "error") setFallo(true);
    else setEstado(r);
    setOcupado(false);
  }
  async function apagar() {
    setOcupado(true);
    setEstado(await apagarAvisos());
    setOcupado(false);
  }

  if (estado === "cargando" || estado === "sin-soporte") return null;
  return (
    <div className="avisos">
      {estado === "apagado" && (
        <button type="button" className="btn ghost" onClick={activar} disabled={ocupado}>
          <Bell size={16} aria-hidden /> {para === "admin" ? "Avisarme en este aparato cuando alguien escriba" : "Avisarme en este aparato cuando me respondan"}
        </button>
      )}
      {estado === "encendido" && (
        <p className="avisos-listo">
          <BellRing size={16} aria-hidden /> <span>Avisos activados en este aparato.</span>{" "}
          <button type="button" className="avisos-apagar" onClick={apagar} disabled={ocupado}>
            Apagar
          </button>
        </p>
      )}
      {estado === "bloqueado" && (
        <p className="hint">
          <BellOff size={14} aria-hidden /> Los avisos están bloqueados en este navegador. Para activarlos, toca el candado junto a la dirección y permite las notificaciones.
        </p>
      )}
      {estado === "iphone-sin-instalar" && <p className="hint">En iPhone: agrega Studio a tu pantalla de inicio y ábrelo desde ahí para poder recibir avisos.</p>}
      {fallo && <p className="hint" role="alert">No pude activar los avisos. Revisa tu internet e inténtalo otra vez.</p>}
    </div>
  );
}
