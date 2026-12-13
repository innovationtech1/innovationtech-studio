"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { nivelDeOnda } from "@/lib/onda-voz";
import { RITMO_SALIDA, aBase64, floatDePcm16, leerServidor, mensajeAudio, mensajeFoto, mensajeSetup, mensajeTexto, pcm16DeFloat, respuestaHerramienta, urlLive } from "@/lib/nova-live";

// NOVA en vivo (cerebro nuevo, a prueba): el micrófono, la bocina, la cámara y la conexión en tiempo real.
// Lo que se manda y cómo se lee lo que llega vive en lib/nova-live.ts; aquí solo se conectan los aparatos.

export type EstadoLive = "apagada" | "conectando" | "escuchando" | "hablando";

type Opciones = {
  // Pide al servidor el permiso corto y las instrucciones de NOVA; si no se puede, lanza el motivo
  pedir: () => Promise<{ token: string; instrucciones: string }>;
  // Lo que se dijo en un turno, ya completo, para dejarlo escrito en el chat
  alDecir: (quien: "persona" | "nova", texto: string) => void;
  // NOVA pidió usar una herramienta de Studio: lo que devuelva se le cuenta
  herramienta: (nombre: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>;
  // La conversación terminó (con el motivo, si no fue la persona quien la cerró)
  alTerminar: (motivo?: string) => void;
};

type Sesion = {
  ws: WebSocket | null;
  mic: MediaStream | null;
  cam: MediaStream | null;
  entrada: AudioContext | null;
  salida: AudioContext | null;
  oidoSalida: AnalyserNode | null; // por aquí pasa la voz de NOVA: de ahí sale el nivel para la onda
  oidoMic: AnalyserNode | null; // y por aquí la de la persona
  sonando: Set<AudioBufferSourceNode>;
  sigue: number; // cuándo le toca sonar al siguiente trozo de voz
  lista: boolean;
  silencio: boolean;
  dicho: { persona: string; nova: string };
  reloj: ReturnType<typeof setInterval> | null;
  cerrada: boolean;
};

const nueva = (): Sesion => ({ ws: null, mic: null, cam: null, entrada: null, salida: null, oidoSalida: null, oidoMic: null, sonando: new Set(), sigue: 0, lista: false, silencio: false, dicho: { persona: "", nova: "" }, reloj: null, cerrada: false });

export function useNovaLive(o: Opciones) {
  const [estado, setEstado] = useState<EstadoLive>("apagada");
  const [silencio, setSilencio] = useState(false);
  const [camara, setCamara] = useState(false);
  const s = useRef<Sesion>({ ...nueva(), cerrada: true }); // sin conversación abierta todavía
  const op = useRef(o);
  op.current = o;
  const video = useRef<HTMLVideoElement | null>(null);

  const mandar = (m: unknown) => {
    const ws = s.current.ws;
    if (ws && ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify(m));
  };

  // Lo dicho se junta por turno y se escribe en el chat de una vez
  const soltar = (quien: "persona" | "nova") => {
    const t = s.current.dicho[quien].trim();
    s.current.dicho[quien] = "";
    if (t) op.current.alDecir(quien, t);
  };

  const callarBocina = () => {
    s.current.sonando.forEach((n) => {
      try {
        n.stop();
      } catch {
        /* ya había terminado */
      }
    });
    s.current.sonando.clear();
    s.current.sigue = 0;
  };

  const apagarCamara = () => {
    const a = s.current;
    if (a.reloj) clearInterval(a.reloj);
    a.reloj = null;
    a.cam?.getTracks().forEach((t) => t.stop());
    a.cam = null;
    if (video.current) video.current.srcObject = null;
    setCamara(false);
  };

  const terminar = useCallback((motivo?: string) => {
    const a = s.current;
    if (a.cerrada) return;
    a.cerrada = true;
    soltar("persona");
    soltar("nova");
    callarBocina();
    apagarCamara();
    a.mic?.getTracks().forEach((t) => t.stop());
    void a.entrada?.close().catch(() => {});
    void a.salida?.close().catch(() => {});
    try {
      a.ws?.close();
    } catch {
      /* ya estaba cerrada */
    }
    setEstado("apagada");
    setSilencio(false);
    op.current.alTerminar(motivo);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sonar = (b64: string) => {
    const a = s.current;
    if (!a.salida) return;
    const datos = floatDePcm16(b64);
    if (!datos.length) return;
    const buf = a.salida.createBuffer(1, datos.length, RITMO_SALIDA);
    buf.getChannelData(0).set(datos);
    const nodo = a.salida.createBufferSource();
    nodo.buffer = buf;
    nodo.connect(a.oidoSalida ?? a.salida.destination);
    const cuando = Math.max(a.salida.currentTime + 0.02, a.sigue);
    nodo.start(cuando);
    a.sigue = cuando + buf.duration;
    a.sonando.add(nodo);
    nodo.onended = () => {
      a.sonando.delete(nodo);
      if (!a.sonando.size && !a.cerrada) setEstado("escuchando");
    };
    setEstado("hablando");
  };

  const atender = (crudo: unknown) => {
    const a = s.current;
    for (const e of leerServidor(crudo)) {
      if (e.tipo === "lista") {
        a.lista = true;
        setEstado("escuchando");
      } else if (e.tipo === "audio") {
        soltar("persona"); // NOVA ya contesta: lo que dijo la persona queda escrito primero
        sonar(e.data);
      } else if (e.tipo === "dijo") a.dicho[e.quien] += e.texto;
      else if (e.tipo === "interrumpida") {
        callarBocina();
        soltar("nova");
        setEstado("escuchando");
      } else if (e.tipo === "turno") {
        soltar("persona");
        soltar("nova");
      } else if (e.tipo === "herramienta") {
        soltar("persona");
        const { id, nombre, args } = e;
        void op.current
          .herramienta(nombre, args)
          .catch((err) => ({ error: String((err as Error)?.message || err) }))
          .then((r) => mandar(respuestaHerramienta(id, nombre, r)));
      } else if (e.tipo === "adios") terminar("NOVA en vivo cerró la conversación por tiempo. Tócala otra vez para seguir.");
    }
  };

  // Debe llamarse desde un toque: el navegador solo así presta el micrófono y la bocina
  const iniciar = async () => {
    if (estado !== "apagada") return;
    const a = (s.current = nueva());
    setEstado("conectando");
    try {
      a.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      return terminar("Necesito permiso para usar el micrófono. Actívalo en tu navegador e inténtalo otra vez.");
    }
    const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    a.salida = new Ctx();
    a.entrada = new Ctx();
    a.oidoSalida = a.salida.createAnalyser();
    a.oidoSalida.fftSize = 512;
    a.oidoSalida.connect(a.salida.destination);
    a.oidoMic = a.entrada.createAnalyser();
    a.oidoMic.fftSize = 512;
    void a.salida.resume().catch(() => {});
    let permiso: { token: string; instrucciones: string };
    try {
      permiso = await op.current.pedir();
    } catch (e) {
      return terminar((e as Error).message || "No pude abrir NOVA en vivo.");
    }
    if (a.cerrada) return;
    const ws = (a.ws = new WebSocket(urlLive(permiso.token)));
    ws.onopen = () => mandar(mensajeSetup({ instrucciones: permiso.instrucciones }));
    ws.onmessage = async (ev) => {
      try {
        atender(JSON.parse(typeof ev.data === "string" ? ev.data : await (ev.data as Blob).text()));
      } catch {
        /* un mensaje que no se entiende no tumba la conversación */
      }
    };
    ws.onerror = () => terminar("Se cortó la conexión con NOVA en vivo. Inténtalo otra vez.");
    ws.onclose = (ev) => terminar(a.lista ? undefined : ev.reason || "No pude conectar con NOVA en vivo.");

    // El micrófono: cada trozo se manda al ritmo que el modelo escucha
    const fuente = a.entrada.createMediaStreamSource(a.mic);
    const proc = a.entrada.createScriptProcessor(4096, 1, 1);
    const mudo = a.entrada.createGain();
    mudo.gain.value = 0;
    proc.onaudioprocess = (ev) => {
      if (!a.lista || a.silencio || a.cerrada) return;
      const pcm = pcm16DeFloat(ev.inputBuffer.getChannelData(0), a.entrada!.sampleRate);
      mandar(mensajeAudio(aBase64(new Uint8Array(pcm.buffer))));
    };
    fuente.connect(proc);
    if (a.oidoMic) fuente.connect(a.oidoMic);
    proc.connect(mudo);
    mudo.connect(a.entrada.destination);
  };

  const alternarSilencio = () => {
    s.current.silencio = !s.current.silencio;
    setSilencio(s.current.silencio);
  };

  // La cámara: una foto por segundo, para que NOVA vea lo que se le muestra
  const alternarCamara = async () => {
    const a = s.current;
    if (a.cam) return apagarCamara();
    if (a.cerrada || !a.ws) return;
    try {
      a.cam = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment", width: { ideal: 640 } } });
    } catch {
      return;
    }
    setCamara(true);
    const v = video.current;
    if (v) {
      v.srcObject = a.cam;
      void v.play().catch(() => {});
    }
    const lienzo = document.createElement("canvas");
    a.reloj = setInterval(() => {
      const el = video.current;
      if (!el || !el.videoWidth || !a.lista) return;
      const escala = Math.min(1, 640 / el.videoWidth);
      lienzo.width = Math.round(el.videoWidth * escala);
      lienzo.height = Math.round(el.videoHeight * escala);
      lienzo.getContext("2d")?.drawImage(el, 0, 0, lienzo.width, lienzo.height);
      mandar(mensajeFoto(lienzo.toDataURL("image/jpeg", 0.7).split(",")[1] ?? ""));
    }, 1000);
  };

  // Una foto que la persona adjuntó: NOVA la ve (dataUrl en JPEG)
  const mostrar = (dataUrl: string) => {
    const b64 = dataUrl.split(",")[1];
    if (!b64) return;
    mandar(mensajeFoto(b64));
    mandar(mensajeTexto("[Studio] La persona adjuntó esta foto. Dile en una frase qué ves y pregúntale qué quiere hacer con ella."));
  };

  // Qué tan fuerte suena ahora mismo y quién habla, para dibujar la onda (se llama en cada cuadro)
  const muestra = useRef(new Uint8Array(512));
  const leerNivel = (): { nivel: number; quien: "nova" | "persona" } => {
    const a = s.current;
    if (a.cerrada) return { nivel: 0, quien: "persona" };
    const medir = (oido: AnalyserNode | null) => {
      if (!oido) return 0;
      oido.getByteTimeDomainData(muestra.current);
      return nivelDeOnda(muestra.current);
    };
    if (a.sonando.size) return { nivel: medir(a.oidoSalida), quien: "nova" };
    return { nivel: a.silencio ? 0 : medir(a.oidoMic), quien: "persona" };
  };

  // Un aviso de Studio (lo que hizo el Director, un costo por confirmar): NOVA lo recibe y lo cuenta
  const avisar = (texto: string) => mandar(mensajeTexto(texto));

  useEffect(() => () => terminar(), [terminar]);

  return { estado, activa: estado !== "apagada", iniciar, terminar, silencio, alternarSilencio, camara, alternarCamara, video, avisar, mostrar, leerNivel };
}
