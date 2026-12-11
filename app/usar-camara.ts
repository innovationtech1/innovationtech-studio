"use client";

import { useEffect, useRef, useState } from "react";
import { ESPERA_OCUPADA_MS, camarasDe, esFrontal, estaOcupada, intentosConOtras, intentosDeCamara, mensajeCamara, pedidoDeCamara, siguienteCamara, type CamaraDetectada, type IntentoCamara } from "@/lib/camara";

// Abre la cámara para las dos cámaras de Studio (fotos y video) y detecta cuáles hay.
// Si la cámara pedida no abre, intenta con cualquiera; si el micrófono no abre, sigue sin sonido; si está ocupada,
// prueba las otras cámaras y espera un momento antes de rendirse.
export function usarCamara(o: { sonido: boolean; ancho?: number; alto?: number; pausada?: boolean }) {
  const video = useRef<HTMLVideoElement>(null);
  const flujo = useRef<MediaStream | null>(null);
  const [lista, setLista] = useState<CamaraDetectada[]>([]);
  const [elegida, setElegida] = useState(""); // la que pidió la persona ("" = la que el navegador elija)
  const [activa, setActiva] = useState(""); // la que quedó abierta
  const [frente, setFrente] = useState(false);
  const [espejo, setEspejo] = useState(false);
  const [lista2, setIntento] = useState(0); // sube para volver a intentar
  const [listo, setListo] = useState(false);
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");

  useEffect(() => {
    if (o.pausada) return;
    let vivo = true;
    setListo(false);
    setError("");
    (async () => {
      const md = navigator.mediaDevices;
      if (!md?.getUserMedia) return setError(mensajeCamara("SinSoporte"));
      const pedida = pedidoDeCamara({ id: elegida || undefined, frente, ancho: o.ancho, alto: o.alto });
      let s: MediaStream | null = null;
      let fallo = "";
      let sinSonido = false;
      let negado = false;
      // Prueba una lista de intentos, en orden; se queda con el primero que abra
      const probar = async (intentos: IntentoCamara[]) => {
        for (const i of intentos) {
          if (s || negado || !vivo) return;
          try {
            s = await md.getUserMedia(i as MediaStreamConstraints);
            sinSonido = o.sonido && !i.audio;
          } catch (e) {
            const nombre = (e as { name?: string }).name ?? "";
            fallo = fallo || nombre;
            // Permiso de cámara negado: no se insiste (cada intento volvería a molestar con el permiso).
            // Si el intento pedía micrófono, sí se prueba sin sonido: puede que solo se negó el micrófono.
            if ((nombre === "NotAllowedError" || nombre === "SecurityError") && !i.audio) negado = true;
          }
        }
      };
      // 1) La cámara pedida (con sonido, sin sonido) y cualquier cámara
      const base = intentosDeCamara(pedida, o.sonido);
      await probar(base);
      if (!s && !negado && estaOcupada(fallo)) {
        // 2) Ocupada: quizá la otra cámara está libre (se prueban todas las detectadas, por su id)
        const otras = camarasDe(await md.enumerateDevices().catch(() => []));
        await probar(intentosConOtras(otras, elegida, o.sonido));
        // 3) O el sistema todavía no la suelta (pasa al cambiar de cámara): esperar un momento y repetir
        if (!s && vivo) {
          await new Promise((r) => setTimeout(r, ESPERA_OCUPADA_MS));
          await probar(base);
        }
      }
      const abierto = s as MediaStream | null; // (se asigna dentro de «probar»)
      const detectadas = camarasDe(await md.enumerateDevices().catch(() => []));
      if (!vivo) return abierto?.getTracks().forEach((t) => t.stop());
      setLista(detectadas);
      if (!abierto) {
        // Sin permiso el navegador no dice qué cámaras hay: solo se afirma «ninguna» si de verdad no encontró
        const ninguna = fallo === "NotFoundError" || fallo === "OverconstrainedError";
        return setError(mensajeCamara(ninguna && detectadas.length === 0 ? "SinCamaras" : fallo));
      }
      flujo.current = abierto;
      const pista = abierto.getVideoTracks()[0];
      const ajustes = pista?.getSettings?.() ?? {};
      const id = ajustes.deviceId ?? "";
      setActiva(id);
      setEspejo(esFrontal(ajustes.facingMode, detectadas.find((c) => c.id === id)?.nombre ?? pista?.label ?? ""));
      setAviso(sinSonido ? mensajeCamara("SinMicrofono") : "");
      if (video.current) {
        video.current.srcObject = abierto;
        await video.current.play().catch(() => {});
      }
      setListo(true);
    })();
    return () => {
      vivo = false;
      flujo.current?.getTracks().forEach((t) => t.stop());
      flujo.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elegida, frente, lista2, o.pausada]);

  return {
    video,
    flujo,
    lista,
    activa,
    espejo,
    listo,
    error,
    aviso,
    setError,
    // Elegir una cámara de la lista
    elegir: (id: string) => setElegida(id),
    // «Cambiar»: la siguiente de la lista; si el navegador solo reporta una, alterna delantera y trasera
    cambiar: () => {
      const sig = siguienteCamara(lista, activa);
      if (sig) setElegida(sig);
      else {
        setElegida("");
        setFrente((f) => !f);
      }
    },
    // Volver a buscar (después de conectar una cámara o dar el permiso)
    reintentar: () => {
      setElegida("");
      setIntento((n) => n + 1);
    },
  };
}
