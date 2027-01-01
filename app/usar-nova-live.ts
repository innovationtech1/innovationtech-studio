"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { nivelDeOnda } from "@/lib/onda-voz";
import { CADA_FOTO_MS, facingDe, girarCamara, motivoDeCamara, type LadoCamara } from "@/lib/nova-camara";
import { camarasDe, estaOcupada } from "@/lib/camara";
import { CLAVE_SIN_BUSQUEDA, RITMO_SALIDA, anotarBusqueda, esRechazoDeBusqueda, guardarRechazo, marcaDeBusqueda, motivoGuardado, aBase64, conBusqueda, floatDePcm16, leerServidor, mensajeAudio, mensajeFoto, mensajeSetup, mensajeTexto, pcm16DeFloat, respuestaHerramienta, urlLive } from "@/lib/nova-live";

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
  // Un mensaje escrito se quedó sin respuesta (se cortó la conexión): el chat lo manda por el camino de respaldo
  alPerder?: (texto: string) => void;
};

// Cuánto se espera la primera señal de respuesta a un mensaje escrito antes de darlo por perdido
export const ESPERA_RESPUESTA_MS = 15000;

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
  voz: boolean; // plática de voz (micrófono y bocina); sin ella, la misma NOVA contesta lo escrito
  bocina: boolean; // se oye lo que NOVA contesta
  cola: string[]; // mensajes escritos antes de que la conexión quedara lista
  pendiente: string | null; // el último mensaje escrito que aún no recibe respuesta
  vigia: ReturnType<typeof setTimeout> | null;
  alListo: ((ok: boolean) => void) | null;
  silencio: boolean;
  dicho: { persona: string; nova: string };
  reloj: ReturnType<typeof setInterval> | null;
  cerrada: boolean;
};

const nueva = (): Sesion => ({ ws: null, mic: null, cam: null, entrada: null, salida: null, oidoSalida: null, oidoMic: null, sonando: new Set(), sigue: 0, lista: false, voz: false, bocina: false, cola: [], pendiente: null, vigia: null, alListo: null, silencio: false, dicho: { persona: "", nova: "" }, reloj: null, cerrada: false });

export function useNovaLive(o: Opciones) {
  const [estado, setEstado] = useState<EstadoLive>("apagada");
  const [silencio, setSilencio] = useState(false);
  const [camara, setCamara] = useState(false);
  const [errorCamara, setErrorCamara] = useState(""); // por qué no abrió la cámara, en palabras llanas
  const [enVoz, setEnVoz] = useState(false);
  const [ocupada, setOcupada] = useState(false); // un mensaje escrito espera respuesta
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
    if (a.vigia) clearTimeout(a.vigia);
    a.alListo?.(false);
    a.alListo = null;
    const perdido = a.pendiente;
    a.pendiente = null;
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
    setEnVoz(false);
    setOcupada(false);
    // La plática escrita se cierra y se reabre sola: solo la de voz avisa por qué terminó
    op.current.alTerminar(a.voz ? motivo : undefined);
    if (perdido) op.current.alPerder?.(perdido);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const sonar = (b64: string) => {
    const a = s.current;
    if (!a.salida || !a.bocina || a.silencio) return; // en pausa NOVA no habla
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
      // Cualquier señal de respuesta (voz, texto, herramienta) quita la espera del mensaje escrito
      if (a.pendiente !== null && (e.tipo === "audio" || e.tipo === "dijo" || e.tipo === "herramienta" || e.tipo === "turno")) {
        a.pendiente = null;
        if (a.vigia) clearTimeout(a.vigia);
      }
      if (e.tipo === "lista") {
        a.lista = true;
        setEstado("escuchando");
        a.alListo?.(true);
        a.alListo = null;
        a.cola.splice(0).forEach((t) => mandar(mensajeTexto(t)));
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
        setOcupada(false);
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

  const Ctx = () => window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;

  // La bocina: por aquí suena NOVA (y de aquí sale el nivel para la onda)
  const abrirBocina = (a: Sesion) => {
    if (a.salida) return;
    a.salida = new (Ctx())();
    a.oidoSalida = a.salida.createAnalyser();
    a.oidoSalida.fftSize = 512;
    a.oidoSalida.connect(a.salida.destination);
    void a.salida.resume().catch(() => {});
  };

  // El micrófono: cada trozo se manda al ritmo que el modelo escucha. false = no hubo permiso.
  const abrirMic = async (a: Sesion): Promise<boolean> => {
    try {
      a.mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch {
      return false;
    }
    const entrada = (a.entrada = new (Ctx())());
    a.oidoMic = entrada.createAnalyser();
    a.oidoMic.fftSize = 512;
    const fuente = entrada.createMediaStreamSource(a.mic);
    const proc = entrada.createScriptProcessor(4096, 1, 1);
    const mudo = entrada.createGain();
    mudo.gain.value = 0;
    proc.onaudioprocess = (ev) => {
      if (!a.lista || a.silencio || a.cerrada) return;
      const pcm = pcm16DeFloat(ev.inputBuffer.getChannelData(0), entrada.sampleRate);
      mandar(mensajeAudio(aBase64(new Uint8Array(pcm.buffer))));
    };
    fuente.connect(proc);
    fuente.connect(a.oidoMic);
    proc.connect(mudo);
    mudo.connect(entrada.destination);
    return true;
  };

  const SIN_MIC = "Necesito permiso para usar el micrófono. Actívalo en tu navegador e inténtalo otra vez.";

  // Abre la conexión con NOVA. Con voz (micrófono y bocina) debe llamarse desde un toque. Sin voz, es la misma NOVA
  // contestando lo que se le escribe. Devuelve si quedó lista.
  const iniciar = async (o: { voz?: boolean; bocina?: boolean } = {}): Promise<boolean> => {
    if (!s.current.cerrada) return s.current.lista;
    const a = (s.current = nueva());
    a.voz = o.voz !== false;
    a.bocina = a.voz || o.bocina === true;
    setEstado("conectando");
    setEnVoz(a.voz);
    if (a.bocina) abrirBocina(a);
    if (a.voz && !(await abrirMic(a))) {
      terminar(SIN_MIC);
      return false;
    }
    let permiso: { token: string; instrucciones: string };
    try {
      permiso = await op.current.pedir();
    } catch (e) {
      terminar((e as Error).message || "No pude abrir NOVA en vivo.");
      return false;
    }
    if (a.cerrada) return false;
    const lista = new Promise<boolean>((res) => (a.alListo = res));
    const leer = (k: string) => {
      try {
        return localStorage.getItem(k);
      } catch {
        return null;
      }
    };
    // Con búsqueda en Google si se puede. Si Google rechaza la conexión por esa herramienta (la cuenta no la admite),
    // se recuerda y se abre otra vez sin ella: NOVA en vivo nunca deja de conectar por la búsqueda.
    const conectar = (p: { token: string; instrucciones: string }, busqueda: boolean, reintento = false) => {
      let reintentando = false;
      // Queda anotado en el registro del servidor (sin datos de la persona) si la búsqueda entró o por qué no
      const dejarDicho = () => void fetch(`/api/status?${marcaDeBusqueda()}`).catch(() => {});
      let dicho = false;
      const ws = (a.ws = new WebSocket(urlLive(p.token)));
      ws.onopen = () => mandar(mensajeSetup({ instrucciones: p.instrucciones, busqueda }));
      ws.onmessage = async (ev) => {
        try {
          atender(JSON.parse(typeof ev.data === "string" ? ev.data : await (ev.data as Blob).text()));
        } catch {
          /* un mensaje que no se entiende no tumba la conversación */
        }
        if (busqueda && a.lista && !dicho) {
          dicho = true;
          dejarDicho();
        }
      };
      if (busqueda) anotarBusqueda(true);
      else if (!reintento) anotarBusqueda(false, `guardado: ${motivoGuardado(leer(CLAVE_SIN_BUSQUEDA)) || "sin motivo"}`);
      // Antes de empezar, con búsqueda: se abre otra vez sin ella para que la plática no falle. Solo se recuerda (un día)
      // cuando el cierre dice que fue por la búsqueda; un corte cualquiera no la apaga.
      const sinBusqueda = async (motivo: string) => {
        if (reintentando) return;
        reintentando = true;
        if (esRechazoDeBusqueda(motivo)) {
          try {
            localStorage.setItem(CLAVE_SIN_BUSQUEDA, guardarRechazo(Date.now(), motivo));
          } catch {
            /* sin almacenamiento: se intentará de nuevo la próxima vez */
          }
        }
        anotarBusqueda(false, motivo || "cierre sin motivo antes de empezar");
        dejarDicho();
        try {
          const otro = await op.current.pedir();
          if (!a.cerrada) {
            conectar(otro, false, true);
            anotarBusqueda(false, motivo || "cierre sin motivo antes de empezar");
          }
        } catch (e) {
          terminar((e as Error).message || "No pude abrir NOVA en vivo.");
        }
      };
      // Un error antes de empezar con búsqueda no decide nada: el cierre que le sigue trae el motivo
      ws.onerror = () => (busqueda && !a.lista ? undefined : reintentando ? undefined : terminar("Se cortó la conexión con NOVA en vivo. Inténtalo otra vez."));
      ws.onclose = (ev) => {
        if (reintentando) return;
        if (busqueda && !a.lista) return void sinBusqueda(`${ev.code} ${ev.reason || ""}`.trim());
        if (busqueda && esRechazoDeBusqueda(ev.reason || "")) {
          try {
            localStorage.setItem(CLAVE_SIN_BUSQUEDA, guardarRechazo(Date.now(), `${ev.code} ${ev.reason}`));
          } catch {
            /* sin almacenamiento */
          }
        }
        terminar(a.lista ? undefined : ev.reason || "No pude conectar con NOVA en vivo.");
      };
    };
    conectar(permiso, conBusqueda(leer(CLAVE_SIN_BUSQUEDA), Date.now()));
    return lista;
  };

  // De la plática escrita a la de voz, sin cortar la conexión (debe llamarse desde un toque)
  const activarVoz = async (): Promise<boolean> => {
    const a = s.current;
    if (a.cerrada) return false;
    if (a.voz) return true;
    a.bocina = true;
    abrirBocina(a);
    if (!(await abrirMic(a))) {
      op.current.alTerminar(SIN_MIC); // sigue la plática escrita; solo se avisa por qué no hay voz
      return false;
    }
    a.voz = true;
    setEnVoz(true);
    return true;
  };

  // Un mensaje escrito para la misma NOVA. false = no hay conexión abierta (hay que iniciarla antes).
  const escribir = (texto: string): boolean => {
    const a = s.current;
    if (a.cerrada) return false;
    a.pendiente = texto;
    setOcupada(true);
    if (a.vigia) clearTimeout(a.vigia);
    a.vigia = setTimeout(() => {
      if (!a.cerrada && a.pendiente === texto) terminar(); // sin respuesta: se cierra y el chat lo manda por el respaldo
    }, ESPERA_RESPUESTA_MS);
    if (a.lista) mandar(mensajeTexto(texto));
    else a.cola.push(texto);
    return true;
  };

  const alternarSilencio = () => {
    // Pausa: NOVA deja de escuchar (micrófono y cámara) y se calla; al reanudar todo sigue donde iba
    s.current.silencio = !s.current.silencio;
    if (s.current.silencio) callarBocina();
    setSilencio(s.current.silencio);
  };

  // Qué cámara se usa (la de atrás o la de enfrente). Si ese lado no existe (una laptop), el navegador da la que haya
  const ladoCam = useRef<LadoCamara>("atras");
  // Girar la cámara: con la cámara encendida se cambia a la otra sin cortar la plática. En el celular es la del
  // otro lado; en la computadora, la siguiente cámara conectada. Si la otra no abre, se queda la que estaba.
  const girando = useRef(false);
  const ladoPedido = useRef<LadoCamara>("atras");
  const ponerLadoCamara = async (lado: LadoCamara) => {
    ladoPedido.current = lado;
    if (girando.current) return; // ya está girando: al terminar revisa si se pidió otra vez
    const a = s.current;
    girando.current = true;
    try {
      while (ladoCam.current !== ladoPedido.current) {
        ladoCam.current = ladoPedido.current;
        if (!a.cam) continue;
        const vieja = a.cam;
        const anterior = vieja.getVideoTracks()[0]?.getSettings().deviceId;
        vieja.getTracks().forEach((t) => t.stop());
        const nueva = await girarCamara<MediaStream>({
          lado: ladoCam.current,
          anterior,
          abrir: (video) => navigator.mediaDevices.getUserMedia({ video }),
          idDe: (c) => c.getVideoTracks()[0]?.getSettings().deviceId,
          cerrar: (c) => c.getTracks().forEach((t) => t.stop()),
          camaras: async () => camarasDe(await navigator.mediaDevices.enumerateDevices()),
          esperar: (ms) => new Promise((r) => setTimeout(r, ms)),
        });
        // Mientras giraba, la persona apagó la cámara (o la volvió a encender) o terminó la plática: la nueva se suelta
        if (a.cerrada || s.current !== a || a.cam !== vieja) {
          nueva?.getTracks().forEach((t) => t.stop());
          continue;
        }
        if (!nueva) {
          apagarCamara();
          continue;
        }
        a.cam = nueva;
        const v = video.current;
        if (v) {
          v.srcObject = nueva;
          void v.play().catch(() => {});
        }
      }
    } finally {
      girando.current = false;
    }
  };

  // La cámara: una foto cada 3 segundos (CADA_FOTO_MS), para que NOVA vea lo que se le muestra sin gastar de más
  // `lado`: el que la persona dejó elegido la última vez (si no se dice, el que ya estaba)
  const alternarCamara = async (lado?: LadoCamara) => {
    const a = s.current;
    if (a.cam) return apagarCamara();
    if (a.cerrada || !a.ws) return setErrorCamara(motivoDeCamara("SinNova"));
    if (lado) ladoCam.current = ladoPedido.current = lado;
    setErrorCamara("");
    if (!navigator.mediaDevices?.getUserMedia) return setErrorCamara(motivoDeCamara("SinSoporte"));
    // De lo más preciso a lo más general: la del lado elegido, cualquiera que dé el navegador y, si la pedida
    // está ocupada (otra aplicación la usa), las demás cámaras del aparato una por una
    let falla = "";
    const probar = async (video: MediaTrackConstraints | boolean): Promise<MediaStream | null> => {
      try {
        return await navigator.mediaDevices.getUserMedia({ video });
      } catch (e) {
        falla = falla || ((e as { name?: string } | null)?.name ?? "");
        return null;
      }
    };
    let abierta = (await probar({ facingMode: facingDe(ladoCam.current), width: { ideal: 1280 } })) ?? (falla === "NotAllowedError" ? null : await probar(true));
    if (!abierta && estaOcupada(falla)) {
      const otras = camarasDe(await navigator.mediaDevices.enumerateDevices().catch(() => []));
      for (const c of otras) {
        abierta = await probar({ deviceId: { exact: c.id } });
        if (abierta) break;
      }
    }
    // Mientras se abría, la persona terminó la plática: la cámara se suelta
    if (abierta && (a.cerrada || s.current !== a)) return abierta.getTracks().forEach((t) => t.stop());
    if (!abierta) return setErrorCamara(motivoDeCamara(falla));
    a.cam = abierta;
    setCamara(true);
    const v = video.current;
    if (v) {
      v.srcObject = a.cam;
      void v.play().catch(() => {});
    }
    const lienzo = document.createElement("canvas");
    a.reloj = setInterval(() => {
      const el = video.current;
      if (!el || !el.videoWidth || !a.lista || a.silencio) return;
      const escala = Math.min(1, 640 / el.videoWidth);
      lienzo.width = Math.round(el.videoWidth * escala);
      lienzo.height = Math.round(el.videoHeight * escala);
      lienzo.getContext("2d")?.drawImage(el, 0, 0, lienzo.width, lienzo.height);
      mandar(mensajeFoto(lienzo.toDataURL("image/jpeg", 0.7).split(",")[1] ?? ""));
    }, CADA_FOTO_MS);
  };

  // Para grabar video con la cámara de NOVA: copia de lo que ve la cámara y, en la plática de voz, del micrófono.
  // Son copias: quien graba las suelta al terminar, sin apagar la cámara ni cortar la plática. null = cámara apagada.
  const flujoDeCamara = (): MediaStream | null => {
    const a = s.current;
    if (!a.cam) return null;
    return new MediaStream([...a.cam.getVideoTracks(), ...(a.mic?.getAudioTracks() ?? [])].map((t) => t.clone()));
  };

  // Una foto que la persona adjuntó: NOVA la ve (dataUrl en JPEG). conAviso: además se le pide que diga qué ve
  // (en la plática de voz); con un mensaje escrito, la foto solo acompaña a lo que la persona escribió.
  const mostrar = (dataUrl: string, conAviso = true) => {
    const b64 = dataUrl.split(",")[1];
    if (!b64) return;
    mandar(mensajeFoto(b64));
    if (conAviso) mandar(mensajeTexto("[Studio] La persona adjuntó esta foto. Dile en una frase qué ves y pregúntale qué quiere hacer con ella."));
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
    return { nivel: a.silencio || !a.voz ? 0 : medir(a.oidoMic), quien: "persona" };
  };

  // Un aviso de Studio (lo que hizo el Director, un costo por confirmar): NOVA lo recibe y lo cuenta
  const avisar = (texto: string) => mandar(mensajeTexto(texto));

  useEffect(() => () => terminar(), [terminar]);

  return { estado, activa: estado !== "apagada", enVoz, ocupada, activarVoz, escribir, iniciar, terminar, silencio, alternarSilencio, camara, errorCamara, alternarCamara, ponerLadoCamara, flujoDeCamara, video, avisar, mostrar, leerNivel };
}
