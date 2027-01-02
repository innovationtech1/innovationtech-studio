"use client";

import { confirmar } from "@/lib/confirmar";
import { CLAVE_GUIONES, MAX_SEGUNDOS_GUION, MIN_SEGUNDOS_GUION, guionesAEvitar, recordarGuion } from "@/lib/guion-video";
import { aplicarPlantilla, plantillaDe } from "@/lib/plantillas-video";
import { type Ritmo, cortesAlRitmo, detectarRitmo, duracionAlGolpe, inicioDeClip, ritmoDeBpm } from "@/lib/ritmo";
import { useTamanoMiniaturas } from "./tamano-miniaturas";
import MiniaturaToma from "./miniatura-toma";
import { CAMBIOS_RAPIDOS, type CambioRapido } from "@/lib/cambios-rapidos";
import { FILTROS, type IdFiltro } from "@/lib/filtros-video";
import { avisarGuiado } from "@/lib/puente-guiado";
import { ESTILOS_SUB, POSICIONES_SUB, type EstiloSub, type PosSub, limpiarEstiloSub, limpiarPosSub, nombreEstiloSub, nombrePosSub } from "@/lib/subtitulos-estilo";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Brand, brandAccent, brandContext, brandVisual } from "@/lib/brand";
import { friendlyError } from "@/lib/errors";
import CompartirBotones from "./compartir-botones";
import { fileToResizedDataUrl } from "@/lib/resize";
import { ReelFormat, ReelOptions, renderReel, supportedRecording, vistaPrevia } from "@/lib/reel";
import type { Item, Settings } from "@/lib/types";
import { clearDrafts, usePersistentState } from "@/lib/persist";
import { deleteFile, getFile, putFile, storageUsage, toBlob, toDataUrl } from "@/lib/media-store";
import { avisoDeGuardado, guardarConfirmado, type FalloGuardado } from "@/lib/guardado";

const blobToDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const r = new FileReader();
    r.onload = () => res(String(r.result));
    r.onerror = () => rej(r.error);
    r.readAsDataURL(b);
  });
import { bpmDeMusica, describeVersion, MUSIC_STYLES, MusicStyleId, renderMusic } from "@/lib/music";
import MusicPicker from "./music-picker";
import LibraryPicker from "./library-picker";
import { loadSong } from "@/lib/library";
import { DEFAULT_VOICE, SAMPLE, VOICES, findVoice } from "@/lib/voices";
import { ESTILOS_VOZ, aplicarEstilo, estiloVoz, type EstiloVoz } from "@/lib/estilos-voz";
import { getLang, tr } from "@/lib/i18n";
import VoicePicker, { muestrasVoz } from "./voice-picker";
import { marcarDemoALaVista, ProTag, refrescarCuenta, useCuenta, usePuede } from "./account-context";
import {
  MAX_VIDEO,
  aEscenas,
  ajustarAVoz,
  estirarTomasAVoz,
  CIERRE,
  borrar,
  cambiar,
  cierreDe,
  clipDeVideo,
  ponerElegidos,
  ponerFotos,
  MAX_TOMAS,
  type Elegido,
  dividir,
  duplicar,
  duracionClip,
  duracionTotal,
  MAX_FOTO,
  MIN_FOTO,
  efectosDe,
  formatoTiempo,
  mover,
  normalizarClips,
  nuevoClip,
  ponerToma,
  ponerEnLibre,
  descartaToma,
  sinFuente,
  presente,
  quitarToma,
  recortar,
  rehacerToma,
  sustituir,
  tomasDistintas,
  transicionATodos,
  transicionesAlAzar,
  validar,
  volverAnterior,
  type Clip,
} from "@/lib/linea-tiempo";
import { abrirVideo, guardarVideo, idDeArchivo, leerVideo, limpiarHuerfanos, revisarArchivo } from "@/lib/video-propio";
import CamaraVideo from "./camara-video";
import { anotar, deshacer, rehacer } from "@/lib/historial";
import LineaTiempo from "./linea-tiempo";
import Director from "./director";
import {
  MAX_ORDEN,
  aplicarAcciones,
  costoDe,
  resumenProyecto,
  textoCosto,
  validarAcciones,
  type Ajustes,
  type Catalogo,
  type Estado,
  type Pendiente,
  type Resultado,
} from "@/lib/director";
import { esperarEnFondo, siguienteEspera, terminado, textoEstado, type TrabajoVisto } from "@/lib/estados-video";
import { consultarTomas, misTomas, pedirTomas, prepararFoto, subirFoto, type TomaMia } from "@/lib/video-ia-cliente";
import { elegirGuardados, type Candidato } from "@/lib/guardados";
import { esCambioAlGuion, guionGrafico, ordenConCambio, resumenGuionGrafico, textoGuionGrafico } from "@/lib/guion-grafico";
import { quedanDe } from "@/lib/secuencia-pantalla";
import {
  clipsDeSecuencia,
  duracionParaFotos,
  tieneContenido,
  limpiarEntrante,
  repartirEnFotos,
  textoConfirmarVoz,
  type DuracionSecuencia,
  type SecuenciaEntrante,
  duracionesPara,
} from "@/lib/secuencia-video";
import { vozNova } from "@/lib/nova-voz";
import NovaAvatar from "./nova-avatar";
import { ESTILOS_MONTAJE, aplicarEstilo as aplicarMontaje, estiloActual as montajeActual } from "@/lib/estilos-montaje";
import { avisarDirector, conectarVideo, esDirecta } from "@/lib/puente-video";
import { conGrabacion, conTomasGuardadas, conTomasSiSirven, resumenDeVideo, esDeshacer, guionDeNova, hayQueConfirmar, ordenConVoz, recortarGuion, conLimiteDeTomas, conSaldoDeTomas, conDuracionPedida, conPistaDeDuracion, segundosPedidos, tomasQueCaben, duracionObjetivo } from "@/lib/nova-video";
import { conTope } from "@/lib/con-tope";
import { firmaDe, revisarVideo, type Hallazgo } from "@/lib/revision-video";

import { BadgeCheck, Clapperboard, Dices, Download, Drum, Eye, FolderOpen, ImagePlus, Loader2, Mic, Music, Play, Ratio, Redo2, Sparkles, Square, Undo2, Video } from "lucide-react";
// Cada clip guarda su foto en el dispositivo (IndexedDB) con imageId, para que no se pierda
// al cambiar de sección, editar, cerrar o recargar la app. El modelo está en lib/linea-tiempo.ts.

// Tomas con IA que siguen en proceso (se guardan para retomarlas sin pedirlas ni descontarlas otra vez)
type TomasPendientes = { ids: string[]; firma: string } | null;

// Los 4 clips vacíos con los que se empieza (ids fijos: igual en el servidor y en el navegador)
const clipsIniciales = (): Clip[] => Array.from({ length: 4 }, (_, i) => nuevoClip({ id: `inicial-${i}` }));
// ¿Lo guardado ya tiene la forma nueva? (las escenas de antes no traían id, tipo ni duración)
const esClip = (c: unknown): c is Clip =>
  !!c && typeof c === "object" && typeof (c as Clip).id === "string" && !!(c as Clip).tipo && typeof (c as Clip).segundos === "number";

// Un ajuste guardado de otra sección (la voz y el estilo de NOVA): se lee al momento de usarlo
function leerAjuste(llave: string): unknown {
  try {
    const raw = localStorage.getItem(`its-draft:${llave}`);
    return raw === null ? undefined : JSON.parse(raw);
  } catch {
    return undefined;
  }
}

// En qué va NOVA armando el video de una secuencia de fotos
type FaseNova = "escribiendo" | "guion" | "voz" | "lista" | "error_guion" | "error_voz" | "omitida";

export default function ReelStudio({
  settings,
  brand,
  gallery,
  onImages,
  onVideo,
  handoff,
  sceneUpdate,
  incomingTopic,
  incomingSecuencia,
  onEditScene,
  onOpenBrand,
  videosDeOtros = [],
  onOcupado,
  onSubiendoDrive,
}: {
  videosDeOtros?: string[]; // videos subidos que usan otros proyectos guardados: no se borran al limpiar
  onOcupado?: (ocupado: boolean) => void; // avisa cuando está grabando o generando (para no cambiar de proyecto a medias)
  onSubiendoDrive?: (activo: boolean) => void; // hay una subida a Drive en curso (para preguntar antes de cambiar de proyecto)
  sceneUpdate: { scene: number; url: string; n: number } | null;
  incomingTopic?: { text: string; n: number } | null;
  // Fotos de «Secuencia de fotos» para armar el video con NOVA (n cambia en cada envío). ReelProyectos ya
  // decidió si van en este video o en uno nuevo: aquí se cargan.
  incomingSecuencia?: SecuenciaEntrante | null;
  onEditScene: (i: number, src: string) => void;
  onOpenBrand: () => void;
  onVideo: (blob: Blob, prompt: string) => void;
  settings: Settings;
  brand: Brand;
  gallery: Item[];
  onImages: (items: Item[]) => void;
  handoff: { url: string; n: number; videoId?: string } | null; // foto (url) o video de la galería (videoId) que llega de otra sección
}) {
  // Todo lo que escribes se guarda: no se pierde al cambiar de pestaña ni al cerrar la app.
  const [topic, setTopic] = usePersistentState("reel:tema", "");
  const [format, setFormat] = usePersistentState<ReelFormat>("reel:formato", "9:16");
  // Las secciones del editor van en pestañas: se ve una a la vez y la última abierta se recuerda
  const [seccion, setSeccion] = usePersistentState<"clips" | "voz" | "musica" | "marca" | "formato">("reel:seccion", "clips");
  const [aMano, setAMano] = usePersistentState("reel:a-mano", false); // el editor a mano, cerrado al inicio
  const [guardados, setClips] = usePersistentState<Clip[]>(
    "reel:escenas-datos",
    clipsIniciales(),
    undefined,
    // Las fotos van al almacenamiento del dispositivo (IndexedDB); aquí solo se guarda su id y los textos.
    (s) => s.map((sc) => ({ ...sc, image: sc.imageId || !sc.image.startsWith("data:") ? (sc.imageId ? "" : sc.image) : "", loading: false }))
  );
  // Segundos por escena de antes del editor: solo sirve para dar duración a un borrador viejo
  const [segundosViejos] = usePersistentState("reel:segundos", 3);
  // Un borrador de antes del editor (escenas sin id ni duración) se convierte a clips una sola vez
  const clips = useMemo(
    () => (Array.isArray(guardados) && guardados.length > 0 && guardados.every(esClip) ? guardados : normalizarClips(guardados, segundosViejos)),
    [guardados, segundosViejos]
  );
  useEffect(() => {
    if (clips !== guardados) setClips(clips);
  }, [clips, guardados, setClips]);
  // Siempre la lista más reciente, también dentro de tareas que tardan (subir foto, crear imagen)
  const clipsRef = useRef(clips);
  clipsRef.current = clips;
  const [elegido, setElegido] = useState(-1);
  // Videos propios: archivoId → enlace local para verlo y grabarlo (null = el archivo ya no está en este dispositivo)
  const [urlsVideo, setUrlsVideo] = useState<Record<string, string | null>>({});
  const urlsRef = useRef(urlsVideo);
  urlsRef.current = urlsVideo;
  useEffect(() => {
    const faltan = [...new Set(clips.flatMap((c) => (c.tipo === "video" && c.archivoId && !(c.archivoId in urlsRef.current) ? [c.archivoId] : [])))];
    if (faltan.length === 0) return;
    let vivo = true;
    (async () => {
      for (const id of faltan) {
        const blob = await abrirVideo(id);
        if (!vivo) return;
        if (id in urlsRef.current) continue;
        // El enlace se crea una sola vez, fuera del cambio de estado (React puede repetir esa función)
        const enlace = blob ? URL.createObjectURL(blob) : null;
        setUrlsVideo((u) => {
          if (!(id in u)) return { ...u, [id]: enlace };
          if (enlace) URL.revokeObjectURL(enlace);
          return u;
        });
      }
    })();
    return () => {
      vivo = false;
    };
  }, [clips]);
  // Al salir se sueltan los enlaces locales
  useEffect(() => () => Object.values(urlsRef.current).forEach((u) => u && URL.revokeObjectURL(u)), []);
  const [volVoz, setVolVoz] = usePersistentState("reel:vol-voz", 1);
  const [volClips, setVolClips] = usePersistentState("reel:vol-clips", 1);

  // id guardado → foto que tiene (para saber si cambió)
  const savedImages = useRef(new Map<string, string>());
  const restored = useRef(false);
  const [recuperado, setRecuperado] = useState(false); // ya se recuperaron las fotos guardadas
  const [avisosVideo, setAvisosVideo] = useState<string[]>([]); // lo que no salió como se pidió en el último video
  const [avisoGuardado, setAvisoGuardado] = useState(""); // un guardado en el dispositivo no entró: qué decirle
  // Dice la causa real: sin espacio (con cuánto hay ocupado), navegador en modo privado, o una foto que no se pudo leer
  const noSeGuardo = (causa: FalloGuardado) => void storageUsage().then((uso) => setAvisoGuardado(avisoDeGuardado(causa, uso)));
  const guardando = useRef(new Map<string, string>()); // id del clip → foto que se está guardando
  const noGuardadas = useRef(new Map<string, string>()); // id del clip → foto que no se pudo guardar (no se reintenta sola)

  // Deshacer y rehacer (solo en memoria, hasta 50 pasos)
  const hist = useRef<{ pasado: Clip[][]; futuro: Clip[][] }>({ pasado: [], futuro: [] });
  const [pasos, setPasos] = useState({ atras: 0, adelante: 0 });
  const ultimaEdicion = useRef({ llave: "", t: 0 });
  const poner = (lista: Clip[]) => {
    clipsRef.current = lista;
    setClips(lista);
  };
  // Cambio interno (el «Creando…», el id de la foto guardada): no cuenta como paso para deshacer
  const interno = (fn: (c: Clip[]) => Clip[]) => poner(fn(clipsRef.current));
  // Cambio hecho por la persona: se puede deshacer. Con `llave`, los cambios seguidos del mismo
  // campo (escribir un texto, arrastrar la duración) cuentan como un solo paso.
  function editar(fn: (c: Clip[]) => Clip[], llave = "") {
    const antes = clipsRef.current;
    const nuevo = fn(antes);
    if (nuevo === antes) return;
    const ahora = Date.now();
    const junta = !!llave && ultimaEdicion.current.llave === llave && ahora - ultimaEdicion.current.t < 1500;
    ultimaEdicion.current = { llave, t: ahora };
    if (!junta) hist.current = { pasado: anotar({ pasado: hist.current.pasado, presente: antes, futuro: [] }, nuevo).pasado, futuro: [] };
    else hist.current = { pasado: hist.current.pasado, futuro: [] };
    setPasos({ atras: hist.current.pasado.length, adelante: 0 });
    poner(nuevo);
  }
  // Al volver a un paso anterior: cada clip recupera su foto guardada (o se vuelve a guardar si ya se borró)
  function reconciliar(lista: Clip[]): Clip[] {
    const usados = new Set<string>();
    return lista.map((c) => {
      const limpio: Clip = { ...c, loading: false };
      if (!c.image) return limpio;
      let id = c.imageId && savedImages.current.get(c.imageId) === c.image ? c.imageId : undefined;
      if (!id) for (const [k, v] of savedImages.current) if (v === c.image && !usados.has(k)) id = k;
      if (id && usados.has(id)) id = undefined;
      if (id) usados.add(id);
      // Una foto que llegó por enlace y sigue igual conserva su id aunque no esté en la lista de esta sesión
      if (!id && c.imageId && !savedImages.current.has(c.imageId) && !c.image.startsWith("data:") && !borradas.current.has(c.imageId)) id = c.imageId;
      if (id) limpio.imageId = id;
      else delete limpio.imageId;
      return limpio;
    });
  }
  const borradas = useRef(new Set<string>()); // fotos guardadas que ya se quitaron del dispositivo
  function pasoHistorial(fn: typeof deshacer) {
    const h = fn({ pasado: hist.current.pasado, presente: clipsRef.current, futuro: hist.current.futuro });
    if (h.presente === clipsRef.current) return;
    hist.current = { pasado: h.pasado, futuro: h.futuro };
    ultimaEdicion.current = { llave: "", t: 0 };
    setPasos({ atras: h.pasado.length, adelante: h.futuro.length });
    const lista = reconciliar(h.presente);
    poner(lista);
    setElegido((e) => Math.min(e, lista.length - 1));
  }
  // Quita del dispositivo la foto guardada de un clip (si se deshace, se vuelve a guardar sola)
  function olvidarFoto(id?: string) {
    if (!id) return;
    savedImages.current.delete(id);
    borradas.current.add(id);
    deleteFile(id).catch(() => {});
  }

  // Al abrir la app: recuperar las fotos de los clips desde el dispositivo.
  useEffect(() => {
    if (restored.current) return;
    const missing = clips.filter((sc) => sc.imageId && !sc.image);
    const t = setTimeout(async () => {
      restored.current = true;
      for (const sc of missing) {
        const blob = await getFile(sc.imageId!).catch(() => null);
        if (!blob) {
          // El archivo ya no está en el dispositivo: el clip queda vacío de verdad (y libre para otra foto)
          interno((all) => all.map((x) => (x.imageId === sc.imageId && !x.image ? { ...x, imageId: undefined } : x)));
          continue;
        }
        const url = await blobToDataUrl(blob);
        savedImages.current.set(sc.imageId!, url);
        interno((all) => all.map((x) => (x.imageId === sc.imageId && !x.image ? { ...x, image: url } : x)));
      }
      // Los videos subidos que ya no usa ningún clip se borran del dispositivo (al abrir no hay nada que deshacer)
      void limpiarHuerfanos([...clipsRef.current.flatMap((c) => (c.archivoId ? [c.archivoId] : [])), ...videosDeOtros]);
      setRecuperado(true); // lo que llegó mientras tanto (una imagen enviada desde otra sección) ya se puede guardar
    }, 400); // espera a que se cargue el borrador guardado
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clips]);

  // Cada foto nueva o cambiada se guarda en el dispositivo.
  useEffect(() => {
    if (!restored.current) return;
    clips.forEach((sc) => {
      if (!sc.image) return;
      if (sc.imageId && savedImages.current.get(sc.imageId) === sc.image) return;
      if (sc.imageId && !savedImages.current.has(sc.imageId) && !sc.image.startsWith("data:")) return;
      if (guardando.current.get(sc.id) === sc.image || noGuardadas.current.get(sc.id) === sc.image) return;
      const old = sc.imageId;
      const imagen = sc.image;
      const id = `reel-${Math.random().toString(36).slice(2, 10)}`;
      guardando.current.set(sc.id, imagen);
      (async () => {
        // Primero se escribe. Solo si quedó guardada, el clip apunta a la foto nueva y se borra la anterior.
        const r = await guardarConfirmado({
          id,
          blob: await toBlob(imagen).catch(() => null),
          poner: putFile,
          quitar: deleteFile,
          vigente: () => clipsRef.current.some((x) => x.id === sc.id && x.image === imagen),
        });
        if (guardando.current.get(sc.id) === imagen) guardando.current.delete(sc.id);
        if (r === "sin_leer" || r === "sin_espacio") {
          noGuardadas.current.set(sc.id, imagen);
          // Una imagen que es un enlace de internet no necesita copia: el enlace mismo queda guardado en el proyecto
          if (!(r === "sin_leer" && /^https?:/.test(imagen))) noSeGuardo(r);
          return;
        }
        if (r !== "ok") return;
        noGuardadas.current.delete(sc.id);
        savedImages.current.set(id, imagen);
        interno((all) => all.map((x) => (x.id === sc.id && x.image === imagen ? { ...x, imageId: id } : x)));
        // La foto anterior se borra solo si ningún otro clip la sigue usando
        if (old && !clipsRef.current.some((x) => x.imageId === old)) olvidarFoto(old);
      })();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clips, recuperado]);
  const [pendientes, setPendientes] = usePersistentState<TomasPendientes>("reel:tomas-pendientes", null);
  const [estadoIa, setEstadoIa] = useState("");
  const [invitarPlan, setInvitarPlan] = useState(false);
  const subidas = useRef(new Map<string, string>()); // sha256 → llave de la foto ya subida
  // Voces ya generadas en esta sesión (voz + guion → audio sin estilo): cambiar entre ellas es al instante y no gasta
  const vocesHechas = useRef(new Map<string, string>());
  // La misma voz ya con un estilo aplicado (voz + estilo + guion → audio): cambiar de estilo no vuelve a pedirla
  const vocesConEstilo = useRef(new Map<string, string>());
  // Cada caja guarda solo las 3 voces más recientes (son audios grandes en la memoria)
  const guardarReciente = (caja: Map<string, string>, llave: string, audio: string) => {
    caja.delete(llave);
    caja.set(llave, audio);
    while (caja.size > 3) caja.delete(caja.keys().next().value as string);
  };
  // Los clips de IA del último video: para volver a grabarlo (otra voz, música o texto) sin pedirlos de nuevo
  const ultimosClips = useRef<{ firma: string; clips: (string | null)[]; cuando: number } | null>(null);
  const [vozCambio, setVozCambio] = useState(false);
  const { activo: cuentasOn, cuenta, abrirPlanes, abrirMiCuenta } = useCuenta();
  const conCuenta = cuentasOn && !!cuenta?.usuario;
  const esDemo = !!cuenta?.usuario && cuenta.efectivo.plan === "prueba";
  const tomasMarcadas = clips.filter((s) => s.image && s.tipo === "toma").length;
  const [brandName, setBrandName] = usePersistentState("reel:negocio", brand.name);
  const [cta, setCta] = usePersistentState("reel:cta", "");
  // Color, logo y letra vienen de «Mi marca»; el color se puede cambiar solo para este reel.
  const [accentOverride, setAccentOverride] = usePersistentState("reel:acento", "");
  const accent = accentOverride || brandAccent(brand);
  const logo = brand.logo;
  const [useLogo, setUseLogo] = usePersistentState("reel:usar-logo", true);
  const miniaturas = useTamanoMiniaturas();
  const [subtitlesOn, setSubtitlesOn] = usePersistentState("reel:subtitulos", true);
  // Estilo y lugar de los subtítulos (lib/subtitulos-estilo.ts)
  const [subEstiloGuardado, setSubEstilo] = usePersistentState<EstiloSub>("reel:subEstilo", "resaltado");
  const [subPosGuardada, setSubPos] = usePersistentState<PosSub>("reel:subPos", "abajo");
  const subEstilo = limpiarEstiloSub(subEstiloGuardado);
  const subPos = limpiarPosSub(subPosGuardada);
  const [script, setScript] = usePersistentState("reel:guion", "");
  const [filtro, setFiltro] = usePersistentState<IdFiltro>("reel:filtro", "ninguno"); // el look de color de este video
  const [musicOn, setMusicOn] = usePersistentState("reel:musica", true);
  const [musicStyle, setMusicStyle] = usePersistentState<MusicStyleId>("reel:musica-estilo", "pop");
  const [musicSeed, setMusicSeed] = usePersistentState("reel:musica-version", 1);
  const [musicVolume, setMusicVolume] = usePersistentState("reel:musica-volumen", 0.6);
  const [musicSource, setMusicSource] = usePersistentState<"generated" | "library" | "propia">("reel:musica-fuente", "generated");
  // Canción propia: se guarda en el dispositivo y se usa como música de fondo
  const [cancionPropia, setCancionPropia] = usePersistentState<{ id: string; nombre: string } | null>("reel:cancion-propia", null);
  const [urlCancion, setUrlCancion] = useState("");
  useEffect(() => {
    if (!cancionPropia?.id) return setUrlCancion("");
    let vivo = true;
    let enlace = "";
    (async () => {
      const blob = await getFile(cancionPropia.id).catch(() => null);
      if (!vivo) return;
      if (!blob) return setCancionPropia(null); // ya no está en este dispositivo
      enlace = URL.createObjectURL(blob);
      setUrlCancion(enlace);
    })();
    return () => {
      vivo = false;
      if (enlace) URL.revokeObjectURL(enlace);
    };
  }, [cancionPropia, setCancionPropia]);
  const subirCancion = (f: File) =>
    run("Guardando tu canción…", async () => {
      if (f.size > 25 * 1024 * 1024) throw new Error("Esa canción pesa más de 25 MB.");
      // Se comprueba que el navegador la puede abrir antes de guardarla
      await new OfflineAudioContext(1, 1, 44100).decodeAudioData(await f.arrayBuffer()).catch(() => {
        throw new Error("Ese archivo de audio no se puede abrir en tu navegador.");
      });
      const id = `reelsong-${Math.random().toString(36).slice(2, 10)}`;
      await putFile(id, f);
      if (cancionPropia?.id) deleteFile(cancionPropia.id).catch(() => {});
      setCancionPropia({ id, nombre: f.name.slice(0, 60) });
      setMusicSource("propia");
      setMusicOn(true);
    });
  const conCancionPropia = musicSource === "propia" && !!urlCancion;
  // «Fotos al ritmo de la música»: acomoda la duración de cada foto para que el cambio caiga en el golpe
  const [midiendoRitmo, setMidiendoRitmo] = useState(false);
  const [avisoRitmo, setAvisoRitmo] = useState("");
  const [songId, setSongId] = usePersistentState("reel:cancion", "advertime");
  // El ritmo de la música que está puesta. Se mide una vez y se guarda mientras no cambie la música.
  const ritmoMedido = useRef<{ de: string; ritmo: Ritmo | null } | null>(null);
  const musicaActual = `${musicSource}|${musicStyle}|${musicSeed}|${songId}|${urlCancion ?? ""}`;
  // null = no hay un ritmo claro. Lanza si no se pudo escuchar la música. "sin-cancion" = falta subirla.
  async function ritmoDeLaMusica(): Promise<Ritmo | null | "sin-cancion"> {
    if (ritmoMedido.current?.de === musicaActual) return ritmoMedido.current.ritmo;
    let ritmo: Ritmo | null;
    if (musicSource === "generated") ritmo = ritmoDeBpm(bpmDeMusica(musicStyle, musicSeed));
    else {
      // Canción grabada: se mide su pulso aquí mismo, en el dispositivo
      let buf: AudioBuffer;
      if (musicSource === "library") buf = await loadSong(songId);
      else {
        if (!urlCancion) return "sin-cancion";
        const ctx = new OfflineAudioContext(1, 44100, 44100);
        buf = await ctx.decodeAudioData(await (await fetch(urlCancion)).arrayBuffer());
      }
      ritmo = detectarRitmo(buf.getChannelData(0), buf.sampleRate);
    }
    ritmoMedido.current = { de: musicaActual, ritmo };
    return ritmo;
  }
  async function fotosAlRitmo() {
    setAvisoRitmo("");
    setMidiendoRitmo(true);
    try {
      const ritmo = await ritmoDeLaMusica();
      if (ritmo === "sin-cancion") return setAvisoRitmo(tr("Primero sube tu canción."));
      if (!ritmo) return setAvisoRitmo(tr("No encontré un ritmo claro en esta canción. Prueba con otra o con la música compuesta por la app."));
      const ahora = clipsRef.current; // los de este momento: una orden pudo cambiarlos justo antes
      const r = cortesAlRitmo(ahora.map(duracionClip), ahora.map((c) => c.tipo === "foto" && presente(c)), ritmo, { min: MIN_FOTO, max: MAX_FOTO });
      if (r.cambiadas === 0) return setAvisoRitmo(tr("Tus fotos ya cambian al ritmo de la música."));
      editar((c) => c.map((x, i) => (x.tipo === "foto" && presente(x) ? { ...x, segundos: r.segundos[i] } : x)));
      setAvisoRitmo(`${tr("Listo: tus fotos ahora cambian al ritmo")} (${Math.round(ritmo.bpm)} BPM). ${tr("Si no te gusta, toca «Deshacer».")}`);
    } catch {
      setAvisoRitmo(tr("No pude escuchar la música. Inténtalo de nuevo."));
    } finally {
      setMidiendoRitmo(false);
    }
  }
  // «Imán al ritmo»: mientras está encendido, al cambiar a mano la duración de una foto el corte se pega al golpe.
  // ritmoIman = el ritmo con el que trabaja el imán (null: apagado, o la música no tiene un ritmo claro)
  const [iman, setIman] = usePersistentState("reel:iman", false);
  const [ritmoIman, setRitmoIman] = useState<Ritmo | null>(null);
  const [avisoIman, setAvisoIman] = useState("");
  useEffect(() => {
    if (!iman || !musicOn) return setRitmoIman(null);
    let vivo = true;
    ritmoDeLaMusica()
      .then((r) => {
        if (!vivo) return;
        const ritmo = r && r !== "sin-cancion" ? r : null;
        setRitmoIman(ritmo);
        setAvisoIman(ritmo ? "" : tr("El imán necesita música con un ritmo claro: con esta no puede pegar los cortes."));
      })
      .catch(() => vivo && setRitmoIman(null));
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [iman, musicOn, musicaActual]);
  const listenNode = useRef<AudioBufferSourceNode | null>(null);
  const listenCtx = useRef<AudioContext | null>(null);
  const stopListen = () => {
    try {
      listenNode.current?.stop();
    } catch {
      /* nada */
    }
    listenNode.current = null;
  };
  const listenMusic = (seed: number, style: MusicStyleId = musicStyle, song?: string) =>
    run(song ? "Cargando canción…" : "Componiendo una muestra…", async () => {
      stopListen();
      const buf = song ? await loadSong(song) : await renderMusic({ style, seed, duration: 15 });
      if (!listenCtx.current) listenCtx.current = new AudioContext();
      await listenCtx.current.resume();
      const s = listenCtx.current.createBufferSource();
      s.buffer = buf;
      const g = listenCtx.current.createGain();
      g.gain.value = musicVolume;
      s.connect(g).connect(listenCtx.current.destination);
      s.start();
      listenNode.current = s;
    });
  const [voice, setVoice] = useState("");
  // La voz generada se guarda en el dispositivo: al recargar no hay que generarla (ni pagarla) otra vez
  const [vozArchivo, setVozArchivo] = usePersistentState<{ id: string } | null>("reel:voz-archivo", null);
  const vozLista = useRef(false); // ya se intentó recuperar la voz guardada
  const vozGuardada = useRef(""); // el audio que corresponde al archivo guardado
  useEffect(() => {
    if (vozLista.current) return;
    const t = setTimeout(async () => {
      vozLista.current = true;
      if (!vozArchivo?.id) return;
      const blob = await getFile(vozArchivo.id).catch(() => null);
      if (!blob) return setVozArchivo(null);
      const audio = await blobToDataUrl(blob);
      vozGuardada.current = audio;
      setVoice((v) => v || audio);
    }, 400); // espera a que se cargue el borrador guardado
    return () => clearTimeout(t);
  }, [vozArchivo, setVozArchivo]);
  useEffect(() => {
    if (!vozLista.current || voice === vozGuardada.current) return;
    const anterior = vozArchivo?.id;
    vozGuardada.current = voice;
    if (!voice) {
      setVozArchivo(null);
      if (anterior) deleteFile(anterior).catch(() => {});
      return;
    }
    const id = `reelvoz-${Math.random().toString(36).slice(2, 10)}`;
    const audio = voice;
    (async () => {
      // Primero se escribe; solo si quedó guardada se apunta a ella
      const r = await guardarConfirmado({
        id,
        blob: await toBlob(audio).catch(() => null),
        poner: putFile,
        quitar: deleteFile,
        vigente: () => vozGuardada.current === audio,
      });
      if (r === "cambio") return; // ya hay otra voz: esa se guarda por su cuenta
      // La voz anterior ya no es la del video: su archivo se quita en cualquier caso
      if (anterior) deleteFile(anterior).catch(() => {});
      if (r === "ok") return setVozArchivo({ id });
      setVozArchivo(null);
      noSeGuardo(r === "sin_leer" ? "sin_leer" : "sin_espacio");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [voice]);
  const [voiceId, setVoiceId] = usePersistentState<string>("reel:voz", DEFAULT_VOICE[getLang()]);
  const [estiloGuardado, setEstiloGuardado] = usePersistentState<string>("reel:estilo-voz", "natural");
  const estiloActual = estiloVoz(estiloGuardado);
  const [picking, setPicking] = useState<number | null>(null);
  const [busy, setBusy] = useState("");
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<{ url: string; blob: Blob; ext: string; seconds: number } | null>(null);
  // Subidas a Drive del video o la portada: quitar el resultado las cancela, así que se pregunta antes.
  const subidasDrive = useRef(0);
  const [avisoDrive, setAvisoDrive] = useState("");
  const alSubirDrive = useCallback(
    (activo: boolean) => {
      subidasDrive.current = Math.max(0, subidasDrive.current + (activo ? 1 : -1));
      onSubiendoDrive?.(subidasDrive.current > 0);
    },
    [onSubiendoDrive],
  );
  // true = se puede quitar el resultado (no hay subida, o la persona aceptó cancelarla)
  async function soltarResultado(): Promise<boolean> {
    if (subidasDrive.current <= 0) return true;
    if (!(await confirmar(tr("La subida a Drive sigue en curso. ¿Cancelarla?")))) return false;
    setAvisoDrive("Se canceló la subida a Drive.");
    return true;
  }
  useEffect(() => {
    if (!avisoDrive) return;
    const t = setTimeout(() => setAvisoDrive(""), 7000);
    return () => clearTimeout(t);
  }, [avisoDrive]);
  const [error, setError] = useState("");
  const preview = useRef<HTMLCanvasElement>(null);

  // Portada: un cuadro del video terminado, para descargarlo como imagen
  const videoFinal = useRef<HTMLVideoElement>(null);
  const salida = useRef<HTMLDivElement>(null);
  // Al empezar a grabar y al terminar, la pantalla baja a donde se ve el video
  const aLaVista = (el: HTMLElement | null) => el?.scrollIntoView({ behavior: "smooth", block: "center" });
  const [momentoPortada, setMomentoPortada] = useState(0);
  // La portada es el cuadro del video que se ve ahora (JPG en data URL).
  function capturarPortada(): string | null {
    const v = videoFinal.current;
    if (!v || !v.videoWidth) return null;
    const c = document.createElement("canvas");
    c.width = v.videoWidth;
    c.height = v.videoHeight;
    c.getContext("2d")!.drawImage(v, 0, 0);
    return c.toDataURL("image/jpeg", 0.92);
  }
  function descargarPortada() {
    const url = capturarPortada();
    if (!url) return;
    const a = document.createElement("a");
    a.href = url;
    a.download = "portada-innovationtech.jpg";
    a.click();
  }

  useEffect(() => {
    // Si la app se cerró mientras se creaba una imagen, quitamos el «Creando…».
    const t = setTimeout(() => setClips((s) => s.map((sc) => (sc.loading ? { ...sc, loading: false } : sc))), 0);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Imagen enviada desde «Animar en video»: va al primer clip libre (o a uno nuevo al final).
  useEffect(() => {
    if (!handoff) return;
    if (handoff.videoId) {
      // Video de la galería («Usar en… Video»): un clip nuevo al final con ese video
      const nuevo = nuevoClip();
      setClips((s) => [...s, nuevo]);
      void videoDeGaleria(nuevo.id, handoff.videoId);
      return;
    }
    setClips((s) => ponerEnLibre(s, handoff.url));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [handoff, setClips]);
  useEffect(() => setBrandName((b) => b || brand.name), [brand.name]);
  // Al salir del Creador de Reels ya no hay demo a la vista
  useEffect(() => () => marcarDemoALaVista(false), []);
  // Tema enviado desde el calendario de contenido
  useEffect(() => {
    if (incomingTopic) setTopic(incomingTopic.text);
  }, [incomingTopic, setTopic]);
  // Escena que vuelve del editor
  useEffect(() => {
    if (!sceneUpdate) return;
    setClips((s) => s.map((sc, j) => (j === sceneUpdate.scene ? { ...sc, image: sceneUpdate.url, deIA: undefined, loading: false } : sc)));
  }, [sceneUpdate, setClips]);

  const canRecord = typeof window === "undefined" ? true : supportedRecording() !== null;
  const galleryImages = gallery.filter((g) => g.kind === "imagen");
  const cfHeaders = { "x-cf-account": settings.cfAccountId, "x-cf-token": settings.cfToken };

  // Cambia un clip por su id (sirve aunque se haya movido mientras se cargaba o creaba su foto)
  const porId = (id: string, cambios: Partial<Clip>) => (c: Clip[]) => cambiar(c, c.findIndex((x) => x.id === id), cambios);

  async function writeWithAi(): Promise<{ captions: string[]; imagePrompts: string[] } | null> {
    const res = await fetch("/api/text", {
      method: "POST",
      headers:
        settings.textProvider === "cloudflare"
          ? { "content-type": "application/json", ...cfHeaders }
          : { "content-type": "application/json", "x-anthropic-key": settings.anthropicKey },
      body: JSON.stringify({
        mode: "reel",
        scenes: clips.length,
        prompt: topic,
        brand: brandContext(brand),
        provider: settings.textProvider,
        model: settings.textProvider === "cloudflare" ? settings.cfTextModel : settings.textModel,
      }),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error);
    editar((s) => s.map((sc, i) => ({ ...sc, caption: data.captions[i] ?? sc.caption, prompt: data.imagePrompts?.[i] ?? sc.prompt })));
    if (data.cta) setCta(data.cta);
    if (data.voiceover) setScript(data.voiceover);
    return data;
  }

  // ¿Esta imagen de verdad se puede ver? Un archivo guardado que llegó dañado o vacío no debe entrar a un video:
  // al grabar lo detendría todo con «Una de las imágenes no se pudo abrir».
  const seAbre = (src: string): Promise<boolean> =>
    new Promise((res) => {
      if (!src) return res(false);
      const img = new Image();
      const fin = (ok: boolean) => {
        clearTimeout(reloj);
        res(ok);
      };
      const reloj = setTimeout(() => fin(false), 10_000);
      img.onload = () => fin(img.naturalWidth > 0);
      img.onerror = () => fin(false);
      img.src = src;
    });

  async function makeImage(id: string, promptText: string) {
    if (!promptText.trim()) throw new Error("Escribe primero el tema del reel o los textos.");
    interno(porId(id, { loading: true }));
    try {
      const cf = settings.imageProvider === "cloudflare";
      const res = await fetch("/api/image", {
        method: "POST",
        headers: cf
          ? { "content-type": "application/json", ...cfHeaders }
          : { "content-type": "application/json", "x-replicate-key": settings.replicateKey },
        body: JSON.stringify({
          prompt: promptText + brandVisual(brand),
          aspectRatio: format,
          count: 1,
          provider: settings.imageProvider,
          model: cf ? settings.cfImageModel : settings.imageModel,
          refModel: settings.cfRefModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      const url = data.urls[0];
      interno(porId(id, { loading: false }));
      // deIA: la creó la IA para este video; un video nuevo la cambia por otra (lib/director.ts, «armar»)
      editar(porId(id, { image: url, deIA: true }));
      onImages([{ kind: "imagen", url, prompt: promptText, date: new Date().toISOString() }]);
    } catch (e) {
      interno(porId(id, { loading: false }));
      throw e;
    }
  }

  async function run(label: string, fn: () => Promise<unknown>) {
    setBusy(label);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(friendlyError((e as Error).message));
    } finally {
      setBusy("");
    }
  }

  const createAll = () =>
    run("Escribiendo y creando imágenes…", async () => {
      if (!topic.trim()) throw new Error("Escribe de qué trata el reel.");
      const data = await writeWithAi();
      if (!data) return;
      // Solo crea imágenes para los clips que aún no tienen una.
      // De 3 en 3 para no saturar el límite gratuito de Cloudflare.
      const pending = clipsRef.current.map((sc, i) => ({ id: sc.id, i, vacio: !presente(sc) })).filter((x) => x.vacio);
      let failed: unknown = null;
      for (let k = 0; k < pending.length; k += 3) {
        const batch = pending.slice(k, k + 3);
        setBusy(`Creando imágenes ${k + 1}–${k + batch.length} de ${pending.length}…`);
        const results = await Promise.allSettled(
          batch.map((x) => makeImage(x.id, data.imagePrompts?.[x.i] || `${topic}, ${data.captions[x.i] || ""}`))
        );
        const bad = results.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
        if (bad && !failed) failed = bad.reason;
      }
      if (failed) throw failed;
    });

  // Aplica un estilo de voz (en el aparato) a un audio en data URL; «Natural» lo deja igual
  async function conEstilo(audio: string, estilo: EstiloVoz): Promise<string> {
    if (estilo === "natural") return audio;
    // Con tope: si el estilo no termina de aplicarse, se usa la voz natural en vez de dejar todo esperando
    try {
      return await conTope((async () => blobToDataUrl(await aplicarEstilo(await (await fetch(audio)).arrayBuffer(), estilo)))(), 20000, "estilo");
    } catch {
      return audio;
    }
  }

  // El audio de una voz con un guion: del guardado si ya se generó; si se está pidiendo en este momento, se espera ese mismo
  // pedido (nunca dos a la vez por lo mismo: la voz se cobra una sola vez). No cambia nada en pantalla.
  const vocesEnCamino = useRef(new Map<string, Promise<string>>());
  function audioDeVoz(voz: string, texto: string): Promise<string> {
    const llave = `${voz}|${texto}`;
    const hecha = vocesHechas.current.get(llave);
    if (hecha) return Promise.resolve(hecha);
    const enCamino = vocesEnCamino.current.get(llave);
    if (enCamino) return enCamino;
    const pedido = (async () => {
      // Con tope también en el navegador: el servidor corta a los 25 s, pero si su respuesta nunca llega no se espera para siempre
      const res = await fetch("/api/voice", {
        method: "POST",
        headers: { "content-type": "application/json", ...cfHeaders },
        body: JSON.stringify({ text: texto, lang: getLang(), voice: voz }),
        signal: AbortSignal.timeout(45000),
      }).catch(() => {
        throw new Error("El servicio de voz no respondió a tiempo.");
      });
      // Si el servidor responde vacío (se cortó), se dice algo claro en vez de un error técnico
      const data = await res.json().catch(() => ({ error: "La voz no se pudo generar. Intenta de nuevo; si se repite, usa un guion más corto." }));
      if (!res.ok || !data.audio) throw new Error(data.error || "La voz no se pudo generar. Intenta de nuevo.");
      const audio = data.audio as string;
      guardarReciente(vocesHechas.current, llave, audio);
      return audio;
    })().finally(() => vocesEnCamino.current.delete(llave));
    vocesEnCamino.current.set(llave, pedido);
    return pedido;
  }
  // Adelanta la voz mientras se hacen las imágenes: al llegar su turno ya está (o casi). Si falla, lo dirá el paso de la voz.
  function adelantarVoz(id: string, texto: string) {
    if (!texto.trim()) return;
    const voz = findVoice(id)?.lang === getLang() ? id : DEFAULT_VOICE[getLang()];
    void audioDeVoz(voz, texto).catch(() => {});
  }

  // Genera la voz (o la recupera al instante si esa voz ya se generó con ese mismo guion) y le aplica el estilo
  async function generarVoz(id: string, texto: string, estilo: EstiloVoz = estiloActual) {
    if (!texto.trim()) throw new Error("Escribe el guion de la voz en off.");
    const voz = findVoice(id)?.lang === getLang() ? id : DEFAULT_VOICE[getLang()];
    const llave = `${voz}|${texto}`;
    const llaveEstilo = `${voz}|${estilo}|${texto}`;
    const audio = await audioDeVoz(voz, texto);
    let final = vocesConEstilo.current.get(llaveEstilo);
    if (!final) {
      final = await conEstilo(audio, estilo);
      guardarReciente(vocesConEstilo.current, llaveEstilo, final);
    }
    // lo que se acaba de usar pasa a ser lo más reciente
    guardarReciente(vocesHechas.current, llave, audio);
    guardarReciente(vocesConEstilo.current, llaveEstilo, final);
    setVoice(final);
    if (result) setVozCambio(true);
  }
  const makeVoice = (id: string = voiceId) => run("Generando voz…", () => generarVoz(id, script));

  // Elegir otra voz: si ya había una voz generada, la nueva se genera sola con el mismo guion
  // (o se recupera al instante si ya se había generado antes).
  function elegirVoz(id: string) {
    setVoiceId(id);
    if (!voice) return;
    if (busy) return setVoice(""); // ocupado (grabando): se genera después con «Generar voz»
    void makeVoice(id);
  }

  // Elegir otro estilo: si ya había voz, se vuelve a hacer con el audio guardado (sin pedirlo otra vez)
  function elegirEstilo(valor: string) {
    const estilo = estiloVoz(valor);
    setEstiloGuardado(estilo);
    if (!voice) return;
    void run("Aplicando el estilo…", () => generarVoz(voiceId, script, estilo));
  }

  // «Probar» del estilo: la frase de muestra de la voz elegida, con ese estilo (tocar otra vez la detiene)
  const [probandoEstilo, setProbandoEstilo] = useState<"" | "cargando" | "sonando">("");
  const audioPrueba = useRef<HTMLAudioElement | null>(null);
  useEffect(() => () => audioPrueba.current?.pause(), []); // al salir, se calla
  async function probarEstilo() {
    if (probandoEstilo) {
      audioPrueba.current?.pause();
      audioPrueba.current = null;
      return setProbandoEstilo("");
    }
    setError("");
    setProbandoEstilo("cargando");
    try {
      const lang = getLang();
      const voz = findVoice(voiceId)?.lang === lang ? voiceId : DEFAULT_VOICE[lang];
      let muestra = muestrasVoz.get(voz); // la misma que usa ▶ del selector de voz
      if (!muestra) {
        const res = await fetch("/api/voice", {
          method: "POST",
          headers: { "content-type": "application/json", ...cfHeaders },
          body: JSON.stringify({ text: SAMPLE[lang], lang, voice: voz }),
        });
        const data = await res.json().catch(() => ({ error: "La voz no se pudo generar. Intenta de nuevo." }));
        if (!res.ok || !data.audio) throw new Error(data.error || "La voz no se pudo generar. Intenta de nuevo.");
        muestra = data.audio as string;
        muestrasVoz.set(voz, muestra);
      }
      const llave = `muestra|${voz}|${estiloActual}`;
      let src = vocesConEstilo.current.get(llave);
      if (!src) {
        src = await conEstilo(muestra, estiloActual);
        guardarReciente(vocesConEstilo.current, llave, src);
      }
      const a = new Audio(src);
      audioPrueba.current = a;
      a.onended = a.onerror = () => {
        if (audioPrueba.current === a) setProbandoEstilo("");
      };
      setProbandoEstilo("sonando");
      await a.play();
    } catch (e) {
      setProbandoEstilo("");
      setError(friendlyError((e as Error).message));
    }
  }

  // Lo que comparten grabar y la vista previa: las escenas con su duración, la marca, la voz y la música.
  function opcionesReel(lista: Clip[], clipsIa?: Record<string, string | null>): ReelOptions {
    return {
      escenas: aEscenas(lista, { tomas: clipsIa, videos: urlsVideo }),
      volumenes: { voz: volVoz, clips: volClips },
      cierre: cierreDe(lista),
      format,
      accent,
      brandName,
      cta,
      logo: (useLogo && logo) || undefined,
      font: brand.font || undefined,
      voice: voice || undefined,
      subtitles: voice && subtitlesOn ? { script, highlight: accent, estilo: subEstilo, pos: subPos } : null,
      // Con «Mi canción» elegida pero sin archivo, se usa la música compuesta por la app
      music: musicOn ? { style: musicStyle, seed: musicSeed, volume: musicVolume, song: musicSource === "library" ? songId : undefined, propia: conCancionPropia ? urlCancion : undefined } : null,
      efectos: efectosDe(lista),
      filtro,
    };
  }
  const opcionesAhora = useRef(opcionesReel);
  opcionesAhora.current = opcionesReel;

  // Vista previa: se ve y se oye el video sin grabarlo (no gasta nada; las tomas con IA se ven con zoom).
  const [viendo, setViendo] = useState(false);
  const [estadoPrevia, setEstadoPrevia] = useState("");
  const previa = useRef<AbortController | null>(null);
  const lienzoPrevia = useRef<HTMLCanvasElement>(null);
  function detenerPrevia() {
    previa.current?.abort();
    previa.current = null;
    setViendo(false);
  }
  async function verPrevia() {
    const lista = clipsRef.current;
    const problema = validar(lista);
    if (problema) return setError(problema);
    setError("");
    stopListen();
    const control = new AbortController();
    previa.current = control;
    setViendo(true);
    setEstadoPrevia("Preparando la vista previa…");
    setTimeout(() => aLaVista(lienzoPrevia.current), 50);
    try {
      const tomas = await fuentesTomas(lista);
      if (control.signal.aborted) return;
      await vistaPrevia({ ...opcionesReel(lista, tomas), onStatus: setEstadoPrevia, previewCanvas: lienzoPrevia.current || undefined }, control.signal);
    } catch (e) {
      setError(friendlyError((e as Error).message));
    } finally {
      if (previa.current === control) {
        previa.current = null;
        setViendo(false);
      }
    }
  }
  // Al salir del Creador de Reels la vista previa se detiene
  useEffect(() => () => previa.current?.abort(), []);

  // Cuánto dura la voz: si es más larga que el video, se avisa y se ofrece alargar las fotos.
  const [vozSegundos, setVozSegundos] = useState(0);
  useEffect(() => {
    setVozSegundos(0);
    if (!voice) return;
    let vivo = true;
    (async () => {
      try {
        // Con tope: si el navegador no termina de medirla, el video sigue (solo se pierde el aviso de «voz más larga»)
        const buf = await conTope(
          (async () => new OfflineAudioContext(1, 1, 44100).decodeAudioData(await (await fetch(voice)).arrayBuffer()))(),
          8000,
          "No se pudo medir la voz.",
        );
        if (vivo) setVozSegundos(buf.duration);
      } catch {
        if (vivo) setVozSegundos(-1); // no se pudo medir: no hay aviso
      }
    })();
    return () => {
      vivo = false;
    };
  }, [voice]);
  const total = duracionTotal(clips);
  const segundosClips = total - cierreDe(clips);
  const vozLarga = vozSegundos > 0 && segundosClips > 0 && vozSegundos > segundosClips + 0.05;
  const repartidos = vozLarga ? ajustarAVoz(clips, vozSegundos) : clips;
  const sePuedeRepartir = repartidos.some((c, i) => c.segundos !== clips[i]?.segundos);

  // ---------- Tomas con IA por clip ----------
  // Cada clip animado guarda el id de su toma (trabajoId): así se puede retomar, duplicar y volver a
  // grabar sin pedirla ni cobrarla de nuevo. Los enlaces de los clips caducan en 1 hora: se piden frescos.
  const enlacesToma = useRef(new Map<string, { url: string; cuando: number }>());
  // Tomas cuyo clip ya se borró (las de la prueba gratis duran 30 días) o que el servidor ya no tiene
  const tomasVencidas = useRef(new Set<string>());
  const [estadoToma, setEstadoToma] = useState<Record<string, string>>({}); // id del clip → qué está pasando
  const [animando, setAnimando] = useState<string[]>([]); // clips con una toma en camino
  // El mismo dato, pero al instante: dos toques seguidos no deben pedir (ni cobrar) dos tomas
  const animandoYa = useRef(new Set<string>());
  // Mientras se graba o se anima una toma no se cambia de proyecto ni se empieza otro
  useEffect(() => onOcupado?.(!!busy || animando.length > 0), [busy, animando, onOcupado]);
  // Al ocultarse el resultado mientras se trabaja, el video terminado deja de sonar.
  useEffect(() => {
    if (busy) videoFinal.current?.pause();
  }, [busy]);

  // Consulta tomas y guarda el enlace de las que ya están listas
  async function verTomas(ids: string[]): Promise<{ vistos: TrabajoVisto[]; topeHoy: boolean }> {
    const vistos: TrabajoVisto[] = [];
    let topeHoy = false;
    // De 10 en 10: es lo que el servidor acepta por consulta
    for (let k = 0; k < ids.length; k += 10) {
      const r = await consultarTomas(ids.slice(k, k + 10));
      vistos.push(...r.trabajos);
      topeHoy = topeHoy || r.topeHoy;
    }
    for (const t of vistos) if (t.estado === "listo" && t.clipUrl) enlacesToma.current.set(t.id, { url: t.clipUrl, cuando: Date.now() });
    const vistosIds = new Set(vistos.map((t) => t.id));
    for (const id of ids) {
      const t = vistos.find((x) => x.id === id);
      if (!vistosIds.has(id) || t?.vencido) {
        tomasVencidas.current.add(id);
        enlacesToma.current.delete(id);
      } else tomasVencidas.current.delete(id);
    }
    return { vistos, topeHoy };
  }

  // Las tomas ya generadas de una lista de clips, con enlace fresco: id del clip → enlace
  async function fuentesTomas(lista: Clip[]): Promise<Record<string, string | null>> {
    const conToma = lista.filter((c) => c.tipo === "toma" && c.image && c.trabajoId);
    if (conToma.length === 0 || !conCuenta) return {};
    const viejos = [...new Set(conToma.map((c) => c.trabajoId!))].filter((id) => {
      const e = enlacesToma.current.get(id);
      return !e || Date.now() - e.cuando > 45 * 60 * 1000;
    });
    if (viejos.length) await verTomas(viejos).catch(() => {}); // sin conexión: esas fotos se verán con zoom
    return Object.fromEntries(conToma.map((c) => [c.id, enlacesToma.current.get(c.trabajoId!)?.url ?? null]));
  }

  // Sube la foto (si hace falta) y pide una toma para ese clip. Devuelve el id de la toma.
  async function pedirTomaDe(c: Clip): Promise<string> {
    const f = await prepararFoto(c.image);
    let llave = subidas.current.get(f.sha256);
    // Una foto subida durante la prueba gratis (demo/) ya no sirve si la cuenta cambió de plan: se sube otra vez
    if (llave && llave.startsWith("demo/") !== esDemo) llave = undefined;
    if (!llave) {
      llave = await subirFoto(f, () => {});
      subidas.current.set(f.sha256, llave);
    }
    // La descripción (tema, texto y qué muestra la foto) se guarda con la toma: con ella NOVA puede elegirla después
    const descripcion = [topic, c.caption, c.prompt].map((x) => (x ?? "").trim()).filter(Boolean).join(". ");
    const [id] = await pedirTomas([{ imagenKey: llave, movimiento: c.movimiento ?? "", variacion: c.variacion ?? 0, descripcion }]);
    return id;
  }

  // Espera a que terminen las tomas. enProceso = se acabó la espera y siguen en camino.
  // soltarAlTope: si hoy ya no hay cupo (y nada se genera), vuelve al momento con alTope (sigue en segundo plano).
  async function esperarTomas(
    ids: string[],
    pinta: (t: string) => void,
    opciones: { soltarAlTope?: boolean } = {},
  ): Promise<{ vistos: TrabajoVisto[]; enProceso: boolean; texto: string; alTope?: boolean }> {
    const inicio = Date.now();
    // Mientras aquí se consultan estas tomas, la espera de fondo no las consulta (no se lee dos veces)
    for (const id of ids) primerPlano.current.set(id, (primerPlano.current.get(id) ?? 0) + 1);
    try {
      for (;;) {
        const r = await verTomas(ids);
        if (r.vistos.length === 0) return { vistos: [], enProceso: false, texto: "" };
        const texto = textoEstado({ tipo: "trabajos", trabajos: r.vistos, topeHoy: r.topeHoy });
        pinta(texto);
        if (terminado(r.vistos)) return { vistos: r.vistos, enProceso: false, texto };
        if (opciones.soltarAlTope && esperarEnFondo(r.vistos, r.topeHoy)) return { vistos: r.vistos, enProceso: true, texto, alTope: true };
        // Se espera hasta el límite duro del servidor (45 min) para que resuelva una toma atorada.
        const espera = siguienteEspera(r.vistos, r.topeHoy, Date.now() - inicio);
        if (espera === null) return { vistos: r.vistos, enProceso: true, texto: "" };
        // en tramos cortos, para soltar la espera en cuanto se cancele
        for (let falta = espera; falta > 0 && !cancelado.current && montado.current; falta -= 500) await new Promise((res) => setTimeout(res, Math.min(500, falta)));
        if (cancelado.current) return { vistos: r.vistos, enProceso: true, texto: "" };
        if (!montado.current) return { vistos: r.vistos, enProceso: true, texto: "" }; // se cerró el editor
      }
    } finally {
      for (const id of ids) {
        const n = (primerPlano.current.get(id) ?? 1) - 1;
        if (n > 0) primerPlano.current.set(id, n);
        else primerPlano.current.delete(id);
      }
    }
  }

  // Sin cupo hoy: el editor (y «Animar») quedan libres y aquí se sigue consultando en segundo plano, cada
  // 30 min mientras dure el tope (hasta 24 h). Una sola espera para todas las tomas: las nuevas se suman.
  // clips: toma → clip que la pidió con «Animar» (para pintar su estado al terminar).
  const fondo = useRef({ ids: new Set<string>(), clips: new Map<string, string>(), corriendo: false });
  const primerPlano = useRef(new Map<string, number>()); // tomas que una espera del editor consulta ahora
  const montado = useRef(true);
  const [revisar, setRevisar] = useState<string[] | null>(null); // se dejó de esperar a las 24 h
  useEffect(() => {
    montado.current = true;
    return () => {
      montado.current = false;
    };
  }, []);
  const pintaClip = (clipId: string, t: string) => setEstadoToma((e) => ({ ...e, [clipId]: t }));
  function aFondo(ids: string[], clipId?: string, ahora = false) {
    for (const id of ids) {
      fondo.current.ids.add(id);
      if (clipId) fondo.current.clips.set(id, clipId);
    }
    setRevisar(null);
    void seguirEnFondo(ahora);
  }
  async function seguirEnFondo(ahora = false) {
    const f = fondo.current;
    if (f.corriendo) return;
    f.corriendo = true;
    const desde = Date.now(); // desde cuándo se espera el cupo (para las 24 h)
    let desdeCupo = Date.now(); // desde cuándo hay cupo (para el límite de 45 min)
    let espera: number | null = ahora ? 0 : 30 * 60 * 1000;
    let hayFallo = false;
    try {
      while (montado.current && f.ids.size > 0 && espera !== null) {
        await new Promise((res) => setTimeout(res, espera!));
        if (!montado.current) return;
        const ids = [...f.ids].filter((id) => !primerPlano.current.has(id));
        if (ids.length === 0) {
          espera = 30_000; // el editor las está consultando: se revisa después
          continue;
        }
        let r: Awaited<ReturnType<typeof verTomas>>;
        try {
          r = await verTomas(ids);
        } catch {
          espera = 30 * 60 * 1000; // sin conexión: más tarde
          continue;
        }
        const porId = new Map(r.vistos.map((t) => [t.id, t]));
        for (const id of ids) {
          const t = porId.get(id);
          if (t && t.estado !== "listo" && t.estado !== "fallo") continue;
          // Terminó (o el servidor ya no la tiene)
          const clipId = f.clips.get(id);
          if (clipId) {
            if (t?.estado === "listo") pintaClip(clipId, t.desdeCache ? "Listo al instante" : "Listo");
            else {
              interno((l) => quitarToma(l, id));
              pintaClip(clipId, "");
              if (t) setError("No se pudo generar la toma, te devolvimos tu crédito");
            }
          } else if (t?.estado === "fallo") hayFallo = true;
          f.ids.delete(id);
          f.clips.delete(id);
        }
        const siguen = r.vistos.filter((t) => f.ids.has(t.id));
        if (f.ids.size === 0) {
          setEstadoIa(hayFallo ? "No se pudo generar la toma, te devolvimos tu crédito" : "Tus tomas con IA ya están listas. Toca «Generar con IA» para grabar tu video.");
          void refrescarCuenta();
          return;
        }
        if (siguen.length === 0) {
          espera = 30_000; // las que faltan las consulta el editor ahora
          continue;
        }
        if (r.topeHoy) desdeCupo = Date.now();
        espera = siguienteEspera(siguen, r.topeHoy, r.topeHoy ? Date.now() - desde : Date.now() - desdeCupo);
        const texto = textoEstado({ tipo: "trabajos", trabajos: siguen, topeHoy: r.topeHoy });
        if (espera === null) {
          // Se acabó el tiempo: nada de «Generando…» viejo a la vista
          const pendientes = [...f.ids];
          for (const clipId of f.clips.values()) pintaClip(clipId, "");
          f.ids.clear();
          f.clips.clear();
          if (r.topeHoy) {
            setEstadoIa("Vuelve a revisar mañana.");
            setRevisar(pendientes);
          } else setEstadoIa("");
          return;
        }
        setEstadoIa(texto);
        for (const t of siguen) {
          const clipId = f.clips.get(t.id);
          if (clipId) pintaClip(clipId, textoEstado({ tipo: "trabajos", trabajos: [t], topeHoy: r.topeHoy }));
        }
      }
    } finally {
      f.corriendo = false;
    }
  }

  // Anima (o rehace) la foto de un solo clip. El resto del editor sigue usable mientras tanto.
  async function animarClip(clipId: string, rehacer = false) {
    if (busy || animandoYa.current.has(clipId)) return;
    const lugar = () => clipsRef.current.findIndex((x) => x.id === clipId);
    let c = clipsRef.current[lugar()];
    if (!c || c.tipo !== "toma" || !c.image) return;
    animandoYa.current.add(clipId);
    const pinta = (t: string) => setEstadoToma((e) => ({ ...e, [clipId]: t }));
    setAnimando((a) => [...a, clipId]);
    setError("");
    let subioVariacion = false;
    try {
      if (esDemo) marcarDemoALaVista(true); // si la prueba vence mientras tanto, no se tapa el video
      let id = rehacer ? undefined : c.trabajoId;
      if (rehacer && c.trabajoId) {
        interno((l) => rehacerToma(l, lugar()));
        subioVariacion = true;
        c = clipsRef.current[lugar()];
      }
      if (!id) {
        pinta("Subiendo la foto…");
        id = await pedirTomaDe(c);
        subioVariacion = false; // ya quedó pedida con esa variación
        const pedida = id;
        interno((l) => ponerToma(l, lugar(), pedida));
        void refrescarCuenta(); // actualiza «te quedan X tomas»
      }
      const r = await esperarTomas([id], pinta, { soltarAlTope: true });
      if (r.alTope) {
        // Hoy ya no hay cupo: el clip deja de estar «animando» y se sigue esperando en segundo plano
        pinta(r.texto);
        aFondo([id], clipId);
        return;
      }
      if (r.enProceso) return pinta(r.texto || "Sigue en proceso. Vuelve en unos minutos y toca «Animar» otra vez: no se cobra de nuevo.");
      const t = r.vistos[0];
      if (!t || t.estado === "fallo") {
        const fallida = id;
        interno((l) => quitarToma(l, fallida));
        pinta("");
        setError(t ? "No se pudo generar la toma, te devolvimos tu crédito" : "No encontramos esa toma. Vuelve a animar la foto.");
        void refrescarCuenta();
        return;
      }
      pinta(t.desdeCache ? "Listo al instante" : "Listo");
      void refrescarCuenta();
    } catch (e) {
      // No se llegó a pedir: la variación vuelve a como estaba
      if (subioVariacion) interno((l) => l.map((x) => (x.id === clipId && x.variacion ? { ...x, variacion: x.variacion - 1 } : x)));
      pinta("");
      setError(friendlyError((e as Error).message));
    } finally {
      animandoYa.current.delete(clipId);
      setAnimando((a) => a.filter((x) => x !== clipId));
    }
  }

  // Graba el video. Las fotos con toma ya generada salen con su movimiento; las demás, con zoom.
  async function grabar(lista: Clip[]) {
    const problema = validar(lista);
    if (problema) throw new Error(problema);
    if (!(await soltarResultado())) throw new Error("Espera a que termine la subida a Drive y vuelve a intentarlo.");
    detenerPrevia();
    setResult(null);
    setAvisosVideo([]);
    setProgress(0);
    if (result) URL.revokeObjectURL(result.url);
    const tomas = await fuentesTomas(lista);
    // Nada se vuelve imagen fija en silencio: un video que ya no está en el dispositivo detiene la grabación;
    // una toma con IA que no se pudo traer (sin conexión) se avisa al terminar.
    // Si los videos del proyecto aún se están abriendo (recién cargada la app), se espera un momento
    const idsVideo = lista.flatMap((c) => (c.tipo === "video" && c.archivoId ? [c.archivoId] : []));
    for (let k = 0; k < 50 && idsVideo.some((id) => !(id in urlsRef.current)); k++) await new Promise((r) => setTimeout(r, 100));
    const faltan = sinFuente(lista, { tomas, videos: urlsRef.current, vencidas: tomasVencidas.current });
    if (cancelado.current) return avisarCancelado();
    if (faltan.videos.length) {
      throw new Error(`El video del clip ${faltan.videos.join(", ")} no está en este dispositivo. Vuelve a subirlo o quita ese clip.`);
    }
    const avisos = [
      ...(faltan.tomas.length
        ? [`No se pudo traer la toma con IA del clip ${faltan.tomas.join(", ")} (revisa tu conexión): ahí la foto se ve con zoom. Vuelve a crear el video cuando tengas señal; no se cobra de nuevo.`]
        : []),
      ...(faltan.vencidas.length
        ? [`La toma con IA del clip ${faltan.vencidas.join(", ")} ya venció y se borró: ahí la foto se ve con zoom. Toca «Rehacer» en ese clip para animarla otra vez.`]
        : []),
    ];
    aLaVista(salida.current);
    const r = await renderReel({
      // Las opciones se leen AHORA (no las de cuando se tocó el botón): tras esperar las tomas con IA,
      // el video sale con la voz, la música y la marca que hay en pantalla en este momento.
      ...opcionesAhora.current(lista, tomas),
      onStatus: (m) => setBusy(m || "Grabando tu reel…"),
      onProgress: setProgress,
      previewCanvas: preview.current || undefined,
    });
    if (cancelado.current) {
      URL.revokeObjectURL(r.url); // cancelado mientras grababa: el video no se guarda ni se muestra
      return avisarCancelado();
    }
    setResult({ url: r.url, blob: r.blob, ext: r.ext, seconds: r.seconds });
    if (deGuiado.current) {
      deGuiado.current = false;
      avisarGuiado({ tipo: "video", url: r.url, nombre: `video-innovationtech.${r.ext}`, segundos: r.seconds });
    }
    setAvisosVideo([...avisos, ...r.avisos]);
    setVozCambio(false);
    setTimeout(() => aLaVista(salida.current), 100);
    const titulo = `Reel: ${topic || brandName || "sin título"}`;
    onVideo(r.blob, titulo); // se guarda solo en la galería
    // Lo pidió NOVA (por texto o por voz): el video terminado también aparece en su chat
    if (grabaParaNova.current) {
      grabaParaNova.current = false;
      // Con el resumen de lo que el video lleva de verdad (tomas guardadas, nuevas, imágenes y duración)
      const resumen = resumenDeVideo(lista, { guardadas: tomasGuardadasIds.current, sinToma: faltan.tomas.length + faltan.vencidas.length, noGeneradas: tomasNoGeneradas.current });
      tomasNoGeneradas.current = 0;
      avisarDirector({ tipo: "video", texto: titulo, url: r.url, nombre: `reel-studio.${r.ext}`, resumen });
    }
  }

  const buildReel = () =>
    run("Grabando tu reel…", async () => {
      await grabar(clipsRef.current);
      const sinGenerar = clipsRef.current.some((c) => c.tipo === "toma" && c.image && !c.trabajoId);
      if (sinGenerar) setEstadoIa("Video listo: las fotos marcadas que aún no se animan se ven con zoom.");
    });

  // Genera las tomas con IA que falten (una por foto distinta), espera los clips y graba el video final.
  const generandoYa = useRef(false); // dos toques seguidos al botón = un solo pedido
  const generarConIa = async () => {
    if (generandoYa.current) return;
    generandoYa.current = true;
    try {
      await generarTodo();
    } finally {
      generandoYa.current = false;
    }
  };
  const generarTodo = () =>
    run("Preparando las tomas con IA…", async () => {
      if (animandoYa.current.size > 0) throw new Error("Espera a que termine la toma que se está animando y vuelve a intentar.");
      const problema = validar(clipsRef.current);
      if (problema) throw new Error(problema);
      const marcadas = clipsRef.current.filter((c) => c.tipo === "toma" && c.image);
      if (marcadas.length === 0) throw new Error("Marca primero qué fotos animar con IA.");
      setInvitarPlan(false);
      if (esDemo) marcarDemoALaVista(true);
      // Pide solo las que faltan. Dos clips con la misma foto y movimiento comparten una sola toma.
      const pedidas = new Map<string, string>();
      let n = 0;
      for (const c of marcadas) {
        if (c.trabajoId) continue;
        if (cancelado.current) break; // cancelado: no se pide (ni se cobra) ninguna toma más
        const llave = `${c.image}\n${(c.movimiento ?? "").trim().toLowerCase()}\n${c.variacion ?? 0}`;
        let id = pedidas.get(llave);
        if (!id) {
          setBusy(`Subiendo la foto ${++n}…`);
          id = await pedirTomaDe(c);
          pedidas.set(llave, id);
        }
        const pedida = id;
        interno((l) => ponerToma(l, l.findIndex((x) => x.id === c.id), pedida));
      }
      if (pedidas.size) void refrescarCuenta();
      tomasYaPedidas.current += pedidas.size;
      if (cancelado.current) return avisarCancelado();
      const ids = [...new Set(clipsRef.current.flatMap((c) => (c.tipo === "toma" && c.image && c.trabajoId ? [c.trabajoId] : [])))];
      const r = await esperarTomas(ids, setBusy, { soltarAlTope: true });
      if (cancelado.current) {
        aFondo(ids); // las ya pedidas terminan solas y quedan guardadas
        return avisarCancelado();
      }
      if (r.alTope) {
        // Hoy ya no hay cupo: el editor queda libre con el aviso de «mañana»; se sigue esperando en segundo plano
        setEstadoIa(r.texto);
        aFondo(ids);
        return;
      }
      if (r.enProceso) {
        // Quedan guardadas en cada clip: al volver y tocar «Generar con IA» se retoman sin costo
        setEstadoIa(r.texto || "Tus tomas siguen en proceso. Vuelve en unos minutos y toca «Generar con IA» para terminar tu video.");
        return;
      }
      // Las que fallaron (o que el servidor ya no reconoce) se quitan del clip: esa foto se verá con zoom
      const porId = new Map(r.vistos.map((t) => [t.id, t]));
      let fallas = 0; // se intentaron y fallaron: el servidor ya devolvió el crédito
      let perdidas = 0; // el servidor ya no las tiene (muy viejas o de otra cuenta): no hay crédito que devolver
      for (const id of ids) {
        const t = porId.get(id);
        if (t && t.estado !== "fallo") continue;
        if (t) fallas++;
        else perdidas++;
        interno((l) => quitarToma(l, id));
      }
      void refrescarCuenta();
      setBusy("Grabando tu reel…");
      tomasNoGeneradas.current = fallas; // para el resumen que recibe NOVA: que no diga que lleva tomas si no se pudieron generar
      await grabar(clipsRef.current);
      setEstadoIa(
        fallas
          ? "No se pudo generar la toma, te devolvimos tu crédito"
          : perdidas
            ? "Una toma anterior ya no está disponible: esa foto se ve con zoom. Tócala y elige «Animar» para generarla de nuevo."
            : textoEstado({ tipo: "trabajos", trabajos: r.vistos, topeHoy: false }),
      );
      setInvitarPlan(esDemo);
    });

  // ---------- Director con IA: órdenes escritas o dictadas ----------
  const puedeVoz = usePuede("voz");
  const catalogo = useMemo<Catalogo>(
    () => ({ estilos: MUSIC_STYLES.map((e) => e.id), voces: VOICES.filter((v) => v.lang === getLang()).map((v) => ({ id: v.id, genero: v.gender })) }),
    []
  );
  // Orden ya entendida que espera el «Hacerlo» porque gasta imágenes o voz
  // guion: el guion gráfico de la propuesta (cuando gasta tomas con IA) y la orden que lo pidió, por si piden cambiar una escena
  const [propuesta, setPropuesta] = useState<{ r: Resultado; mensaje: string; costo: string; sobre: Clip[]; guion?: { texto: string; resumen: string; orden: string } } | null>(null);
  const [resultadoDir, setResultadoDir] = useState<{ mensaje: string; hecho: string[]; avisos: string[] } | null>(null);
  // Cómo estaba el video antes de la última orden, para «Deshacer orden»
  const antesDeOrden = useRef<{ clips: Clip[]; ajustes: Ajustes; voice: string } | null>(null);
  const [hayDeshacerOrden, setHayDeshacerOrden] = useState(false);
  // Lo que la orden dejó por hacer (imágenes, voz) y cómo termina (vista previa o crear el video)
  const [cola, setCola] = useState<Pendiente[] | null>(null);
  const [alFinal, setAlFinal] = useState<"vista_previa" | "crear_video" | "generar_ia" | null>(null);
  const ajustarTrasVoz = useRef(false);

  const ajustesActuales = (): Ajustes => ({
    formato: format,
    tema: topic,
    negocio: brandName,
    cta,
    guion: script,
    vozId: voiceId,
    hayVoz: !!voice,
    subtitulos: subtitlesOn,
    filtro,
    musica: musicOn,
    estilo: musicStyle,
    volumen: musicVolume,
  });
  function ponerAjustes(a: Ajustes) {
    setFormat(a.formato);
    setTopic(a.tema);
    setBrandName(a.negocio);
    setCta(a.cta);
    setScript(a.guion);
    setVoiceId(a.vozId);
    setSubtitlesOn(a.subtitulos);
    if (a.filtro && a.filtro !== filtro) setFiltro(a.filtro);
    setMusicOn(a.musica);
    setMusicVolume(a.volumen);
    if (a.estilo !== musicStyle) {
      // Un estilo pedido por orden es música compuesta por la app
      setMusicStyle(a.estilo as MusicStyleId);
      setMusicSeed(1);
      setMusicSource("generated");
    }
  }

  const enviarOrden = async (orden: string): Promise<boolean> => {
    // «Deshaz»: sin IA y al instante, devuelve el video a como estaba antes de la última orden
    if (esDeshacer(orden)) {
      const habia = hayDeshacerOrden;
      if (habia) deshacerOrden();
      faltaGrabar.current = false;
      setResultadoDir({ mensaje: tr(habia ? "Deshice lo último: tu video quedó como estaba." : "No hay nada que deshacer."), hecho: [], avisos: [] });
      return true;
    }
    let entendida = false;
    await enviarLaOrden(orden, () => (entendida = true));
    return entendida;
  };
  const enviarLaOrden = (orden: string, entendida: () => void) =>
    run("Pensando tu orden…", async () => {
      detenerPrevia();
      setResultadoDir(null);
      setPropuesta(null);
      const sobre = clipsRef.current;
      const estado: Estado = { clips: sobre, ajustes: ajustesActuales() };
      const res = await fetch("/api/text", {
        method: "POST",
        headers:
          settings.textProvider === "cloudflare"
            ? { "content-type": "application/json", ...cfHeaders }
            : { "content-type": "application/json", "x-anthropic-key": settings.anthropicKey },
        body: JSON.stringify({
          mode: "director",
          prompt: conPistaDeDuracion(deNova.current ? ordenConVoz(orden) : orden), // los videos de NOVA llevan narración salvo «sin voz»
          estado: resumenProyecto(estado),
          catalogo: {
            estilos: MUSIC_STYLES.map((e) => ({ id: e.id, nombre: e.label })),
            voces: VOICES.filter((v) => v.lang === getLang()).map((v) => ({ id: v.id, nombre: v.name, genero: v.gender })),
          },
          brand: brandContext(brand),
          provider: settings.textProvider,
          model: settings.textProvider === "cloudflare" ? settings.cfTextModel : settings.textModel,
        }),
      });
      const data = await res.json();
      if (cancelado.current) {
        entendida(); // cancelado mientras se pensaba la orden: no se aplica nada
        return avisarCancelado();
      }
      if (!res.ok) throw new Error(data.error);
      const mensaje = typeof data.mensaje === "string" ? data.mensaje : "";
      const validas = validarAcciones(data, catalogo).acciones;
      // En los videos de NOVA la narración va siempre (salvo «sin voz»), sale de lo pedido y no dura más que el video
      duracionPedida.current = segundosPedidos(orden);
      const conDuracion = conDuracionPedida(validas, orden); // antes del guion: la narración se mide contra el video ya completo
      const conLoPedido = conLimiteDeTomas(conTomasGuardadas(deNova.current ? guionDeNova(conDuracion, orden) : conDuracion, orden), orden);
      // En los videos de NOVA no se planean más tomas con IA de las que le quedan a la cuenta
      const conSaldo = deNova.current ? conSaldoDeTomas(conLoPedido, cuenta?.usuario ? cuenta.saldo?.tomas_ia : undefined) : { acciones: conLoPedido, aviso: "" };
      let acciones = deNova.current ? conTomasSiSirven(conSaldo.acciones) : conSaldo.acciones;
      // El guion de los videos de NOVA lo escribe un guionista aparte, dedicado solo a la voz en off (lib/guion-video.ts).
      // Si falla o tarda de más, el video sale con el guion que escribió el Director: nunca se queda sin voz por esto.
      const armado = deNova.current ? acciones.find((a) => a.tipo === "armar") : undefined;
      if (armado && armado.tipo === "armar" && armado.guion.trim()) {
        setBusy("Escribiendo el guion…");
        const segundos = Math.min(MAX_SEGUNDOS_GUION, Math.max(MIN_SEGUNDOS_GUION, Math.round(armado.clips * armado.segundosPorFoto)));
        const leer = () => {
          try {
            return localStorage.getItem(CLAVE_GUIONES);
          } catch {
            return null;
          }
        };
        const mejor = await conTope(
          fetch("/api/text", {
            method: "POST",
            headers: settings.textProvider === "cloudflare" ? { "content-type": "application/json", ...cfHeaders } : { "content-type": "application/json", "x-anthropic-key": settings.anthropicKey },
            body: JSON.stringify({ mode: "guion_video", prompt: orden, segundos, momentos: armado.textos, texto: guionesAEvitar(leer()), brand: brandContext(brand), provider: settings.textProvider, model: settings.textProvider === "cloudflare" ? settings.cfTextModel : settings.textModel }),
          }).then(async (x) => (x.ok ? String((await x.json()).guion ?? "") : "")),
          25000,
          "",
        ).catch(() => "");
        if (cancelado.current) {
          entendida();
          return avisarCancelado();
        }
        if (mejor.trim()) {
          const guion = recortarGuion(mejor.trim(), armado.clips * armado.segundosPorFoto);
          acciones = acciones.map((a) => (a === armado ? { ...a, guion } : a));
          try {
            localStorage.setItem(CLAVE_GUIONES, recordarGuion(leer(), guion));
          } catch {
            /* sin almacenamiento: el siguiente video no sabrá cómo empezó este */
          }
        }
      }
      if (acciones.length === 0) {
        // La IA explicó por qué no puede: se muestra su mensaje y el video no cambia
        if (!mensaje) throw new Error("No entendí la orden. Dila de otra forma.");
        entendida();
        setHayDeshacerOrden(false);
        setResultadoDir({ mensaje, hecho: [], avisos: [] });
        return;
      }
      entendida();
      const r = aplicarAcciones(estado, acciones, catalogo, { voz: puedeVoz, ia: conCuenta });
      if (conSaldo.aviso) r.avisos.push(tr(conSaldo.aviso));
      const gasto = costoDe(r.pendientes);
      let costo = textoCosto(gasto);
      // Con tomas de IA se dice cuántas quedan en el saldo, para decidir con el dato a la vista
      const saldoTomas = cuenta?.usuario ? cuenta.saldo?.tomas_ia : undefined;
      if (costo && gasto.tomas > 0 && typeof saldoTomas === "number") costo += saldoTomas === 1 ? " Te queda 1 toma." : ` Te quedan ${saldoTomas} tomas.`;
      // Ejecución directa: lo pedido a NOVA con imágenes y voz del plan se hace de una vez (las tomas con IA se preguntan)
      if (costo && hayQueConfirmar(gasto, { deNova: deNova.current, directa: esDirecta() })) {
        // Antes de gastar tomas con IA, NOVA enseña el guion gráfico: el video escena por escena, para aprobarlo o cambiarlo
        const escenas = deNova.current && gasto.tomas > 0 ? guionGrafico(acciones, r.estado.clips) : null;
        setPropuesta({ r, mensaje, costo, sobre, ...(escenas ? { guion: { texto: textoGuionGrafico(escenas), resumen: resumenGuionGrafico(escenas), orden } } : {}) });
      }
      else confirmarOrden({ r, mensaje, sobre });
    });

  // ---------- «NOVA ve tu video» (lib/puente-video.ts): el chat de NOVA lee este proyecto y le pasa órdenes al Director ----------
  const cajaDirector = useRef<HTMLDivElement>(null);
  const leerProyecto = useRef<() => Estado | null>(() => null);
  leerProyecto.current = () => ({ clips: clipsRef.current, ajustes: ajustesActuales() });
  const ordenDeNova = useRef<(orden: string) => boolean>(() => false);
  // deNova: la última orden vino del chat de NOVA (por texto o por voz): lo que pase con ella se le avisa de vuelta
  const deNova = useRef(false);
  const tomasNoGeneradas = useRef(0); // tomas con IA pedidas para el video en curso que el servicio no pudo generar
  const duracionPedida = useRef<number | null>(null); // los segundos que la persona dijo en su última orden («de minuto y medio»)
  const tomasGuardadasIds = useRef(new Set<string>()); // tomas con IA que entraron desde lo guardado (no se generaron para este video)
  const grabaParaNova = useRef(false); // el video que se está grabando lo pidió NOVA: al terminar se le entrega
  const faltaGrabar = useRef(false); // la última orden aplicada termina grabando el video
  // «Cancela el video» dicho a NOVA: cada paso del trabajo revisa esta marca y se detiene antes de gastar más
  const cancelado = useRef(false);
  const tomasYaPedidas = useRef(0); // tomas nuevas que ya se habían pedido cuando se canceló (esas sí se cobraron)
  const cancelarDeNova = useRef<() => boolean>(() => false);
  cancelarDeNova.current = () => {
    if (!busy && !cola && !alFinal && !propuesta) return false;
    const sinGasto = !busy; // todavía no empezaba (o solo esperaba el «sí»)
    cancelado.current = !!busy;
    setCola(null);
    setAlFinal(null);
    setPropuesta(null);
    faltaGrabar.current = false;
    grabaParaNova.current = false;
    if (sinGasto) avisarDirector({ tipo: "cancelado", texto: tr("Cancelado: no se creó nada ni se gastó ninguna toma.") });
    return true;
  };
  // Si el trabajo en curso terminó sin pasar por un punto de corte, la marca no se queda puesta para lo siguiente
  useEffect(() => {
    if (!busy && !cola && !alFinal) cancelado.current = false;
  }, [busy, cola, alFinal]);
  // Lo dice el paso que se detuvo, ya sabiendo qué alcanzó a pedirse
  const avisarCancelado = () => {
    cancelado.current = false;
    const n = tomasYaPedidas.current;
    tomasYaPedidas.current = 0;
    setBusy("");
    avisarDirector({
      tipo: "cancelado",
      texto: n > 0
        ? `${tr("Video cancelado.")} ${n === 1 ? tr("Una toma con IA ya se había pedido y esa sí se cobró: queda guardada en «Mis tomas con IA» para usarla después.") : `${n} ${tr("tomas con IA ya se habían pedido y esas sí se cobraron: quedan guardadas en «Mis tomas con IA» para usarlas después.")}`}`
        : tr("Video cancelado: no se gastó ninguna toma con IA."),
    });
  };
  ordenDeNova.current = (orden) => {
    // Recién abierto (NOVA lo pidió desde otra pantalla) todavía carga el video guardado: la orden espera a que termine
    if (!recuperado) return false;
    if (busy) return false; // ocupado: la orden no se pierde, se pide otra vez
    // Con un guion gráfico esperando el «sí», lo que se pida es un cambio a ese guion (que todavía no es el video):
    // se vuelve a pedir el video completo con el cambio encima. Un video nuevo sí lo reemplaza.
    const pedida = propuesta?.guion && esCambioAlGuion(orden) ? ordenConCambio(propuesta.guion.orden, orden) : orden;
    if (propuesta) setPropuesta(null); // una orden nueva reemplaza a la que esperaba un «sí»: nada se gastó
    aLaVista(cajaDirector.current);
    cancelado.current = false;
    tomasYaPedidas.current = 0;
    deNova.current = true;
    void enviarOrden(pedida).then((entendida) => {
      if (!entendida && deNova.current) {
        avisarDirector({ tipo: "error", texto: "" }); // el detalle queda en la caja del Director
        void fetch("/api/status?nova=no-entendida", { cache: "no-store" }).catch(() => {});
      }
    });
    return true;
  };
  // «Sí» o «no» dichos a NOVA cuando el Director preguntó antes de gastar
  const respuestaDeNova = useRef<(si: boolean) => boolean>(() => false);
  respuestaDeNova.current = (si) => {
    if (!propuesta || busy) return false;
    if (si) confirmarOrden(propuesta);
    else {
      setPropuesta(null);
      avisarDirector({ tipo: "cancelado", texto: "" });
    }
    return true;
  };
  useEffect(() => conectarVideo(() => leerProyecto.current(), (o) => ordenDeNova.current(o), (si) => respuestaDeNova.current(si), () => cancelarDeNova.current()), []);
  // De vuelta a NOVA: lo que el Director hizo o lo que pregunta (solo si la orden vino de ella)
  useEffect(() => {
    if (deNova.current && propuesta) avisarDirector({ tipo: "costo", texto: propuesta.costo, ...(propuesta.guion ? { guion: propuesta.guion.texto, resumen: propuesta.guion.resumen } : {}) }); // solo el costo: el «listo» del Director todavía no es verdad
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [propuesta]);
  useEffect(() => {
    if (!deNova.current || !resultadoDir) return;
    const texto = resultadoDir.mensaje || resultadoDir.hecho.slice(0, 2).join(" ");
    const fallo = resultadoDir.avisos.join(" ");
    avisarDirector({ tipo: "hecho", grabando: faltaGrabar.current, texto: faltaGrabar.current ? fallo || tr("Creando tu video: aparece en «Tus videos» en cuanto termine.") : texto });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultadoDir]);

  // El avance de lo que NOVA pidió (creando imágenes, generando voz, grabando): se ve en su chat aunque el editor esté oculto
  useEffect(() => {
    if (!deNova.current || !busy) return;
    avisarDirector({ tipo: "avance", texto: busy, ...(progress > 0 && progress < 1 ? { progreso: progress } : {}) });
  }, [busy, progress]);

  // Un error al hacer lo que NOVA pidió (crear imágenes, grabar) también se le avisa: desde otra pantalla no se ve aquí
  useEffect(() => {
    if (!deNova.current || !error) return;
    grabaParaNova.current = false;
    avisarDirector({ tipo: "error", texto: error });
    // Queda anotado por qué se detuvo un video pedido a NOVA (solo el texto del aviso), para poder revisarlo
    void fetch(`/api/status?${new URLSearchParams({ nova: "error", m: error.replace(/[^\p{L}\p{N} .:,-]/gu, " ").trim().slice(0, 110), c: String(clipsRef.current.length), t: String(tomasDistintas(clipsRef.current)), k: ["data:", "blob:", "http"].map((p) => p[0] + clipsRef.current.filter((x) => x.image.startsWith(p)).length).join("") })}`, { cache: "no-store" }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error]);

  // La revisión automática antes de crear el video: reglas (gratis, al instante). Con algo que mejorar se muestra
  // la tarjeta; aceptada una vez («Crear así»), no vuelve a salir mientras los puntos sean los mismos.
  const [revision, setRevision] = useState<{ hallazgos: Hallazgo[]; seguir: () => void } | null>(null);
  const revisionAceptada = useRef("");
  const tarjetaRevision = useRef<HTMLDivElement>(null);
  const conRevision = (seguir: () => void) => {
    const hallazgos = revisarVideo({ clips: clipsRef.current, ajustes: ajustesActuales() }).slice(0, 3);
    if (!hallazgos.length || firmaDe(hallazgos) === revisionAceptada.current) return seguir();
    setRevision({ hallazgos, seguir });
    setTimeout(() => aLaVista(tarjetaRevision.current), 50);
  };

  // Los cambios rápidos ya elegidos y todavía no grabados en el video: sus botones quedan marcados
  // Se guardan con el video: al actualizarlo siguen marcados, para que se vea cómo quedó configurado
  const [rapidosHechos, setRapidosHechos] = usePersistentState<string[]>("reel:rapidos", []);
  const [rapidosPendientes, setRapidosPendientes] = useState(false);
  const [filtroCambiado, setFiltroCambiado] = useState(false);
  useEffect(() => setFiltroCambiado(false), [result]);
  const mismoGrupo = (a: string, b: string) => CAMBIOS_RAPIDOS.some((g) => g.id !== "musica" && g.cambios.some((c) => c.id === a) && g.cambios.some((c) => c.id === b));
  useEffect(() => setRapidosPendientes(false), [result]); // al actualizar el video, ya quedaron dentro
  // El filtro de color se ve al actualizar el video (o en la vista previa)
  function ponerFiltro(id: IdFiltro) {
    if (busy || id === filtro) return;
    setFiltro(id);
    setError("");
    setFiltroCambiado(true);
  }

  // Un cambio rápido: la orden ya viene hecha, así que se aplica sin pasar por la IA. Si gasta algo (una voz), pregunta antes.
  function aplicarRapido(c: CambioRapido) {
    if (busy) return;
    deNova.current = false;
    detenerPrevia();
    setError("");
    const sobre = clipsRef.current;
    const r = aplicarAcciones({ clips: sobre, ajustes: ajustesActuales() }, c.acciones, catalogo, { voz: puedeVoz, ia: conCuenta });
    const mensaje = tr(c.hecho);
    const costo = textoCosto(costoDe(r.pendientes));
    if (costo) {
      // Gasta algo (una voz): la pregunta «¿Hacerlo?» está en la caja de abajo, y se lleva a la vista
      setPropuesta({ r, mensaje, costo, sobre });
      aLaVista(cajaDirector.current);
      return;
    }
    confirmarOrden({ r, mensaje, sobre });
    // Sin brincar de lugar: el botón queda marcado y abajo dice qué falta para verlo
    setRapidosHechos((h) => [...h.filter((x) => !mismoGrupo(x, c.id)), c.id]);
    setRapidosPendientes(true);
  }

  // Guion nuevo para la voz, del largo del video abierto. «otro»: que diga las cosas de otra forma, no lo mismo.
  // Gasta un texto y una voz del plan, así que pregunta antes.
  async function guionALaMedida(otro: boolean) {
    if (busy) return;
    const segundos = Math.min(MAX_SEGUNDOS_GUION, Math.max(MIN_SEGUNDOS_GUION, Math.round(duracionTotal(clipsRef.current))));
    const ok = await confirmar(
      tr(otro ? "NOVA escribe otro guion, distinto al de ahora, y genera la voz de nuevo." : "NOVA escribe un guion que dure lo mismo que tu video y genera la voz de nuevo.") +
        " " +
        tr("Tu video dura unos {n} segundos. Gasta un texto y una voz de tu plan.").replace("{n}", String(segundos)),
      { aceptar: tr("Sí, hacerlo") },
    );
    if (!ok) return;
    deNova.current = false;
    detenerPrevia();
    const textos = clipsRef.current.map((c) => c.caption.trim()).filter(Boolean).slice(0, 12);
    const tema = (topic.trim() || textos.join(". ") || tr("Un video de mi negocio")).slice(0, 300);
    const base = script.trim();
    const orden = (!otro && base ? `${tema}. Conserva las ideas de este guion, pero ajústalo a ${segundos} segundos: ${base}` : tema).slice(0, MAX_ORDEN);
    let nuevo = "";
    await run("Escribiendo el guion…", async () => {
      const res = await fetch("/api/text", {
        method: "POST",
        headers: settings.textProvider === "cloudflare" ? { "content-type": "application/json", ...cfHeaders } : { "content-type": "application/json", "x-anthropic-key": settings.anthropicKey },
        body: JSON.stringify({
          mode: "guion_video",
          prompt: orden,
          segundos,
          momentos: textos,
          ...(otro && base ? { texto: base.slice(0, 600) } : {}),
          brand: brandContext(brand),
          provider: settings.textProvider,
          model: settings.textProvider === "cloudflare" ? settings.cfTextModel : settings.textModel,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || typeof data.guion !== "string" || !data.guion.trim()) throw new Error(data.error || "NOVA no pudo escribir el guion. Intenta de nuevo.");
      nuevo = recortarGuion(data.guion.trim(), segundos);
      void refrescarCuenta();
    });
    if (!nuevo) return;
    const sobre = clipsRef.current;
    const r = aplicarAcciones({ clips: sobre, ajustes: ajustesActuales() }, [{ tipo: "guion", texto: nuevo }, { tipo: "voz", generar: true }], catalogo, { voz: puedeVoz, ia: conCuenta });
    confirmarOrden({ r, mensaje: tr(otro ? "Escribí otro guion para tu video." : "Escribí un guion del largo de tu video."), sobre });
    setRapidosPendientes(true);
  }

  function confirmarOrden(p: { r: Resultado; mensaje: string; sobre: Clip[] }) {
    setPropuesta(null);
    if (clipsRef.current !== p.sobre) return setError("Tu video cambió mientras esperaba tu respuesta. Envía la orden otra vez.");
    antesDeOrden.current = { clips: p.sobre, ajustes: ajustesActuales(), voice };
    setHayDeshacerOrden(true);
    editar(() => p.r.estado.clips);
    ponerAjustes(p.r.estado.ajustes);
    setElegido(-1);
    setResultadoDir({ mensaje: p.mensaje, hecho: p.r.hecho, avisos: p.r.avisos });
    // Lo que pidió NOVA siempre termina grabado, aunque la orden no lo diga (si no, su chat se queda esperando)
    const pendientes = conGrabacion(p.r.pendientes, { deNova: deNova.current, hayFotos: p.r.estado.clips.some(presente) });
    faltaGrabar.current = pendientes.some((x) => x.tipo === "crear_video" || x.tipo === "generar_ia");
    if (pendientes.length) setCola(pendientes);
  }

  function deshacerOrden() {
    const a = antesDeOrden.current;
    if (!a) return;
    antesDeOrden.current = null;
    setHayDeshacerOrden(false);
    setCola(null);
    setAlFinal(null);
    ajustarTrasVoz.current = false;
    editar(() => reconciliar(a.clips));
    ponerAjustes(a.ajustes);
    setVoice(a.voice);
    setElegido(-1);
    setResultadoDir(null);
  }

  // Lo pendiente de la orden se hace cuando la app queda libre, ya con los ajustes nuevos puestos
  useEffect(() => {
    if (!cola || busy || viendo) return;
    const pendientes = cola;
    setCola(null);
    void run("Haciendo lo que pediste…", async () => {
      const fallas: string[] = [];
      const falla = (e: unknown) => {
        const m = friendlyError((e as Error).message);
        if (!fallas.includes(m)) fallas.push(m);
      };
      // En paralelo: la voz no depende de las imágenes ni de las tomas, así que se pide desde ya y su paso (más abajo) la encuentra hecha
      if (pendientes.some((p) => p.tipo === "voz")) adelantarVoz(voiceId, script);
      // «Usa lo que ya tengo»: de las tomas con IA de la cuenta y de las imágenes de la galería se eligen las que
      // mejor van con cada clip (lib/guardados.ts). No gastan tomas ni imágenes. El clip que recibe algo ya no
      // pide imagen; los que se quedan sin nada van con su imagen nueva y se avisa.
      const conGuardado = new Set<string>();
      const tomasSinPortada = new Map<string, TomaMia>(); // clip → su toma guardada, a poner cuando ya tenga imagen
      const g = pendientes.find((p) => p.tipo === "guardados");
      if (g && g.tipo === "guardados") {
        if (!g.auto) setBusy("Eligiendo de lo que ya tienes guardado…");
        const candidatos: Candidato[] = [];
        const tomas = new Map<string, TomaMia>();
        if (g.tomas) {
          try {
            for (const t of (await misTomas()).tomas) {
              tomas.set(`t:${t.id}`, t);
              candidatos.push({ id: `t:${t.id}`, tipo: "toma", texto: t.descripcion ? `${t.descripcion}. ${t.movimiento}` : t.movimiento, conocida: !!t.descripcion });
            }
          } catch (e) {
            if (!g.auto) falla(e);
          }
        }
        const fotos = g.imagenes ? galleryImages.slice(0, 200) : [];
        fotos.forEach((f, k) => candidatos.push({ id: `i:${k}`, tipo: "imagen", texto: f.prompt }));
        const deClip = (id: string) => {
          const c = clipsRef.current.find((x) => x.id === id);
          return `${c?.caption ?? ""}. ${c?.prompt ?? ""}. ${topic}`;
        };
        // Un video lleva máximo 8 tomas distintas (con más no se puede grabar): cuentan las que ya tiene en otros clips
        // Y si dijo cuánto debe durar: cada toma dura 5 s fijos, así que solo entran las que dejan llegar a esa duración
        const objetivo = duracionObjetivo(duracionPedida.current, script);
        const porDuracion = g.soloTomas ? Infinity : tomasQueCaben(g.clipIds.length, objetivo);
        const maxTomas = Math.min(porDuracion, Math.max(0, MAX_TOMAS - tomasDistintas(clipsRef.current.filter((c) => !g.clipIds.includes(c.id)))));
        const elegidos = elegirGuardados(g.clipIds.map(deClip), candidatos, { maxTomas, ...(g.auto ? { minimoTomas: 0.25 } : g.soloTomas ? { repetirTomas: true } : {}) });
        let puestas = 0;
        let danadas = 0; // imágenes guardadas que no se pudieron abrir
        // Todo lo elegido se trae a la vez (antes era uno por uno); los cambios al video se aplican después, en orden
        const traidos = await Promise.all(
          g.clipIds.map(async (clipId, k) => {
            const e = elegidos[k];
            if (!e) return null;
            try {
              if (e.tipo === "toma") {
                const t = tomas.get(e.id)!;
                let portada = "";
                try {
                  const res = await fetch(t.clipUrl, { cache: "no-store" }); // sin caché: la miniatura ya la pidió sin permiso de lectura y esa copia no sirve aquí
                  if (res.ok) portada = (await leerVideo(await res.blob())).portada;
                } catch {
                  /* sin portada: se usa la imagen nueva */
                }
                if (portada && !(await seAbre(portada))) portada = "";
                return { clipId, toma: t, portada };
              }
              // Una imagen guardada que no abre (archivo dañado) se deja fuera: ese clip recibe una imagen nueva
              const imagen = await toDataUrl(fotos[Number(e.id.slice(2))].url);
              if (!(await seAbre(imagen))) {
                danadas++;
                return null;
              }
              return { clipId, imagen };
            } catch (err) {
              falla(err);
              return null;
            }
          }),
        );
        for (const x of traidos) {
          if (!x) continue;
          if ("toma" in x && x.toma) {
            // La toma guardada entra como cualquier toma con IA ya generada: el clip apunta a ella (trabajoId) y el
            // video la trae igual que las recién creadas; no se pide ni se cobra otra. Su portada sale del propio clip;
            // si no se pudo leer, el clip conserva su imagen por crear (queda de respaldo y de miniatura).
            enlacesToma.current.set(x.toma.id, { url: x.toma.clipUrl, cuando: Date.now() });
            tomasGuardadasIds.current.add(x.toma.id);
            if (x.portada) {
              editar(porId(x.clipId, { tipo: "toma", trabajoId: x.toma.id, movimiento: x.toma.movimiento, image: x.portada, deIA: true }));
              conGuardado.add(x.clipId);
            } else tomasSinPortada.set(x.clipId, x.toma);
          } else if ("imagen" in x && x.imagen) {
            // deIA: un video nuevo de otro tema la cambia por otra, igual que una imagen recién creada
            editar(porId(x.clipId, { image: x.imagen, deIA: true }));
            conGuardado.add(x.clipId);
          }
          puestas++;
        }
        // Con duración pedida y tomas de 5 s en el video, las fotos se alargan para llegar a ella (hasta 15 s cada una)
        const pedida = objetivo;
        if (pedida && !g.soloTomas && clipsRef.current.some((c) => c.tipo === "toma" && c.trabajoId)) editar((c) => ajustarAVoz(c, pedida - CIERRE));
        if (danadas) void fetch(`/api/status?nova=imagen-danada&n=${danadas}`, { cache: "no-store" }).catch(() => {});
        // Por su cuenta (auto): si no hubo nada que sirviera, el video sigue como siempre y no se avisa
        if (!g.auto) {
          const faltan = g.clipIds.length - puestas;
          if (g.tomas && tomas.size === 0) fallas.push(tr("No hay tomas con IA guardadas en tu cuenta (revisa «Mis tomas con IA» en la Galería)."));
          if (puestas === 0) fallas.push(tr("No encontré nada guardado que sirva para este video: va con imágenes nuevas."));
          else if (faltan > 0) fallas.push(tr("Lo que tienes guardado no alcanzó para todo el video: el resto va con imágenes nuevas."));
        }
      }
      // Imágenes de 3 en 3 para no saturar el límite gratuito de Cloudflare
      const imagenes = pendientes.flatMap((p) => (p.tipo === "imagen" && !conGuardado.has(p.clipId) ? [p] : []));
      for (let k = 0; k < imagenes.length; k += 3) {
        if (cancelado.current) return avisarCancelado();
        const lote = imagenes.slice(k, k + 3);
        setBusy(`Creando imágenes ${k + 1}–${k + lote.length} de ${imagenes.length}…`);
        const rs = await Promise.allSettled(lote.map((p) => makeImage(p.clipId, p.descripcion)));
        rs.forEach((x) => x.status === "rejected" && falla(x.reason));
      }
      // Las tomas guardadas que esperaban imagen: ya con su foto, el clip queda como toma con IA ya generada
      for (const [clipId, t] of tomasSinPortada) editar(porId(clipId, { tipo: "toma", trabajoId: t.id, movimiento: t.movimiento }));
      if (cancelado.current) return avisarCancelado();
      for (const p of pendientes) {
        if (p.tipo === "quitar_voz") setVoice("");
        if (p.tipo === "voz") {
          setBusy("Generando voz…");
          try {
            await conTope(generarVoz(voiceId, script), 75000, "La voz tardó demasiado.");
            ajustarTrasVoz.current = p.ajustarFotos;
          } catch (e) {
            // El video no se queda esperando: sale sin voz en off y se dice por qué
            fallas.push(`${friendlyError((e as Error).message)} ${tr("El video sale sin voz en off; pídeme «ponle voz» para intentarlo otra vez.")}`);
          }
        }
      }
      if (cancelado.current) return avisarCancelado();
      if (fallas.length) setResultadoDir((r) => (r ? { ...r, avisos: [...r.avisos, ...fallas] } : r));
      if (pendientes.some((p) => p.tipo === "ritmo")) await fotosAlRitmo(); // gratis: mide la música y reparte las fotos
      const fin = pendientes.find((p) => p.tipo === "vista_previa" || p.tipo === "crear_video" || p.tipo === "generar_ia");
      if (fin) setAlFinal(fin.tipo as "vista_previa" | "crear_video" | "generar_ia");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cola, busy, viendo]);

  // Al armar un video, cuando se conoce cuánto dura la voz, las fotos se reparten para cubrirla
  useEffect(() => {
    if (!ajustarTrasVoz.current || vozSegundos <= 0) return;
    ajustarTrasVoz.current = false;
    editar((c) => estirarTomasAVoz(ajustarAVoz(c, vozSegundos), vozSegundos));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vozSegundos]);

  // «Muéstrame la vista previa», «crea el video» o «genéralo con IA»: al final, con todo ya en su lugar
  useEffect(() => {
    if (!alFinal || busy || viendo || cola) return;
    if (voice && vozSegundos === 0) return; // falta medir la voz recién generada
    const que = alFinal;
    setAlFinal(null);
    grabaParaNova.current = deNova.current && que !== "vista_previa";
    if (que === "vista_previa") void verPrevia();
    else if (que === "generar_ia") void generarConIa(); // sube las fotos marcadas, espera las tomas y graba el video
    else void buildReel();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [alFinal, busy, viendo, cola, voice, vozSegundos]);

  // ---------- «Hacer el video con NOVA»: las fotos de la secuencia, el guion y la voz de NOVA ----------
  const [secNova, setSecNova] = useState<{ tema: string; momentos: string[]; plantilla?: string } | null>(null);
  const [faseNova, setFaseNova] = useState<FaseNova>("escribiendo");
  const [segNova, setSegNova] = useState<DuracionSecuencia>(15);
  // «Crear mi video» del camino guiado: NOVA escribe el guion, graba la voz y arma el video sin más toques
  const autoNova = useRef(false);
  const vozElegida = useRef<string | false | undefined>(undefined);
  const deGuiado = useRef(false);
  const [autoActivo, setAutoActivo] = useState(false);
  // La música pedida por la secuencia se aplica después de los ajustes de siempre de cargarSecuencia (que la encienden)
  const [musicaDeSecuencia, setMusicaDeSecuencia] = useState<MusicStyleId | false | undefined>(undefined);
  useEffect(() => {
    if (musicaDeSecuencia === undefined) return;
    if (musicaDeSecuencia === false) setMusicOn(false);
    else {
      setMusicOn(true);
      setMusicSource("generated");
      setMusicStyle(musicaDeSecuencia);
    }
    setMusicaDeSecuencia(undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [musicaDeSecuencia]);
  const soltarAuto = () => {
    autoNova.current = false;
    setAutoActivo(false);
  };
  const [errorNova, setErrorNova] = useState("");
  const tarjetaNova = useRef<HTMLDivElement>(null);
  const tituloClips = useRef<HTMLHeadingElement>(null);
  // Cómo estaba el video antes de «Reemplazar»: «Volver al video anterior» lo devuelve todo (clips, tema,
  // formato, guion, voz y música), no solo los clips
  const antesDeSecuencia = useRef<{ clips: Clip[]; ajustes: Ajustes; voice: string } | null>(null);
  const [hayVolverSecuencia, setHayVolverSecuencia] = useState(false);
  const quedanVoces = cuentasOn && cuenta && "limites" in cuenta ? quedanDe(cuenta, "voces") : undefined;

  const pedidoGuion = useRef(0); // un guion que llega tarde (tras «Empezar nuevo» u otro pedido) no se usa
  async function escribirGuion(tema: string, momentos: string[], segundos: DuracionSecuencia, plantilla?: string) {
    const pedido = ++pedidoGuion.current;
    setFaseNova("escribiendo");
    setErrorNova("");
    try {
      const res = await fetch("/api/text", {
        method: "POST",
        headers:
          settings.textProvider === "cloudflare"
            ? { "content-type": "application/json", ...cfHeaders }
            : { "content-type": "application/json", "x-anthropic-key": settings.anthropicKey },
        body: JSON.stringify({
          mode: "guion_secuencia",
          prompt: (tema || momentos.join(", ")).slice(0, MAX_ORDEN),
          momentos,
          segundos,
          ...(plantilla ? { plantilla } : {}), // tipo de negocio: le da el tono al guion
          brand: brandContext(brand),
          provider: settings.textProvider,
          model: settings.textProvider === "cloudflare" ? settings.cfTextModel : settings.textModel,
        }),
      });
      const data = await res.json().catch(() => ({ error: "NOVA no pudo escribir el guion. Intenta de nuevo." }));
      if (pedido !== pedidoGuion.current) return;
      if (!res.ok || typeof data.guion !== "string" || !data.guion.trim()) throw new Error(data.error || "NOVA no pudo escribir el guion. Intenta de nuevo.");
      setScript(data.guion);
      setVoice(""); // la voz de antes ya no corresponde al guion
      setFaseNova("guion");
      void refrescarCuenta();
    } catch (e) {
      if (pedido !== pedidoGuion.current) return;
      setErrorNova(friendlyError((e as Error).message));
      setFaseNova("error_guion");
    }
  }

  // Pone las fotos en orden (una por clip), el tema y el formato; música encendida; NOVA escribe el guion
  async function cargarSecuencia(s: SecuenciaEntrante) {
    if (!(await soltarResultado())) return setError("Espera a que termine la subida a Drive y vuelve a tocar «Hacer el video con NOVA».");
    detenerPrevia();
    stopListen();
    const viejos = clipsRef.current;
    antesDeSecuencia.current = tieneContenido(viejos, script) ? { clips: viejos, ajustes: ajustesActuales(), voice } : null;
    setHayVolverSecuencia(!!antesDeSecuencia.current);
    const total = s.segundos ?? duracionParaFotos(s.fotos.length);
    autoNova.current = s.auto === true;
    setAutoActivo(s.auto === true);
    deGuiado.current = s.auto === true && s.nuevo === true; // el camino por fases se queda en su pantalla: se le avisa cómo va
    vozElegida.current = s.voz; // la voz elegida en el camino guiado (o false: sin narración)
    // Las tomas guardadas que vienen elegidas: su enlace ya se conoce (si es viejo, se pide fresco al grabar)
    for (const t of s.tomas ?? []) {
      if (!t) continue;
      enlacesToma.current.set(t.id, { url: t.clipUrl, cuando: t.cuando || 0 });
      tomasGuardadasIds.current.add(t.id);
    }
    // Plantilla del tipo de negocio: música, subtítulos, transiciones y fotos al ritmo ya puestos
    const plantilla = plantillaDe(s.plantilla);
    editar(() => {
      const nuevos = clipsDeSecuencia(s.fotos, s.momentos, total, s.animar, s.tomas);
      return plantilla ? aplicarPlantilla(nuevos, plantilla, ritmoDeBpm(bpmDeMusica(plantilla.musica, 1))) : nuevos;
    }); // se puede deshacer
    if (plantilla) {
      setMusicSource("generated");
      setMusicStyle(plantilla.musica);
      setMusicSeed(1);
      setSubtitlesOn(true);
      setSubEstilo(plantilla.subEstilo);
      setSubPos(plantilla.subPos);
    }
    // La música elegida en el camino guiado manda sobre la de la plantilla
    if (s.musica !== undefined) {
      const estilo = MUSIC_STYLES.find((e) => e.id === s.musica);
      setMusicaDeSecuencia(s.musica === false ? false : estilo ? estilo.id : undefined);
    } else setMusicaDeSecuencia(undefined);
    // Las fotos del video anterior se quitan del aparato (si se deshace, se vuelven a guardar solas)
    for (const c of viejos) if (c.imageId && !clipsRef.current.some((x) => x.imageId === c.imageId)) olvidarFoto(c.imageId);
    setElegido(-1);
    setTopic(s.tema);
    setFormat(s.formato);
    setScript("");
    setVoice("");
    setMusicOn(true);
    if (result) URL.revokeObjectURL(result.url);
    setResult(null);
    setVozCambio(false);
    setAvisosVideo([]);
    setError("");
    setSecNova({ tema: s.tema, momentos: s.momentos, ...(plantilla ? { plantilla: plantilla.id } : {}) });
    setSegNova(total);
    setTimeout(() => aLaVista(tarjetaNova.current), 50);
    void escribirGuion(s.tema, s.momentos, total, plantilla?.id);
  }

  // Lo que llega de la secuencia se carga una sola vez, después de leer el borrador guardado (fotos y voz)
  const secuenciaVista = useRef(-1);
  useEffect(() => {
    const s = limpiarEntrante(incomingSecuencia);
    if (!s || secuenciaVista.current === s.n) return;
    const t = setTimeout(() => {
      if (secuenciaVista.current === s.n) return;
      secuenciaVista.current = s.n;
      cargarSecuencia(s);
    }, 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [incomingSecuencia]);

  function volverAntesDeSecuencia() {
    const a = antesDeSecuencia.current;
    if (!a || busy) return;
    antesDeSecuencia.current = null;
    setHayVolverSecuencia(false);
    pedidoGuion.current++; // un guion que siga en camino ya no se usa
    ajustarTrasVoz.current = false;
    editar(() => reconciliar(a.clips)); // las fotos de antes se vuelven a guardar solas
    ponerAjustes(a.ajustes);
    setVoice(a.voice);
    setElegido(-1);
    setSecNova(null);
  }

  // Otra duración: las fotos se reparten al momento; el guion se puede escribir otra vez
  function cambiarDuracionNova(d: DuracionSecuencia) {
    setSegNova(d);
    editar((c) => repartirEnFotos(c, d));
  }

  // La voz de NOVA (la que eligió en sus Ajustes) con su estilo, por el mismo camino que «Generar voz»
  async function generarVozNova() {
    const lang = getLang();
    const voz = vozNova(vozElegida.current || leerAjuste("nova:voz"), lang).id;
    const estilo = estiloVoz(leerAjuste("nova:estilo"));
    setVoiceId(voz);
    setEstiloGuardado(estilo);
    setFaseNova("voz");
    setErrorNova("");
    setError("");
    setBusy("NOVA está generando la voz…");
    try {
      await generarVoz(voz, script, estilo);
      ajustarTrasVoz.current = true; // al medir la voz, las fotos se alargan si hace falta para cubrirla
      setFaseNova("lista");
      void refrescarCuenta();
    } catch (e) {
      setErrorNova(friendlyError((e as Error).message));
      setFaseNova("error_voz");
    } finally {
      setBusy("");
    }
  }

  useEffect(() => {
    if (!autoNova.current || !secNova || busy) return;
    if (faseNova === "error_guion" || faseNova === "error_voz") return soltarAuto(); // se queda la tarjeta con su «Intentar otra vez»
    if (faseNova === "guion") {
      if (!script.trim()) return;
      if (puedeVoz && quedanVoces !== 0 && vozElegida.current !== false) void generarVozNova();
      else setFaseNova("omitida"); // sin voz en el plan (o sin voces): el video sale sin narración
      return;
    }
    if (faseNova !== "lista" && faseNova !== "omitida") return;
    if (faseNova === "lista" && voice && vozSegundos === 0) return; // falta medir la voz recién generada
    soltarAuto();
    // Un momento para que las fotos terminen de repartirse sobre la voz; las fotos marcadas «Animar con IA» se animan primero
    const t = setTimeout(() => void (clipsRef.current.some((c) => c.tipo === "toma" && !!c.image && !c.trabajoId) ? generarConIa() : buildReel()), 500);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [faseNova, busy, script, voice, vozSegundos, secNova]);

  useEffect(() => {
    if (!deGuiado.current) return;
    const texto = busy || (faseNova === "escribiendo" ? tr("Escribiendo el guion…") : "");
    if (texto) avisarGuiado({ tipo: "avance", texto, ...(progress > 0 && progress < 1 ? { progreso: progress } : {}) });
  }, [busy, progress, faseNova]);
  useEffect(() => {
    const fallo = error || (faseNova === "error_guion" || faseNova === "error_voz" ? errorNova : "");
    if (!deGuiado.current || !fallo) return;
    deGuiado.current = false;
    avisarGuiado({ tipo: "error", texto: fallo });
  }, [error, errorNova, faseNova]);

  const tarjetaDeNova = secNova && (
    <div ref={tarjetaNova} className="notice" role="status" aria-live="polite" style={{ display: "grid", gap: 8 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <NovaAvatar estado={faseNova === "escribiendo" || faseNova === "voz" ? "pensando" : faseNova === "lista" ? "aviso" : "quieta"} tamano={36} />
        <strong>Video de NOVA</strong>
      </div>
      {autoActivo && <span>Estoy haciendo tu video: escribo el guion, grabo la voz y lo armo. No tienes que hacer nada; aparece aquí abajo y en «Tus videos» cuando termine.</span>}
      <label htmlFor="nova-duracion" style={{ margin: 0 }}>Duración de la voz</label>
      <div className="seg" id="nova-duracion" role="radiogroup" aria-label="Duración de la voz">
        {duracionesPara(clips.filter((c) => c.tipo === "foto" && !!c.image).length).map((d) => (
          <button key={d} role="radio" aria-checked={segNova === d} className={segNova === d ? "active" : ""} disabled={!!busy || faseNova === "escribiendo"} onClick={() => cambiarDuracionNova(d)} data-no-translate>
            {d} s
          </button>
        ))}
      </div>
      {faseNova === "escribiendo" && (
        <span>
          <Loader2 size={15} className="spin" aria-hidden /> NOVA está escribiendo el guion…
        </span>
      )}
      {faseNova === "error_guion" && <div className="error">{errorNova}</div>}
      {(faseNova === "error_guion" || (faseNova !== "escribiendo" && faseNova !== "voz" && !!script.trim())) && (
        <div className="actions">
          <button className="btn ghost small" disabled={!!busy} onClick={() => void escribirGuion(secNova.tema, secNova.momentos, segNova, secNova.plantilla)}>
            {faseNova === "error_guion" ? "Intentar otra vez" : "Escribir el guion otra vez"}
          </button>
        </div>
      )}
      {faseNova === "guion" && <span>NOVA escribió el guion. Puedes cambiarlo en «Voz en off».</span>}
      {faseNova === "guion" && !puedeVoz && (
        <div className="acct-upsell">
          <span>Tu plan no incluye voz en off. El guion quedó listo en «Voz en off»: puedes leerlo tú o mejorar tu plan.</span>
          <button className="btn small solo-web" onClick={abrirPlanes}>
            Ver planes
          </button>
        </div>
      )}
      {faseNova === "guion" && puedeVoz && quedanVoces === 0 && (
        <div className="acct-upsell">
          <span>Ya no te quedan voces en off este mes.</span>
          <button className="btn small" onClick={abrirMiCuenta}>
            Mi cuenta
          </button>
        </div>
      )}
      {faseNova === "guion" && puedeVoz && quedanVoces !== 0 && !autoActivo && (
        <>
          <span>{textoConfirmarVoz(quedanVoces)}</span>
          <div className="actions">
            <button className="btn small" disabled={!!busy || !script.trim()} onClick={() => void generarVozNova()}>
              <Mic size={15} aria-hidden /> Sí, generarla
            </button>
            <button className="btn ghost small" onClick={() => setFaseNova("omitida")}>
              Ahora no
            </button>
          </div>
        </>
      )}
      {faseNova === "voz" && (
        <span>
          <Loader2 size={15} className="spin" aria-hidden /> NOVA está generando la voz…
        </span>
      )}
      {faseNova === "error_voz" && (
        <>
          <div className="error">{errorNova}</div>
          <span className="muted">Si prefieres, elige otra voz en «Voz en off» y toca «Generar voz».</span>
          <div className="actions">
            <button className="btn small" disabled={!!busy || !script.trim()} onClick={() => void generarVozNova()}>
              Intentar otra vez
            </button>
          </div>
        </>
      )}
      {faseNova === "lista" && <span>La voz está lista.</span>}
      {(faseNova === "lista" || faseNova === "omitida" || (faseNova === "guion" && !puedeVoz)) && (
        <>
          <span>Marca «Con IA» en las fotos que quieras animar y presiona «Generar con IA». Después graba el video.</span>
          <div className="actions">
            <button className="btn ghost small" onClick={() => (setSeccion("clips"), setTimeout(() => tituloClips.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 50))}>
              Ir a los clips
            </button>
            <button className="btn ghost small" onClick={() => setSecNova(null)}>
              Entendido
            </button>
          </div>
        </>
      )}
      {hayVolverSecuencia && (
        <div className="actions">
          <button className="btn ghost small" disabled={!!busy} onClick={volverAntesDeSecuencia}>
            <Undo2 size={15} aria-hidden /> Volver al video anterior
          </button>
        </div>
      )}
    </div>
  );

  // ---------- Videos propios en los clips ----------
  const galleryVideos = gallery.filter((g) => g.kind === "video" && g.id);
  const [camaraVideo, setCamaraVideo] = useState<string | null>(null); // id del clip que recibirá lo grabado
  const [eligiendoVideo, setEligiendoVideo] = useState<string | null>(null); // id del clip que elige de la galería

  // Pone un video en un clip (conserva su lugar, su texto y el estilo del texto)
  function ponerVideo(clipId: string, datos: { archivoId: string; duracion: number; portada: string }, archivo: Blob) {
    const fotoAnterior = clipsRef.current.find((x) => x.id === clipId)?.imageId;
    if (!urlsRef.current[datos.archivoId]) {
      const enlace = URL.createObjectURL(archivo);
      setUrlsVideo((u) => ({ ...u, [datos.archivoId]: enlace }));
    }
    editar((c) => sustituir(c, c.findIndex((x) => x.id === clipId), clipDeVideo(datos)));
    if (fotoAnterior && !clipsRef.current.some((x) => x.imageId === fotoAnterior)) olvidarFoto(fotoAnterior);
    setEligiendoVideo(null);
  }
  const subirVideo = (clipId: string, f: File) =>
    run("Guardando tu video…", async () => {
      const problema = revisarArchivo(f);
      if (problema) throw new Error(problema);
      ponerVideo(clipId, await guardarVideo(f), f);
    });
  // Lo grabado con la cámara de Studio entra al clip y además queda en la galería
  const videoGrabado = (clipId: string) => async (blob: Blob) => {
    ponerVideo(clipId, await guardarVideo(blob), blob);
    onVideo(blob, "Video grabado con la cámara");
  };
  const videoDeGaleria = (clipId: string, id: string) =>
    run("Abriendo el video…", async () => {
      const archivoId = idDeArchivo("galeria", id);
      const blob = await abrirVideo(archivoId);
      if (!blob) throw new Error("Ese video ya no está en tu galería.");
      const problema = revisarArchivo(blob);
      if (problema) throw new Error(problema);
      ponerVideo(clipId, { archivoId, ...(await leerVideo(blob)) }, blob);
    });

  // ---------- Mis tomas con IA guardadas: se pueden poner a mano en el video (no se piden ni se cobran otra vez) ----------
  const [tomasMias, setTomasMias] = useState<TomaMia[] | null>(null); // null = todavía no se piden
  const [tomasAviso, setTomasAviso] = useState("");
  const [eligiendoToma, setEligiendoToma] = useState<string | null>(null); // id del clip que elige una toma guardada
  const pidiendoTomas = useRef(false);
  const cargarTomasMias = () => {
    if (pidiendoTomas.current) return;
    pidiendoTomas.current = true;
    setTomasAviso("");
    misTomas()
      .then((r) => setTomasMias(r.tomas))
      .catch(() => {
        setTomasMias([]);
        setTomasAviso("No pude traer tus tomas con IA. Revisa tu conexión y vuelve a abrir esta lista.");
      })
      .finally(() => (pidiendoTomas.current = false));
  };
  // La portada de una toma guardada sale de su propio clip
  const portadaDeToma = async (t: TomaMia): Promise<string> => {
    const res = await fetch(t.clipUrl, { cache: "no-store" }); // sin caché: la miniatura ya la pidió sin permiso de lectura y esa copia no sirve aquí
    if (!res.ok) throw new Error("toma");
    return (await leerVideo(await res.blob())).portada;
  };
  const recordarToma = (t: TomaMia) => {
    enlacesToma.current.set(t.id, { url: t.clipUrl, cuando: Date.now() });
    tomasGuardadasIds.current.add(t.id);
  };
  const tomaEnClip = (clipId: string, t: TomaMia) =>
    run("Abriendo la toma…", async () => {
      const lista = clipsRef.current;
      const yaEsta = lista.some((c) => c.tipo === "toma" && c.trabajoId === t.id);
      if (!yaEsta && tomasDistintas(lista.filter((c) => c.id !== clipId)) >= MAX_TOMAS) throw new Error(`Este video ya tiene ${MAX_TOMAS} tomas con IA distintas, que es el máximo.`);
      let image = "";
      try {
        image = await portadaDeToma(t);
      } catch {
        /* se avisa abajo */
      }
      if (!image) throw new Error("No se pudo abrir esa toma. Toca «Actualizar» en «Mis tomas con IA» e intenta de nuevo.");
      const fotoAnterior = lista.find((x) => x.id === clipId)?.imageId;
      recordarToma(t);
      editar((c) => sustituir(c, c.findIndex((x) => x.id === clipId), nuevoClip({ tipo: "toma", trabajoId: t.id, movimiento: t.movimiento, image, deIA: true })));
      if (fotoAnterior && !clipsRef.current.some((x) => x.imageId === fotoAnterior)) olvidarFoto(fotoAnterior);
      setEligiendoToma(null);
    });
  const miniaturaToma = (t: TomaMia) => <MiniaturaToma src={t.clipUrl} titulo={t.descripcion || t.movimiento} />;

  // De dónde sale el video de un clip: grabarlo, subirlo o tomarlo de la galería
  const botonesVideo = (sc: Clip) => (
    <>
      <div className="lt-origen">
        <button className="btn ghost small" disabled={!!busy} onClick={() => setCamaraVideo(sc.id)}>
          <Video size={15} aria-hidden /> Grabar video
        </button>
        <label className="btn ghost small" style={{ margin: 0 }}>
          Subir video
          <input
            type="file"
            accept="video/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void subirVideo(sc.id, f);
            }}
          />
        </label>
        <button
          className="btn ghost small"
          disabled={!!busy}
          onClick={() => {
            setEligiendoToma(null);
            setEligiendoVideo(eligiendoVideo === sc.id ? null : sc.id);
          }}
        >
          Video de mi galería
        </button>
        <button
          className="btn ghost small"
          disabled={!!busy}
          aria-expanded={eligiendoToma === sc.id}
          onClick={() => {
            setEligiendoVideo(null);
            setEligiendoToma(eligiendoToma === sc.id ? null : sc.id);
            if (eligiendoToma !== sc.id) cargarTomasMias();
          }}
        >
          <Sparkles size={15} aria-hidden /> Toma con IA guardada
        </button>
      </div>
      {eligiendoToma === sc.id && (
        <>
          <p className="hint" style={{ margin: 0 }}>Tus tomas con IA guardadas. Usarlas no gasta tomas de tu plan.</p>
          {tomasAviso && <div className="notice">{tomasAviso}</div>}
          {(tomasMias?.length ?? 0) > 0 && miniaturas.selector}
          <div className="picker a-medida" style={miniaturas.columnas}>
            {!tomasMias && <span className="muted">Cargando tus tomas…</span>}
            {tomasMias && tomasMias.length === 0 && !tomasAviso && <span className="muted">Aún no tienes tomas con IA guardadas.</span>}
            {(tomasMias ?? []).slice(0, 60).map((t) => (
              <button type="button" key={t.id} className="varias-foto" disabled={!!busy} onClick={() => void tomaEnClip(sc.id, t)} aria-label={tr("Usar esta toma")}>
                {miniaturaToma(t)}
              </button>
            ))}
          </div>
        </>
      )}
      {eligiendoVideo === sc.id && galleryVideos.length > 0 && miniaturas.selector}
      {eligiendoVideo === sc.id && (
        <div className="picker a-medida" style={miniaturas.columnas}>
          {galleryVideos.length === 0 && <span className="muted">No tienes videos en tu galería.</span>}
          {galleryVideos.slice(0, 30).map((g) => (
            <video key={g.id} src={g.url} muted playsInline preload="metadata" title={g.prompt} onClick={() => void videoDeGaleria(sc.id, g.id!)} />
          ))}
        </div>
      )}
    </>
  );

  // El lado izquierdo del panel de un clip de video: su portada y cómo cambiarlo
  const panelVideo = (i: number) => {
    const sc = clips[i];
    if (!sc) return null;
    return (
      <>
        <div className="scene-img" style={{ aspectRatio: ratioStyle }}>
          {sc.image ? <img src={sc.image} alt={`Escena ${i + 1}`} /> : <span className="muted">Video</span>}
        </div>
        <p className="hint" style={{ margin: 0 }}>Cambiar este video por otro:</p>
        {botonesVideo(sc)}
        <div className="actions">
          <button className="btn ghost small" disabled={!!busy} onClick={() => editar((c) => sustituir(c, c.findIndex((x) => x.id === sc.id), nuevoClip()))}>
            Quitar video
          </button>
        </div>
      </>
    );
  };

  const alRecortar = (i: number, inicio: number, fin: number) => editar((c) => recortar(c, i, inicio, fin), `${clipsRef.current[i]?.id}:recorte`);
  const alDividir = (i: number, segundo: number) => editar((c) => dividir(c, i, segundo));
  // Congelar un cuadro: queda como foto después del video (y en la galería), lista para usarse o animarse con IA
  const alCongelar = (i: number, cuadro: string) => {
    editar((c) => [...c.slice(0, i + 1), nuevoClip({ image: cuadro }), ...c.slice(i + 1)]);
    onImages([{ kind: "imagen", url: cuadro, prompt: "Cuadro de un video", date: new Date().toISOString() }]);
    setElegido(i + 1);
  };

  // Lo que se hace con los clips desde la línea de tiempo
  const alMover = (de: number, a: number) => {
    editar((c) => mover(c, de, a));
    setElegido(a);
  };
  const alDuplicar = (i: number) => {
    editar((c) => duplicar(c, i));
    setElegido(i + 1);
  };
  const alBorrar = (i: number) => {
    const id = clipsRef.current[i]?.imageId;
    editar((c) => borrar(c, i));
    if (id && !clipsRef.current.some((x) => x.imageId === id)) olvidarFoto(id);
    setElegido(Math.min(i, clipsRef.current.length - 1));
    setPicking(null);
  };
  // Antes de tirar una toma con IA ya generada se pregunta (una sola vez: después ya no hay toma que perder)
  const seguroDe = async (clip: Clip | undefined, cambios: Partial<Clip>) =>
    !descartaToma(clip, cambios) ||
    (await confirmar("Este clip ya tiene su toma con IA. Con este cambio se quita y habrá que animarlo otra vez. ¿Continuar?"));
  const alCambiar = async (i: number, cambios: Partial<Clip>) => {
    if (!(await seguroDe(clipsRef.current[i], cambios))) return;
    const actual = clipsRef.current[i];
    if (ritmoIman && typeof cambios.segundos === "number" && actual?.tipo === "foto" && presente(actual)) {
      const inicio = inicioDeClip(clipsRef.current.map(duracionClip), i);
      cambios = { ...cambios, segundos: duracionAlGolpe(inicio, cambios.segundos, ritmoIman, { min: MIN_FOTO, max: MAX_FOTO }) };
    }
    const campo = Object.keys(cambios).join(",");
    // Escribir o arrastrar la duración: varios cambios seguidos cuentan como un solo paso
    const seguido = campo === "caption" || campo === "movimiento" || campo === "segundos" || campo === "prompt";
    editar((c) => cambiar(c, i, cambios), seguido ? `${clipsRef.current[i]?.id}:${campo}` : "");
  };
  const alAgregar = () => {
    editar((c) => [...c, nuevoClip()]);
    setElegido(clipsRef.current.length - 1);
  };

  // ---------- Agregar de un jalón: varias fotos del aparato, varias de la galería o un video grabado ----------
  const [eligiendoVarias, setEligiendoVarias] = useState<string[] | null>(null); // null = cerrado; si no, las elegidas en orden
  const [avisoFotos, setAvisoFotos] = useState("");
  const [vozAbierta, setVozAbierta] = useState(false); // la lista de voces y estilos, que se abre con «Cambiar voz»
  // Las fotos llenan los clips vacíos y las demás entran al final, hasta el máximo del video (lib/linea-tiempo.ts)
  function entranFotos(imagenes: string[]) {
    const r = ponerFotos(clipsRef.current, imagenes);
    if (r.puestas) editar((c) => ponerFotos(c, imagenes).clips);
    setAvisoFotos(r.sobraron ? "Algunas fotos ya no cupieron: el video llegó a su máximo de 2 minutos." : "");
  }
  const subirVarias = (archivos: File[]) =>
    run("Cargando fotos…", async () => entranFotos(await Promise.all(archivos.slice(0, 40).map((f) => fileToResizedDataUrl(f, 1280)))));
  // «De mi galería»: imágenes (i:), tomas con IA guardadas (t:) y videos (v:), en el orden en que se tocan
  const [pestanaVarias, setPestanaVarias] = useState<"imagenes" | "tomas" | "videos">("imagenes");
  const abrirVarias = () => {
    if (eligiendoVarias) return setEligiendoVarias(null);
    setEligiendoVarias([]);
    cargarTomasMias();
  };
  const tocarVaria = (llave: string) => {
    const lista = eligiendoVarias ?? [];
    setEligiendoVarias(lista.includes(llave) ? lista.filter((u) => u !== llave) : [...lista, llave]);
  };
  const agregarElegidas = () => {
    const llaves = eligiendoVarias ?? [];
    setEligiendoVarias(null);
    if (!llaves.length) return;
    void run("Agregando a tu video…", async () => {
      const traidos = await Promise.all(
        llaves.map(async (k): Promise<{ e: Elegido; toma?: TomaMia; blob?: Blob } | null> => {
          try {
            if (k.startsWith("i:")) {
              const image = await toDataUrl(k.slice(2));
              return (await seAbre(image)) ? { e: { tipo: "foto", image } } : null;
            }
            if (k.startsWith("t:")) {
              const toma = tomasMias?.find((x) => x.id === k.slice(2));
              const image = toma ? await portadaDeToma(toma) : "";
              return toma && image ? { e: { tipo: "toma", trabajoId: toma.id, movimiento: toma.movimiento, image }, toma } : null;
            }
            const archivoId = idDeArchivo("galeria", k.slice(2));
            const blob = await abrirVideo(archivoId);
            if (!blob || revisarArchivo(blob)) return null;
            const datos = await leerVideo(blob);
            return datos.duracion > 0 ? { e: { tipo: "video", archivoId, ...datos }, blob } : null;
          } catch {
            return null;
          }
        }),
      );
      const buenos = traidos.filter((x): x is NonNullable<typeof x> => !!x);
      for (const x of buenos) {
        if (x.toma) recordarToma(x.toma);
        if (x.e.tipo === "video" && x.blob && !urlsRef.current[x.e.archivoId]) {
          const id = x.e.archivoId;
          const enlace = URL.createObjectURL(x.blob);
          setUrlsVideo((u) => ({ ...u, [id]: enlace }));
        }
      }
      const lista = buenos.map((x) => x.e);
      const r = ponerElegidos(clipsRef.current, lista);
      if (r.puestas) editar((c) => ponerElegidos(c, lista).clips);
      const avisos: string[] = [];
      if (traidos.length > buenos.length) avisos.push(tr("Algunos archivos no se pudieron abrir y no entraron."));
      if (r.tomasDeMas) avisos.push(tr(`Un video lleva máximo ${MAX_TOMAS} tomas con IA distintas: las demás no entraron.`));
      if (r.sobraron) avisos.push(tr("Algunos ya no cupieron: el video llegó a su máximo de 2 minutos."));
      setAvisoFotos(avisos.join(" "));
    });
  };
  // El video grabado entra en el primer clip vacío; si no hay, en uno nuevo al final
  const grabarVideoNuevo = () => {
    const vacio = clipsRef.current.find((c) => c.tipo === "foto" && !c.image && !c.loading);
    if (vacio) return setCamaraVideo(vacio.id);
    const nuevo = nuevoClip();
    editar((c) => [...c, nuevo]);
    setCamaraVideo(nuevo.id);
  };

  // La foto del clip elegido y sus botones
  const panelImagen = (i: number) => {
    const sc = clips[i];
    if (!sc) return null;
    return (
      <>
        <div className="scene-img" style={{ aspectRatio: ratioStyle }}>
          {sc.loading ? <span className="muted">Creando…</span> : sc.image ? <img src={sc.image} alt={`Escena ${i + 1}`} /> : <span className="muted">Sin foto todavía</span>}
        </div>
        <div className="actions">
          <label className="btn ghost small" style={{ margin: 0 }}>
            Subir foto
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f && (await seguroDe(sc, { image: "" }))) run("Cargando foto…", async () => editar(porId(sc.id, { image: await fileToResizedDataUrl(f, 1280), deIA: undefined })));
              }}
            />
          </label>
          <button className="btn ghost small" onClick={() => setPicking(picking === i ? null : i)}>
            Galería
          </button>
          <button
            className="btn ghost small"
            disabled={!!busy || sc.loading}
            onClick={async () => (await seguroDe(sc, { image: "" })) && run("Creando imagen…", () => makeImage(sc.id, sc.prompt || `${topic}, ${sc.caption}, advertising photography`))}
          >
            Crear con IA
          </button>
          {sc.image && (
            <button className="btn small" onClick={() => onEditScene(i, sc.image)}>
              Editar
            </button>
          )}
          {sc.image && (
            <button
              className="btn ghost small"
              onClick={async () => {
                if (!(await seguroDe(sc, { image: "" }))) return;
                editar(porId(sc.id, { image: "", imageId: undefined, deIA: undefined }));
                olvidarFoto(sc.imageId);
              }}
            >
              Quitar
            </button>
          )}
        </div>
        <p className="hint" style={{ margin: 0 }}>O usa un video en este clip:</p>
        {botonesVideo(sc)}
        {picking === i && galleryImages.length > 0 && miniaturas.selector}
        {picking === i && (
          <div className="picker a-medida" style={miniaturas.columnas}>
            {galleryImages.length === 0 && <span className="muted">Tu galería está vacía.</span>}
            {galleryImages.slice(0, 60).map((g, k) => (
              <img
                key={g.url + k}
                src={g.url}
                alt={g.prompt}
                onClick={async () => {
                  const image = await toDataUrl(g.url);
                  editar(porId(sc.id, { image }));
                  setPicking(null);
                }}
              />
            ))}
          </div>
        )}
      </>
    );
  };

  const ratioStyle = format === "9:16" ? "9 / 16" : format === "1:1" ? "1 / 1" : "16 / 9";

  return (
    <section className="card">
      <div className="card-head">
        <h2>Mejorar mi video</h2>
        <button
          className="btn ghost small"
          disabled={!!busy || animando.length > 0}
          onClick={async () => {
            if (!(await confirmar("¿Empezar un reel nuevo? Se borrarán el tema, las escenas y el guion actuales."))) return;
            if (!(await soltarResultado())) return;
            clearDrafts("reel:");
            setRapidosHechos([]);
            setFiltro("ninguno");
            setTopic("");
            detenerPrevia();
            clips.forEach((sc) => olvidarFoto(sc.imageId));
            poner(clipsIniciales().map((c) => nuevoClip({ ...c, id: "" })));
            hist.current = { pasado: [], futuro: [] };
            setPasos({ atras: 0, adelante: 0 });
            setElegido(-1);
            setCta("");
            setScript("");
            setVoice("");
            // La canción propia también se quita del dispositivo (si no, se queda ocupando espacio)
            if (cancionPropia?.id) deleteFile(cancionPropia.id).catch(() => {});
            setCancionPropia(null);
            setAvisoGuardado("");
            setAvisosVideo([]);
            setResult(null);
            setError("");
            setEstadoIa("");
            setVozCambio(false);
            ultimosClips.current = null;
            enlacesToma.current.clear();
            setEstadoToma({});
            setInvitarPlan(false);
            setPendientes(null);
            Object.values(urlsVideo).forEach((u) => u && URL.revokeObjectURL(u));
            setUrlsVideo({});
            void limpiarHuerfanos(videosDeOtros);
            setPropuesta(null);
            setResultadoDir(null);
            setCola(null);
            setAlFinal(null);
            antesDeOrden.current = null;
            setHayDeshacerOrden(false);
            setSecNova(null);
            pedidoGuion.current++;
            antesDeSecuencia.current = null;
            setHayVolverSecuencia(false);
          }}
        >
          Empezar nuevo
        </button>
      </div>
      <p className="hint">Aquí retocas un video ya hecho: filtros, transiciones, música, voz y más. Para hacer uno nuevo usa «Crear video con NOVA».</p>
      {!canRecord && (
        <div className="error">Este navegador no puede grabar video. Usa Chrome, Edge o Safari actualizados.</div>
      )}


      {/* Cambios rápidos: botones ya hechos para mejorar el video abierto, sin tener que saber qué pedir */}
      {clips.some(presente) && (
        <div className="rapidos">
          <div className="rapidos-titulo">
            <Sparkles size={17} aria-hidden />
            <strong>Mejora tu video con un toque</strong>
            <span className="muted">Son gratis, salvo donde dice. Al final toca «Actualizar mi video».</span>
          </div>
          <div className="rapidos-grupo">
            <span className="rapidos-nombre">Filtro de color</span>
            <div className="guiado-chips" role="radiogroup" aria-label={tr("Filtro de color")}>
              {FILTROS.map((f) => (
                <button key={f.id} type="button" role="radio" aria-checked={filtro === f.id} className={filtro === f.id ? "active" : ""} disabled={!!busy} title={tr(f.ayuda)} onClick={() => ponerFiltro(f.id)}>
                  {f.nombre}
                </button>
              ))}
            </div>
          </div>
          {CAMBIOS_RAPIDOS.map((g) => (
            <div key={g.id} className="rapidos-grupo">
              <span className="rapidos-nombre">{g.nombre}</span>
              <div className="guiado-chips">
                {g.cambios.map((c) => (
                  <button key={c.id} type="button" className={rapidosHechos.includes(c.id) ? "active" : ""} aria-pressed={rapidosHechos.includes(c.id)} disabled={!!busy || !!propuesta} onClick={() => aplicarRapido(c)}>
                    {rapidosHechos.includes(c.id) && <span aria-hidden data-no-translate>✓ </span>}
                    {c.nombre}
                    {c.nota ? <span className="muted"> ({c.nota})</span> : null}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="rapidos-grupo">
            <span className="rapidos-nombre">Guion de la voz</span>
            <div className="guiado-chips">
              <button type="button" disabled={!!busy || !!propuesta} onClick={() => void guionALaMedida(false)}>
                Guion del largo del video <span className="muted">(gasta una voz)</span>
              </button>
              <button type="button" disabled={!!busy || !!propuesta || !script.trim()} onClick={() => void guionALaMedida(true)}>
                Cambiar el guion por otro <span className="muted">(gasta una voz)</span>
              </button>
            </div>
          </div>
          {(rapidosPendientes || filtroCambiado) && (
            <p className="notice" role="status" style={{ margin: 0 }}>
              Listo, ya quedó anotado. Los cambios se ven al tocar «Actualizar mi video».
            </p>
          )}
          <div className="actions">
            <button type="button" className="btn" disabled={!!busy || animando.length > 0} onClick={() => void buildReel()}>
              <Clapperboard size={16} aria-hidden /> Actualizar mi video
            </button>
          </div>
        </div>
      )}

      <div ref={cajaDirector}>
        {(clips.some(presente) || propuesta || resultadoDir || incomingTopic) && (
          <Director
            sugerida={incomingTopic ?? null}
            ocupado={!!busy}
            cfHeaders={cfHeaders}
            onEnviar={(o) => ((deNova.current = false), enviarOrden(o))}
            confirmar={propuesta ? { texto: propuesta.costo, onSi: () => confirmarOrden(propuesta), onNo: () => setPropuesta(null) } : null}
            resultado={resultadoDir}
            onDeshacer={hayDeshacerOrden ? deshacerOrden : null}
            {...(clips.some(presente)
              ? {
                  titulo: "¿Otro cambio? Pídelo con tus palabras",
                  ayuda: "Escribe o dicta el cambio y la IA lo aplica a este video.",
                  ejemplo: "Ej.: Pon el texto del clip 2 más grande",
                  ejemplos: ["Cambia el texto del clip 1 por «Solo hoy»", "Quita el último clip", "Que el cierre diga «Visítanos»"],
                }
              : {})}
          />
        )}
      </div>

      {tarjetaDeNova}

      {/* Vista sencilla: arriba se le pide el video a la IA y abajo se ve y se descarga. El editor a mano (clips, voz,
          música, marca y formato) se abre con este botón; la elección se recuerda en el aparato. */}
      <button type="button" className="btn ghost small reel-a-mano" aria-expanded={aMano} onClick={() => setAMano(!aMano)}>
        <Clapperboard size={16} aria-hidden /> {aMano ? "Ocultar el editor" : "Editar a mano: clips, voz, música, marca y formato"}
      </button>

      {/* Secciones en pestañas: barra lateral en computadora, fila arriba en celular */}
      <div className="reel-cuerpo" style={aMano ? undefined : { display: "none" }}>
      <div className="tool-tabs" role="tablist" aria-label="Secciones del video">
        {(
          [
            ["clips", Clapperboard, "Clips", clips.some(presente)],
            ["voz", Mic, "Voz", !!voice],
            ["musica", Music, "Música", musicOn],
            ["marca", BadgeCheck, "Marca", !!(brandName || cta)],
            ["formato", Ratio, "Formato", false],
          ] as const
        ).map(([id, Icono, nombre, listo]) => (
          <button key={id} role="tab" aria-selected={seccion === id} className={seccion === id ? "active" : ""} onClick={() => setSeccion(id)}>
            <Icono size={15} aria-hidden /> {nombre}
            {listo && <span className="reel-tab-punto" aria-hidden />}
          </button>
        ))}
      </div>
      <div className="reel-panel">
      <div hidden={seccion !== "clips"}>
      {/* 2. Escenas: la línea de tiempo */}
      <h3 className="step" ref={tituloClips}>Clips</h3>
      {/* Agregar de un jalón: arriba, a la vista */}
      <div className="reel-agregar">
        <label className={`btn small${busy ? " disabled" : ""}`} style={{ margin: 0 }}>
          <ImagePlus size={16} aria-hidden /> Agregar fotos
          <input
            type="file"
            accept="image/*"
            multiple
            hidden
            disabled={!!busy}
            onChange={(e) => {
              const archivos = Array.from(e.target.files ?? []);
              e.target.value = "";
              if (archivos.length) void subirVarias(archivos);
            }}
          />
        </label>
        <button className="btn ghost small" disabled={!!busy} aria-expanded={!!eligiendoVarias} onClick={abrirVarias}>
          <FolderOpen size={16} aria-hidden /> De mi galería
        </button>
        <button className="btn ghost small" disabled={!!busy} onClick={grabarVideoNuevo}>
          <Video size={16} aria-hidden /> Grabar video
        </button>
      </div>
      {avisoFotos && <div className="notice">{avisoFotos}</div>}
      {eligiendoVarias && (
        <div className="reel-varias">
          <p className="hint" style={{ margin: 0 }}>Toca tus imágenes, tomas con IA y videos en el orden en que quieres que salgan en el video.</p>
          <div className="varias-pestanas" role="tablist">
            {(
              [
                ["imagenes", "Imágenes", galleryImages.length],
                ["tomas", "Tomas con IA", tomasMias?.length ?? 0],
                ["videos", "Videos", galleryVideos.length],
              ] as const
            ).map(([id, nombre, cuantos]) => (
              <button type="button" key={id} role="tab" aria-selected={pestanaVarias === id} className={pestanaVarias === id ? "active" : ""} onClick={() => setPestanaVarias(id)}>
                {nombre}
                <span data-no-translate> ({cuantos})</span>
              </button>
            ))}
          </div>
          {pestanaVarias === "tomas" && <p className="hint" style={{ margin: 0 }}>Son tus tomas ya guardadas: usarlas no gasta tomas de tu plan.</p>}
          {pestanaVarias === "tomas" && tomasAviso && <div className="notice">{tomasAviso}</div>}
          {miniaturas.selector}
          <div className="picker a-medida" style={miniaturas.columnas}>
            {pestanaVarias === "imagenes" && galleryImages.length === 0 && <span className="muted">No tienes imágenes en tu galería.</span>}
            {pestanaVarias === "tomas" && !tomasMias && <span className="muted">Cargando tus tomas…</span>}
            {pestanaVarias === "tomas" && tomasMias && tomasMias.length === 0 && !tomasAviso && <span className="muted">Aún no tienes tomas con IA guardadas.</span>}
            {pestanaVarias === "videos" && galleryVideos.length === 0 && <span className="muted">No tienes videos en tu galería.</span>}
            {(pestanaVarias === "imagenes"
              ? galleryImages.slice(0, 60).map((g, k) => ({ llave: `i:${g.url}`, k: g.url + k, cuadro: <img src={g.url} alt={g.prompt} /> }))
              : pestanaVarias === "tomas"
                ? (tomasMias ?? []).slice(0, 60).map((t) => ({ llave: `t:${t.id}`, k: t.id, cuadro: miniaturaToma(t) }))
                : galleryVideos.slice(0, 30).map((g) => ({ llave: `v:${g.id}`, k: g.id!, cuadro: <video src={g.url} muted playsInline preload="metadata" title={g.prompt} /> }))
            ).map(({ llave, k, cuadro }) => {
              const lugar = eligiendoVarias.indexOf(llave);
              return (
                <button type="button" key={k} className={`varias-foto${lugar >= 0 ? " elegida" : ""}`} aria-pressed={lugar >= 0} onClick={() => tocarVaria(llave)}>
                  {cuadro}
                  {lugar >= 0 && <span className="varias-num" data-no-translate>{lugar + 1}</span>}
                </button>
              );
            })}
          </div>
          <div className="actions">
            <button className="btn small" disabled={!!busy || eligiendoVarias.length === 0} onClick={agregarElegidas}>
              Agregar al video
              {eligiendoVarias.length > 0 && <span data-no-translate> ({eligiendoVarias.length})</span>}
            </button>
            <button className="btn ghost small" onClick={() => setEligiendoVarias(null)}>
              Cancelar
            </button>
          </div>
        </div>
      )}
      <div className="lt-barra">
        {/* Cuánto dura el video armado y el máximo permitido: con su nombre, para que no sea un número suelto */}
        <span className={`lt-tiempo${total > MAX_VIDEO ? " pasado" : ""}`} title="Lo que dura tu video ahora y lo máximo que puede durar">
          Duración del video: <b data-no-translate>{formatoTiempo(total)}</b> de <b data-no-translate>{formatoTiempo(MAX_VIDEO)}</b> máximo
        </span>
        <button className="btn ghost small" disabled={!!busy || pasos.atras === 0} onClick={() => pasoHistorial(deshacer)}>
          <Undo2 size={15} aria-hidden /> Deshacer
        </button>
        <button className="btn ghost small" disabled={!!busy || pasos.adelante === 0} onClick={() => pasoHistorial(rehacer)}>
          <Redo2 size={15} aria-hidden /> Rehacer
        </button>
      </div>
      {total > MAX_VIDEO && <div className="error">{validar(clips)}</div>}
      {clips.filter(presente).length >= 2 && (
        <div className="estilos-montaje" role="group" aria-label="Estilo de transiciones">
          <span className="muted">Estilo de transiciones:</span>
          {ESTILOS_MONTAJE.map((e) => (
            <button key={e.id} type="button" className={`btn ghost small${montajeActual(clips) === e.id ? " active" : ""}`} aria-pressed={montajeActual(clips) === e.id} disabled={!!busy} title={e.ayuda} onClick={() => editar((c) => aplicarMontaje(c, e.id))}>
              {e.nombre}
            </button>
          ))}
          {/* El imán va aquí, junto a los clips: es donde se cambia la duración de cada foto */}
          {musicOn && (
            <label className="check" style={{ margin: 0 }} title="Al cambiar la duración de una foto, el corte se pega solo al golpe de la música">
              <input type="checkbox" checked={iman} disabled={!!busy} onChange={(e) => (setAvisoIman(""), setIman(e.target.checked))} />
              <span>{iman && ritmoIman ? `Imán al ritmo (${Math.round(ritmoIman.bpm)} BPM)` : "Imán al ritmo"}</span>
            </label>
          )}
          {iman && avisoIman && (
            <span className="muted" role="status" aria-live="polite">
              {avisoIman}
            </span>
          )}
        </div>
      )}
      <LineaTiempo
        clips={clips}
        elegido={elegido}
        onElegir={(i) => (setElegido(i), setPicking(null))}
        onMover={alMover}
        onDuplicar={alDuplicar}
        onBorrar={alBorrar}
        onCambiar={alCambiar}
        onAgregar={alAgregar}
        conIa={conCuenta}
        tomasMarcadas={tomasDistintas(clips)}
        estadoToma={(id) => ({ texto: estadoToma[id] ?? "", ocupada: animando.includes(id) })}
        onAnimar={(i) => void animarClip(clips[i].id)}
        onRehacer={(i) => void animarClip(clips[i].id, true)}
        onVolver={(i) => interno((l) => volverAnterior(l, i))}
        onTransicionATodos={(i) => editar((c) => transicionATodos(c, i))}
        onSorpresa={() => editar((c) => transicionesAlAzar(c))}
        iman={!!ritmoIman}
        ocupado={!!busy}
        panelImagen={panelImagen}
        videoDe={(id) => urlsVideo[id]}
        onRecortar={alRecortar}
        onDividir={alDividir}
        onCongelar={alCongelar}
        panelVideo={panelVideo}
      />
      {clips.some((c) => c.tipo === "video" && !c.sinSonido) && (
        <div className="slider">
          <div className="slider-head">
            <span>Volumen del sonido de tus videos</span>
            <span>{Math.round(volClips * 100)}%</span>
          </div>
          <input type="range" aria-label="Volumen del sonido de tus videos" min={0} max={1} step={0.05} value={volClips} onChange={(e) => setVolClips(Number(e.target.value))} />
        </div>
      )}
      {camaraVideo && <CamaraVideo onVideo={videoGrabado(camaraVideo)} onCerrar={() => setCamaraVideo(null)} />}
      {vozLarga && (
        <div className="acct-upsell">
          <span>
            {`La voz dura ${formatoTiempo(vozSegundos)} y tus clips ${formatoTiempo(segundosClips)}: la voz se cortaría.`}
            {!sePuedeRepartir && " Agrega más fotos para cubrirla."}
          </span>
          {sePuedeRepartir && (
            <button className="btn small" disabled={!!busy} onClick={() => editar(() => repartidos)}>
              Repartir las fotos para cubrir la voz
            </button>
          )}
        </div>
      )}
      </div>

      <div hidden={seccion !== "voz"}>
      {/* Voz en off: el guion con «Generar voz» pegado. La lista de voces y estilos se abre con «Cambiar voz». */}
      <h3 className="step">Voz en off (opcional)<ProTag h="voz" /></h3>
      <textarea
        value={script}
        onChange={(e) => (setScript(e.target.value), setVoice(""))}
        placeholder="Lo que dirá la voz. «Crear todo con IA» lo escribe por ti."
        style={{ minHeight: 70 }}
      />
      <div className="actions reel-voz-fila">
        <button className="btn small" disabled={!!busy || !script.trim()} onClick={() => makeVoice()}>
          <Mic size={16} aria-hidden /> Generar voz
        </button>
        <span className="reel-voz-elegida">
          <span className="muted">Voz:</span> <strong data-no-translate>{VOICES.find((v) => v.id === voiceId)?.name ?? "Selena"}</strong>
          <span className="muted"> · {ESTILOS_VOZ.find((x) => x.id === estiloActual)!.nombre}</span>
        </span>
        <button className="btn ghost small" aria-expanded={vozAbierta} onClick={() => setVozAbierta((v) => !v)}>
          {vozAbierta ? "Listo" : "Cambiar voz"}
        </button>
        {voice && (
          <>
            <audio src={voice} controls style={{ height: 36 }} />
            <button className="btn ghost small" onClick={() => (setVoice(""), result && setVozCambio(true))}>
              Sin voz
            </button>
          </>
        )}
      </div>
      {vozAbierta && (
        <div className="reel-voz-opciones">
        <label>Elige la voz (toca ▶ para escucharla)</label>
        <VoicePicker value={voiceId} onChange={elegirVoz} headers={cfHeaders} />
        <label htmlFor="reel-estilo-voz">Estilo</label>
        <div className="actions" style={{ alignItems: "center", flexWrap: "nowrap" }}>
          <select id="reel-estilo-voz" value={estiloActual} onChange={(e) => elegirEstilo(e.target.value)} disabled={!!busy} style={{ flex: 1, minWidth: 0 }}>
            {ESTILOS_VOZ.map((x) => (
              <option key={x.id} value={x.id}>
                {x.nombre}
              </option>
            ))}
          </select>
          <button className="btn ghost small" onClick={probarEstilo} disabled={probandoEstilo === "cargando"} aria-label={probandoEstilo === "sonando" ? "Detener" : "Probar el estilo"}>
            {probandoEstilo === "cargando" ? <Loader2 size={16} className="spin" aria-hidden /> : probandoEstilo === "sonando" ? <Square size={14} aria-hidden /> : <Play size={16} aria-hidden />}
            {probandoEstilo === "sonando" ? "Detener" : "Probar"}
          </button>
        </div>
        <p className="hint" style={{ marginTop: 6 }}>{ESTILOS_VOZ.find((x) => x.id === estiloActual)!.descripcion}</p>
        <p className="hint" style={{ marginTop: 6 }}>
          Para que suene más natural, escribe como hablas: usa comas para las pausas, puntos para respirar y signos de ¡exclamación! o ¿pregunta? para dar emoción.
        </p>
        </div>
      )}
      {voice && (
        <>
          <div className="slider">
            <div className="slider-head">
              <span>Volumen de la voz</span>
              <span>{Math.round(volVoz * 100)}%</span>
            </div>
            <input type="range" aria-label="Volumen de la voz" min={0} max={1} step={0.05} value={volVoz} onChange={(e) => setVolVoz(Number(e.target.value))} />
          </div>
          <label className="check">
            <input type="checkbox" checked={subtitlesOn} onChange={(e) => setSubtitlesOn(e.target.checked)} />
            Subtítulos al ritmo de la voz (estilo TikTok)<ProTag h="subtitulos" />
          </label>
          {subtitlesOn && (
            <div className="sub-estilo">
              <div className="seg" role="radiogroup" aria-label="Estilo de los subtítulos">
                {ESTILOS_SUB.map((e) => (
                  <button key={e} role="radio" aria-checked={subEstilo === e} className={subEstilo === e ? "active" : ""} onClick={() => setSubEstilo(e)}>
                    <span className={`sub-muestra ${e}`} aria-hidden>
                      Hola <b style={{ ["--acento" as string]: accent }}>hoy</b>
                    </span>
                    {nombreEstiloSub(e)}
                  </button>
                ))}
              </div>
              <div className="seg" role="radiogroup" aria-label="Lugar de los subtítulos">
                {POSICIONES_SUB.map((p) => (
                  <button key={p} role="radio" aria-checked={subPos === p} className={subPos === p ? "active" : ""} onClick={() => setSubPos(p)}>
                    {nombrePosSub(p)}
                  </button>
                ))}
              </div>
            </div>
          )}
          <p className="hint" style={{ marginTop: 6 }}>
Si la voz dura más que el video, te avisamos en el paso 2 para alargar las fotos. Si cambias el guion, vuelve a generar la voz para que los subtítulos coincidan.
          </p>
        </>
      )}


      </div>

      {/* Marca y cierre */}
      <div hidden={seccion !== "marca"}>
        <h3 className="step">Marca y cierre</h3>
      <div className="row">
        <div>
          <label>Nombre del negocio</label>
          <input value={brandName} onChange={(e) => setBrandName(e.target.value)} placeholder="Ej.: Tortas Tortuga" />
        </div>
        <div>
          <label>Llamada a la acción</label>
          <input value={cta} onChange={(e) => setCta(e.target.value)} placeholder="Ej.: Te esperamos este martes" />
        </div>
      </div>
      <div className="reel-brand">
        {logo ? <img src={logo} alt="Logo" /> : <span className="muted">Sin logo</span>}
        <div className="reel-brand-info">
          <strong>Tu marca en el reel</strong>
          <span className="muted">
            Color, logo{brand.font ? ` y letra ${brand.font}` : ""} de Mi marca.
          </span>
          {logo && (
            <label className="check" style={{ margin: "4px 0 0" }}>
              <input type="checkbox" checked={useLogo} onChange={(e) => setUseLogo(e.target.checked)} />
              Poner el logo en el cierre
            </label>
          )}
        </div>
        <label className="reel-accent" title="Color de acento de este reel">
          <input type="color" value={accent} onChange={(e) => setAccentOverride(e.target.value)} aria-label="Color de acento" />
        </label>
        <button className="btn ghost small" onClick={onOpenBrand}>
          Editar mi marca
        </button>
      </div>
      {accentOverride && accentOverride !== brandAccent(brand) && (
        <button className="btn ghost small" onClick={() => setAccentOverride("")}>
          Usar el color de mi marca
        </button>
      )}

      </div>

      {/* Música de fondo */}
      <div hidden={seccion !== "musica"}>
      <h3 className="step">Música de fondo (gratis, sin derechos de autor)</h3>
      <div className="seg">
        <button className={!musicOn ? "active" : ""} onClick={() => (stopListen(), setMusicOn(false))}>
          Sin música
        </button>
        <button className={musicOn && musicSource === "generated" ? "active" : ""} onClick={() => (setMusicOn(true), setMusicSource("generated"))}>
          Compuesta por la app
        </button>
        <button className={musicOn && musicSource === "library" ? "active" : ""} onClick={() => (setMusicOn(true), setMusicSource("library"))}>
          Biblioteca de canciones
        </button>
        <button className={musicOn && musicSource === "propia" ? "active" : ""} onClick={() => (stopListen(), setMusicOn(true), setMusicSource("propia"))}>
          Mi canción
        </button>
      </div>
      {musicOn && musicSource === "generated" && (
        <>
          <p className="hint">Toca un estilo para escucharlo. «Otra versión» cambia tempo, tono, instrumentos y melodía.</p>
          <MusicPicker
            value={musicStyle}
            onPick={(id) => {
              setMusicStyle(id);
              setMusicSeed(1);
              if (!busy) listenMusic(1, id);
            }}
          />
        </>
      )}
      {musicOn && musicSource === "propia" && (
        <div className="lt-grupo" style={{ marginTop: 8 }}>
          {cancionPropia && urlCancion ? (
            <>
              <span className="muted" data-no-translate>{cancionPropia.nombre}</span>
              <audio src={urlCancion} controls style={{ height: 36, maxWidth: "100%" }} />
            </>
          ) : (
            <p className="hint" style={{ margin: 0 }}>Sube una canción tuya (MP3, M4A o WAV, hasta 25 MB). Se queda en tu dispositivo. Usa solo música que tengas derecho a usar.</p>
          )}
          <label className="btn ghost small" style={{ margin: 0, alignSelf: "flex-start" }}>
            {cancionPropia ? "Cambiar canción" : "Subir canción"}
            <input
              type="file"
              accept="audio/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) void subirCancion(f);
              }}
            />
          </label>
        </div>
      )}
      {musicOn && musicSource === "library" && (
        <LibraryPicker
          value={songId}
          onPick={(id) => {
            setSongId(id);
            if (!busy) listenMusic(1, musicStyle, id);
          }}
        />
      )}
      {musicOn && (
        <>
          <div className="actions" style={{ display: musicSource === "propia" ? "none" : undefined }}>
            <button className="btn ghost small" disabled={!!busy} onClick={() => listenMusic(musicSeed, musicStyle, musicSource === "library" ? songId : undefined)}>
              <Play size={15} aria-hidden /> Escuchar
            </button>
            {musicSource === "generated" && (
              <button className="btn ghost small" disabled={!!busy} onClick={() => (setMusicSeed(musicSeed + 1), listenMusic(musicSeed + 1))}>
                <Dices size={16} aria-hidden /> Otra versión
              </button>
            )}
            <button className="btn ghost small" onClick={stopListen}>
              ⏹ Detener
            </button>
          </div>
          {musicSource === "generated" && <p className="muted" style={{ margin: "6px 0 0" }}>{describeVersion(musicStyle, musicSeed)}</p>}
          {clips.filter((c) => c.tipo === "foto" && presente(c)).length >= 2 && (
            <div className="actions">
              <button className="btn ghost small" disabled={!!busy || midiendoRitmo} onClick={() => void fotosAlRitmo()}>
                <Drum size={15} aria-hidden /> {midiendoRitmo ? "Escuchando la música…" : "Fotos al ritmo de la música"}
              </button>
              {avisoRitmo && (
                <span className="muted" role="status" aria-live="polite">
                  {avisoRitmo}
                </span>
              )}
            </div>
          )}
          <div className="slider">
            <div className="slider-head">
              <span>Volumen de la música{voice ? " (baja sola mientras habla la voz)" : ""}</span>
              <span>{Math.round(musicVolume * 100)}%</span>
            </div>
            <input type="range" min={0} max={1} step={0.05} value={musicVolume} onChange={(e) => setMusicVolume(Number(e.target.value))} />
          </div>
        </>
      )}

      </div>

      {/* Formato */}
      <div hidden={seccion !== "formato"}>
        <h3 className="step">Formato</h3>
        <select value={format} aria-label="Formato" onChange={(e) => setFormat(e.target.value as ReelFormat)}>
          <option value="9:16">Vertical 9:16 (Reels, TikTok, Historias)</option>
          <option value="1:1">Cuadrado 1:1 (feed)</option>
          <option value="16:9">Horizontal 16:9 (YouTube, web)</option>
        </select>
      </div>
      </div>
      </div>

      {/* Vista previa en vivo: debajo de las pestañas, se ve desde cualquiera */}
      <div className="reel-output" style={{ display: viendo ? "flex" : "none" }}>
        <canvas ref={lienzoPrevia} className="reel-canvas" style={{ aspectRatio: ratioStyle }} aria-label="Vista previa del video" />
        {estadoPrevia && <span className="muted">{estadoPrevia}</span>}
      </div>

      <div className="reel-output" ref={salida}>
        <canvas
          ref={preview}
          className="reel-canvas"
          style={{ aspectRatio: ratioStyle, display: busy.startsWith("Grabando") ? "block" : "none" }}
        />
        {/* Mientras se trabaja, el resultado solo se oculta: si se quitara, se cortaría una subida a Drive */}
        {result && (
          <div className="media" style={{ maxWidth: format === "16:9" ? 640 : 360, display: busy ? "none" : undefined }}>
            <video ref={videoFinal} src={result.url} controls playsInline onTimeUpdate={(e) => setMomentoPortada(e.currentTarget.currentTime)} />
            <div className="meta actions">
              <a href={result.url} download={`reel-innovationtech.${result.ext}`}>
                <Download size={16} aria-hidden /> Descargar video ({result.seconds} s, {result.ext.toUpperCase()})
              </a>
              <CompartirBotones key={result.url} src={result.blob} nombre={`reel-innovationtech.${result.ext}`} alSubir={alSubirDrive} />
              <span className="muted">· Guardado en tu galería</span>
            </div>
            <div className="portada">
              <div className="slider">
                <div className="slider-head">
                  <span>Portada: elige el momento del video</span>
                  <span data-no-translate>{formatoTiempo(momentoPortada)}</span>
                </div>
                <input
                  type="range"
                  aria-label="Portada: elige el momento del video"
                  min={0}
                  max={result.seconds}
                  step={0.1}
                  value={Math.min(momentoPortada, result.seconds)}
                  onChange={(e) => {
                    const t = Number(e.target.value);
                    setMomentoPortada(t);
                    if (videoFinal.current) {
                      videoFinal.current.pause();
                      videoFinal.current.currentTime = t;
                    }
                  }}
                />
              </div>
              <button className="btn ghost small" onClick={descargarPortada}>
                <Download size={15} aria-hidden /> Descargar portada
              </button>
              <CompartirBotones key={result.url} src={capturarPortada} nombre="portada-innovationtech.jpg" alSubir={alSubirDrive} />
            </div>
          </div>
        )}
      </div>
      {result && result.ext === "webm" && !busy && (
        <p className="hint" style={{ marginTop: 8 }}>
          Este navegador graba en formato WebM. Instagram y TikTok lo aceptan desde la computadora; si tu celular no lo
          abre, crea el reel desde Safari o desde Chrome actualizado, que graban en MP4.
        </p>
      )}
      {/* Crear: barra fija abajo, siempre a la vista */}
      <div className="reel-barra">
        {avisoDrive && <div className="notice">{avisoDrive}</div>}
        {!busy && vozCambio && (
          <div className="acct-upsell">
            <span>Cambiaste la voz. Actualiza el video para escucharla: no gasta tomas con IA.</span>
            <button className="btn small" disabled={!canRecord} onClick={buildReel}>
              Actualizar video
            </button>
          </div>
        )}
        {!busy && estadoIa && tomasMarcadas > 0 && (
          <div className="notice">
            {estadoIa}
            {revisar && revisar.length > 0 && (
              <>
                {" "}
                <button type="button" className="btn ghost small" onClick={() => aFondo(revisar, undefined, true)}>
                  Revisar otra vez
                </button>
              </>
            )}
          </div>
        )}
        {!busy && invitarPlan && (
          <div className="acct-upsell">
            <span>Elige un plan para seguir creando videos con IA</span>
            <button className="btn small solo-web" onClick={abrirPlanes}>
              Ver planes
            </button>
          </div>
        )}
        {busy && (
          <div className="notice">
            {busy}
            {busy.startsWith("Grabando") && (
              <>
                {" "}
                {Math.round(progress * 100)}% · Mantén esta pantalla abierta hasta que termine.
                <div className="bar">
                  <div style={{ width: `${Math.round(progress * 100)}%` }} />
                </div>
              </>
            )}
          </div>
        )}
        {!busy && result && avisosVideo.map((a) => (
          <div className="notice" key={a}>
            {a}
          </div>
        ))}
        {avisoGuardado && (
          <div className="notice">
            {avisoGuardado}{" "}
            <button className="btn ghost small" onClick={() => setAvisoGuardado("")}>
              Entendido
            </button>
          </div>
        )}
        {error && <div className="error">{error}</div>}
        {revision && (
          <div ref={tarjetaRevision} className="notice revision-video" role="status" aria-live="polite">
            <div className="revision-titulo">
              <NovaAvatar estado="aviso" tamano={36} />
              <strong>NOVA revisó tu video</strong>
              <span className="muted">Antes de crearlo, esto lo haría verse más profesional:</span>
            </div>
            <ul>
              {revision.hallazgos.map((h) => (
                <li key={h.id}>
                  <span>{h.texto}</span>
                  <button
                    type="button"
                    className="btn ghost small"
                    disabled={!!busy}
                    onClick={() => {
                      setRevision(null);
                      aLaVista(cajaDirector.current);
                      void enviarOrden(h.orden);
                    }}
                  >
                    {h.hazlo}
                  </button>
                </li>
              ))}
            </ul>
            <div className="actions">
              <button
                type="button"
                className="btn small"
                disabled={!!busy}
                onClick={() => {
                  revisionAceptada.current = firmaDe(revision.hallazgos);
                  const seguir = revision.seguir;
                  setRevision(null);
                  seguir();
                }}
              >
                Crear así
              </button>
              <button type="button" className="btn ghost small" onClick={() => setRevision(null)}>
                Cerrar
              </button>
            </div>
          </div>
        )}
        <div className="reel-barra-fila">
          <span className={`lt-tiempo${total > MAX_VIDEO ? " pasado" : ""}`} data-no-translate>
            {formatoTiempo(total)}
          </span>
          {viendo ? (
            <button className="btn ghost" onClick={detenerPrevia}>
              <Square size={14} aria-hidden /> Detener
            </button>
          ) : (
            <button className="btn ghost" disabled={!!busy || !clips.some(presente)} onClick={verPrevia}>
              <Eye size={15} aria-hidden /> Vista previa
            </button>
          )}
          <button className="btn" disabled={!!busy || viendo || !canRecord || !clips.some(presente)} onClick={() => conRevision(() => void buildReel())}>
            <Clapperboard size={16} aria-hidden /> Crear reel
          </button>
          {conCuenta && tomasMarcadas > 0 && (
            <button className="btn" disabled={!!busy || viendo || !canRecord || animando.length > 0} onClick={() => conRevision(() => void generarConIa())} title="Anima las fotos marcadas que faltan (usa tus tomas) y graba el video">
              <Sparkles size={16} aria-hidden /> Generar con IA
              {esDemo && <span className="acct-pro">Demo gratis</span>}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
