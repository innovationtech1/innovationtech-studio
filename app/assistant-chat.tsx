"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import { Mic, MoreHorizontal, Camera,
  ArrowUp,
  ArrowUpRight,
  AudioLines,
  Check,
  Clapperboard,
  Download,
  Loader2,
  ChevronDown,
  ChevronUp,
  Copy,
  History,
  ImagePlus,
  MessageSquarePlus,
  PenLine,
  Radio,
  RefreshCw,
  Settings as IconoAjustes,
  Sparkles,
  Square,
  Trash2,
  Volume2,
  VolumeX,
  X,
  Maximize2,
  Aperture,
  MonitorUp,
  Upload,
  Pause,
  Play,
  SwitchCamera,
  Circle,
  Video,
} from "lucide-react";
import { Brand, brandContext } from "@/lib/brand";
import { llevaLogo, ponerLogo } from "@/lib/nova-logo";
import { limpiarCoordenadas } from "@/lib/clima";
import { HERRAMIENTAS_RESPALDO, herramientaPedida, mensajeResultado } from "@/lib/nova-herramientas";
import { ubicacionDelAparato } from "@/lib/clima-cliente";
import type { CuentaNova } from "@/lib/nova";
import { friendlyError } from "@/lib/errors";
import { toDataUrl } from "@/lib/media-store";
import { dataUrlReducida } from "@/lib/resize";
import { getLang, tr } from "@/lib/i18n";
import { usePersistentState } from "@/lib/persist";
import { phrases } from "@/lib/phrases";
import {
  SUGERENCIAS,
  debeSugerir,
  ideasDeImagen,
  imagenPedida,
  sinCrearImagen,
  siguienteSugerencia,
  sinIdeaAMedias,
  sinIdeasDeImagen,
  type Sugerencia,
} from "@/lib/nova-sugerencias";
import { OPCIONES_FOTO, PEDIDO_MEJORAR, textoAlActuar, accionDeFoto, avisoDeEdicion, ofrecerOpciones, queHacer, sinAcciones, type AccionFoto } from "@/lib/nova-foto";
import { pedirEdicion } from "@/lib/editar-ia-cliente";
import { botonesDeRevision, estadoTrasAviso, fraseDelDirector, guardadoSegunLoDicho, pedidoConDuracion, hablaDeVideo, ordenPedida, preguntaPorElVideo, respuestaDeConfirmacion, respuestaDeEstado, sinOrden, videoParaNova, type EstadoVideoNova, pedidoConTomas } from "@/lib/nova-video";
import CompartirBotones from "./compartir-botones";
import { useNovaLive } from "./usar-nova-live";
import NovaOnda from "./nova-onda";
import NovaVideos from "./nova-videos";
import type { Item } from "@/lib/types";
import { puedeGrabarPantalla, useGrabadora } from "./usar-grabadora";
import { minutosPorCobrar } from "@/lib/nova-minutos";
import { nombreDeGrabacion, ordenDeGrabar, reloj, revisarSubida, tituloDeSubida, tituloDeGrabacion, type TipoGrabacion } from "@/lib/grabadora";
import MisConversaciones from "./mis-conversaciones";
import { avisoGratis } from "@/lib/gratis-aviso";
import { esDiasBorrado, sinVencidas, type DiasBorrado } from "@/lib/conversaciones";
import { barrasDeUso, estadoDelPanel, renglonesDeEstado, renglonesDeUso, usoDelPlan } from "@/lib/nova-panel";
import { fichasDeInicio, pideAutoanalisis, resumenDeRevision, revisarNova, type Permiso } from "@/lib/nova-revision";
import { quedanDe } from "@/lib/secuencia-pantalla";
import { NOMBRE_FORMA, NOMBRE_TAMANO, VISTA_INICIAL, motivoDeCamara, hayOtraCamara, medidaDeFoto, tituloDeFoto, ajusteDeCamara, aplicarAjuste, claseDeCamara, siguienteForma, siguienteTamano, vistaValida, type AjusteCamara, type VistaCamara } from "@/lib/nova-camara";
import { accionFotoLive, avisoParaLive, marcaDeBienvenida, pedidoConGuardado, seccionLive, type SeccionLive, marcaDeBusqueda } from "@/lib/nova-live";
import { cancelarAlDirector, ponerDirecta, escucharDirector, ordenarAlDirector, proyectoAbierto, responderAlDirector } from "@/lib/puente-video";
import type { Hallazgo } from "@/lib/revision-video";
import { FRASE_PRUEBA, crearVozNova, trozosDeVoz, vocesNova, vozNova } from "@/lib/nova-voz";
import { SILENCIO_MS, listoParaDecir, puedeEscuchar, puedeHablar, terminaPorSilencio, textoDictado, tocaEnviar, type FaseConversar } from "@/lib/nova-conversar";
import {
  CACHE_VIVO,
  CAMBIO_FRASE_MS,
  FRASES_VIVO,
  accionVivo,
  claveAudioVivo,
  debeHablarVivo,
  fraseVivo,
  palabrasDe,
  palabrasLeidas,
  saludoDelDia,
  textoSaludo,
} from "@/lib/nova-vivo";
import { ESTILOS_VOZ, aplicarEstilo, estiloVoz } from "@/lib/estilos-voz";
import type { Settings } from "@/lib/types";
import { esFotoSola, mensajeConFoto } from "@/lib/foto-contexto";
import { pedirDescripciones } from "@/lib/ver-fotos-cliente";
import { refrescarCuenta, useCuenta, type ValorCuenta } from "./account-context";
import FotoAdjunta from "./foto-adjunta";
import MicButton from "./mic-button";
import NovaAvatar, { type EstadoNova } from "./nova-avatar";

// NOVA, la asistente de Studio, en forma de conversación (como un chat con Claude):
// recuerda lo que se habló, responde en tiempo real, se le pueden pedir cambios
// con un toque, se le puede hablar con el micrófono y, si el cliente se queda quieto,
// le sugiere algo (de una lista local, sin gastar IA). Con «NOVA habla» encendido lee en voz alta
// las sugerencias y cada respuesta, con su propia voz (Aura-2, ruta /api/nova/voz).
// Con «NOVA en vivo», en la pantalla de inicio saluda y cada tanto dice sola una frase de bienvenida,
// que se va resaltando palabra por palabra mientras la lee (lib/nova-vivo.ts).

// Ritmo aproximado de la voz, para resaltar cuando el audio no dice cuánto dura
const LETRAS_POR_SEGUNDO = 15;

// El audio de una frase fija guardado en este aparato (si el navegador no deja guardar, se pide de nuevo)
async function audioGuardado(llave: string): Promise<Blob | null> {
  try {
    const r = await (await caches.open(CACHE_VIVO)).match(llave);
    const b = r ? await r.blob() : null;
    return b && b.size > 0 ? b : null;
  } catch {
    return null;
  }
}
async function guardarAudio(llave: string, audio: Blob) {
  try {
    if (audio.size > 0) await (await caches.open(CACHE_VIVO)).put(llave, new Response(audio, { headers: { "content-type": audio.type || "audio/mpeg" } }));
  } catch {
    /* sin espacio o sin permiso: no pasa nada */
  }
}

// foto: miniatura de la foto que la persona adjuntó. imagen: la que NOVA creó dentro del chat
// (mini = miniatura que se guarda con la conversación; la imagen completa queda en la Galería).
// accion: la imagen salió de trabajar con la foto de la persona (lib/nova-foto.ts), no de una descripción. sinReintento: el aviso no es un error que reintentar
// conLogo: la persona la pidió con su logo; al salir se le dibuja encima el logo real de Mi marca (lib/nova-logo.ts)
type ImagenChat = { estado: "creando" | "lista" | "error"; prompt: string; id: string; mini?: string; error?: string; accion?: AccionFoto; sinReintento?: boolean; conLogo?: boolean };
// fotoId: con qué nombre quedó la foto completa en la memoria de esta visita (para que NOVA trabaje con ella)
// hazlo: mejoras de la revisión del video que van como botones bajo esta respuesta (lib/nova-video.ts)
type Msg = { role: "user" | "assistant"; content: string; foto?: string; fotoId?: string; imagen?: ImagenChat; hazlo?: Hallazgo[]; video?: { id: string; nombre: string }; grabacion?: { id: string; tipo: TipoGrabacion; nombre: string } };
const LADO_MINI = 480; // lado de la miniatura que se guarda con la conversación
type Chat = { id: string; title: string; messages: Msg[]; updated: number };

// Reconocimiento de voz del navegador (Chrome, Edge, Safari), para la plática de manos libres
type Reconocedor = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  start: () => void;
  abort: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
};
function reconocedor(): (new () => Reconocedor) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: new () => Reconocedor; webkitSpeechRecognition?: new () => Reconocedor };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

// Las fichas de inicio se eligen según en qué va la persona: lib/nova-revision.ts (fichasDeInicio).

// Ideas sugeridas que ya vio en esta visita (para no repetirlas)
const VISTAS_KEY = "nova:vistas";
function leerVistas(): string[] {
  try {
    const v = JSON.parse(sessionStorage.getItem(VISTAS_KEY) || "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function guardarVistas(v: string[]) {
  try {
    sessionStorage.setItem(VISTAS_KEY, JSON.stringify(v));
  } catch {
    /* sin almacenamiento */
  }
}

const QUICK = [
  "Hazlo más corto",
  "Más formal",
  "Más divertido",
  "Agrega emojis",
  "Dame 3 variantes",
  "Tradúcelo al inglés",
];

const newId = () => Math.random().toString(36).slice(2, 10);
const titleOf = (t: string) => (t.length > 48 ? t.slice(0, 46).trimEnd() + "…" : t);
// Los datos del plan que ya tiene la app (sin lecturas extra), para que NOVA los conozca.
// Con las cuentas apagadas o sin negocio: null (NOVA dice que no ve el plan).
function cuentaParaNova({ activo, cuenta }: ValorCuenta): CuentaNova | null {
  if (!activo || !cuenta || !cuenta.usuario || !("negocio" in cuenta)) return null;
  return {
    plan: cuenta.efectivo.plan ?? "sin_plan",
    estado: cuenta.efectivo.estado,
    limites: cuenta.limites,
    uso: cuenta.uso,
    saldo: cuenta.saldo as Record<string, number>,
    reinicio: cuenta.reinicio,
    precios: cuenta.precios,
    paquetes: cuenta.paquetes.map((p) => ({ id: p.id, monto: p.monto, contenido: p.contenido as Record<string, number> })),
    esDueno: cuenta.esDueno,
    herramientas: cuenta.herramientas,
    tomasPorDia: cuenta.tomasPorDia,
  };
}

const stripPrompt = sinIdeasDeImagen;

export default function AssistantChat({
  settings,
  brand,
  onImage,
  onEditor,
  onVideo,
  onAbrirEditor,
  onIr,
  onGuardarGrabacion,
  onGuardarMarca,
  galeria,
  onGaleria,
  onBorrarDeGaleria,
  seccion,
  encoger,
  onGuardarImagen,
  onEditarImagen,
  onImagenAVideo,
}: {
  settings: Settings;
  brand: Brand;
  onImage: (prompt: string) => void;
  onEditor: (text: string) => void;
  onVideo?: () => void; // «Hazlo» de una frase de bienvenida que lleva a Videos
  onAbrirEditor?: () => void; // del video terminado en el chat al Editor avanzado, para seguir ajustándolo
  onIr?: (seccion: SeccionLive) => void; // NOVA en vivo abre una sección cuando se lo piden
  galeria?: Item[]; // lo guardado en la Galería: el panel «Tus videos» muestra los videos
  onGaleria?: () => void;
  onBorrarDeGaleria?: (id: string) => void;
  onGuardarMarca?: (datos: Partial<Brand>) => void; // lo que la persona le dijo a NOVA en la bienvenida por voz, a «Mi marca»
  onGuardarGrabacion?: (tipo: TipoGrabacion, blob: Blob, titulo: string) => void; // una nota de voz o una grabación de pantalla, a la Galería
  seccion?: string; // dónde está la persona cuando el chat no está en su sitio de Textos (lib/nova-flotante.ts)
  encoger?: { encogida: boolean; alternar: () => void }; // arriba de otra sección: se puede encoger a solo su logo
  // Imagen creada dentro del chat: guardarla en la Galería, llevarla al Editor o a un video
  onGuardarImagen?: (url: string, prompt: string) => void;
  onEditarImagen?: (src: string) => void;
  onImagenAVideo?: (src: string) => void;
}) {
  const valorCuenta = useCuenta();
  const [chats, setChats] = usePersistentState<Chat[]>("chat:conversaciones", []);
  const [currentId, setCurrentId] = usePersistentState("chat:actual", "");
  const [input, setInput] = usePersistentState("chat:borrador", "");
  const [interim, setInterim] = useState("");
  const [streaming, setStreaming] = useState(false);
  const [error, setError] = useState("");
  // Foto adjunta al mensaje: NOVA la ve al enviar (la foto no se guarda en la conversación)
  const [foto, setFoto] = useState<string | null>(null);
  const [viendoFoto, setViendoFoto] = useState(false);
  const [avisoFoto, setAvisoFoto] = useState("");
  const [avisoPlan, setAvisoPlan] = useState(false); // en Gratis pidió crear algo: se ofrece ver los planes
  const [showHistory, setShowHistory] = useState(false);
  // Borrado automático de «Mis conversaciones»: 0 = no borrar (así empieza). Lo elige la persona en esa pantalla.
  const [diasGuardados, setDiasBorrado] = usePersistentState<number>("chat:borrar-dias", 0);
  const diasBorrado: DiasBorrado = esDiasBorrado(diasGuardados) ? diasGuardados : 0;
  useEffect(() => {
    if (diasBorrado === 0) return;
    setChats((all) => sinVencidas(all, diasBorrado, Date.now(), currentId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [diasBorrado, chats.length]);
  const [speaking, setSpeaking] = useState<number | null>(null); // la respuesta que se está escuchando
  const [copied, setCopied] = useState<number | null>(null);
  const [picker, setPicker] = useState<number | null>(null);
  const [sugerencia, setSugerencia] = useState<Sugerencia | null>(null);
  const [micActivo, setMicActivo] = useState(false); // dictando: escuchando, grabando o transcribiendo
  // Ajustes de NOVA (recordados en el aparato): voz, estilo de voz, «NOVA habla» (apagado al inicio) y sugerencias
  const [vozId, setVozId] = usePersistentState("nova:voz", "");
  const [estiloGuardado, setEstilo] = usePersistentState<string>("nova:estilo", "natural");
  const [habla, setHabla] = usePersistentState("nova:habla", false);
  const [sugerenciasOn, setSugerenciasOn] = usePersistentState("nova:sugerencias", true);
  // «NOVA en vivo» (apagado al inicio): la frase de bienvenida que se ve y cuántas palabras lleva leídas
  const [vivo, setVivo] = usePersistentState("nova:vivo", false);
  const [fraseIdx, setFraseIdx] = useState(0);
  const [leidas, setLeidas] = useState<number | null>(null);
  const [conSaludo, setConSaludo] = useState(false); // lo que NOVA lee empieza por el saludo de arriba
  // Saludo con la hora del día y el nombre del negocio (la hora se pone al abrir, ya en el aparato)
  const [saludoDia, setSaludoDia] = useState<string>("Hola");
  useEffect(() => setSaludoDia(saludoDelDia(new Date().getHours())), []);
  const hola = textoSaludo(tr(saludoDia), brand.name || "", tr("¿Qué creamos hoy?"));
  const [ajustes, setAjustes] = useState(false);
  const [vozSonando, setVozSonando] = useState(false);
  // Conversar (plática de manos libres)
  const [conversando, setConversando] = useState(false);
  const [pausada, setPausada] = useState(false);
  const [enviadas, setEnviadas] = useState<string[]>([]); // mejoras del video ya pasadas al Director en esta visita // plática en pausa: NOVA no escucha ni habla hasta «Seguir»
  const [faseConv, setFaseConv] = useState<FaseConversar>("escucha");
  const [oido, setOido] = useState(""); // lo que la persona lleva dicho en este turno
  const [avisoConv, setAvisoConv] = useState("");
  const [vozRapida, setVozRapida] = usePersistentState("nova:voz-rapida", false);
  const vozRapidaRef = useRef(vozRapida);
  vozRapidaRef.current = vozRapida;
  const conv = useRef({ activo: false, pausada: false, rec: null as Reconocedor | null, firmes: [] as string[], parcial: "", reloj: 0, ultimo: 0, desde: 0 });
  const [probando, setProbando] = useState<string | null>(null);
  const abort = useRef<AbortController | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);
  const sectionRef = useRef<HTMLElement>(null);
  // Dónde empieza la tarjeta del chat en la página: con eso la hoja de estilos la hace llegar justo al borde de
  // abajo de la pantalla (solo NOVA en computadora), haya o no avisos arriba de ella.
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const medir = () => el.style.setProperty("--chat-arriba", `${Math.round(el.getBoundingClientRect().top + window.scrollY)}px`);
    medir();
    const obs = new ResizeObserver(medir);
    obs.observe(document.body);
    window.addEventListener("resize", medir);
    return () => {
      obs.disconnect();
      window.removeEventListener("resize", medir);
    };
  }, []);
  const ultimaActividad = useRef(Date.now());
  const ultimaSugerencia = useRef(0);
  const interactuo = useRef(false); // tocó o escribió algo en esta visita (antes, NOVA no habla sola)
  const fraseSonando = useRef<string | null>(null); // la frase de bienvenida que NOVA está leyendo (para resaltarla)
  const yaSaludo = useRef(false); // en vivo: ya saludó en esta visita
  const ultimaVozVivo = useRef(0);

  const chat = chats.find((c) => c.id === currentId) || null;
  const messages = useMemo(() => chat?.messages || [], [chat]);
  const cfHeaders = { "x-cf-account": settings.cfAccountId, "x-cf-token": settings.cfToken };

  // Bajar al último mensaje mientras llega la respuesta
  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages]);

  // ---------- La voz de NOVA ----------
  const lang = getLang();
  const vozElegida = vozNova(vozId, lang);
  const estilo = estiloVoz(estiloGuardado);
  const vozActual = useRef({ cfHeaders, voz: vozElegida.id, habla, estilo });
  useEffect(() => {
    vozActual.current = { cfHeaders, voz: vozElegida.id, habla, estilo };
  });
  // Las frases fijas tal como las pide la voz (en el idioma de la pantalla)
  const frasesFijas = useRef<Set<string>>(new Set());
  useEffect(() => {
    frasesFijas.current = new Set(FRASES_VIVO.flatMap((f) => trozosDeVoz(tr(f))));
  }, [lang]);
  const leyendoSugerencia = useRef(false); // lo que suena es una sugerencia (se calla si apagan Sugerencias)
  const vozPrueba = useRef<string | null>(null); // la voz de «Probar» (si no, la elegida)
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const terminar = useRef<(() => void) | null>(null); // termina el audio o la voz del aparato que suena
  const vozRef = useRef<ReturnType<typeof crearVozNova> | null>(null);
  const voz = () =>
    (vozRef.current ??= crearVozNova({
      pedir: async (text, signal) => {
        const { cfHeaders: h, voz: elegida, estilo: e } = vozActual.current;
        const vozPedida = vozPrueba.current ?? elegida;
        // Las frases fijas de «En vivo» se guardan en el aparato: su audio se pide (y se paga) una sola vez
        const llave = frasesFijas.current.has(text) ? claveAudioVivo(text, vozPedida, getLang()) : null;
        const guardado = llave ? await audioGuardado(llave) : null;
        let bruto: Blob;
        if (guardado) bruto = guardado;
        else {
          const res = await fetch("/api/nova/voz", {
            method: "POST",
            signal,
            headers: { "content-type": "application/json", ...h },
            body: JSON.stringify({ text, lang: getLang(), voice: vozPedida }),
          });
          if (!res.ok) throw new Error(`Error ${res.status}`);
          bruto = await res.blob();
          if (llave) void guardarAudio(llave, bruto);
        }
        // El estilo se hace en el aparato, mientras suena el trozo anterior (si falla, suena sin estilo)
        return e === "natural" ? bruto : aplicarEstilo(await bruto.arrayBuffer(), e);
      },
      reproducir: (b) =>
        new Promise<void>((resolve, reject) => {
          const url = URL.createObjectURL(b);
          const a = new Audio(url);
          audioRef.current = a;
          const fin = (e?: unknown) => {
            a.onended = a.onerror = null;
            URL.revokeObjectURL(url);
            // solo se limpia si sigue siendo el audio actual (no borra el «terminar» de uno nuevo)
            if (audioRef.current === a) {
              audioRef.current = null;
              terminar.current = null;
            }
            if (e) reject(e);
            else resolve();
          };
          terminar.current = () => fin();
          a.onended = () => fin();
          a.onerror = () => fin(new Error("audio"));
          // Si lo que suena es la frase de bienvenida, se resalta al ritmo del audio
          const frase = fraseSonando.current;
          if (frase) {
            const seguir = () => {
              if (audioRef.current !== a || fraseSonando.current !== frase) return;
              const dura = Number.isFinite(a.duration) && a.duration > 0 ? a.duration : frase.length / LETRAS_POR_SEGUNDO;
              setLeidas(palabrasLeidas(frase, a.currentTime / dura));
              requestAnimationFrame(seguir);
            };
            requestAnimationFrame(seguir);
          }
          a.play().catch((e) => fin(e || new Error("audio")));
        }),
      // Si el audio no llega: la voz del aparato
      respaldo: (t) =>
        new Promise<void>((resolve) => {
          const synth = typeof window !== "undefined" ? window.speechSynthesis : undefined;
          if (!synth) return resolve();
          const u = new SpeechSynthesisUtterance(t);
          u.lang = getLang() === "en" ? "en-US" : "es-MX";
          const fin = () => {
            if (terminar.current === fin) terminar.current = null;
            resolve();
          };
          terminar.current = fin;
          u.onend = fin;
          u.onerror = fin;
          // La voz del aparato no avisa bien por dónde va: el resaltado se calcula por el tiempo
          const frase = fraseSonando.current;
          if (frase) {
            const inicio = performance.now();
            const seguir = () => {
              if (terminar.current !== fin || fraseSonando.current !== frase) return;
              setLeidas(palabrasLeidas(frase, ((performance.now() - inicio) / 1000) * (LETRAS_POR_SEGUNDO / frase.length)));
              requestAnimationFrame(seguir);
            };
            requestAnimationFrame(seguir);
          }
          synth.speak(u);
        }),
      detener: () => {
        audioRef.current?.pause();
        window.speechSynthesis?.cancel();
        terminar.current?.();
      },
      // Plática por voz con «Voz instantánea»: habla la voz del aparato, sin pedir audio (empieza al momento)
      soloAparato: () => conv.current.activo && vozRapidaRef.current,
      alCambiar: (h) => {
        setVozSonando(h);
        if (!h) {
          leyendoSugerencia.current = false;
          fraseSonando.current = null;
          setLeidas(null);
          setConSaludo(false);
          setSpeaking(null);
          setProbando(null);
          vozPrueba.current = null;
        }
      },
    }));
  // Lo nuevo reemplaza lo que sonaba (y las marcas de «Escuchar» o «Probar» de antes)
  const hablar = (texto: string, prueba: string | null = null) => {
    setSpeaking(null);
    setProbando(null);
    vozPrueba.current = prueba;
    leyendoSugerencia.current = false;
    fraseSonando.current = null;
    setLeidas(null);
    setConSaludo(false);
    voz().decir(texto);
  };
  const callar = () => vozRef.current?.callar();
  // En vivo: NOVA dice la frase de bienvenida que está en pantalla, y se va resaltando
  // La primera vez de la visita va con el saludo personal por delante (si caben los dos en un solo audio).
  const decirFrase = (i: number, saludo: string | null = null) => {
    const sola = tr(fraseVivo(i));
    const junta = saludo ? `${saludo} ${sola}` : sola;
    const frase = trozosDeVoz(junta).length === 1 ? junta : sola;
    // Lo que NOVA dice en vivo se guarda en el aparato, para no pagarlo cada vez
    for (const t of trozosDeVoz(frase)) frasesFijas.current.add(t);
    hablar(frase);
    if (!vozRef.current?.hablando()) return;
    fraseSonando.current = frase;
    setLeidas(0);
    setConSaludo(frase !== sola);
    yaSaludo.current = true;
    ultimaVozVivo.current = Date.now();
  };
  const alternarVivo = () => {
    const encender = !vivo;
    setVivo(encender);
    if (encender) {
      if (messages.length === 0) decirFrase(fraseIdx, yaSaludo.current ? null : hola);
    } else if (fraseSonando.current) callar();
  };
  // «Hazlo»: hace lo que dice la frase de bienvenida que está en pantalla
  const accion = accionVivo(fraseIdx);
  const hacerFrase = () => {
    if (!accion) return;
    if (fraseSonando.current) callar();
    if (accion.tipo === "mensaje") send(tr(accion.mensaje));
    else onVideo?.();
  };
  // Callar al salir y al cambiar de pestaña o esconder la app
  useEffect(() => {
    const oculto = () => document.hidden && vozRef.current?.callar();
    document.addEventListener("visibilitychange", oculto);
    return () => {
      document.removeEventListener("visibilitychange", oculto);
      vozRef.current?.callar();
    };
  }, []);

  // Lo último de la pantalla, para revisarlo cada 5 s sin reiniciar el reloj en cada cambio
  const ahora = useRef({ streaming, input, interim, micActivo, sugerencia, sugerenciasOn, vivo, fraseIdx, hola, vacio: messages.length === 0, cuenta: cuentaParaNova(valorCuenta), marca: brand.name || "" });
  useEffect(() => {
    ahora.current = { streaming, input, interim, micActivo, sugerencia, sugerenciasOn, vivo, fraseIdx, hola, vacio: messages.length === 0, cuenta: cuentaParaNova(valorCuenta), marca: brand.name || "" };
  });

  // Sugerencias cuando el cliente lleva 45 s sin hacer nada con NOVA a la vista (máx. 1 cada 3 min)
  useEffect(() => {
    const actividad = (e: Event) => {
      ultimaActividad.current = Date.now();
      if (e.type !== "scroll") interactuo.current = true;
    };
    const eventos = ["keydown", "pointerdown", "scroll"] as const;
    for (const e of eventos) window.addEventListener(e, actividad, { passive: true, capture: true });
    const reloj = window.setInterval(() => {
      const a = ahora.current;
      const t = Date.now();
      // encogida (arriba de otra sección) la lista no se ve: ahí NOVA no habla sola
      const visible = document.visibilityState === "visible" && !!listRef.current && listRef.current.offsetParent !== null;
      // En vivo: saluda al primer toque y luego dice una frase cada 3 min si el cliente está quieto
      const hablaVivo = debeHablarVivo({
        vivo: a.vivo,
        interactuo: interactuo.current,
        bienvenidaVisible: visible && a.vacio,
        hablando: !!vozRef.current?.hablando(),
        ocupado: a.streaming || a.micActivo || !!a.interim || !!a.input.trim(),
        yaSaludo: yaSaludo.current,
        desdeUltimaVozMs: t - ultimaVozVivo.current,
        inactivoMs: t - ultimaActividad.current,
      });
      if (hablaVivo) decirFrase(a.fraseIdx, yaSaludo.current ? null : a.hola);
      if (a.sugerencia || !a.sugerenciasOn) return;
      const ok = debeSugerir({
        inactivoMs: t - ultimaActividad.current,
        desdeUltimaMs: t - ultimaSugerencia.current,
        escribiendo: a.micActivo || !!a.interim,
        transmitiendo: a.streaming,
        visible,
        textoEnCaja: !!a.input.trim(),
      });
      if (!ok) return;
      const lista = SUGERENCIAS(a.cuenta, a.marca);
      const vistas = leerVistas();
      const s = siguienteSugerencia(lista, vistas);
      if (!s) return;
      // si ya las vio todas, se vuelve a empezar la cuenta
      const todas = lista.every((x) => vistas.includes(x.id));
      guardarVistas(todas ? [s.id] : [...vistas, s.id]);
      ultimaSugerencia.current = t;
      setSugerencia(s);
      // Con «NOVA habla», la lee en voz alta (nunca antes de que el cliente haya tocado algo en esta visita)
      // y nunca interrumpe una respuesta que esté sonando
      if (vozActual.current.habla && interactuo.current && !vozRef.current?.hablando()) {
        hablar(tr(s.texto));
        leyendoSugerencia.current = true;
      }
    }, 5000);
    return () => {
      window.clearInterval(reloj);
      for (const e of eventos) window.removeEventListener(e, actividad, { capture: true });
    };
  }, []);

  // La frase de bienvenida cambia cada 8 s (no mientras NOVA la está leyendo ni con la app escondida)
  useEffect(() => {
    const reloj = window.setInterval(() => {
      if (fraseSonando.current || document.visibilityState !== "visible" || !ahora.current.vacio) return;
      setFraseIdx((i) => (i + 1) % FRASES_VIVO.length);
    }, CAMBIO_FRASE_MS);
    return () => window.clearInterval(reloj);
  }, []);

  const saveMessages = (id: string, msgs: Msg[], title?: string) =>
    setChats((all) => {
      const exists = all.some((c) => c.id === id);
      const next = exists
        ? all.map((c) => (c.id === id ? { ...c, messages: msgs, updated: Date.now(), title: title || c.title } : c))
        : [{ id, title: title || "Conversación", messages: msgs, updated: Date.now() }, ...all];
      return next.sort((a, b) => b.updated - a.updated).slice(0, 30);
    });

  // atajo: el botón de inicio que lo pidió («studio», «plan», «comercial», «ideas»), para elegir el modelo
  // ---------- Imágenes dentro del chat ----------
  const completas = useRef(new Map<string, string>()); // la imagen completa de esta visita (la conversación guarda la miniatura)
  const [grande, setGrande] = useState<string | null>(null);
  const ponerImagen = (chatId: string, lugar: number, imagen: ImagenChat) =>
    setChats((all) => all.map((c) => (c.id === chatId ? { ...c, messages: c.messages.map((m, i) => (i === lugar && m.role === "assistant" ? { ...m, imagen } : m)) } : c)));
  // Pide una imagen nueva (cuenta como una imagen del plan). references: fotos que el creador usa de referencia
  async function pedirImagenNueva(prompt: string, references: string[]): Promise<string> {
    const cf = settings.imageProvider === "cloudflare";
    const res = await fetch("/api/image", {
      method: "POST",
      headers: cf ? { "content-type": "application/json", ...cfHeaders } : { "content-type": "application/json", "x-replicate-key": settings.replicateKey },
      body: JSON.stringify({
        prompt,
        aspectRatio: "1:1",
        count: 1,
        provider: settings.imageProvider,
        model: cf ? settings.cfImageModel : settings.imageModel,
        refModel: settings.cfRefModel,
        editModel: settings.editModel,
        references,
      }),
    });
    const data = await res.json().catch(() => ({}));
    const url: string | undefined = Array.isArray(data?.urls) ? data.urls[0] : undefined;
    if (!res.ok || !url) throw new Error(data?.error || `Error ${res.status}`);
    return url;
  }
  // La imagen ya hecha: se guarda completa para esta visita y en la Galería, y se muestra en ese mensaje
  async function terminarImagen(chatId: string, lugar: number, base: ImagenChat, url: string) {
    const sola = await toDataUrl(url);
    // Con su logo: se dibuja el logo real de Mi marca (gratis, en el navegador). Si no se puede, queda la imagen sola
    const completa = base.conLogo && brand.logo ? await ponerLogo(sola, brand.logo).catch(() => sola) : sola;
    completas.current.set(base.id, completa);
    onGuardarImagen?.(completa, base.prompt);
    const mini = await dataUrlReducida(completa, LADO_MINI, 0.8).catch(() => completa);
    ponerImagen(chatId, lugar, { ...base, estado: "lista", mini, error: undefined, sinReintento: undefined });
  }
  // Crea la imagen desde su descripción
  async function crearImagen(chatId: string, lugar: number, base: ImagenChat) {
    ponerImagen(chatId, lugar, { ...base, estado: "creando", error: undefined });
    try {
      await terminarImagen(chatId, lugar, base, await pedirImagenNueva(base.prompt, []));
    } catch (e) {
      ponerImagen(chatId, lugar, { ...base, estado: "error", error: friendlyError((e as Error).message) });
    }
  }
  // ---------- NOVA usa tu foto (lib/nova-foto.ts) ----------
  // La foto con la que NOVA puede trabajar: la última imagen de la conversación que se tenga completa en esta visita
  // (una foto adjunta o un resultado). null si no hay (por ejemplo, después de recargar la app).
  const referencia = (msgs: Msg[]): string | null => {
    for (let i = msgs.length - 1; i >= 0; i--) {
      const m = msgs[i];
      const id = m.role === "user" ? m.fotoId : m.imagen?.estado === "lista" ? m.imagen.id : undefined;
      const completa = id ? completas.current.get(id) : undefined;
      if (completa) return completa;
    }
    return null;
  };
  // Hace con la foto `ref` lo que pide base.accion: adaptarla o mejorarla (/api/editar) o una idea nueva con ella de
  // referencia (/api/image). Cuenta 1 imagen del plan; si no sale, el servidor la devuelve.
  async function hacerConFoto(chatId: string, lugar: number, base: ImagenChat, ref: string) {
    const accion = base.accion;
    if (!accion) return;
    ponerImagen(chatId, lugar, { ...base, estado: "creando", error: undefined, sinReintento: undefined });
    try {
      let url: string;
      if (accion.tipo === "idea") {
        url = await pedirImagenNueva(accion.prompt, [await dataUrlReducida(ref, settings.imageProvider === "cloudflare" ? 500 : 1280)]);
      } else {
        const r = await pedirEdicion(ref, accion.tipo === "mejorar" ? PEDIDO_MEJORAR : accion.pedido, cfHeaders);
        if (!r.url) {
          const aviso = avisoDeEdicion(r.codigo, r.error);
          ponerImagen(chatId, lugar, { ...base, estado: "error", error: aviso.texto, sinReintento: !aviso.reintentar });
          return;
        }
        url = r.url;
      }
      await terminarImagen(chatId, lugar, base, url);
    } catch (e) {
      ponerImagen(chatId, lugar, { ...base, estado: "error", error: friendlyError((e as Error).message) });
    }
  }
  const SIN_FOTO = "Adjunta la foto otra vez para trabajar con ella.";
  // «Intentar otra vez» y «Otra versión»: una imagen que salió de la foto se rehace con la foto que había antes de ella
  const rehacerImagen = (lugar: number, im: ImagenChat) => {
    if (!im.accion) return void crearImagen(currentId, lugar, im);
    const ref = referencia(messages.slice(0, lugar));
    if (!ref) return ponerImagen(currentId, lugar, { ...im, estado: "error", error: tr(SIN_FOTO), sinReintento: true });
    void hacerConFoto(currentId, lugar, im, ref);
  };
  // El botón «Mejorar calidad»: no hace falta preguntarle a NOVA, se hace directo
  const mejorarDirecto = () => {
    const ref = referencia(messages);
    if (!ref || streaming || !currentId) return;
    const imagen: ImagenChat = { estado: "creando", prompt: tr("Mejorar calidad"), id: newId(), accion: { tipo: "mejorar" } };
    const msgs: Msg[] = [...messages, { role: "user", content: tr("Mejora la calidad de mi foto") }, { role: "assistant", content: tr("Va, mejoro la calidad de tu foto."), imagen }];
    saveMessages(currentId, msgs);
    void hacerConFoto(currentId, msgs.length - 1, imagen, ref);
  };
  const imagenDe = (im: ImagenChat) => completas.current.get(im.id) ?? im.mini ?? "";
  const descargarImagen = (im: ImagenChat) => {
    const a = document.createElement("a");
    a.href = imagenDe(im);
    a.download = "innovationtech-imagen.jpg";
    a.click();
  };

  // conversar: el mensaje viene de la plática por voz (respuesta corta, rápida y siempre en voz alta)
  // ---------- Voz de ida y vuelta con el Director (lib/puente-video.ts) ----------
  // Lo que el Director hizo, preguntó o no pudo hacer con una orden de NOVA queda en el chat y, en la plática por
  // voz, NOVA lo dice. Si preguntó antes de gastar, la siguiente respuesta corta («sí» / «no») se le entrega tal cual.
  const esperaSiNo = useRef(false);
  const decir = useRef(hablar);
  decir.current = hablar;
  const charla = useRef({ id: currentId, messages });
  charla.current = { id: currentId, messages };
  // Agrega texto de NOVA al final de la conversación (se une a su último mensaje, para no dejar dos seguidos)
  const agregarDeNova = (texto: string, antes: Msg[] = [], extra: Partial<Msg> = {}) => {
    const { id, messages: m } = charla.current;
    if (!id) return;
    const base = [...m, ...antes];
    const ultimo = base[base.length - 1];
    const siguiente = ultimo?.role === "assistant" && !ultimo.imagen ? [...base.slice(0, -1), { ...ultimo, content: `${ultimo.content}\n\n${texto}`.trim(), ...extra }] : [...base, { role: "assistant" as const, content: texto, ...extra }];
    saveMessages(id, siguiente);
    charla.current = { id, messages: siguiente }; // dos avisos seguidos del Director no se pisan
  };
  // Video desde cualquier pantalla: los videos terminados de esta visita (la conversación solo guarda que hubo uno)
  const videosListos = useRef(new Map<string, string>());
  // Cuántos mensajes más llevan el estado del video aunque no lo nombren («más corto», «otra música»)
  const videoEnCurso = useRef(0);
  const dichoPorPersona = useRef<{ t: number; texto: string }[]>([]); // lo dicho a NOVA en vivo, reciente
  // El estado real del video pedido a NOVA: con esto contesta «¿dónde está mi video?» sin inventar (lib/nova-video.ts)
  const estadoVideo = useRef<EstadoVideoNova>("nada");
  const [avanceVideo, setAvanceVideo] = useState<{ texto: string; progreso?: number } | null>(null);
  const fraseCosto = useRef("");
  useEffect(
    () =>
      escucharDirector((e) => {
        // El avance no es un mensaje: es la línea de estado mientras se arma y graba el video
        if (e.tipo === "avance") return setAvanceVideo({ texto: e.texto, progreso: e.progreso });
        setAvanceVideo(e.tipo === "hecho" && e.grabando ? { texto: "Preparando tu video…" } : null);
        esperaSiNo.current = e.tipo === "costo";
        videoEnCurso.current = 2;
        estadoVideo.current = estadoTrasAviso(e);
        const frase = tr(fraseDelDirector(e));
        if (e.tipo === "costo") fraseCosto.current = frase;
        // En vivo (cerebro nuevo): NOVA recibe el aviso y lo cuenta con su propia voz
        if (liveRef.current.enVoz) liveRef.current.avisar(avisoParaLive(e, frase));
        if (e.tipo === "video") {
          const idVideo = newId();
          videosListos.current.set(idVideo, e.url);
          agregarDeNova(frase, [], { video: { id: idVideo, nombre: e.nombre } });
        } else agregarDeNova(e.tipo === "costo" && e.guion ? `${e.guion}\n\n${frase}` : frase); // el guion gráfico queda escrito; en voz solo va la frase
        if (puedeHablar(conv.current)) decir.current(frase);
      }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  // Las herramientas de NOVA (se definen más abajo): el modelo de respaldo usa las mismas que el cerebro en vivo
  const herramientaLiveRef = useRef<(nombre: string, args: Record<string, unknown>) => Promise<Record<string, unknown>>>(async () => ({ error: "Las herramientas aún no están listas." }));
  async function send(text: string, base?: Msg[], atajo?: string, conversar = false) {
    if (streaming || viendoFoto) return;
    if (fraseSonando.current) callar(); // la bienvenida se calla en cuanto empieza la conversación
    let content = text.trim();
    // El Director preguntó antes de gastar: un «sí» o un «no» corto se le entrega directo, sin pasar por la IA
    // Lo que la persona dijo queda escrito y NOVA contesta con una frase fija, sin pasar por la IA
    const contestarSinIa = (frase?: string) => {
      const { id, messages: m } = charla.current;
      if (id) saveMessages(id, [...m, { role: "user", content }]);
      charla.current = { id, messages: [...m, { role: "user", content }] };
      setInput("");
      if (!frase) return;
      agregarDeNova(frase);
      if (puedeHablar(conv.current)) decir.current(frase);
    };
    // La pregunta de costo sigue en pie hasta que se conteste: otra frase en medio no la borra
    if (esperaSiNo.current && !base && !foto) {
      const r = respuestaDeConfirmacion(content);
      if (r) {
        esperaSiNo.current = false;
        if (r === "si") estadoVideo.current = "pedido";
        contestarSinIa();
        if (!responderAlDirector(r === "si")) agregarDeNova(tr("Ya no hay nada pendiente por confirmar."));
        return;
      }
    }
    // «Revísate», «haz un autoanálisis»: NOVA revisa su propio estado con reglas, sin gastar IA
    if (!base && !foto && pideAutoanalisis(content)) {
      if (!charla.current.id) {
        const idNuevo = newId();
        setCurrentId(idNuevo);
        charla.current = { id: idNuevo, messages: [] };
      }
      contestarSinIa();
      const reporte = await autoanalisisRef.current();
      agregarDeNova(reporte);
      if (puedeHablar(conv.current)) decir.current(reporte.split("\n")[0]);
      return;
    }
    // «Graba mi voz», «graba la pantalla», «deja de grabar»: la grabadora se maneja sin IA
    const deGrabar = !base && !foto ? ordenDeGrabar(content) : null;
    if (deGrabar) {
      if (!charla.current.id) {
        const idNuevo = newId();
        setCurrentId(idNuevo);
        charla.current = { id: idNuevo, messages: [] };
      }
      if (deGrabar === "detener") {
        contestarSinIa(grabadora.grabando ? undefined : tr("No hay ninguna grabación en curso."));
        return grabadora.detener();
      }
      if (grabadora.grabando) return contestarSinIa(tr("Ya estoy grabando. Di «deja de grabar» o toca «Detener» para guardar."));
      // La pantalla solo se puede compartir con un toque: si el pedido llegó por voz, se muestra el botón
      const conToque = (navigator as Navigator & { userActivation?: { isActive: boolean } }).userActivation?.isActive !== false;
      if (deGrabar === "pantalla" && !conToque) {
        contestarSinIa(tr("Va. Toca «Empezar a grabar» para elegir qué pantalla compartir."));
        return setPideGrabar("pantalla");
      }
      if (deGrabar === "camara") {
        const encendida = liveRef.current.camara;
        contestarSinIa(tr(encendida ? "Va, empiezo a grabar video con la cámara." : "Enciende la cámara de NOVA para grabar video: toca «Cámara» y luego «Grabar video»."));
        return encendida ? grabar("camara") : undefined;
      }
      contestarSinIa(tr(deGrabar === "voz" ? "Va, empiezo a grabar tu voz." : "Va, elige qué pantalla compartir y empiezo a grabar."));
      return grabar(deGrabar);
    }
    // «¿Dónde está mi video?», «sigo esperando», «quiero verlo»: se contesta con el estado real, nunca inventado
    if (!base && !foto && charla.current.id && preguntaPorElVideo(content) && (estadoVideo.current !== "nada" || videoEnCurso.current > 0 || hablaDeVideo(content))) {
      return contestarSinIa(tr(respuestaDeEstado(estadoVideo.current, fraseCosto.current)));
    }
    let fotoMini: string | undefined; // la foto adjunta, en chiquito, para verla en el chat
    let fotoId: string | undefined; // la foto completa queda en la memoria de esta visita, para que NOVA trabaje con ella
    // Con una foto adjunta, NOVA primero la ve y lo que vio viaja con el mensaje (lib/foto-contexto.ts)
    if (foto && !base) {
      setViendoFoto(true);
      setError("");
      const visto = await pedirDescripciones([foto], cfHeaders, undefined, true); // el análisis, no la frase corta
      setViendoFoto(false);
      const descripcion = visto.descripciones[0];
      if (!descripcion) setAvisoFoto(visto.error || "No pude ver la foto.");
      content = mensajeConFoto(content, descripcion);
      fotoMini = await dataUrlReducida(foto, LADO_MINI, 0.8).catch(() => undefined);
      fotoId = newId();
      completas.current.set(fotoId, foto);
      setFoto(null);
    }
    if (!content) return;
    ultimaActividad.current = Date.now();
    callar(); // una respuesta nueva: lo que estaba sonando se calla
    setSugerencia(null);
    setError("");
    setPicker(null);
    const id = currentId && chat ? currentId : newId();
    if (id !== currentId) setCurrentId(id);
    // «Otra respuesta» vuelve a mandar el mismo mensaje: conserva la foto que traía
    const previo = base ? messages[base.length] : undefined;
    if (!fotoId && previo?.role === "user" && previo.content === content) {
      fotoMini = previo.foto;
      fotoId = previo.fotoId;
    }
    const history: Msg[] = [...(base ?? messages), { role: "user", content, ...(fotoMini ? { foto: fotoMini } : {}), ...(fotoId ? { fotoId } : {}) }];
    const ref = referencia(history); // la foto con la que NOVA puede trabajar en este turno
    // Una sola NOVA: el mensaje escrito o dictado lo contesta el mismo cerebro de «En vivo». «Otra respuesta» y la
    // plática de voz de respaldo siguen con el modelo anterior, igual que cuando el cerebro nuevo no está disponible.
    if (!base && !conversar && Date.now() - sinGeminiDesde.current > DESCANSO_GEMINI_MS) {
      saveMessages(id, history);
      charla.current = { id, messages: history };
      setInput("");
      const lista = liveRef.current.activa || (await liveRef.current.iniciar({ voz: false, bocina: habla }));
      if (lista) {
        const completa = fotoId ? completas.current.get(fotoId) : undefined;
        if (completa) liveRef.current.mostrar(await dataUrlReducida(completa, 768, 0.8).catch(() => completa), false);
        if (liveRef.current.escribir(content)) return;
      }
      sinGeminiDesde.current = Date.now(); // no se pudo: sigue abajo con el modelo de respaldo
    }
    // «NOVA ve tu video»: en el Editor avanzado viaja el estado del video abierto y lo que la revisión le encontró
    // Desde cualquier otra pantalla, lo de video viaja solo si el mensaje trata de un video (lib/nova-video.ts)
    const abierto = proyectoAbierto();
    const enCurso = videoEnCurso.current > 0 || estadoVideo.current === "pedido" || estadoVideo.current === "costo" || estadoVideo.current === "trabajando";
    const vid = videoParaNova({ seccion, pregunta: content, enCurso, proyecto: abierto });
    if (videoEnCurso.current > 0) videoEnCurso.current--;
    const proyecto = vid.video ? abierto : null;
    const title = base ?? messages.length ? undefined : titleOf(content);
    saveMessages(id, [...history, { role: "assistant", content: "" }], title);
    setInput("");
    setStreaming(true);
    const ctrl = new AbortController();
    abort.current = ctrl;
    let out = "";
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        signal: ctrl.signal,
        headers:
          settings.textProvider === "cloudflare"
            ? { "content-type": "application/json", ...cfHeaders }
            : { "content-type": "application/json", "x-anthropic-key": settings.anthropicKey },
        body: JSON.stringify({
          // Solo viaja el texto (sin fotos ni imágenes). De una imagen que NOVA creó viaja su descripción, para poder pedirle cambios
          messages: history.map((m) => ({ role: m.role, content: m.imagen ? `${m.content}\n(Imagen que creaste: ${m.imagen.prompt})` : m.content })),
          brand: brandContext(brand),
          provider: settings.textProvider,
          model: settings.textProvider === "cloudflare" ? settings.cfTextModel : settings.textModel,
          nova: { cuenta: cuentaParaNova(valorCuenta), ...(atajo ? { atajo } : {}), ...(seccion ? { seccion } : {}), ...(conversar ? { conversar: true } : {}), ...(ref ? { foto: true } : {}), ...(brand.logo ? { logo: true } : {}), ...(vid.video ? { video: vid.video } : {}), ...(vid.crearVideo ? { crearVideo: true } : {}), ...(vid.video || vid.crearVideo ? { videoEstado: estadoVideo.current } : {}) },
        }),
      });
      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || `Error ${res.status}`);
      }
      const reader = res.body.getReader();
      const dec = new TextDecoder();
      let dichoHasta = -1; // plática por voz: hasta dónde de la respuesta ya se mandó a la voz
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        out += dec.decode(value, { stream: true });
        saveMessages(id, [...history, { role: "assistant", content: out }]);
        // En la plática, NOVA empieza a hablar con la primera oración completa, sin esperar el resto
        if (conversar && dichoHasta < 0 && puedeHablar(conv.current)) {
          const listo = listoParaDecir(sinOrden(sinAcciones(out)));
          if (listo) {
            dichoHasta = listo.corte;
            hablar(listo.decir);
          }
        }
      }
      if (!out.trim()) throw new Error("La IA no respondió. Intenta de nuevo.");
      // ¿Pidió una imagen? La etiqueta se quita de lo que se guarda, se muestra y se lee; la imagen se crea aquí mismo
      // ¿Pidió trabajar con la foto? (EDITAR FOTO / MEJORAR FOTO / IDEA CON FOTO). Manda sobre «CREAR IMAGEN:»
      // ¿Le pasó una orden al Director? Se quita de lo que se ve y se entrega al terminar
      const ordenDir = vid.video || vid.crearVideo ? ordenPedida(out) : null;
      const hazlo = proyecto ? botonesDeRevision({ pregunta: content, respuesta: out, hallazgos: proyecto.hallazgos }) : [];
      if (ordenPedida(out)) {
        out = sinOrden(out) || tr("Va.");
        saveMessages(id, [...history, { role: "assistant", content: out }]);
      } else if (hazlo.length) saveMessages(id, [...history, { role: "assistant", content: out, hazlo }]);
      const accion = accionDeFoto(out);
      // Candado: con la foto sola (sin texto de la persona) no se ejecuta ni se crea nada; se muestran las opciones
      const fotoSola = esFotoSola(content);
      const decision = queHacer(accion, !!ref, fotoSola);
      const pedido = decision === "nada" && !fotoSola ? imagenPedida(out) : null;
      // ¿Con su logo? Lo pidió ahora, o la imagen anterior ya lo llevaba y no pidió quitarlo
      // ¿Pidió una herramienta de Studio (clima, abrir una sección…)? Solo si no pidió ya una imagen, una foto o un video
      const usar = decision === "nada" && !pedido && !ordenDir && !fotoSola ? herramientaPedida(out) : null;
      const conLogo = !!brand.logo && llevaLogo({ pedido: content, anteriorConLogo: [...history].reverse().find((m) => m.imagen)?.imagen?.conLogo });
      // Al crear o editar una imagen, en el chat queda solo una confirmación corta (ejecución directa)
      const editaFoto = decision === "ejecutar" && accion?.tipo !== "idea";
      let limpio = pedido || decision === "ejecutar" ? tr(textoAlActuar(out, editaFoto ? "editar" : "crear")) : sinAcciones(out) || out;
      if (fotoSola && (accion || imagenPedida(out))) {
        // NOVA quiso actuar por su cuenta: se guarda solo lo que dijo y la persona elige con los botones
        limpio = sinAcciones(out) || tr("¿Qué quieres hacer con tu foto?");
        out = limpio;
        saveMessages(id, [...history, { role: "assistant", content: out }]);
      } else if (decision === "pedir-foto") {
        // Ya no se tiene la foto completa (se recargó la app): no se ejecuta ni se cobra nada
        limpio = `${sinAcciones(out)} ${tr(SIN_FOTO)}`.trim();
        out = limpio;
        saveMessages(id, [...history, { role: "assistant", content: out }]);
      } else if (decision === "ejecutar" && accion && ref) {
        out = limpio;
        const imagen: ImagenChat = { estado: "creando", prompt: accion.tipo === "editar" ? accion.pedido : accion.tipo === "idea" ? accion.prompt : tr("Mejorar calidad"), id: newId(), accion, ...(conLogo && accion.tipo === "idea" ? { conLogo } : {}) };
        saveMessages(id, [...history, { role: "assistant", content: out, imagen }]);
        void hacerConFoto(id, history.length, imagen, ref);
      } else if (pedido) {
        out = limpio;
        const imagen: ImagenChat = { estado: "creando", prompt: pedido, id: newId(), ...(conLogo ? { conLogo } : {}) };
        saveMessages(id, [...history, { role: "assistant", content: out, imagen }]);
        void crearImagen(id, history.length, imagen);
      }
      if (usar) {
        // Una sola caja de herramientas (lib/nova-herramientas.ts): el respaldo usa la MISMA que el cerebro en vivo
        out = sinAcciones(out) || tr("Va.");
        limpio = out;
        const conVa: Msg[] = [...history, { role: "assistant", content: out }];
        saveMessages(id, conVa);
        charla.current = { id, messages: conVa };
        const resultado = await herramientaLiveRef.current(usar.nombre, usar.args);
        if (HERRAMIENTAS_RESPALDO[usar.nombre].resultado) {
          // El resultado vuelve a NOVA (no se ve en el chat) y su respuesta toma el lugar del «Va.»
          const res2 = await fetch("/api/chat", {
            method: "POST",
            signal: ctrl.signal,
            headers:
              settings.textProvider === "cloudflare"
                ? { "content-type": "application/json", ...cfHeaders }
                : { "content-type": "application/json", "x-anthropic-key": settings.anthropicKey },
            body: JSON.stringify({
              messages: [...history.map((m) => ({ role: m.role, content: m.content })), { role: "assistant", content: out }, { role: "user", content: mensajeResultado(usar.nombre, resultado) }],
              brand: brandContext(brand),
              provider: settings.textProvider,
              model: settings.textProvider === "cloudflare" ? settings.cfTextModel : settings.textModel,
              nova: { cuenta: cuentaParaNova(valorCuenta), ...(seccion ? { seccion } : {}), ...(conversar ? { conversar: true } : {}) },
            }),
          });
          if (!res2.ok || !res2.body) {
            const data = await res2.json().catch(() => ({}));
            throw new Error(data.error || `Error ${res2.status}`);
          }
          const lector = res2.body.getReader();
          let dicho = "";
          for (;;) {
            const { done, value } = await lector.read();
            if (done) break;
            dicho += dec.decode(value, { stream: true });
            saveMessages(id, [...history, { role: "assistant", content: dicho }]);
          }
          out = sinAcciones(dicho) || (typeof resultado.error === "string" ? tr(resultado.error) : tr("No pude consultar eso. Intenta de nuevo."));
          limpio = out;
          saveMessages(id, [...history, { role: "assistant", content: out }]);
          if (dichoHasta >= 0) dichoHasta = 0; // ya dijo «Va.»: lo nuevo se agrega completo a la voz
        } else if (typeof resultado.error === "string") agregarDeNova(tr(resultado.error));
      }
      if (ordenDir) {
        videoEnCurso.current = 2;
        // Ocupado con otra cosa: se dice aquí, porque desde otra pantalla no se ve la caja del Director
        if (ordenarAlDirector(ordenDir)) estadoVideo.current = "pedido";
        else setTimeout(() => agregarDeNova(tr("El editor de video está ocupado. Pídemelo otra vez en un momento.")), 50);
      }
      if (conversar) {
        if (puedeHablar(conv.current)) {
          if (dichoHasta < 0) hablar(limpio);
          // Si ya iba hablando y terminó en una acción, no se agrega nada: el texto se cambió por la confirmación corta
          else if (!(pedido || decision === "ejecutar") && limpio.slice(dichoHasta).trim()) voz().agregar(limpio.slice(dichoHasta));
        }
      } else if (vozActual.current.habla && !document.hidden) hablar(limpio);
    } catch (e) {
      if ((e as Error).name === "AbortError") {
        if (!out.trim()) saveMessages(id, history);
      } else {
        saveMessages(id, out.trim() ? [...history, { role: "assistant", content: out }] : history);
        setError(friendlyError((e as Error).message));
      }
    } finally {
      setStreaming(false);
      abort.current = null;
    }
  }

  // ---------- NOVA en vivo (cerebro nuevo, a prueba): voz en tiempo real con herramientas (lib/nova-live.ts) ----------
  const [avisoLive, setAvisoLive] = useState("");
  // Ejecución directa: NOVA crea sin detenerse a preguntar el costo de imágenes y voz (el editor lo lee del puente)
  const [directa, setDirecta] = usePersistentState("nova:directa", true);
  useEffect(() => ponerDirecta(directa), [directa]);
  const [mas, setMas] = useState<string | null>(null); // qué «Más» está abierto (t = texto, i = imagen, v = video + lugar)
  const porQueSinLive = useRef(""); // el motivo real de la última vez que NOVA en vivo no conectó
  const camaraAlConectar = useRef(false); // «Cámara» tocada antes de empezar: se enciende en cuanto NOVA conecte
  const sinLive = useRef(false); // el cerebro nuevo no está disponible ahora: toca usar el respaldo
  const intentoVoz = useRef(false); // la conexión que se está abriendo es para hablar (no para un mensaje escrito)
  // Una sola NOVA: lo escrito también lo contesta el cerebro en tiempo real. Si falla, descansa 5 minutos y
  // contesta el de respaldo (el modelo anterior), para que el chat nunca se quede mudo.
  const sinGeminiDesde = useRef(0);
  const newChatRef = useRef<() => void>(() => {});
  const geminiRespondio = useRef(false); // el cerebro en vivo ya contestó en esta visita
  const DESCANSO_GEMINI_MS = 5 * 60_000;
  // Deja escrito en la conversación lo que se dijo o se hizo en vivo; devuelve dónde quedó
  // Plan Gratis (sin su propia cuenta de Cloudflare): pedir un video o una imagen no se queda en silencio.
  // Se escribe el aviso en el chat, con el botón de planes, y NOVA recibe qué decir (lib/gratis-aviso.ts).
  const gratisSin = (que: "video" | "imagen"): { error: string } | null => {
    const c = valorCuenta.activo && valorCuenta.cuenta && "efectivo" in valorCuenta.cuenta ? valorCuenta.cuenta : null;
    const aviso = c ? avisoGratis(c.efectivo?.plan, !!c.negocio?.iaPropia, que, c.negocio?.pruebaPagada !== undefined) : null;
    if (!aviso) return null;
    anotarLive({ role: "assistant", content: tr(aviso.enPantalla) });
    setAvisoPlan(true);
    return { error: aviso.paraNova };
  };
  const anotarLive = (m: Msg): { id: string; lugar: number } => {
    geminiRespondio.current = true; // llegó algo de la plática en vivo: el cerebro nuevo está respondiendo
    const id = charla.current.id || newId();
    if (id !== charla.current.id) setCurrentId(id);
    const previos = charla.current.messages;
    const ultimo = previos[previos.length - 1];
    // Dos frases seguidas de NOVA se juntan; un mensaje que trae imagen, video o grabación va siempre aparte
    const une = m.role === "assistant" && !m.imagen && !m.grabacion && ultimo?.role === "assistant" && !ultimo.imagen && !ultimo.video && !ultimo.grabacion;
    const sig = une ? [...previos.slice(0, -1), { ...ultimo, content: `${ultimo.content} ${m.content}`.trim() }] : [...previos, m];
    saveMessages(id, sig);
    charla.current = { id, messages: sig };
    return { id, lugar: sig.length - 1 };
  };
  // ---------- Grabadora de NOVA: nota de voz y grabación de pantalla, a la Galería (lib/grabadora.ts) ----------
  const grabaciones = useRef(new Map<string, string>()); // las de esta visita, para oírlas o verlas en el chat
  const [pideGrabar, setPideGrabar] = useState<TipoGrabacion | null>(null); // NOVA lo pidió por voz: falta el toque que da permiso
  const [avisoGraba, setAvisoGraba] = useState("");
  const grabadora = useGrabadora({
    alTerminar: ({ tipo, blob, segundos }) => {
      const titulo = tituloDeGrabacion(tipo, segundos);
      const idGrab = newId();
      grabaciones.current.set(idGrab, URL.createObjectURL(blob));
      onGuardarGrabacion?.(tipo, blob, titulo);
      anotarLive({ role: "assistant", content: `${tr(titulo)}. ${tr(tipo === "camara" ? "Quedó guardado en tu Galería." : "Quedó guardada en tu Galería.")}`, grabacion: { id: idGrab, tipo, nombre: nombreDeGrabacion(tipo, blob.type, new Date()) } });
      if (liveRef.current.enVoz) liveRef.current.avisar(`[Studio] ${titulo}. Quedó guardada en la Galería.`);
    },
    alFallar: (motivo) => {
      setAvisoGraba(motivo);
      if (liveRef.current.enVoz) liveRef.current.avisar(`[Studio] ${motivo}`);
    },
  });
  const grabandoCamaraRef = useRef(false);
  grabandoCamaraRef.current = grabadora.grabando === "camara";
  const grabar = (tipo: TipoGrabacion) => {
    setAvisoGraba("");
    // En el teléfono el navegador no graba la pantalla: se ofrece subir la que se hizo con la grabadora del teléfono
    if (tipo === "pantalla" && !puedeGrabarPantalla()) return setPideGrabar("pantalla");
    setPideGrabar(null);
    // El video de la cámara usa la cámara de NOVA ya encendida (y el micrófono de la plática)
    void grabadora.iniciar(tipo, tipo === "camara" ? liveRef.current.flujoDeCamara() : undefined);
  };
  // Subir a Studio una grabación de pantalla hecha fuera (con la grabadora del teléfono): queda en la Galería como las demás
  const archivoGrabacion = useRef<HTMLInputElement>(null);
  const subirGrabacion = (archivo: File | undefined) => {
    if (!archivo) return;
    const revision = revisarSubida(archivo);
    if (!revision.ok) return setAvisoGraba(revision.motivo);
    setPideGrabar(null);
    setAvisoGraba("");
    const titulo = tituloDeSubida(archivo.name);
    const idGrab = newId();
    grabaciones.current.set(idGrab, URL.createObjectURL(archivo));
    onGuardarGrabacion?.("pantalla", archivo, titulo);
    anotarLive({ role: "assistant", content: `${tr("Grabación de pantalla")}. ${tr("Quedó guardada en tu Galería.")}`, grabacion: { id: idGrab, tipo: "pantalla", nombre: archivo.name || nombreDeGrabacion("pantalla", archivo.type, new Date()) } });
    if (liveRef.current.enVoz) liveRef.current.avisar("[Studio] La grabación de pantalla que subió quedó guardada en la Galería.");
  };
  const sinPantalla = pideGrabar === "pantalla" && !puedeGrabarPantalla();
  const herramientaLive = async (nombre: string, args: Record<string, unknown>): Promise<Record<string, unknown>> => {
    // Candado de la foto sola: si la persona solo mandó la foto, NOVA pregunta antes de gastar una imagen
    if (nombre === "crear_imagen" || nombre === "usar_foto") {
      const ultimo = [...charla.current.messages].reverse().find((m) => m.role === "user");
      if (ultimo && esFotoSola(ultimo.content)) return { error: "La persona solo mandó la foto, sin decir qué quiere. Dile qué ves y pregúntale qué hacer con ella; no gastes nada todavía." };
    }
    if (nombre === "grabar") {
      const pedido = typeof args.tipo === "string" ? args.tipo.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "") : "";
      const tipo = pedido === "pantalla" ? "pantalla" : pedido === "voz" ? "voz" : pedido === "camara" ? "camara" : null;
      if (!tipo) return { error: "El tipo debe ser voz, pantalla o camara." };
      if (grabadora.grabando) return { error: "Ya hay una grabación en curso." };
      if (tipo === "camara") {
        // La cámara ya está encendida y con permiso: se empieza a grabar de una vez, sin otro toque
        if (!liveRef.current.camara) return { error: "La cámara está apagada. Dile que toque «Cámara» para encenderla y que lo pida otra vez." };
        grabar("camara");
        return { ok: true, nota: "Ya se está grabando el video con su cámara (máximo 2 minutos). Para terminar: «Detener y guardar» o que te lo pida; al guardarse llega un mensaje [Studio]." };
      }
      // El navegador solo deja empezar con un toque de la persona: se le muestra el botón
      setPideGrabar(tipo);
      if (tipo === "pantalla" && !puedeGrabarPantalla())
        return { ok: true, nota: "En este teléfono la página no puede grabar la pantalla. Dile que la grabe con la grabadora de su teléfono y que toque el botón «Subir grabación» que apareció para guardarla en Studio." };
      return { ok: true, nota: "En pantalla apareció el botón para empezar. Dile que lo toque; al terminar, llega un mensaje [Studio]." };
    }
    if (nombre === "dar_clima") {
      // La ciudad que nombró (coordenadas que da NOVA) o, si no nombró ninguna, la ubicación del aparato
      const dadas = limpiarCoordenadas(args.latitud, args.longitud);
      const c = dadas && !(dadas.lat === 0 && dadas.lon === 0) ? dadas : await ubicacionDelAparato();
      if (!c) return { error: "No se pudo saber dónde está la persona (no dio permiso de ubicación o su aparato no la tiene). Pregúntale de qué ciudad quiere el clima y llama otra vez a dar_clima con las coordenadas de esa ciudad." };
      try {
        const res = await fetch("/api/nova/clima", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(c) });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data?.ok) return { error: typeof data?.error === "string" ? data.error : "No se pudo consultar el clima." };
        const { ok: _ok, ...clima } = data;
        return { ok: true, clima, nota: "Dilo en una o dos frases y en el idioma de la persona (los textos vienen en inglés): temperatura en °F, cómo está el cielo y si va a llover. Si hay avisos, menciónalos. Da °C solo si lo pide. Si viene al caso, propón una idea de contenido para su negocio según el clima." };
      } catch {
        return { error: "No se pudo consultar el clima. Que lo intente de nuevo en un momento." };
      }
    }
    if (nombre === "detener_grabacion") {
      if (!grabadora.grabando) return { error: "No hay ninguna grabación en curso." };
      grabadora.detener();
      return { ok: true };
    }
    if (nombre === "crear_imagen") {
      const prompt = typeof args.descripcion === "string" ? args.descripcion.trim() : "";
      if (!prompt) return { error: "Falta la descripción de la imagen." };
      const sinPlan = gratisSin("imagen");
      if (sinPlan) return sinPlan;
      const conLogo = args.con_logo === true && !!brand.logo;
      const imagen: ImagenChat = { estado: "creando", prompt, id: newId(), ...(conLogo ? { conLogo } : {}) };
      const { id, lugar } = anotarLive({ role: "assistant", content: tr("Va, la estoy creando."), imagen });
      try {
        await terminarImagen(id, lugar, imagen, await pedirImagenNueva(prompt, []));
        return { ok: true, nota: conLogo ? "La imagen ya está en el chat y en la Galería, con su logo real abajo a la derecha." : args.con_logo === true ? "La imagen ya está en el chat y en la Galería, sin logo: todavía no ha subido su logo en Mi marca. Dile que lo suba ahí y Studio lo pondrá solo." : "La imagen ya está en el chat y en la Galería." };
      } catch (e) {
        const error = friendlyError((e as Error).message);
        ponerImagen(id, lugar, { ...imagen, estado: "error", error });
        return { error };
      }
    }
    if (nombre === "crear_video") {
      const pedido = typeof args.pedido === "string" ? args.pedido.trim() : "";
      if (!pedido) return { error: "Falta decir de qué trata el video." };
      const sinPlan = gratisSin("video");
      if (sinPlan) return sinPlan;
      videoEnCurso.current = 2;
      // Manda lo que la persona dijo: si pidió sus tomas o imágenes guardadas, así va aunque NOVA lo haya resumido distinto
      const dicho = dichoPorPersona.current.filter((d) => Date.now() - d.t < 180_000).map((d) => d.texto).join(" ");
      const tomada = ordenarAlDirector(pedidoConDuracion(pedidoConTomas(pedidoConGuardado(pedido, guardadoSegunLoDicho(dicho) ?? args.guardado), dicho), dicho));
      if (tomada) dichoPorPersona.current = [];
      if (tomada) estadoVideo.current = "pedido";
      return tomada ? { ok: true, nota: "El Director ya lo tiene. Su respuesta llega en un mensaje [Studio]." } : { error: "El editor de video está ocupado. Hay que pedirlo otra vez en un momento." };
    }
    if (nombre === "guardar_marca") {
      const datos = marcaDeBienvenida(args);
      if (!datos.name) return { error: "Falta el nombre del negocio o del canal." };
      if (!onGuardarMarca) return { error: "Aquí no se puede guardar la marca. Dile que la ponga en «Mi marca»." };
      onGuardarMarca(datos);
      return { ok: true, nota: "Ya quedó guardado en «Mi marca». El logo y los colores se ponen ahí mismo." };
    }
    if (nombre === "mostrar_texto") {
      const texto = typeof args.texto === "string" ? args.texto.trim() : "";
      if (!texto) return { error: "Falta el texto." };
      anotarLive({ role: "assistant", content: texto });
      return { ok: true, nota: "El texto ya está escrito en el chat, con botones para copiarlo." };
    }
    if (nombre === "usar_foto") {
      const tipo = accionFotoLive(args.accion);
      const pedido = typeof args.pedido === "string" ? args.pedido.trim() : "";
      const ref = referencia(charla.current.messages);
      if (!tipo) return { error: "La acción debe ser adaptar, mejorar o idea." };
      if (!ref) return { error: "No hay ninguna foto en esta conversación. Pídele a la persona que adjunte una con el botón «Crear con mi foto»." };
      if (tipo !== "mejorar" && !pedido) return { error: "Falta decir qué cambio o qué idea quiere." };
      const accion: AccionFoto = tipo === "mejorar" ? { tipo: "mejorar" } : tipo === "adaptar" ? { tipo: "editar", pedido } : { tipo: "idea", prompt: pedido };
      const imagen: ImagenChat = { estado: "creando", prompt: pedido || tr("Mejorar calidad"), id: newId(), accion };
      const { id, lugar } = anotarLive({ role: "assistant", content: tr("Va, trabajo en tu foto."), imagen });
      await hacerConFoto(id, lugar, imagen, ref);
      return { ok: true, nota: "El resultado está en el chat; si algo falló, ahí se ve el motivo." };
    }
    if (nombre === "revisar_nova") {
      const reporte = await autoanalisisRef.current();
      anotarLive({ role: "assistant", content: reporte });
      return { ok: true, nota: "El reporte completo ya está escrito en el chat. Dile solo el resumen en una o dos frases.", resumen: reporte.slice(0, 700) };
    }
    if (nombre === "nueva_conversacion") {
      newChatRef.current();
      return { ok: true, nota: "El chat quedó limpio. Salúdala y pregúntale qué quiere crear." };
    }
    if (nombre === "tomar_foto") {
      const r = await tomarFotoRef.current();
      return r.ok ? { ok: true, nota: "La foto quedó en el chat y en la Galería. Pregúntale qué quiere hacer con ella: adaptarla, mejorarla, una idea nueva (usar_foto) o un video (foto_a_video)." } : { error: r.motivo };
    }
    if (nombre === "foto_a_video") {
      const ref = referencia(charla.current.messages);
      if (!ref) return { error: "No hay ninguna foto en esta conversación. Dile que tome una con la cámara o que adjunte una." };
      if (!onImagenAVideo) return { error: "El editor de video no está disponible aquí." };
      onImagenAVideo(ref);
      return { ok: true, nota: "Se abrió el editor de video con la foto puesta. Dile que ahí puede agregar textos, música y voz, o volver contigo desde el menú." };
    }
    if (nombre === "ajustar_camara") {
      const ajuste = ajusteDeCamara(args);
      if (!ajuste) return { error: "Di qué cambiar: tamano (chica, mediana o grande), forma (normal, cuadrada o circular) o girar (true)." };
      if (!liveRef.current.camara) return { error: "La cámara está apagada. Dile que toque «Cámara» para encenderla." };
      if (ajuste.girar && grabandoCamaraRef.current) return { error: "Se está grabando video con la cámara: no se puede girar hasta que termine. Dile que detenga la grabación primero." };
      let sinOtra = false;
      if (ajuste.girar && !(await girarCamaraRef.current())) sinOtra = true;
      const { girar: _girar, ...resto } = ajuste;
      const v = Object.keys(resto).length ? ajustarCamara(resto) : vistaCamaraRef.current;
      if (sinOtra && !Object.keys(resto).length) return { error: SIN_OTRA_CAMARA };
      return { ok: true, nota: (sinOtra ? `${SIN_OTRA_CAMARA} ` : "") + `La cámara quedó ${v.tamano}, ${v.forma}, usando la de ${v.lado === "frente" ? "enfrente" : "atrás"}.` };
    }
    if (nombre === "abrir_seccion") {
      const seccion = seccionLive(args.seccion);
      if (!seccion || !onIr) return { error: "Esa sección no existe." };
      onIr(seccion);
      return { ok: true };
    }
    if (nombre === "cancelar_video") {
      esperaSiNo.current = false;
      return cancelarAlDirector() ? { ok: true, nota: "Se está deteniendo. [Studio] dirá qué pasó con las tomas." } : { ok: true, nota: "No había ningún video creándose en este momento: no hay nada que detener y no se está gastando nada. Díselo así." };
    }
    if (nombre === "responder_costo") {
      esperaSiNo.current = false;
      return responderAlDirector(args.aceptar === true) ? { ok: true } : { error: "Ya no hay nada pendiente por confirmar." };
    }
    return { error: `No existe la herramienta ${nombre}.` };
  };
  herramientaLiveRef.current = herramientaLive;
  const live = useNovaLive({
    pedir: async () => {
      const res = await fetch("/api/nova-live", {
        method: "POST",
        headers: { "content-type": "application/json", ...cfHeaders },
        body: JSON.stringify({
          brand: brandContext(brand),
          // lo último de la conversación, para que al abrir (o reabrir) la conexión NOVA siga el hilo
          // bienvenida: la marca está vacía (primera vez): NOVA ofrece conocer a la persona por voz
          nova: { cuenta: cuentaParaNova(valorCuenta), ...(seccion ? { seccion } : {}), ...(brand.logo ? { logo: true } : {}), ...(!brand.name.trim() && !brand.industry.trim() ? { bienvenida: true } : {}), antes: charla.current.messages.slice(-12, -1).map((m) => ({ role: m.role, content: m.content })) },
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data?.token !== "string") {
        sinLive.current = res.status === 503 || res.status === 429;
        throw new Error(friendlyError(data?.error || `Error ${res.status}`));
      }
      return { token: data.token, instrucciones: String(data.instrucciones || "") };
    },
    alDecir: (quien, texto) => {
      // Lo que la persona dijo en los últimos minutos, con sus propias palabras (para no depender de cómo lo resuma NOVA)
      if (quien === "persona") dichoPorPersona.current = [...dichoPorPersona.current.filter((d) => Date.now() - d.t < 180_000), { t: Date.now(), texto }];
      void anotarLive({ role: quien === "persona" ? "user" : "assistant", content: texto });
    },
    herramienta: herramientaLive,
    alTerminar: (motivo) => {
      setMicActivo(false);
      if (motivo) setAvisoLive(motivo);
      // Para el aviso de la cámara: por qué no hubo plática en vivo (sin cupo, o el motivo que dio la conexión)
      porQueSinLive.current = sinLive.current ? tr(motivoDeCamara("SinCupo")) : motivo ? `${tr(motivo)} ${tr("La cámara solo funciona mientras hablas en vivo con NOVA.")}` : "";
      // Respaldo: sin el cerebro nuevo (no configurado o sin cupo hoy), sigue la plática de voz de siempre
      if (sinLive.current && intentoVoz.current) {
        sinLive.current = false;
        iniciarConversar();
      }
      intentoVoz.current = false;
    },
    // Un mensaje escrito sin respuesta: el cerebro nuevo descansa unos minutos y ese mensaje lo contesta el de respaldo
    alPerder: (texto) => {
      sinGeminiDesde.current = Date.now();
      const m = charla.current.messages;
      const i = m.map((x) => x.role === "user" && x.content === texto).lastIndexOf(true);
      if (i >= 0) void sendRef.current(texto, m.slice(0, i));
    },
  });
  const liveRef = useRef(live);
  liveRef.current = live;
  // Una foto adjunta durante la plática en vivo: NOVA la ve al momento y queda lista para trabajar sobre ella
  useEffect(() => {
    if (!live.enVoz || !foto) return;
    const completa = foto;
    setFoto(null);
    void (async () => {
      const fotoId = newId();
      completas.current.set(fotoId, completa);
      const mini = await dataUrlReducida(completa, LADO_MINI, 0.8).catch(() => undefined);
      anotarLive({ role: "user", content: tr("Mira esta foto."), ...(mini ? { foto: mini } : {}), fotoId });
      liveRef.current.mostrar(await dataUrlReducida(completa, 768, 0.8).catch(() => completa));
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [live.enVoz, foto]);
  // Tomar una foto con la cámara de NOVA: se guarda en la Galería y queda en el chat como foto de la persona,
  // lista para que NOVA trabaje sobre ella (adaptarla, mejorarla, una idea nueva o llevarla al video)
  const tomarFoto = async (): Promise<{ ok: true } | { ok: false; motivo: string }> => {
    const el = liveRef.current.video.current;
    if (!liveRef.current.camara || !el) return { ok: false, motivo: "La cámara está apagada. Toca «Cámara» para encenderla." };
    const medida = medidaDeFoto(el.videoWidth, el.videoHeight);
    if (!medida) return { ok: false, motivo: "La cámara todavía no da imagen. Espera un segundo e inténtalo otra vez." };
    const lienzo = document.createElement("canvas");
    lienzo.width = medida.ancho;
    lienzo.height = medida.alto;
    lienzo.getContext("2d")?.drawImage(el, 0, 0, medida.ancho, medida.alto);
    const completa = lienzo.toDataURL("image/jpeg", 0.9);
    const fotoId = newId();
    completas.current.set(fotoId, completa);
    onGuardarImagen?.(completa, tituloDeFoto(new Date()));
    const mini = await dataUrlReducida(completa, LADO_MINI, 0.8).catch(() => undefined);
    anotarLive({ role: "user", content: tr("Foto tomada con la cámara."), ...(mini ? { foto: mini } : {}), fotoId });
    return { ok: true };
  };
  const tomarFotoRef = useRef(tomarFoto);
  tomarFotoRef.current = tomarFoto;
  const [avisoFotoCam, setAvisoFotoCam] = useState("");
  const botonFoto = async () => {
    const r = await tomarFoto();
    setAvisoFotoCam(r.ok ? tr("Foto guardada en tu Galería.") : tr(r.motivo));
    if (r.ok && liveRef.current.enVoz) liveRef.current.avisar("[Studio] La persona tomó una foto con su cámara; ya está en el chat y en la Galería. Pregúntale en una frase qué quiere hacer con ella.");
    setTimeout(() => setAvisoFotoCam(""), 4000);
  };
  // «Cámara»: si aún no hablan en vivo, empieza la conversación y enciende la cámara en cuanto conecte
  // ---------- Autoanálisis de NOVA: junta su estado real y lo revisa con reglas (lib/nova-revision.ts) ----------
  const cuentaUso = valorCuenta.activo && valorCuenta.cuenta && "limites" in valorCuenta.cuenta ? (valorCuenta.cuenta as Parameters<typeof usoDelPlan>[0]) : null;
  const datosBase = {
    quedan: { imagenes: quedanDe(cuentaUso, "imagenes"), voces: quedanDe(cuentaUso, "voces"), tomas_ia: quedanDe(cuentaUso, "tomas_ia") },
    marca: { nombre: !!brand.name.trim(), giro: !!brand.industry.trim(), publico: !!brand.audience.trim(), tono: !!brand.tone.trim(), logo: !!brand.logo },
    videos: (galeria ?? []).filter((i) => i.kind === "video").length,
    imagenes: (galeria ?? []).filter((i) => i.kind === "imagen").length,
  };
  const datosBaseRef = useRef(datosBase);
  datosBaseRef.current = datosBase;
  const sesionRef = useRef(true);
  sesionRef.current = !valorCuenta.activo || !!valorCuenta.cuenta?.usuario; // con las cuentas apagadas no hace falta sesión
  const autoanalisis = async (): Promise<string> => {
    const permiso = async (nombre: "microphone" | "camera"): Promise<Permiso> => {
      if (!navigator.mediaDevices?.getUserMedia) return "no_hay";
      try {
        const p = await navigator.permissions.query({ name: nombre as PermissionName });
        return p.state === "granted" ? "permitido" : p.state === "denied" ? "negado" : "sin_preguntar";
      } catch {
        return "sin_preguntar"; // este navegador no dice el estado del permiso: se sabrá al usarlo
      }
    };
    const enDescanso = sinGeminiDesde.current > 0 && Date.now() - sinGeminiDesde.current < DESCANSO_GEMINI_MS;
    const hallazgos = revisarNova({
      ...datosBaseRef.current,
      sesion: sesionRef.current,
      gemini: enDescanso ? "descanso" : geminiRespondio.current || liveRef.current.activa ? "bien" : "sin_probar",
      microfono: await permiso("microphone"),
      camara: await permiso("camera"),
      grabaPantalla: puedeGrabarPantalla(),
    });
    // En el teléfono aparece de una vez el botón «Subir grabación», para que se vea de cuál botón se habla
    if (!puedeGrabarPantalla()) setPideGrabar("pantalla");
    return resumenDeRevision(hallazgos);
  };
  const autoanalisisRef = useRef(autoanalisis);
  autoanalisisRef.current = autoanalisis;
  // La vista de la cámara (tamaño, cuadrada, cuál cámara): la cambian los botones del panel y NOVA por voz
  const [vistaGuardada, setVistaCamara] = usePersistentState<VistaCamara>("nova:camara", VISTA_INICIAL);
  const vistaCamara = vistaValida(vistaGuardada);
  const vistaCamaraRef = useRef(vistaCamara);
  vistaCamaraRef.current = vistaCamara;
  const ajustarCamara = (pedido: AjusteCamara): VistaCamara => {
    // Mientras se graba video no se gira: cambiar de cámara cortaría la grabación
    const a = grabandoCamaraRef.current ? { ...pedido, girar: false } : pedido;
    const v = aplicarAjuste(vistaCamaraRef.current, a);
    vistaCamaraRef.current = v;
    setVistaCamara(v);
    void liveRef.current.ponerLadoCamara(v.lado);
    return v;
  };
  // Girar la cámara: solo si el aparato tiene otra; si no, se dice en vez de aparentar que giró
  const SIN_OTRA_CAMARA = "Este aparato solo tiene una cámara: no hay otra a la cual girar.";
  const girarCamara = async (): Promise<boolean> => {
    if (grabandoCamaraRef.current) return false;
    const lista = await navigator.mediaDevices?.enumerateDevices?.().catch(() => []);
    if (!hayOtraCamara(lista ?? [])) return false;
    ajustarCamara({ girar: true });
    return true;
  };
  const girarCamaraRef = useRef(girarCamara);
  girarCamaraRef.current = girarCamara;
  const alternarCamaraLive = () => {
    if (live.enVoz) return void live.alternarCamara(vistaCamaraRef.current.lado);
    camaraAlConectar.current = true;
    alternarLive();
  };
  useEffect(() => {
    if (live.estado === "apagada" && camaraAlConectar.current) {
      // Tocó «Cámara» pero la plática en vivo no llegó a conectar: se dice, en vez de quedarse sin hacer nada
      camaraAlConectar.current = false;
      setAvisoFotoCam(porQueSinLive.current || tr(motivoDeCamara("SinNova")));
      setTimeout(() => setAvisoFotoCam(""), 12000);
    }
    // La cámara se enciende en cuanto hay plática de voz: recién conectada, o la escrita que pasó a voz
    // (esa ya estaba «escuchando», así que también hay que mirar enVoz)
    if (!live.enVoz || (live.estado !== "escuchando" && live.estado !== "hablando") || !camaraAlConectar.current) return;
    camaraAlConectar.current = false;
    void liveRef.current.alternarCamara(vistaCamaraRef.current.lado);
  }, [live.estado, live.enVoz]);
  const grabarRef = useRef(grabar);
  grabarRef.current = grabar;
  // ---------- Minutos de NOVA en vivo (lib/nova-minutos.ts) ----------
  // La plática de voz cuesta por minuto: se cobra un minuto del plan al empezarlo (en pausa el reloj no corre).
  // Cuando ya no quedan, la plática de voz termina con su aviso y se le puede seguir escribiendo a NOVA.
  const medidor = useRef({ activoMs: 0, cobrados: 0, cobrando: false, esperaHasta: 0 });
  const enVozLive = live.enVoz;
  useEffect(() => {
    medidor.current = { activoMs: 0, cobrados: 0, cobrando: false, esperaHasta: 0 };
    if (!enVozLive) return;
    let sigue = true;
    const cobrar = async () => {
      const m = medidor.current;
      if (m.cobrando || Date.now() < m.esperaHasta || minutosPorCobrar(m.activoMs, m.cobrados) <= 0) return;
      m.cobrando = true;
      try {
        const res = await fetch(`/api/nova-live/minuto?${marcaDeBusqueda()}`, { method: "POST" });
        if (res.ok) {
          m.cobrados += 1;
          void refrescarCuenta().catch(() => {});
        } else if (res.status === 429 || res.status === 403) {
          const data = await res.json().catch(() => ({}));
          if (sigue) {
            liveRef.current.terminar();
            setAvisoLive(tr(typeof data?.error === "string" ? data.error : "Se acabaron tus minutos de NOVA en vivo. Puedes seguir escribiéndole a NOVA."));
            void refrescarCuenta().catch(() => {});
          }
        } else m.esperaHasta = Date.now() + 15000; // el servidor falló: se reintenta en un rato, sin cortar la plática
      } catch {
        m.esperaHasta = Date.now() + 15000; // sin conexión un momento: igual
      } finally {
        m.cobrando = false;
      }
    };
    void cobrar();
    const t = setInterval(() => {
      if (!liveRef.current.silencio) medidor.current.activoMs += 1000;
      void cobrar();
    }, 1000);
    return () => {
      sigue = false;
      clearInterval(t);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enVozLive]);
  // Si la cámara se apaga (o termina la plática) a media grabación, el video se guarda con lo que llevaba
  const camaraEncendida = live.camara;
  const tipoGrabando = grabadora.grabando;
  const detenerGrabacion = grabadora.detener;
  useEffect(() => {
    if (tipoGrabando === "camara" && !camaraEncendida) detenerGrabacion();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tipoGrabando, camaraEncendida]);
  // Con NOVA al frente, «Conversaciones», «Nueva» y los ajustes se abren desde el menú de la página
  useEffect(() => {
    const oir = (e: Event) => {
      const que = (e as CustomEvent<string>).detail;
      if (que === "conversaciones") setShowHistory(true);
      else if (que === "nueva") newChat();
      else if (que === "ajustes") setAjustes(true);
      else if (que === "grabar-voz") grabarRef.current("voz");
      else if (que === "grabar-pantalla") grabarRef.current("pantalla");
    };
    window.addEventListener("nova:menu", oir);
    return () => window.removeEventListener("nova:menu", oir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const alternarLive = () => {
    if (live.enVoz) return live.terminar();
    if (conversando) terminarConversar();
    callar();
    setAvisoLive("");
    setError("");
    setMicActivo(true); // mientras se habla en vivo, NOVA no interrumpe con frases ni sugerencias por su cuenta
    intentoVoz.current = true;
    sinLive.current = false;
    // Si ya venían escribiéndose, la misma conexión pasa a voz; si no, se abre una con voz
    if (live.activa)
      void live.activarVoz().then((ok) => {
        if (ok) return;
        setMicActivo(false);
        camaraAlConectar.current = false; // sin micrófono no hay plática de voz: la cámara ya no espera
      });
    else void live.iniciar();
  };

  // ---------- Conversar: plática de manos libres (lib/nova-conversar.ts) ----------
  // La persona habla; al callarse su mensaje se envía solo; NOVA contesta en voz alta y vuelve a escuchar.
  const iniciarConversar = () => {
    if (!reconocedor()) {
      setAvisoConv("Este navegador no puede escuchar de corrido. Usa el micrófono para dictar tu mensaje.");
      return;
    }
    setAvisoConv("");
    setError("");
    callar();
    conv.current.pausada = false;
    setPausada(false);
    conv.current.activo = true;
    setMicActivo(true); // mientras se conversa, NOVA no interrumpe con frases ni sugerencias por su cuenta
    setConversando(true);
    escuchar(true);
  };
  // Pausa: se cierra el micrófono y NOVA se calla; lo que esté escribiendo termina en pantalla, sin voz
  const pausarConversar = () => {
    conv.current.pausada = true;
    setPausada(true);
    dejarDeEscuchar();
    callar();
    setOido("");
  };
  // Seguir: quién tiene el turno lo decide el efecto de abajo (si NOVA todavía escribe, se espera a que termine)
  const seguirConversar = () => {
    conv.current.pausada = false;
    setPausada(false);
  };
  function terminarConversar(motivo = "") {
    conv.current.activo = false;
    conv.current.pausada = false;
    setPausada(false);
    dejarDeEscuchar();
    callar();
    setOido("");
    setMicActivo(false);
    setConversando(false);
    setAvisoConv(motivo);
  }
  function dejarDeEscuchar() {
    const c = conv.current;
    window.clearTimeout(c.reloj);
    const r = c.rec;
    c.rec = null;
    try {
      r?.abort();
    } catch {
      /* ya estaba cerrado */
    }
  }
  // nuevoTurno: empieza a oír desde cero. Si no, sigue el mismo turno (el navegador cerró el micrófono por silencio).
  function escuchar(nuevoTurno: boolean) {
    const c = conv.current;
    const Clase = reconocedor();
    if (!puedeEscuchar({ activo: c.activo, pausada: c.pausada, escuchando: !!c.rec }) || !Clase) return;
    if (nuevoTurno) {
      c.firmes = [];
      c.parcial = "";
      c.desde = Date.now();
      setOido("");
    }
    setFaseConv("escucha");
    const r = new Clase();
    r.lang = getLang() === "en" ? "en-US" : "es-MX";
    r.continuous = true;
    r.interimResults = true;
    r.onresult = (e) => {
      if (c.rec !== r) return;
      let parcial = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) c.firmes.push(t);
        else parcial += t;
      }
      c.parcial = parcial;
      c.ultimo = Date.now();
      ultimaActividad.current = c.ultimo;
      setOido(textoDictado(c.firmes, c.parcial));
      // Callada un momento después de decir algo: el mensaje se envía solo
      window.clearTimeout(c.reloj);
      c.reloj = window.setTimeout(() => {
        const texto = textoDictado(c.firmes, c.parcial);
        if (c.activo && c.rec === r && tocaEnviar(texto, Date.now() - c.ultimo)) {
          dejarDeEscuchar();
          setOido("");
          setFaseConv("piensa");
          void sendRef.current(texto, undefined, undefined, true);
        }
      }, SILENCIO_MS);
    };
    r.onerror = (e) => {
      if (c.rec !== r) return;
      if (e.error === "not-allowed" || e.error === "service-not-allowed") terminarConversar("Necesito permiso para usar el micrófono. Actívalo en tu navegador y toca «Conversar» otra vez.");
    };
    r.onend = () => {
      if (c.rec !== r) return;
      c.rec = null;
      // El navegador cierra el micrófono solo tras un rato de silencio: se vuelve a abrir y sigue el mismo turno
      if (c.activo) window.setTimeout(() => escuchar(false), 250);
    };
    c.rec = r;
    try {
      r.start();
    } catch {
      c.rec = null;
    }
  }
  // Tocar «Interrumpir»: NOVA se calla (y deja de escribir) y vuelve a escuchar
  const interrumpir = () => {
    abort.current?.abort();
    callar();
  };
  const sendRef = useRef(send);
  const entradaRef = useRef(input); // lo último escrito o dictado, para enviarlo al terminar el dictado
  entradaRef.current = input;
  sendRef.current = send;
  // Quién tiene el turno: mientras NOVA escribe o habla no se escucha (no se oye a sí misma); al terminar, se vuelve a escuchar
  useEffect(() => {
    if (!conversando || pausada) return;
    if (vozSonando) return setFaseConv("habla");
    if (streaming) return setFaseConv("piensa");
    escuchar(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversando, pausada, streaming, vozSonando]);
  // Un error (sin internet, límite del plan) termina la plática: no tiene caso seguir escuchando
  useEffect(() => {
    if (conversando && error) terminarConversar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversando, error]);
  // Se termina sola si la app se esconde, si NOVA deja de verse o si pasa un minuto sin oír nada
  useEffect(() => {
    if (!conversando) return;
    const reloj = window.setInterval(() => {
      const c = conv.current;
      const aLaVista = document.visibilityState === "visible" && !!sectionRef.current && sectionRef.current.offsetParent !== null;
      if (!aLaVista) return terminarConversar();
      if (c.pausada) return; // en pausa no corre el reloj ni se reabre el micrófono
      if (terminaPorSilencio({ pausada: c.pausada, escuchando: !!c.rec, dicho: textoDictado(c.firmes, c.parcial), msSinOir: Date.now() - c.desde })) terminarConversar("Terminé la conversación porque no te escuché. Toca «Conversar» cuando quieras seguir.");
      // Red de seguridad: si nadie tiene el turno (ni se escucha, ni NOVA escribe o habla), se vuelve a escuchar
      else if (!c.rec && !ahora.current.streaming && !vozRef.current?.hablando()) escuchar(true);
    }, 2000);
    return () => window.clearInterval(reloj);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [conversando]);
  // Al salir de la pantalla, el micrófono se cierra
  useEffect(
    () => () => {
      conv.current.activo = false;
      window.clearTimeout(conv.current.reloj);
      try {
        conv.current.rec?.abort();
      } catch {
        /* ya estaba cerrado */
      }
    },
    []
  );

  const regenerate = () => {
    const lastUser = [...messages].reverse().findIndex((m) => m.role === "user");
    if (lastUser < 0) return;
    const idx = messages.length - 1 - lastUser;
    send(messages[idx].content, messages.slice(0, idx));
  };

  const newChat = () => {
    abort.current?.abort();
    callar();
    setCurrentId("");
    setError("");
    setShowHistory(false);
    inputRef.current?.focus();
  };
  newChatRef.current = newChat;

  // «Escuchar» de cada respuesta: con la misma voz de NOVA (tocar otra vez la detiene)
  const speak = (i: number, text: string) => {
    if (speaking === i) return callar();
    hablar(text);
    if (vozRef.current?.hablando()) setSpeaking(i); // sin nada que leer no queda marcado
  };

  // «Probar» de Ajustes de NOVA: una frase corta con esa voz
  const probar = (id: string) => {
    if (probando === id) return callar();
    hablar(FRASE_PRUEBA[lang], id);
    if (vozRef.current?.hablando()) setProbando(id);
  };

  const copy = (i: number, text: string) => {
    navigator.clipboard.writeText(stripPrompt(text)).catch(() => {});
    setCopied(i);
    setTimeout(() => setCopied(null), 1500);
  };

  const lastAssistant = messages.length && messages[messages.length - 1].role === "assistant" ? messages.length - 1 : -1;
  // pensando: esperando la primera letra; hablando: llegando la respuesta; aviso: trae una sugerencia
  const esperando = streaming && !(messages[messages.length - 1]?.content);
  const estadoNova: EstadoNova = esperando ? "pensando" : streaming || vozSonando ? "hablando" : sugerencia ? "aviso" : "quieta";

  // El panel de voz de NOVA: a la derecha en pantallas anchas; arriba del chat en el teléfono.
  // Está cuando NOVA va al frente y siempre que haya una plática en vivo, para no perder sus controles.
  const panelVoz = !encoger || live.enVoz;
  const textoVoz = conversando
    ? "Plática de voz de respaldo en curso."
    : estadoDelPanel({ conectando: live.estado === "conectando", enVoz: live.enVoz, pausa: live.silencio, hablando: live.estado === "hablando", avance: avanceVideo?.texto ?? null });
  // Cuánto queda del plan, a la vista en el panel (solo con cuenta y límites conocidos)
  const barrasUso = barrasDeUso(valorCuenta.activo && valorCuenta.cuenta && "limites" in valorCuenta.cuenta ? (valorCuenta.cuenta as Parameters<typeof usoDelPlan>[0]) : null);
  const usoPlan = usoDelPlan(valorCuenta.activo && valorCuenta.cuenta && "limites" in valorCuenta.cuenta ? (valorCuenta.cuenta as Parameters<typeof usoDelPlan>[0]) : null);
  return (
    <div className={`nova-dos${panelVoz ? " con-panel" : ""}`}>
    <section className={`card chat-card${showHistory ? " viendo-historial" : ""}`} ref={sectionRef}>
      <div className="card-head nova-head">
        <div className="nova-id">
          <NovaAvatar estado={estadoNova} tamano={44} />
          <div>
            <h2>NOVA</h2>
            <p className="nova-online">
              <span className="nova-dot" aria-hidden /> En línea · tu asistente de Studio
            </p>
          </div>
        </div>
        <div className="actions">
          {encoger && (
            <button className="btn ghost small nova-encoger" onClick={encoger.alternar} aria-expanded={!encoger.encogida}>
              {encoger.encogida ? <ChevronDown size={16} aria-hidden /> : <ChevronUp size={16} aria-hidden />}
              {encoger.encogida ? "Abrir a NOVA" : "Encoger"}
            </button>
          )}
          <button className="btn ghost small nova-en-menu" onClick={() => setShowHistory((v) => !v)} aria-expanded={showHistory}>
            <History size={16} aria-hidden /> Conversaciones
          </button>
          <button className="btn ghost small" onClick={newChat} title="Empezar una conversación nueva: limpia el panel (la anterior queda guardada en «Mis conversaciones»)">
            <MessageSquarePlus size={16} aria-hidden /> Nueva conversación
          </button>
          <button
            className="btn ghost small nova-engrane nova-en-menu"
            onClick={() => setAjustes((v) => !v)}
            aria-expanded={ajustes}
            title="Ajustes de NOVA"
            aria-label="Ajustes de NOVA"
          >
            <IconoAjustes size={16} aria-hidden />
          </button>
        </div>
      </div>

      {ajustes && (
        <div className="nova-ajustes" role="group" aria-label="Ajustes de NOVA">
          <h3>Ajustes de NOVA</h3>
          <label className="nova-interruptor">
            <input
              type="checkbox"
              checked={habla}
              onChange={(e) => {
                setHabla(e.target.checked);
                if (!e.target.checked) callar();
              }}
            />
            <span>
              <strong>NOVA habla</strong>
              <span className="muted">Lee en voz alta sus sugerencias y cada respuesta.</span>
            </span>
          </label>
          <label className="nova-interruptor">
            <input type="checkbox" checked={directa} onChange={(e) => setDirecta(e.target.checked)} />
            <span>
              <strong>Ejecución directa</strong>
              <span className="muted">NOVA crea de una vez lo que le pidas, sin detenerse a preguntar por las imágenes y la voz del plan. Las tomas con IA siempre te las pregunta.</span>
            </span>
          </label>
          <label className="nova-interruptor">
            <input type="checkbox" checked={vivo} onChange={alternarVivo} />
            <span>
              <strong>NOVA en vivo</strong>
              <span className="muted">Saluda y habla sola de vez en cuando en la pantalla de inicio.</span>
            </span>
          </label>
          <label className="nova-interruptor">
            <input
              type="checkbox"
              checked={sugerenciasOn}
              onChange={(e) => {
                setSugerenciasOn(e.target.checked);
                if (!e.target.checked) {
                  setSugerencia(null);
                  if (leyendoSugerencia.current) callar();
                }
              }}
            />
            <span>
              <strong>Sugerencias</strong>
              <span className="muted">Ideas cuando llevas un rato sin escribir.</span>
            </span>
          </label>
          <label className="nova-estilo">
            <span className="muted">Estilo de voz</span>
            <select value={estilo} onChange={(e) => setEstilo(estiloVoz(e.target.value))}>
              {ESTILOS_VOZ.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.nombre}
                </option>
              ))}
            </select>
            <span className="muted">{ESTILOS_VOZ.find((x) => x.id === estilo)!.descripcion}</span>
          </label>
          <p className="muted nova-ajustes-voz">Voz de NOVA</p>
          <div className="nova-voces">
            {vocesNova(lang).map((v) => {
              const on = vozElegida.id === v.id;
              return (
                <div key={v.id} className={`nova-voz ${on ? "on" : ""}`}>
                  <button className="nova-voz-elegir" onClick={() => setVozId(v.id)} aria-pressed={on}>
                    <strong data-no-translate>{v.name}</strong>
                    <span className="muted">
                      {v.gender === "mujer" ? "Mujer" : "Hombre"}
                      {v.lang === "es" ? ` · ${v.accent}` : ""}
                    </span>
                  </button>
                  <button className="nova-voz-probar" onClick={() => probar(v.id)} aria-label={probando === v.id ? "Detener" : `Probar a ${v.name}`}>
                    {probando === v.id ? <VolumeX size={15} aria-hidden /> : <Volume2 size={15} aria-hidden />}
                    {probando === v.id ? "Detener" : "Probar"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {sugerencia && (
        <div className="nova-burbuja" role="status">
          <p>{sugerencia.texto}</p>
          <div className="nova-burbuja-acciones">
            <button className="btn small" onClick={() => send(tr(sugerencia.mensaje), undefined, sugerencia.atajo)}>
              Hazlo
            </button>
            <button className="icon-only" onClick={() => setSugerencia(null)} title="Cerrar sugerencia" aria-label="Cerrar sugerencia">
              <X size={16} aria-hidden />
            </button>
          </div>
        </div>
      )}

      {showHistory && (
        <MisConversaciones
          chats={chats}
          actual={currentId}
          dias={diasBorrado}
          onAbrir={(id) => (setCurrentId(id), setShowHistory(false), setError(""))}
          onBorrar={(id) => {
            setChats((all) => all.filter((x) => x.id !== id));
            if (id === currentId) setCurrentId("");
          }}
          onBorrarTodas={() => (setChats([]), setCurrentId(""))}
          onDias={setDiasBorrado}
          onVolver={() => setShowHistory(false)}
        />
      )}

      {avisoPlan && (
        <div className="acct-upsell chat-sin-plan" role="status">
          <span>En el plan Gratis puedes platicar con NOVA. Para crear videos e imágenes, toma la prueba o elige un plan.</span>
          <button className="btn small solo-web" onClick={() => (setAvisoPlan(false), valorCuenta.abrirPlanes())}>
            Ver planes
          </button>
          <button className="acct-cerrar-toast" onClick={() => setAvisoPlan(false)} title="Cerrar" aria-label="Cerrar">
            <X size={16} aria-hidden />
          </button>
        </div>
      )}

      <div className="chat-list" ref={listRef} aria-live="polite">
        {messages.length === 0 ? (
          <div className="chat-empty">
            <p className="chat-hello nova-frase" data-no-translate>
              {palabrasDe(hola).map((palabra, i) => (
                <span key={i} className={conSaludo && leidas !== null && i < leidas ? "leida" : undefined}>
                  {palabra}{" "}
                </span>
              ))}
            </p>
            <p className="muted nova-frase" key={fraseIdx} data-no-translate>
              {palabrasDe(tr(fraseVivo(fraseIdx))).map((palabra, i) => (
                <span key={i} className={leidas !== null && i + (conSaludo ? palabrasDe(hola).length : 0) < leidas ? "leida" : undefined}>
                  {palabra}{" "}
                </span>
              ))}
            </p>
            <div className="nova-vivo-fila">
              {accion && (accion.tipo === "mensaje" || onVideo) && (
                <button className="btn small" onClick={hacerFrase}>
                  Hazlo
                </button>
              )}
            </div>
            <div className="chat-suggestions nova-atajos">
              {fichasDeInicio(datosBase).map((a) => (
                <button key={a.id} onClick={() => send(tr(a.mensaje), undefined, a.id)}>
                  {a.texto}
                </button>
              ))}
            </div>
          </div>
        ) : (
          messages.map((m, i) =>
            m.role === "user" ? (
              <div key={i} className="msg user" data-no-translate>
                {m.foto && <img className="msg-foto" src={m.foto} alt="" onClick={() => setGrande(m.foto!)} />}
                {/* Con la foto a la vista, la nota interna «(Foto adjunta: …)» no hace falta en pantalla */}
                {m.foto ? m.content.replace(/\s*\((?:Foto adjunta|Attached photo):[\s\S]*\)\s*$/, "") : m.content}
              </div>
            ) : (
              <div key={i} className="msg assistant">
                <div className="msg-body" data-no-translate>
                  {m.content ? (
                    <ReactMarkdown remarkPlugins={[remarkGfm]}>
                      {streaming && i === messages.length - 1 ? sinOrden(sinAcciones(sinIdeaAMedias(m.content))) : sinOrden(sinAcciones(stripPrompt(m.content)))}
                    </ReactMarkdown>
                  ) : (
                    <span className="typing" aria-label="Escribiendo">
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                  {streaming && i === messages.length - 1 && m.content && <span className="caret" aria-hidden />}
                </div>
                {m.content && !(streaming && i === messages.length - 1) && (
                  <div className="msg-actions">
                    <button onClick={() => setMas(mas === `t${i}` ? null : `t${i}`)} aria-expanded={mas === `t${i}`} title="Copiar, escuchar, llevar al editor…">
                      <MoreHorizontal size={15} aria-hidden /> Más
                    </button>
                  </div>
                )}
                {m.content && !(streaming && i === messages.length - 1) && mas === `t${i}` && (
                  <div className="msg-actions msg-mas">
                    <button onClick={() => copy(i, m.content)} title="Copiar">
                      {copied === i ? <Check size={15} aria-hidden /> : <Copy size={15} aria-hidden />}
                      {copied === i ? "Copiado" : "Copiar"}
                    </button>
                    <button onClick={() => speak(i, m.content)} title="Leer en voz alta">
                      {speaking === i ? <VolumeX size={15} aria-hidden /> : <Volume2 size={15} aria-hidden />}
                      {speaking === i ? "Detener" : "Escuchar"}
                    </button>
                    <button onClick={() => setPicker(picker === i ? null : i)}>
                      <PenLine size={15} aria-hidden /> Llevar al editor
                    </button>
                    {i === lastAssistant && (
                      <button onClick={regenerate}>
                        <RefreshCw size={15} aria-hidden /> Otra respuesta
                      </button>
                    )}
                  </div>
                )}
                {m.imagen && (
                  <div className="msg-imagen">
                    {m.imagen.estado === "creando" && (
                      <div className="msg-imagen-espera" role="status">
                        <Loader2 size={18} className="spin" aria-hidden /> {m.imagen.accion && m.imagen.accion.tipo !== "idea" ? "Trabajando en tu foto…" : "Creando tu imagen…"}
                      </div>
                    )}
                    {m.imagen.estado === "error" && (
                      <div className="error" style={{ margin: 0 }}>
                        {m.imagen.error || "No se pudo crear la imagen."}{" "}
                        {!m.imagen.sinReintento && (
                          <button className="btn ghost small" onClick={() => rehacerImagen(i, m.imagen!)}>
                            Intentar otra vez
                          </button>
                        )}
                      </div>
                    )}
                    {m.imagen.estado === "lista" && m.imagen.mini && (
                      <>
                        <img src={imagenDe(m.imagen)} alt={m.imagen.prompt} onClick={() => setGrande(imagenDe(m.imagen!))} />
                        <div className="msg-actions">
                          <button onClick={() => descargarImagen(m.imagen!)}>
                            <Download size={15} aria-hidden /> Descargar
                          </button>
                          <CompartirBotones src={imagenDe(m.imagen)} nombre="imagen-studio.png" compacto />
                          <button onClick={() => setMas(mas === `i${i}` ? null : `i${i}`)} aria-expanded={mas === `i${i}`} title="Editar, usar en un video, otra versión…">
                            <MoreHorizontal size={15} aria-hidden /> Más
                          </button>
                        </div>
                        <div className="msg-actions msg-mas" hidden={mas !== `i${i}`}>
                          {onEditarImagen && (
                            <button onClick={() => onEditarImagen(imagenDe(m.imagen!))}>
                              <PenLine size={15} aria-hidden /> Editar
                            </button>
                          )}
                          {onImagenAVideo && (
                            <button onClick={() => onImagenAVideo(imagenDe(m.imagen!))}>
                              <Clapperboard size={15} aria-hidden /> Usar en un video
                            </button>
                          )}
                          {m.imagen.accion?.tipo !== "mejorar" && (
                            <button onClick={() => rehacerImagen(i, { ...m.imagen!, id: newId() })} title="Crea otra versión con la misma descripción (usa 1 imagen de tu plan)">
                              <RefreshCw size={15} aria-hidden /> Otra versión
                            </button>
                          )}
                        </div>
                        <p className="muted msg-imagen-nota">Quedó guardada en tu Galería.</p>
                      </>
                    )}
                  </div>
                )}
                {/* Video pedido a NOVA: terminado, se ve aquí mismo. Tras recargar la app solo queda el aviso (está en la Galería) */}
                {m.role === "assistant" && m.video && videosListos.current.get(m.video.id) && (
                  <div className="nova-video-listo">
                    <video src={videosListos.current.get(m.video.id)} controls playsInline preload="metadata" />
                    <div className="nova-foto-opciones">
                      <a className="btn small" href={videosListos.current.get(m.video.id)} download={m.video.nombre}>
                        <Download size={15} aria-hidden /> Descargar
                      </a>
                      <CompartirBotones src={videosListos.current.get(m.video.id)!} nombre={m.video.nombre} compacto />
                      {onAbrirEditor && (
                        <button type="button" className="btn ghost small" onClick={() => setMas(mas === `v${i}` ? null : `v${i}`)} aria-expanded={mas === `v${i}`}>
                          <MoreHorizontal size={15} aria-hidden /> Más
                        </button>
                      )}
                      {onAbrirEditor && mas === `v${i}` && (
                        <button type="button" className="btn ghost small" onClick={onAbrirEditor}>
                          <Clapperboard size={15} aria-hidden /> Abrir en el editor
                        </button>
                      )}
                    </div>
                  </div>
                )}
                {/* Grabadora: la nota de voz o la grabación de pantalla, para oírla o verla aquí (tras recargar, está en la Galería) */}
                {m.role === "assistant" && m.grabacion && grabaciones.current.get(m.grabacion.id) && (
                  <div className="nova-grabacion">
                    {m.grabacion.tipo === "voz" ? <audio src={grabaciones.current.get(m.grabacion.id)} controls preload="metadata" /> : <video src={grabaciones.current.get(m.grabacion.id)} controls playsInline preload="metadata" />}
                    <div className="nova-foto-opciones">
                      <a className="btn small" href={grabaciones.current.get(m.grabacion.id)} download={m.grabacion.nombre}>
                        <Download size={15} aria-hidden /> Descargar
                      </a>
                      <CompartirBotones src={grabaciones.current.get(m.grabacion.id)!} nombre={m.grabacion.nombre} compacto />
                    </div>
                  </div>
                )}
                {/* NOVA ve tu video: las mejoras de la revisión, cada una con su botón; el Director las aplica */}
                {m.role === "assistant" && !!m.hazlo?.length && !(streaming && i === messages.length - 1) && (
                  <div className="nova-foto-opciones" role="group" aria-label="Mejoras para tu video">
                    {m.hazlo.map((h) => {
                      const ya = enviadas.includes(`${i}:${h.id}`);
                      return (
                        <button
                          key={h.id}
                          type="button"
                          className="btn small"
                          disabled={ya || streaming}
                          title={h.texto}
                          onClick={() => ordenarAlDirector(h.orden) && setEnviadas((e) => [...e, `${i}:${h.id}`])}
                        >
                          {ya ? "Enviado al Director" : h.hazlo}
                        </button>
                      );
                    })}
                    <span className="muted">El Director lo aplica y te avisa si gasta algo.</span>
                  </div>
                )}
                {/* NOVA usa tu foto: tras un mensaje con foto, si NOVA todavía no hizo nada con ella, las tres opciones */}
                {i === lastAssistant &&
                  !m.imagen &&
                  ofrecerOpciones({
                    mensajeTraeFoto: messages[i - 1]?.role === "user" && !!(messages[i - 1].fotoId || messages[i - 1].foto),
                    respuesta: m.content,
                    escribiendo: streaming,
                    hayReferencia: !!referencia(messages),
                  }) && (
                    <div className="nova-foto-opciones" role="group" aria-label="Qué hacer con tu foto">
                      {OPCIONES_FOTO.map((o) => (
                        <button key={o.id} type="button" className="btn small" onClick={() => (o.mensaje ? void send(tr(o.mensaje)) : mejorarDirecto())}>
                          {o.etiqueta}
                        </button>
                      ))}
                      <span className="muted">1 imagen cada una</span>
                    </div>
                  )}
                {m.content && !(streaming && i === messages.length - 1) && ideasDeImagen(m.content).length > 0 && (
                  <div className="nova-ideas">
                    <p className="muted">Ideas de imagen</p>
                    {ideasDeImagen(m.content).map((idea, k) => (
                      <div key={k} className="nova-idea">
                        <span data-no-translate>{idea}</span>
                        <button disabled={m.imagen?.estado === "creando"} onClick={() => void crearImagen(currentId, i, { estado: "creando", prompt: idea, id: newId() })} title="Crea la imagen aquí, en el chat (usa 1 imagen de tu plan)">
                          <ImagePlus size={15} aria-hidden /> Crear aquí
                        </button>
                        <button onClick={() => onImage(idea)}>
                          <ArrowUpRight size={15} aria-hidden /> Abrir en Imágenes
                        </button>
                      </div>
                    ))}
                  </div>
                )}
                {picker === i && (
                  <div className="phrase-pick">
                    <p className="muted">Elige la frase que quieres poner en tu diseño:</p>
                    {phrases(stripPrompt(m.content)).map((ph) => (
                      <button key={ph} data-no-translate onClick={() => (onEditor(ph), setPicker(null))}>
                        {ph}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )
          )
        )}
      </div>

      {grande && (
        <div className="lightbox" onClick={() => setGrande(null)}>
          <div className="lightbox-inner" onClick={(e) => e.stopPropagation()}>
            <img src={grande} alt="" />
            <div className="actions">
              <button className="btn ghost small" onClick={() => setGrande(null)}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
      {error && (
        <div className="error">
          {error}{" "}
          <button className="btn ghost small" onClick={regenerate} style={{ marginTop: 6 }}>
            Intentar otra vez
          </button>
        </div>
      )}

      {lastAssistant >= 0 && !streaming && (
        <div className="chat-quick">
          <Sparkles size={15} aria-hidden />
          {QUICK.map((q) => (
            <button key={q} onClick={() => send(tr(q))}>
              {q}
            </button>
          ))}
        </div>
      )}

      <form
        className="composer"
        onSubmit={(e) => {
          e.preventDefault();
          send(input);
        }}
      >
        <textarea
          ref={inputRef}
          value={interim ? `${input}${input && !input.endsWith(" ") ? " " : ""}${interim}` : input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
              e.preventDefault();
              send(input);
            }
          }}
          rows={1}
          placeholder="Escribe o dicta tu mensaje…"
          aria-label="Tu mensaje"
        />
        <div className="composer-actions">
          <MicButton
            cfHeaders={cfHeaders}
            disabled={streaming || conversando}
            onActive={(v) => {
              setMicActivo(v);
              ultimaActividad.current = Date.now(); // tocar el micrófono cuenta como actividad
            }}
            onInterim={setInterim}
            onText={(t) => setInput((v) => (v && !v.endsWith(" ") ? `${v} ${t}` : v + t))}
            // al terminar de dictar (deja de hablar o toca el botón) el mensaje se envía solo
            onDone={() => entradaRef.current.trim() && void sendRef.current(entradaRef.current)}
          />
          <FotoAdjunta redondo conTexto etiqueta="Crear con mi foto" foto={foto} disabled={streaming || viendoFoto} onFoto={(f) => (setFoto(f), setAvisoFoto(""))} />
          {streaming ? (
            <button type="button" className="send-btn stop" onClick={() => abort.current?.abort()} title="Detener" aria-label="Detener">
              <Square size={14} fill="currentColor" aria-hidden />
            </button>
          ) : (
            <button type="submit" className="send-btn" disabled={viendoFoto || (!input.trim() && !foto)} title="Enviar" aria-label="Enviar">
              <ArrowUp size={18} aria-hidden />
            </button>
          )}
        </div>
      </form>
      {grabadora.grabando && (
        <div className="nova-conv nova-graba" role="status" aria-live="polite">
          <span className="nova-conv-punto" aria-hidden />
          <span className="nova-conv-texto">
            {grabadora.grabando === "voz" ? "Grabando tu voz" : grabadora.grabando === "camara" ? "Grabando video con la cámara" : "Grabando tu pantalla"} · <b data-no-translate>{reloj(grabadora.segundos)}</b>
          </span>
          <button type="button" className="btn small" onClick={grabadora.detener}>
            <Square size={13} fill="currentColor" aria-hidden /> Detener y guardar
          </button>
        </div>
      )}
      {pideGrabar && !grabadora.grabando && (
        <div className="nova-conv" role="status" aria-live="polite">
          <span className="nova-conv-texto">
            {pideGrabar === "voz"
              ? "NOVA está lista para grabar tu voz."
              : sinPantalla
                ? "En el celular la página no puede grabar la pantalla. Grábala con la grabadora que ya trae tu teléfono (Android: baja la barra de arriba dos veces y toca «Grabar pantalla»; iPhone: abre el Centro de control y toca el botón redondo) y después súbela con este botón."
                : "NOVA está lista para grabar tu pantalla."}
          </span>
          {!sinPantalla && (
            <button type="button" className="btn small" onClick={() => grabar(pideGrabar)}>
              Empezar a grabar
            </button>
          )}
          {pideGrabar === "pantalla" && (
            <>
              <button type="button" className={`btn small${sinPantalla ? "" : " ghost"}`} onClick={() => archivoGrabacion.current?.click()}>
                <Upload size={14} aria-hidden /> Subir grabación
              </button>
              <input
                ref={archivoGrabacion}
                type="file"
                accept="video/*"
                hidden
                onChange={(e) => {
                  subirGrabacion(e.target.files?.[0]);
                  e.target.value = "";
                }}
              />
            </>
          )}
          <button type="button" className="btn ghost small" onClick={() => setPideGrabar(null)}>
            Ahora no
          </button>
        </div>
      )}
      {avisoGraba && !grabadora.grabando && (
        <div className="muted small" role="status" style={{ marginTop: 8 }}>
          {avisoGraba}
        </div>
      )}
      {avanceVideo && (
        <div className="nova-avance" role="status" aria-live="polite">
          <span className="nova-conv-punto" aria-hidden />
          <span>{avanceVideo.texto}</span>
          {avanceVideo.progreso !== undefined && (
            <>
              <progress value={avanceVideo.progreso} max={1} />
              <b data-no-translate>{Math.round(avanceVideo.progreso * 100)}%</b>
            </>
          )}
        </div>
      )}
      {live.ocupada && !live.enVoz && (
        <div className="muted small nova-escribiendo" role="status" aria-live="polite">
          NOVA está pensando…
        </div>
      )}
      {avisoLive && !live.enVoz && (
        <div className="muted small" role="status" style={{ marginTop: 8 }}>
          {avisoLive}
        </div>
      )}
      {conversando && (
        <div className={`nova-conv ${pausada ? "pausa" : faseConv}`} role="status" aria-live="polite">
          <span className="nova-conv-punto" aria-hidden />
          {pausada ? (
            <span className="nova-conv-texto">En pausa. Toca «Seguir» cuando quieras.</span>
          ) : faseConv === "escucha" ? (
            oido ? <span className="nova-conv-texto" data-no-translate>{oido}</span> : <span className="nova-conv-texto">Te escucho… habla con calma.</span>
          ) : (
            <span className="nova-conv-texto">{faseConv === "piensa" ? "Pensando…" : "NOVA está hablando…"}</span>
          )}
          {!pausada && faseConv !== "escucha" && (
            <button type="button" className="btn ghost small" onClick={interrumpir}>
              Interrumpir
            </button>
          )}
          <button type="button" className="btn ghost small" onClick={pausada ? seguirConversar : pausarConversar} aria-pressed={pausada}>
            {pausada ? "Seguir" : "Pausa"}
          </button>
          <button type="button" className="btn small" onClick={() => terminarConversar()}>
            Terminar
          </button>
          <label className="check nova-conv-rapida" title="NOVA contesta con la voz de tu aparato: empieza a hablar al momento, aunque suena menos natural">
            <input type="checkbox" checked={vozRapida} onChange={(e) => setVozRapida(e.target.checked)} />
            Voz instantánea
          </label>
        </div>
      )}
      {avisoConv && !conversando && <p className="notice chat-foto-estado">{avisoConv}</p>}
      {viendoFoto && (
        <p className="muted chat-foto-estado" role="status">
          NOVA está viendo tu foto…
        </p>
      )}
      {foto && !viendoFoto && <p className="muted chat-foto-estado">NOVA va a analizar tu foto. No se guarda.</p>}
      {avisoFoto && <p className="notice chat-foto-estado">{avisoFoto}</p>}
      <p className="muted chat-foot">Enter para enviar · Shift+Enter para otra línea. La IA puede equivocarse: revisa antes de publicar.</p>
    </section>
    {panelVoz && (
      <div className="nova-lado">
      <aside className={`card nova-panel-voz${live.enVoz ? " en-vivo" : ""}${live.camara ? " con-camara" : ""}`} aria-label="Voz de NOVA">
        <div className="nova-panel-titulo">
          <span className={`nova-dot${live.enVoz && !live.silencio ? " on" : ""}`} aria-hidden />
          <b data-no-translate>NOVA</b>
          <span className="muted small">{live.enVoz ? "En vivo" : "Voz"}</span>
        </div>
        {/* La voz a la vista: el emblema vibra y la barra sigue el audio real de la plática */}
        <NovaOnda vertical tamano={132} leer={live.activa ? live.leerNivel : undefined} hablando={vozSonando} />
        <p className="nova-panel-estado" role="status" aria-live="polite">
          {renglonesDeEstado(textoVoz).map((r, i) => (
            <span key={i} className={i === 0 ? "nova-panel-renglon principal" : "nova-panel-renglon"}>{r}</span>
          ))}
        </p>
        {usoPlan &&
          (barrasUso.length > 0 ? (
            // Cada cosa con su barra de vida: llena al empezar, baja y cambia de color conforme se gasta
            <div className="nova-panel-uso nova-panel-uso-lista nova-panel-vidas muted small" data-no-translate>
              <span className="nova-panel-renglon principal">Te quedan</span>
              {barrasUso.map((b) => (
                <span key={b.clave} className="nova-panel-vida">
                  <span className="nova-panel-renglon">{b.texto}</span>
                  <span className={`bar vida vida-${b.nivel}`} role="img" aria-label={`${Math.round(b.pct)} %`}>
                    <span style={{ width: `${b.pct}%` }} />
                  </span>
                </span>
              ))}
            </div>
          ) : (
            <p className="nova-panel-uso nova-panel-uso-lista muted small" data-no-translate>
              {renglonesDeUso(usoPlan).map((r, i) => (
                <span key={i} className={i === 0 ? "nova-panel-renglon principal" : "nova-panel-renglon"}>{r}</span>
              ))}
            </p>
          ))}
        <video ref={live.video} className={claseDeCamara(vistaCamara)} hidden={!live.camara} muted playsInline />
        {live.camara && (
          <div className="nova-panel-camara-ajustes" role="group" aria-label="Ajustes de la cámara">
            <button type="button" className="caja-boton" onClick={() => ajustarCamara({ tamano: siguienteTamano(vistaCamara.tamano) })} title="Cambiar el tamaño de la cámara">
              <Maximize2 size={15} aria-hidden /> {NOMBRE_TAMANO[vistaCamara.tamano]}
            </button>
            <button type="button" className={`caja-boton${vistaCamara.forma !== "normal" ? " on" : ""}`} onClick={() => ajustarCamara({ forma: siguienteForma(vistaCamara.forma) })} title="Cambiar la forma de la cámara: normal, cuadrada o circular">
              {vistaCamara.forma === "circular" ? <Circle size={15} aria-hidden /> : <Square size={15} aria-hidden />} {NOMBRE_FORMA[vistaCamara.forma]}
            </button>
            <button
              type="button"
              className="caja-boton"
              onClick={async () => {
                if (await girarCamara()) return;
                setAvisoFotoCam(tr(grabadora.grabando === "camara" ? "Termina de grabar el video para girar la cámara." : SIN_OTRA_CAMARA));
                setTimeout(() => setAvisoFotoCam(""), 5000);
              }}
              title="Cambiar entre la cámara de enfrente y la de atrás"
            >
              <SwitchCamera size={15} aria-hidden /> Girar
            </button>
            <button type="button" className="caja-boton nova-panel-foto" onClick={() => void botonFoto()} title="Toma una foto y guárdala en tu Galería">
              <Aperture size={15} aria-hidden /> Tomar foto
            </button>
            {/* Grabar video con esta misma cámara: queda en la Galería como video, listo para el editor */}
            {grabadora.grabando === "camara" ? (
              <button type="button" className="caja-boton on nova-panel-video grabando" onClick={grabadora.detener}>
                <Square size={13} fill="currentColor" aria-hidden /> Detener y guardar · <span data-no-translate>{reloj(grabadora.segundos)}</span>
              </button>
            ) : (
              <button type="button" className="caja-boton nova-panel-video" onClick={() => grabar("camara")} disabled={!!grabadora.grabando} title="Graba video con esta cámara y guárdalo en tu Galería (máximo 2 minutos)">
                <Video size={15} aria-hidden /> Grabar video
              </button>
            )}
          </div>
        )}
        {(avisoFotoCam || live.errorCamara) && (
          <p className="small nova-panel-uso nova-panel-aviso" role="status">
            {avisoFotoCam || tr(live.errorCamara)}
          </p>
        )}
        <div className="nova-panel-controles">
          {live.enVoz ? (
            <>
              <button type="button" className={`caja-boton${live.camara ? " on" : ""}`} onClick={() => void live.alternarCamara(vistaCamara.lado)} aria-pressed={live.camara} disabled={live.estado === "conectando"}>
                <Camera size={18} aria-hidden /> {live.camara ? "Apagar cámara" : "Cámara"}
              </button>
              <button type="button" className={`caja-boton${live.silencio ? " on" : ""}`} onClick={live.alternarSilencio} aria-pressed={live.silencio}>
                {live.silencio ? <Play size={18} aria-hidden /> : <Pause size={18} aria-hidden />} {live.silencio ? "Reanudar" : "Pausar"}
              </button>
              <button type="button" className="caja-boton nova-panel-terminar" onClick={() => live.terminar()}>
                <Square size={14} fill="currentColor" aria-hidden /> Terminar
              </button>
            </>
          ) : conversando ? (
            <button type="button" className="caja-boton nova-panel-terminar" onClick={() => terminarConversar()}>
              <Square size={14} fill="currentColor" aria-hidden /> Terminar
            </button>
          ) : (
            <>
              <button type="button" className="caja-boton nova-panel-vivo" onClick={alternarLive} title="Hablar en vivo con NOVA">
                <AudioLines size={18} aria-hidden /> En vivo
              </button>
              <button type="button" className="caja-boton" onClick={alternarCamaraLive} title="Enséñale algo a NOVA con tu cámara mientras hablan en vivo">
                <Camera size={18} aria-hidden /> Cámara
              </button>
            </>
          )}
          {/* Grabar la pantalla sin salir del panel: en vivo o en reposo; en el teléfono ofrece subir la grabación */}
          {grabadora.grabando === "pantalla" ? (
            <button type="button" className="caja-boton on nova-panel-grabar" onClick={grabadora.detener}>
              <Square size={14} fill="currentColor" aria-hidden /> Detener y guardar · <span data-no-translate>{reloj(grabadora.segundos)}</span>
            </button>
          ) : (
            <button type="button" className="caja-boton nova-panel-grabar" onClick={() => grabar("pantalla")} disabled={!!grabadora.grabando} title="Graba tu pantalla y guárdala en la Galería">
              <MonitorUp size={18} aria-hidden /> Grabar pantalla
            </button>
          )}
        </div>
      </aside>
      {/* Tus videos: ver y manejar lo que NOVA creó, sin salir de su pantalla (solo con NOVA al frente) */}
      {!encoger && galeria && <NovaVideos items={galeria} avance={avanceVideo} onAbrirEditor={onAbrirEditor} onGaleria={onGaleria} onBorrar={onBorrarDeGaleria} />}
      </div>
    )}
    </div>
  );
}
