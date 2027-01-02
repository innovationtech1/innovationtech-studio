"use client";

// La miniatura de una toma con IA en una lista para elegir. El navegador solo deja tener abiertos unos cuantos
// videos a la vez en una página (Chrome: 75); con una lista de 60 tomas, más los videos que ya hay en pantalla,
// se llegaba al tope y entonces ninguna toma se podía abrir al elegirla. Por eso el <video> solo existe mientras
// la miniatura está a la vista; fuera de la vista queda un cuadro vacío.

import { useEffect, useRef, useState } from "react";

export default function MiniaturaToma({ src, titulo }: { src: string; titulo?: string }) {
  const caja = useRef<HTMLSpanElement>(null);
  const [aLaVista, setALaVista] = useState(false);
  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined") return setALaVista(true);
    const ojo = new IntersectionObserver(([e]) => setALaVista(e.isIntersecting), { rootMargin: "120px" });
    ojo.observe(el);
    return () => ojo.disconnect();
  }, []);
  return (
    <span ref={caja} className="mini-toma" title={titulo}>
      {aLaVista && <video src={`${src}#t=0.1`} muted playsInline preload="metadata" />}
    </span>
  );
}
