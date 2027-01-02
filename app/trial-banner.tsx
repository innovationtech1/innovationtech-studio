"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { Clock, CirclePause, Gauge, X } from "lucide-react";
import { getLang } from "@/lib/i18n";
import { restoDePrueba } from "@/lib/prueba-gratis";
import { PRUEBA_PRECIO } from "@/lib/plans";

// Mientras se muestra un aviso fijo arriba, el resto de la app baja un poco para no quedar tapada.
// Con `medir`, el aviso puede crecer (su texto ocupa 2 o más renglones en un celular angosto):
// se mide su alto real y la app baja exactamente eso (--acct-espacio).
function useEspacioArriba(medir?: RefObject<HTMLElement | null>) {
  useEffect(() => {
    document.body.classList.add("acct-con-aviso");
    const el = medir?.current;
    let obs: ResizeObserver | undefined;
    if (el && typeof ResizeObserver !== "undefined") {
      const poner = () => document.body.style.setProperty("--acct-espacio", `${Math.ceil(el.getBoundingClientRect().height)}px`);
      poner();
      obs = new ResizeObserver(poner);
      obs.observe(el);
    }
    return () => {
      obs?.disconnect();
      document.body.style.removeProperty("--acct-espacio");
      document.body.classList.remove("acct-con-aviso");
    };
  }, [medir]);
}

// Cuenta regresiva de la prueba Pro. Al llegar a 0 avisa (onFin) para volver a leer la cuenta.
export default function TrialBanner({
  hasta,
  onElegir,
  onFin,
}: {
  hasta: number;
  onElegir: () => void;
  onFin: () => void;
}) {
  useEspacioArriba();
  const [ahora, setAhora] = useState(() => Date.now());
  const fin = useRef(onFin);
  fin.current = onFin;

  useEffect(() => {
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const resta = hasta - ahora;
  const terminado = resta <= 0;
  useEffect(() => {
    if (!terminado) return;
    fin.current();
    // Por si el reloj del servidor va unos segundos atrás, se vuelve a revisar
    const t = setTimeout(() => fin.current(), 3000);
    return () => clearTimeout(t);
  }, [terminado]);

  return (
    <div className="acct-aviso" role="status">
      <span>
        <Clock size={16} aria-hidden /> <strong>Prueba Pro:</strong> <span data-no-translate>{restoDePrueba(resta, getLang() === "en")}</span>
      </span>
      <button className="btn small" onClick={onElegir}>
        Elegir plan
      </button>
    </div>
  );
}

// Aviso de cuenta en pausa: la app sigue visible (galería y Mi marca); el servidor no deja crear.
export function PausaBanner({ onPagar, ocupado, sinPago }: { onPagar: () => void; ocupado: boolean; sinPago?: boolean }) {
  useEspacioArriba();
  return (
    <div className="acct-aviso pausa" role="status">
      <span>
        <CirclePause size={16} aria-hidden /> <strong>{sinPago ? "Tu pago está pendiente: por ahora estás en el plan Gratis." : "Tu cuenta está en pausa."}</strong>
      </span>
      <button className="btn small solo-web" onClick={onPagar} disabled={ocupado}>
        {sinPago ? "Pagar para volver a mi plan" : "Pagar para reactivar"}
      </button>
    </div>
  );
}

// Plan Gratis sin prueba: invita a la prueba de un solo pago (en la app de Google Play no se ofrece comprar)
export function ProbarBanner({ onProbar, onCerrar }: { onProbar: () => void; onCerrar: () => void }) {
  useEspacioArriba();
  return (
    <div className="acct-aviso" role="status">
      <span>
        <Clock size={16} aria-hidden /> <strong>Estás en el plan Gratis.</strong> <span>Prueba Studio completo con un solo pago.</span>
      </span>
      <button className="btn small" onClick={onProbar}>
        <span data-no-translate>{getLang() === "en" ? `Try it for $${PRUEBA_PRECIO}` : `Probar por $${PRUEBA_PRECIO}`}</span>
      </button>
      <button className="acct-cerrar-toast" onClick={onCerrar} title="Cerrar" aria-label="Cerrar">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}

// Aviso suave: ya usó el 80% de lo incluido este mes en un contador. Se queda hasta que lo cierre.
export function AvisoUsoBanner({ texto, onVer, onCerrar }: { texto: string; onVer: () => void; onCerrar: () => void }) {
  const caja = useRef<HTMLDivElement>(null);
  useEspacioArriba(caja);
  return (
    <div className="acct-aviso uso" role="status" ref={caja}>
      <span>
        <Gauge size={16} aria-hidden /> {texto}
      </span>
      <button className="btn small" onClick={onVer}>
        Ver paquetes
      </button>
      <button className="acct-cerrar-toast" onClick={onCerrar} title="Cerrar">
        <X size={16} aria-hidden />
      </button>
    </div>
  );
}
