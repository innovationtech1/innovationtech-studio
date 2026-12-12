"use client";

import { useEffect, useRef, useState } from "react";
import { MAX_SEGUNDOS, mimeDeGrabacion, type TipoGrabacion } from "@/lib/grabadora";

// Grabadora de NOVA: conecta el micrófono o la pantalla con el grabador del navegador (reglas en lib/grabadora.ts).

type Opciones = {
  // La grabación terminó y hay algo que guardar
  alTerminar: (g: { tipo: TipoGrabacion; blob: Blob; segundos: number }) => void;
  // No se pudo empezar o se perdió: el motivo, listo para mostrar
  alFallar: (motivo: string) => void;
};

type Sesion = { tipo: TipoGrabacion; rec: MediaRecorder; pistas: MediaStreamTrack[]; mezcla: AudioContext | null; desde: number; reloj: ReturnType<typeof setInterval> };

export const puedeGrabarPantalla = (): boolean => typeof navigator !== "undefined" && !!navigator.mediaDevices && "getDisplayMedia" in navigator.mediaDevices;

export function useGrabadora(o: Opciones) {
  const [grabando, setGrabando] = useState<TipoGrabacion | null>(null);
  const [segundos, setSegundos] = useState(0);
  const s = useRef<Sesion | null>(null);
  const op = useRef(o);
  op.current = o;

  const soltar = (a: Sesion) => {
    clearInterval(a.reloj);
    a.pistas.forEach((t) => t.stop());
    void a.mezcla?.close().catch(() => {});
  };

  const detener = () => {
    const a = s.current;
    if (a && a.rec.state !== "inactive") a.rec.stop(); // al parar llega el último trozo y se guarda (onstop)
  };

  // Pantalla con su sonido y, si se puede, también el micrófono (para explicar mientras se graba)
  async function pantalla(): Promise<{ stream: MediaStream; pistas: MediaStreamTrack[]; mezcla: AudioContext | null }> {
    const pant = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } }).catch(() => null);
    const pistas = [...pant.getTracks(), ...(mic?.getTracks() ?? [])];
    const conSonido = [pant, mic].filter((m): m is MediaStream => !!m && m.getAudioTracks().length > 0);
    if (!conSonido.length) return { stream: pant, pistas, mezcla: null };
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const mezcla = new Ctx();
    const salida = mezcla.createMediaStreamDestination();
    conSonido.forEach((m) => mezcla.createMediaStreamSource(m).connect(salida));
    return { stream: new MediaStream([...pant.getVideoTracks(), ...salida.stream.getAudioTracks()]), pistas, mezcla };
  }

  // Debe llamarse desde un toque: la pantalla solo se comparte así
  const iniciar = async (tipo: TipoGrabacion) => {
    if (s.current) return;
    if (tipo === "pantalla" && !puedeGrabarPantalla()) return op.current.alFallar("Este aparato no puede grabar la pantalla desde el navegador. Funciona en computadora, con Chrome o Edge.");
    let fuente: { stream: MediaStream; pistas: MediaStreamTrack[]; mezcla: AudioContext | null };
    try {
      if (tipo === "pantalla") fuente = await pantalla();
      else {
        const mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
        fuente = { stream: mic, pistas: mic.getTracks(), mezcla: null };
      }
    } catch {
      return op.current.alFallar(tipo === "pantalla" ? "No se compartió la pantalla, así que no grabé nada." : "Necesito permiso para usar el micrófono. Actívalo en tu navegador e inténtalo otra vez.");
    }
    const mime = mimeDeGrabacion(tipo, (m) => MediaRecorder.isTypeSupported(m));
    let rec: MediaRecorder;
    try {
      rec = new MediaRecorder(fuente.stream, mime ? { mimeType: mime } : undefined);
    } catch {
      fuente.pistas.forEach((t) => t.stop());
      return op.current.alFallar("Este navegador no pudo iniciar la grabación.");
    }
    const trozos: Blob[] = [];
    const a: Sesion = { tipo, rec, pistas: fuente.pistas, mezcla: fuente.mezcla, desde: Date.now(), reloj: setInterval(() => {
      const seg = (Date.now() - a.desde) / 1000;
      setSegundos(seg);
      if (seg >= MAX_SEGUNDOS[tipo]) detener(); // tope: se guarda lo grabado
    }, 500) };
    s.current = a;
    rec.ondataavailable = (e) => e.data.size > 0 && trozos.push(e.data);
    rec.onstop = () => {
      const seg = (Date.now() - a.desde) / 1000;
      soltar(a);
      s.current = null;
      setGrabando(null);
      setSegundos(0);
      const blob = new Blob(trozos, { type: rec.mimeType || mime || (tipo === "voz" ? "audio/webm" : "video/webm") });
      if (blob.size > 0) op.current.alTerminar({ tipo, blob, segundos: seg });
      else op.current.alFallar("La grabación salió vacía. Inténtalo otra vez.");
    };
    // «Dejar de compartir» del navegador también termina y guarda la grabación
    fuente.stream.getVideoTracks().forEach((t) => (t.onended = detener));
    rec.start(1000);
    setSegundos(0);
    setGrabando(tipo);
  };

  useEffect(
    () => () => {
      const a = s.current;
      if (!a) return;
      a.rec.onstop = null;
      if (a.rec.state !== "inactive") a.rec.stop();
      soltar(a);
    },
    [],
  );

  return { grabando, segundos, iniciar, detener };
}
