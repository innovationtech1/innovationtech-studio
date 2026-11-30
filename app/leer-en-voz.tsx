"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { getLang } from "@/lib/i18n";
import { usePersistentState } from "@/lib/persist";
import { elegirVozAparato, textoParaLeer } from "@/lib/voz-aparato";

// NOVA lee en voz alta con la voz del aparato. `activo` se recuerda; `decir` solo suena si está activo.
// Sin costo y sin internet (cuando el aparato trae la voz). Si el navegador no tiene voz, `disponible` es false.
export function useLeerEnVoz(llave: string) {
  const [activo, setActivo] = usePersistentState(llave, false);
  const [disponible, setDisponible] = useState(false);
  const activoRef = useRef(activo);
  activoRef.current = activo;

  useEffect(() => {
    setDisponible(typeof window !== "undefined" && "speechSynthesis" in window);
    return () => {
      try {
        window.speechSynthesis?.cancel();
      } catch {
        /* sin voz */
      }
    };
  }, []);

  const hablar = useCallback((texto: string) => {
    const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
    const limpio = textoParaLeer(texto);
    if (!synth || !limpio) return;
    try {
      synth.cancel(); // lo nuevo reemplaza a lo que se estaba diciendo
      const idioma = getLang() === "en" ? "en" : "es";
      const u = new SpeechSynthesisUtterance(limpio);
      const voz = elegirVozAparato(synth.getVoices(), idioma);
      if (voz) u.voice = voz;
      u.lang = voz?.lang || (idioma === "en" ? "en-US" : "es-MX");
      synth.speak(u);
    } catch {
      /* el aparato no pudo hablar: el texto sigue en pantalla */
    }
  }, []);

  const decir = useCallback((texto: string) => activoRef.current && hablar(texto), [hablar]);
  const callar = useCallback(() => {
    try {
      window.speechSynthesis?.cancel();
    } catch {
      /* sin voz */
    }
  }, []);
  // Encender lee de una vez lo que se pase; apagar corta lo que se esté diciendo.
  const alternar = useCallback(
    (textoActual: string) => {
      const nuevo = !activoRef.current;
      setActivo(nuevo);
      if (nuevo) hablar(textoActual);
      else callar();
    },
    [hablar, callar, setActivo],
  );

  return { activo, disponible, decir, alternar };
}
