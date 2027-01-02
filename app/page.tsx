"use client";

import { confirmar } from "@/lib/confirmar";
import Soporte from "./soporte";
import { traerSinLeer } from "@/lib/soporte-cliente";
import { marcadaAppPlay } from "@/lib/app-play";
import { type DestinoId, destinosDe } from "@/lib/usar-en";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { Brand, brandAccent, brandContext, brandVisual, emptyBrand, normalizeBrand, textOn } from "@/lib/brand";
import { FONTS } from "@/lib/editor-model";
import type { EditorIncoming, ReturnTarget } from "./image-editor";
import type { Doc } from "@/lib/editor-model";
import { friendlyError } from "@/lib/errors";
import { fileToResizedDataUrl } from "@/lib/resize";
import { usePersistentState } from "@/lib/persist";
import { useGallery, type EstadoNube } from "@/lib/use-gallery";
import { estadoEnNube, textoDeUso } from "@/lib/galeria-sync";
import { useDemo } from "@/lib/use-demo";
import { getLang, installLangHeader, locale, setLang, startDomTranslation, tr } from "@/lib/i18n";
import { ChevronDown, Cloud, CloudOff, CloudUpload, PanelLeftClose, PanelLeftOpen, Mic, MonitorUp, History, MessageSquarePlus, SlidersHorizontal, Menu, ArrowLeft, LayoutGrid, Bug, Languages, LifeBuoy, MessagesSquare, X } from "lucide-react";
import { NovaEmblema } from "./nova-onda";
import MicButton from "./mic-button";
import Director from "./director";
import { AJUSTES_RAPIDOS, confirmarImagen, plataformaDe } from "@/lib/director-secciones";
import { MAX_ORDEN } from "@/lib/orden";
import { Bot, CornerUpRight, Undo2, CalendarDays, GalleryHorizontal, Clapperboard, Download, Eraser, Film, FolderOpen, ImageIcon, ImagePlus, Images, Palette, Pencil, PenLine, Plug, RefreshCw, Rocket, Scissors, Settings as SettingsIcon, Shapes, Sparkles, Trash2, type LucideIcon, Wand2 } from "lucide-react";
import { CheckList, CloudflareCuenta, CloudflareWizard, testCloudflare, Welcome } from "./setup-wizard";
import { EVENTO_AJUSTES } from "@/lib/limpiar-dispositivo";
import { formatBytes, storageUsage, toDataUrl } from "@/lib/media-store";
import type { Item, Settings } from "@/lib/types";
import type { SecuenciaParaVideo } from "./secuencia-fotos";
import AssistantChat from "./assistant-chat";
import NovaAvatar from "./nova-avatar";
import { lugarDeNova, seccionDeNova } from "@/lib/nova-flotante";
import { alPedirEditor } from "@/lib/puente-video";
import { extract, phrases } from "@/lib/phrases";
import { BotonCuenta, BotonPlanes, CUENTAS_ON, MejorarPro, ProTag, useCuenta } from "./account-context";
import Camara from "./camara";
import CompartirBotones from "./compartir-botones";
import RespaldoDrive from "./respaldo-drive";
import { CLAVE_MARCA_DE, CLAVE_MARCA_TS, decidirMarca, leerTs } from "@/lib/marca-sync";
import PublicarTexto from "./texto-adjunto";
import VideoVivo from "./video-vivo";
import MisTomas from "./mis-tomas";
import { useTamanoMiniaturas } from "./tamano-miniaturas";
import FotoAdjunta from "./foto-adjunta";
import { temaConFoto } from "@/lib/foto-contexto";
import { pedirDescripciones } from "@/lib/ver-fotos-cliente";
import { textoParaPublicar } from "@/lib/texto-adjunto";
import VerificarNfc from "./verificar-nfc";
import { dataUrlReducida } from "@/lib/resize";

type Tab = "texto" | "imagen" | "editor" | "video" | "galeria" | "marca" | "config";

// «Remover fondo» (solo en el navegador)
const BgRemover = dynamic(() => import("./bg-remover"), { ssr: false });
const ShapeCrop = dynamic(() => import("./shape-crop"), { ssr: false });

// Videos y calendario: se cargan hasta que se abren, para que la app arranque ligera.
const ReelProyectos = dynamic(() => import("./reel-proyectos"), {
  ssr: false,
  loading: () => <section className="card">Cargando el creador de videos…</section>,
});
// «Crear video con NOVA» (pestaña Videos)
const VideoGuiado = dynamic(() => import("./video-guiado"), {
  ssr: false,
  loading: () => <section className="card">Cargando…</section>,
});
// Secuencia de fotos (pestaña Videos)
const SecuenciaFotos = dynamic(() => import("./secuencia-fotos"), {
  ssr: false,
  loading: () => <section className="card">Cargando…</section>,
});
const ContentCalendar = dynamic(() => import("./content-calendar"), {
  ssr: false,
  loading: () => <section className="card">Cargando el calendario…</section>,
});

// Carrusel: dibuja en el lienzo del navegador, como el editor.
const CarouselStudio = dynamic(() => import("./carousel-studio"), {
  ssr: false,
  loading: () => <section className="card">Cargando carrusel…</section>,
});

// El editor usa el lienzo del navegador: se carga solo en el navegador.
const ImageEditor = dynamic(() => import("./image-editor"), {
  ssr: false,
  loading: () => <section className="card">Cargando editor…</section>,
});

const defaultSettings: Settings = {
  anthropicKey: "",
  textProvider: "cloudflare",
  cfTextModel: "@cf/meta/llama-3.3-70b-instruct-fp8-fast",
  replicateKey: "",
  imageProvider: "cloudflare",
  cfAccountId: "",
  cfToken: "",
  cfImageModel: "@cf/black-forest-labs/flux-1-schnell",
  cfRefModel: "@cf/black-forest-labs/flux-2-klein-4b",
  editModel: "black-forest-labs/flux-kontext-pro",
  textModel: "claude-sonnet-5-5",
  imageModel: "black-forest-labs/flux-schnell",
  videoModel: "minimax/video-01",
};

// Todo se guarda solo en el navegador de cada persona.
function load<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}
function loadList<T>(key: string): T[] {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}
function rawLoad(key: string): string {
  try {
    return localStorage.getItem(key) || "";
  } catch {
    return "";
  }
}

function rawSave(key: string, value: string) {
  try {
    localStorage.setItem(key, value);
  } catch {
    /* almacenamiento no disponible */
  }
}

function save(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* almacenamiento no disponible */
  }
}


export default function Home() {
  const [tab, setTab] = usePersistentState<Tab>("tab", "texto");
  const [settings, setSettings] = useState<Settings>(defaultSettings);
  const [brand, setBrand] = useState<Brand>(emptyBrand);
  // Galería permanente (IndexedDB): no se pierde al cerrar la app
  // Con cuenta, las imágenes y los videos se copian solos a la nube (lib/galeria-sync.ts)
  const { cuenta: cuentaNube } = useCuenta();
  const galleryStore = useGallery(cuentaNube?.usuario ? cuentaNube.usuario.uid : null);
  // Mi marca en la nube (lib/marca-sync.ts): con cuenta, la marca se guarda por negocio y llega a todos los aparatos
  const uidMarca = cuentaNube?.usuario ? cuentaNube.usuario.uid : null;
  const [marcaEnNube, setMarcaEnNube] = useState<"" | "guardada" | "error" | "logo">("");
  // true = quedó en la nube; "logo" = el logo pesa de más o no sirve; false = no se pudo (conexión, cuenta)
  const subirMarca = async (b: Brand): Promise<boolean | "logo"> => {
    try {
      const r = await fetch("/api/marca", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ marca: b }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d?.ok) return r.status === 400 ? "logo" : false;
      rawSave(CLAVE_MARCA_TS, String(d.actualizada));
      if (typeof d.negocio === "string") rawSave(CLAVE_MARCA_DE, d.negocio);
      return true;
    } catch {
      return false;
    }
  };
  // Guardar «Mi marca»: en el dispositivo y, con sesión, en la nube. Lo usan la pantalla de la marca y la bienvenida por voz de NOVA.
  const guardarMarca = (b: Brand) => {
    setBrand(b);
    save("its-brand", b);
    rawSave(CLAVE_MARCA_TS, String(Date.now()));
    if (uidMarca) {
      setMarcaEnNube("");
      void subirMarca(b).then((ok) => setMarcaEnNube(ok === true ? "guardada" : ok === "logo" ? "logo" : "error"));
    }
  };
  useEffect(() => {
    if (!uidMarca) return;
    let vivo = true;
    void (async () => {
      const r = await fetch("/api/marca").catch(() => null);
      const d = r?.ok ? await r.json().catch(() => null) : null;
      if (!vivo || !d || typeof d.negocio !== "string") return;
      const local = normalizeBrand(load<Partial<Brand>>("its-brand", emptyBrand), { logo: rawLoad("its-logo"), accent: rawLoad("its-accent") });
      const nube = d.marca ? normalizeBrand(d.marca) : null;
      const de = rawLoad(CLAVE_MARCA_DE);
      const que = decidirMarca({ local, tsLocal: leerTs(rawLoad(CLAVE_MARCA_TS)), nube, tsNube: Number(d.actualizada) || 0, deOtroNegocio: !!de && de !== d.negocio });
      if (que === "bajar" && nube) {
        setBrand(nube);
        save("its-brand", nube);
        rawSave(CLAVE_MARCA_TS, String(Number(d.actualizada) || Date.now()));
        rawSave(CLAVE_MARCA_DE, d.negocio);
      } else if (que === "subir") void subirMarca(local);
      else if (nube) rawSave(CLAVE_MARCA_DE, d.negocio);
    })();
    return () => {
      vivo = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uidMarca]);
  const gallery = galleryStore.items;
  const [imagePrompt, setImagePrompt] = usePersistentState("imagen:prompt", "");
  // Imagen enviada con «Animar en video» desde la pestaña Imágenes
  const [handoff, setHandoff] = useState<{ url: string; n: number; videoId?: string } | null>(null);
  // «Usar en…» desde la Galería: una foto que llega a Imágenes (como referencia) o a Textos (para que NOVA la vea)
  const [refEntrante, setRefEntrante] = useState<{ url: string; n: number } | null>(null);
  const [fotoTexto, setFotoTexto] = useState<{ url: string; n: number } | null>(null);
  // Imagen enviada al editor con «Editar»
  const [toEditor, setToEditor] = useState<EditorIncoming | null>(null);
  // Lleva una foto o un video de la Galería a otra sección (lib/usar-en.ts)
  const usarEn = async (it: Item, destino: DestinoId) => {
    if (destino === "editor") return openInEditor(it.url);
    if (destino === "video") {
      if (it.kind === "video") setHandoff((h) => ({ url: "", videoId: it.id, n: (h?.n || 0) + 1 }));
      else {
        const url = await toDataUrl(it.url);
        setHandoff((h) => ({ url, n: (h?.n || 0) + 1 }));
      }
      return setTab("video");
    }
    if (destino === "imagen") {
      setRefEntrante((r) => ({ url: it.url, n: (r?.n || 0) + 1 }));
      setImageMode("ia");
      return setTab("imagen");
    }
    setFotoTexto((r) => ({ url: it.url, n: (r?.n || 0) + 1 }));
    setTextMode("post");
    setTab("texto");
  };
  const openInEditor = async (src: string, returnTo?: ReturnTarget) => {
    const url = await toDataUrl(src); // los enlaces locales temporales se convierten para el borrador
    setToEditor((h) => ({ url, returnTo, n: (h?.n || 0) + 1 }));
    setTab("editor");
  };
  const docToEditor = (doc: Doc, returnTo: ReturnTarget) => {
    setToEditor((h) => ({ doc, returnTo, n: (h?.n || 0) + 1 }));
    go("editor");
  };
  const textToEditor = (text: string) => {
    setToEditor((h) => ({ text, n: (h?.n || 0) + 1 }));
    setTab("editor");
  };
  const [textMode, setTextMode] = usePersistentState<"chat" | "post" | "calendario">("texto:modo-v2", "chat");
  const [reelTopic, setReelTopic] = useState<{ text: string; n: number } | null>(null);
  // Escena editada que vuelve al reel
  const [sceneUpdate, setSceneUpdate] = useState<{ scene: number; url: string; n: number } | null>(null);
  // Diapositiva editada que vuelve al carrusel
  const [slideUpdate, setSlideUpdate] = useState<{ slide: number; url: string; n: number } | null>(null);
  const [imageMode, setImageMode] = usePersistentState<"ia" | "carrusel">("imagen:modo", "ia");
  // NOVA flotante: el chat abierto encima de la sección donde está la persona
  const [novaPanel, setNovaPanel] = useState(false);
  // Pestaña Videos: «Crear video con NOVA» (camino guiado), el editor avanzado o «Secuencia de fotos»
  const [videoMode, setVideoMode] = usePersistentState<"guiado" | "video" | "secuencia">("video:modo-2", "guiado");
  // Fotos de la secuencia que van al Creador de Reels con «Hacer el video con NOVA» (n cambia en cada envío)
  const [secuenciaVideo, setSecuenciaVideo] = useState<(SecuenciaParaVideo & { n: number; aqui?: boolean }) | null>(null);
  // Lo que llega al Creador de Reels desde otra sección (o desde la secuencia) abre «Video»
  useEffect(() => {
    // El camino por fases en automático se queda en su pantalla: el editor trabaja oculto y le avisa cuando el video está listo
    if (handoff || reelTopic || sceneUpdate || (secuenciaVideo && !secuenciaVideo.aqui)) setVideoMode("video");
  }, [handoff, reelTopic, sceneUpdate, secuenciaVideo, setVideoMode]);
  const [ready, setReady] = useState(false);
  const nova = lugarDeNova({ tab, textMode, panel: novaPanel });
  // NOVA arriba de una sección se puede encoger (queda solo su logo) para dejar más espacio; se recuerda en el aparato
  const [novaEncogida, setNovaEncogida] = useState(false);
  useEffect(() => {
    try {
      setNovaEncogida(localStorage.getItem("its-nova-encogida") === "1");
    } catch {
      /* sin almacenamiento */
    }
  }, []);
  const alternarNova = () =>
    setNovaEncogida((v) => {
      try {
        localStorage.setItem("its-nova-encogida", v ? "0" : "1");
      } catch {
        /* sin almacenamiento */
      }
      return !v;
    });
  // Al llegar al chat completo el panel ya no hace falta; Esc lo cierra
  useEffect(() => {
    if ((nova.chat === "sitio" || nova.chat === "arriba") && novaPanel) setNovaPanel(false);
  }, [nova.chat, novaPanel]);
  useEffect(() => {
    if (!novaPanel) return;
    const tecla = (e: KeyboardEvent) => e.key === "Escape" && setNovaPanel(false);
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [novaPanel]);
  const { status: demo } = useDemo();
  const [welcomeDone, setWelcomeDone] = usePersistentState("bienvenida", false);
  const [wizardOpen, setWizardOpen] = useState(false);

  useEffect(() => {
    setSettings(load("its-settings", defaultSettings));
    setBrand(
      normalizeBrand(load<Partial<Brand>>("its-brand", emptyBrand), {
        logo: rawLoad("its-logo"),
        accent: rawLoad("its-accent"),
      })
    );
    // Accesos directos de la app instalada (?tab=imagen, etc.)
    const t = new URLSearchParams(window.location.search).get("tab");
    if (t && ["texto", "imagen", "editor", "video", "galeria", "marca", "config"].includes(t)) setTimeout(() => setTab(t as Tab), 0);
    setReady(true);
    // Al guardar la clave de Cloudflare en la cuenta se borra la del navegador: se vuelven a leer los ajustes
    const releer = () => setSettings(load("its-settings", defaultSettings));
    window.addEventListener(EVENTO_AJUSTES, releer);
    return () => window.removeEventListener(EVENTO_AJUSTES, releer);
  }, []);

  const addToGallery = (items: Item[]) =>
    galleryStore.add(items.map((i) => ({ kind: i.kind, url: i.url, prompt: i.prompt })));
  const imageKeysMissing =
    settings.imageProvider === "cloudflare" ? !settings.cfAccountId || !settings.cfToken : !settings.replicateKey;
  const usesCf = settings.textProvider === "cloudflare" || settings.imageProvider === "cloudflare";
  const textKeysMissing = settings.textProvider === "anthropic" && !settings.anthropicKey;
  const hasOwnCf = !!(settings.cfAccountId && settings.cfToken);
  // Con cuentas: la clave de Cloudflare guardada en la cuenta del negocio también cuenta como «conectada».
  const { cuenta: cuentaRail } = useCuenta();
  const cfEnCuenta = CUENTAS_ON && !!(cuentaRail && cuentaRail.usuario && cuentaRail.iaPropia?.legible);
  // «Sugerencias y ayuda»: la conversación con soporte (solo con cuenta). Cada minuto y medio se revisa si contestaron.
  const conSoporte = CUENTAS_ON && !!cuentaRail?.usuario;
  const [soporteAbierto, setSoporteAbierto] = useState(false);
  const [sinLeerSoporte, setSinLeerSoporte] = useState(0);
  useEffect(() => {
    if (!conSoporte) return;
    let vigente = true;
    const revisar = () =>
      document.visibilityState === "visible" &&
      void traerSinLeer().then((r) => vigente && r.ok && setSinLeerSoporte(Number(r.datos.sinLeer) || 0));
    revisar();
    const id = setInterval(revisar, 90_000);
    return () => {
      vigente = false;
      clearInterval(id);
    };
  }, [conSoporte]);
  // Al tocar un aviso del teléfono se abre el chat: por la dirección (?soporte=1) o, si Studio ya estaba abierto, por un mensaje.
  useEffect(() => {
    if (!conSoporte) return;
    const url = new URL(window.location.href);
    if (url.searchParams.get("soporte") === "1") {
      setSoporteAbierto(true);
      url.searchParams.delete("soporte");
      window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    }
    const alMensaje = (e: MessageEvent) => e.data?.tipo === "abrir-soporte" && setSoporteAbierto(true);
    navigator.serviceWorker?.addEventListener("message", alMensaje);
    return () => navigator.serviceWorker?.removeEventListener("message", alMensaje);
  }, [conSoporte]);
  const demoActive = !!demo?.demo && usesCf && !hasOwnCf;
  // Con cuentas encendidas no hay modo demo ni avisos de «conecta Cloudflare»: el plan de cada negocio los reemplaza
  const missingKeys =
    !CUENTAS_ON &&
    ready && (textKeysMissing || (imageKeysMissing && !(settings.imageProvider === "cloudflare" && demoActive)) || (usesCf && !hasOwnCf && !demoActive));
  const openSetup = () => {
    setWelcomeDone(true);
    setWizardOpen(true);
    setTab("config");
    setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 50);
  };
  const NAV: [Tab, LucideIcon, string, string][] = [
    ["texto", PenLine, "Textos", "Textos"],
    ["imagen", ImageIcon, "Imágenes", "Imágenes"],
    ["editor", Wand2, "Editor", "Editor"],
    ["video", Clapperboard, "Videos", "Videos"],
    ["galeria", FolderOpen, "Galería", "Galería"],
    ["marca", Palette, "Mi marca", "Marca"],
    ["config", SettingsIcon, "Configuración", "Ajustes"],
  ];
  const [lang, setLangState] = useState<"es" | "en">("es");
  const [device, setDevice] = useState("");
  useEffect(() => {
    setLangState(getLang());
    setDevice(navigator.userAgent);
    installLangHeader();
    return startDomTranslation();
  }, []);
  const reportUrl = () => {
    const q = new URLSearchParams({
      template: "reporte.yml",
      seccion: tab,
      dispositivo: device,
      version: (process.env.NEXT_PUBLIC_COMMIT_SHA || "local").slice(0, 7),
    });
    return `https://github.com/innovationtech1/innovationtech-studio/issues/new?${q}`;
  };
  // Las secciones pesadas se montan la primera vez que se abren y después se quedan (no se pierde nada al cambiar de pestaña)
  const [abiertas, setAbiertas] = useState<string[]>([]);
  const marca = `${tab}|${tab === "video" ? (videoMode === "secuencia" ? "secuencia" : videoMode === "guiado" ? "guiado" : "reel") : tab === "texto" ? textMode : ""}`;
  useEffect(() => setAbiertas((a) => (a.includes(marca) ? a : [...a, marca])), [marca]);
  const abierta = (m: string) => abiertas.includes(m) || marca === m;
  // NOVA pidió un video desde otra pantalla: el Editor avanzado se abre en segundo plano, sin cambiar de pestaña
  const [editorPedido, setEditorPedido] = useState(false);
  useEffect(() => alPedirEditor(() => setEditorPedido(true)), []);
  const go = (id: Tab) => {
    setTab(id);
    window.scrollTo({ top: 0 });
  };
  // NOVA al frente: una sola pantalla para pedirle todo. Las secciones siguen ahí, guardadas en «Herramientas».
  const [soloNova, setSoloNova] = usePersistentState("solo-nova", true);
  // La barra de la izquierda (logo, cuenta, idioma, ayuda) se puede ocultar; al entrar por primera vez está a la vista
  const [barraOculta, setBarraOculta] = usePersistentState("barra-oculta", false);
  const enCasa = tab === "texto" && textMode === "chat";
  const [masMenu, setMasMenu] = useState(false); // «Más herramientas» dentro del menú
  const MENU_PRINCIPAL: Tab[] = ["video", "galeria"];
  const [menuNova, setMenuNova] = useState(false); // el menú de hamburguesa con todas las secciones
  const aNova = () => (setNovaPanel(false), setTextMode("chat"), go("texto"));
  const yaEntro = useRef(false);
  useEffect(() => {
    // Al entrar se empieza con NOVA, salvo que la persona haya elegido ver las pestañas siempre (se lee lo guardado,
    // porque en el primer instante todavía no se ha cargado su preferencia); después, cada vez que vuelve a este modo.
    const primera = !yaEntro.current;
    yaEntro.current = true;
    let guardado: string | null = null;
    try {
      guardado = localStorage.getItem("its-draft:solo-nova");
    } catch {
      /* sin almacenamiento: vale lo de pantalla */
    }
    if (soloNova && !(primera && guardado === "false")) aNova();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [soloNova]);
  const estado = cfEnCuenta
    ? { cls: "on", text: "Cloudflare conectado" }
    : hasOwnCf
    ? { cls: "on", text: "Cuenta conectada" }
    : demoActive
      ? { cls: "demo", text: "Modo demo" }
      : { cls: "off", text: "Sin conectar" };

  return (
    <div className={`app${soloNova ? " solo-nova" : ""}${barraOculta ? " sin-barra" : ""}`}>
      {barraOculta && (
        <button type="button" className="barra-mostrar" onClick={() => setBarraOculta(false)} title="Mostrar la barra" aria-label="Mostrar la barra">
          <PanelLeftOpen size={18} aria-hidden />
        </button>
      )}
      <aside className="rail" aria-hidden={barraOculta || undefined}>
        <button type="button" className="barra-ocultar" onClick={() => setBarraOculta(true)} title="Ocultar la barra" aria-label="Ocultar la barra" tabIndex={barraOculta ? -1 : 0}>
          <PanelLeftClose size={18} aria-hidden />
        </button>
        <div className="brand">
          <img src="/icons/icon-192.png" alt="" />
          <div className="logo">
            Innovation<span>TECH</span>
            <small>Studio</small>
          </div>
        </div>
        <nav className="tabs" aria-label="Secciones">
          {NAV.map(([id, Icon, label]) => (
            <button key={id} className={tab === id ? "active" : ""} aria-current={tab === id ? "page" : undefined} title={label} onClick={() => go(id)}>
              <Icon size={19} strokeWidth={1.9} aria-hidden />
              {label}
            </button>
          ))}
        </nav>
        <div className="rail-foot">
          <div className="rail-cuenta">
            <BotonCuenta />
            <BotonPlanes />
          </div>
          {(!CUENTAS_ON || hasOwnCf || cfEnCuenta) && (
            <button className={`status-chip ${estado.cls}`} onClick={() => go("config")} title="Ver configuración">
              <i aria-hidden />
              {estado.text}
            </button>
          )}
          <button className="lang-btn" onClick={() => setLang(lang === "es" ? "en" : "es")} title={lang === "es" ? "Switch to English" : "Cambiar a español"} data-no-translate>
            <Languages size={16} aria-hidden />
            <span>{lang === "es" ? "English" : "Español"}</span>
          </button>
          {conSoporte ? (
            <button className="rail-link sop-entrada" onClick={() => setSoporteAbierto(true)} title="Sugerencias y ayuda">
              <LifeBuoy size={16} aria-hidden />
              <span>Sugerencias y ayuda</span>
              {sinLeerSoporte > 0 && (
                <b className="sop-punto" aria-label={tr("Tienes una respuesta nueva")}>
                  {sinLeerSoporte}
                </b>
              )}
            </button>
          ) : (
            <a className="rail-link" href={reportUrl()} target="_blank" rel="noreferrer">
              <Bug size={16} aria-hidden />
              <span>Reportar un problema</span>
            </a>
          )}
        </div>
      </aside>

      <main className="shell">
      <div className="solo-nova-barra">
        {soloNova && !enCasa && (
          <button className="btn small" onClick={aNova}>
            <ArrowLeft size={16} aria-hidden /> Volver a NOVA
          </button>
        )}
        {soloNova ? (
          <button className="btn ghost small" onClick={() => setMenuNova(!menuNova)} aria-expanded={menuNova} aria-haspopup="menu" title="Todas las secciones de Studio">
            <Menu size={18} aria-hidden /> Menú
            <ChevronDown size={16} className="solo-nova-flecha" aria-hidden />
          </button>
        ) : (
          <button className="btn ghost small" onClick={() => setSoloNova(true)} title="Dejar solo a NOVA en pantalla">
            <LayoutGrid size={16} aria-hidden /> Solo NOVA
          </button>
        )}
        {/* La lista siempre está en la página: en computadora es parte de la columna (siempre a la vista, sin botón);
            en pantallas chicas se abre con el botón «Menú» (app/globals.css). */}
        {soloNova && (
          <>
            {menuNova && <div className="solo-nova-velo" onClick={() => setMenuNova(false)} aria-hidden />}
            <div className={`solo-nova-menu${menuNova ? " abierto" : ""}`} role="menu" aria-label="Secciones">
              {/* Lo principal a la vista: NOVA, los videos y la galería. Lo demás va en «Más herramientas»
                  (NOVA las usa por debajo y siguen sirviendo cuando se acaban los minutos de NOVA en vivo). */}
              <button role="menuitem" className={enCasa ? "active" : ""} onClick={() => (setMenuNova(false), aNova())}>
                <NovaEmblema size={18} className="solo-nova-emblema" />
                NOVA
              </button>
              {NAV.filter(([id]) => MENU_PRINCIPAL.includes(id)).map(([id, Icon, label]) => (
                <button key={id} role="menuitem" className={tab === id && !enCasa ? "active" : ""} onClick={() => (setMenuNova(false), go(id))}>
                  <Icon size={18} strokeWidth={1.9} aria-hidden />
                  {label}
                </button>
              ))}
              {(
                [
                  ["conversaciones", History, "Mis conversaciones"],
                  ["nueva", MessageSquarePlus, "Conversación nueva"],
                ] as const
              ).map(([que, Icono, texto]) => (
                <button key={que} role="menuitem" onClick={() => (setMenuNova(false), aNova(), window.dispatchEvent(new CustomEvent("nova:menu", { detail: que })))}>
                  <Icono size={18} strokeWidth={1.9} aria-hidden />
                  {texto}
                </button>
              ))}
              <hr />
              <button role="menuitem" aria-expanded={masMenu} onClick={() => setMasMenu(!masMenu)}>
                <LayoutGrid size={18} strokeWidth={1.9} aria-hidden />
                Más herramientas
                <ChevronDown size={16} className="solo-nova-flecha" aria-hidden />
              </button>
              {masMenu && (
                <div className="solo-nova-mas">
                  {NAV.filter(([id]) => !MENU_PRINCIPAL.includes(id)).map(([id, Icon, label]) => (
                    <button key={id} role="menuitem" className={tab === id && !enCasa ? "active" : ""} onClick={() => (setMenuNova(false), go(id))}>
                      <Icon size={18} strokeWidth={1.9} aria-hidden />
                      {label}
                    </button>
                  ))}
                  {(
                    [
                      ["ajustes", SlidersHorizontal, "Ajustes de NOVA"],
                      ["grabar-voz", Mic, "Grabar voz"],
                      ["grabar-pantalla", MonitorUp, "Grabar pantalla"],
                    ] as const
                  ).map(([que, Icono, texto]) => (
                    <button key={que} role="menuitem" onClick={() => (setMenuNova(false), aNova(), window.dispatchEvent(new CustomEvent("nova:menu", { detail: que })))}>
                      <Icono size={18} strokeWidth={1.9} aria-hidden />
                      {texto}
                    </button>
                  ))}
                  <button role="menuitem" onClick={() => (setMenuNova(false), setSoloNova(false))}>
                    <PanelLeftOpen size={18} aria-hidden />
                    Ver las pestañas siempre
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
      {conSoporte && sinLeerSoporte > 0 && !soporteAbierto && (
        <button className="sop-aviso" onClick={() => setSoporteAbierto(true)}>
          <LifeBuoy size={16} aria-hidden /> InnovationTECH te respondió en «Sugerencias y ayuda». <u>Ver</u>
        </button>
      )}

      {!CUENTAS_ON && demoActive && tab !== "config" && (
        <div className="demo-banner">
          <span>
            <Rocket size={16} aria-hidden /> <strong>Modo demo</strong> · hoy te quedan {demo?.remaining?.image ?? 0} imágenes, {demo?.remaining?.text ?? 0} textos y{" "}
            {demo?.remaining?.voice ?? 0} voces
          </span>
          <button className="btn small" onClick={openSetup}>
            Conectar mi cuenta gratis
          </button>
        </div>
      )}
      {missingKeys && tab !== "config" && (
        <div className="demo-banner">
          <span>Para crear con IA, conecta tu cuenta gratis de Cloudflare (toma unos 5 minutos).</span>
          <button className="btn small" onClick={openSetup}>
            Empezar
          </button>
        </div>
      )}
      {!CUENTAS_ON && ready && !welcomeDone && !hasOwnCf && demo && (
        <Welcome
          demo={demo}
          onDemo={() => setWelcomeDone(true)}
          onSetup={openSetup}
          onHaveKeys={() => (setWelcomeDone(true), setTab("config"))}
        />
      )}

      {/* Todas las secciones permanecen abiertas en segundo plano: al cambiar de pestaña no se pierde nada. */}
      <div hidden={tab !== "texto"}>
        <div className="mode-switch modos-texto" role="tablist">
          <button className={textMode === "chat" ? "active" : ""} onClick={() => setTextMode("chat")}>
            <MessagesSquare size={16} aria-hidden /> Asistente
          </button>
          <button className={textMode === "post" ? "active" : ""} onClick={() => setTextMode("post")}>
            <PenLine size={16} aria-hidden /> Una publicación
          </button>
          <button className={textMode === "calendario" ? "active" : ""} onClick={() => setTextMode("calendario")}>
            <CalendarDays size={16} aria-hidden /> Calendario de 30 días
          </button>
        </div>
        <div hidden={textMode !== "post"}>
          <TextStudio
            fotoEntrante={fotoTexto}
            gallery={gallery}
            settings={settings}
            brand={brand}
            onUseImage={(p) => (setImagePrompt(p), setTab("imagen"))}
            onToEditor={textToEditor}
            onUseVideo={(p) => (setReelTopic((r) => ({ text: p, n: (r?.n || 0) + 1 })), setTab("video"))}
          />
        </div>
        <div hidden={textMode !== "calendario"}>
          {abierta("texto|calendario") && (
          <ContentCalendar
            settings={settings}
            brand={brand}
            onImage={(p) => (setImagePrompt(p), go("imagen"))}
            onEditor={textToEditor}
            onReel={(t) => (setReelTopic((r) => ({ text: t, n: (r?.n || 0) + 1 })), go("video"))}
          />
          )}
        </div>
      </div>
      {/* NOVA: un solo chat. Va en su sitio (Textos → Asistente), arriba de la sección abierta, o flota (lib/nova-flotante.ts) */}
      {nova.chat === "panel" && <div className="nova-velo" onClick={() => setNovaPanel(false)} aria-hidden />}
      {conSoporte && soporteAbierto && (
        <Soporte seccion={tab} app={marcadaAppPlay() ? "play" : "web"} gallery={gallery} onCerrar={() => setSoporteAbierto(false)} onLeido={() => setSinLeerSoporte(0)} />
      )}
      <div
        className={nova.chat === "panel" ? "nova-panel" : nova.chat === "arriba" ? `nova-arriba${novaEncogida ? " encogida" : ""}` : "nova-en-casa"}
        hidden={nova.chat === "oculto"}
        role={nova.chat === "panel" ? "dialog" : undefined}
        aria-label={nova.chat === "panel" ? "NOVA" : undefined}
      >
        {nova.chat === "panel" && (
          <button className="btn ghost small nova-cerrar" onClick={() => setNovaPanel(false)}>
            <X size={16} aria-hidden /> Cerrar
          </button>
        )}
        <AssistantChat
          settings={settings}
          brand={brand}
          onGuardarMarca={(datos) => guardarMarca({ ...brand, ...datos })}
          seccion={nova.chat === "sitio" ? undefined : seccionDeNova({ tab, textMode, imageMode, videoMode })}
          encoger={nova.chat === "arriba" ? { encogida: novaEncogida, alternar: alternarNova } : undefined}
          onImage={(p) => (setNovaPanel(false), setImagePrompt(p), go("imagen"))}
          onGuardarImagen={(url, prompt) => galleryStore.add([{ kind: "imagen", url, prompt }])}
          // El video de la cámara entra a la Galería como un video más: se edita, se comparte y se copia a la nube
          onGuardarGrabacion={(tipo, blob, titulo) => galleryStore.add([{ kind: tipo === "camara" ? "video" : tipo, blob, prompt: titulo }])}
          galeria={gallery}
          onGaleria={() => (setNovaPanel(false), go("galeria"))}
          onBorrarDeGaleria={(id) => void galleryStore.remove(id)}
          onEditarImagen={(src) => (setNovaPanel(false), void openInEditor(src))}
          onImagenAVideo={(src) => (setNovaPanel(false), setHandoff((h) => ({ url: src, n: (h?.n || 0) + 1 })), setTab("video"))}
          onEditor={(t) => (setNovaPanel(false), textToEditor(t))}
          onVideo={() => (setNovaPanel(false), go("video"))}
          onAbrirEditor={() => (setNovaPanel(false), setVideoMode("video"), go("video"))}
          onIr={(seccion) => {
            setNovaPanel(false);
            if (seccion === "nova") return aNova();
            go(({ textos: "texto", imagenes: "imagen", editor: "editor", videos: "video", galeria: "galeria", marca: "marca", configuracion: "config" } as const)[seccion]);
          }}
        />
      </div>
      {nova.boton && ready && (
        <button className="nova-fab" onClick={() => setNovaPanel(true)} aria-label="Pregúntale a NOVA">
          <NovaAvatar estado="quieta" tamano={40} />
          <span>Pregúntale a NOVA</span>
        </button>
      )}
      <div hidden={tab !== "imagen"}>
        <div className="mode-switch" role="tablist">
          <button className={imageMode === "ia" ? "active" : ""} onClick={() => setImageMode("ia")}>
            <ImageIcon size={16} aria-hidden /> Imagen con IA
          </button>
          <button className={imageMode === "carrusel" ? "active" : ""} onClick={() => setImageMode("carrusel")}>
            <GalleryHorizontal size={16} aria-hidden /> Carrusel para Instagram
          </button>
        </div>
        <div hidden={imageMode !== "carrusel"}>
          <CarouselStudio
            settings={settings}
            brand={brand}
            onSave={addToGallery}
            onEditSlide={(doc, i) => docToEditor(doc, { slide: i })}
            slideUpdate={slideUpdate}
          />
        </div>
        <div hidden={imageMode !== "ia"}>
        <ImageStudio
          settings={settings}
          brand={brand}
          gallery={gallery}
          prompt={imagePrompt}
          setPrompt={setImagePrompt}
          refEntrante={refEntrante}
          onDone={addToGallery}
          onEdit={openInEditor}
          onAnimate={async (src, p) => {
            const url = await toDataUrl(src);
            setHandoff((h) => ({ url, n: (h?.n || 0) + 1 }));
            setTab("video");
          }}
        />
        </div>
      </div>
      <div hidden={tab !== "editor"}>
        {abierta("editor|") && (
        <ImageEditor
          incoming={toEditor}
          cfHeaders={{ "x-cf-account": settings.cfAccountId, "x-cf-token": settings.cfToken }}
          brand={brand}
          onOpenBrand={() => go("marca")}
          onReturn={(url, to) => {
            if ("slide" in to) {
              setSlideUpdate((u) => ({ slide: to.slide, url, n: (u?.n || 0) + 1 }));
              setImageMode("carrusel");
              go("imagen");
              return;
            }
            setSceneUpdate((u) => ({ scene: to.scene, url, n: (u?.n || 0) + 1 }));
            go("video");
          }}
          gallery={gallery}
          onSaveToGallery={(url) =>
            addToGallery([{ kind: "imagen", url, prompt: "Diseño editado", date: new Date().toISOString() }])
          }
        />
        )}
      </div>
      <div hidden={tab !== "video"}>
        <div className="mode-switch" role="tablist">
          <button role="tab" aria-selected={videoMode === "guiado"} className={videoMode === "guiado" ? "active" : ""} onClick={() => setVideoMode("guiado")}>
            <Sparkles size={16} aria-hidden /> Crear video con NOVA
          </button>
          <button role="tab" aria-selected={videoMode === "secuencia"} className={videoMode === "secuencia" ? "active" : ""} onClick={() => setVideoMode("secuencia")}>
            <Images size={16} aria-hidden /> Secuencia de fotos
          </button>
          {/* El editor a mano ya no es una pestaña: queda al final, chico, para quien quiera ajustar algo fino */}
          <button role="tab" aria-selected={videoMode === "video"} className={`modo-chico${videoMode === "video" ? " active" : ""}`} onClick={() => setVideoMode("video")}>
            <Clapperboard size={15} aria-hidden /> Mejorar mi video
          </button>
        </div>
        <div hidden={videoMode !== "guiado"}>
          {abierta("video|guiado") && (
            <VideoGuiado
              settings={settings}
              gallery={gallery}
              onArmar={(s) => {
                setSecuenciaVideo((v) => ({ ...s, nuevo: true, n: (v?.n || 0) + 1, ...(s.auto ? { aqui: true } : {}) })); // su propio video: no pisa el abierto
                if (s.auto) setEditorPedido(true); // el editor se monta (oculto) para hacer el video
                go("video");
              }}
              onEditor={() => setVideoMode("video")}
            />
          )}
        </div>
        <div hidden={videoMode !== "secuencia"}>
          {abierta("video|secuencia") && (
            <SecuenciaFotos
              settings={settings}
              brand={brand}
              onImages={addToGallery}
              onEditor={() => setVideoMode("video")}
              onHacerVideo={(s) => {
                setSecuenciaVideo((v) => ({ ...s, n: (v?.n || 0) + 1, ...(s.auto ? { aqui: true } : {}) }));
                if (s.auto) setEditorPedido(true); // el editor se monta (oculto) para hacer el video; la secuencia se queda a la vista
                go("video");
              }}
            />
          )}
        </div>
          <div hidden={videoMode !== "video"}>
            <MejorarPro h="reels" />
            {(abierta("video|reel") || editorPedido) && (
            <ReelProyectos
              settings={settings}
              brand={brand}
              gallery={gallery}
              onImages={addToGallery}
              onVideo={(blob, prompt) => galleryStore.add([{ kind: "video", blob, prompt }])}
              handoff={handoff}
              sceneUpdate={sceneUpdate}
              incomingTopic={reelTopic}
              incomingSecuencia={secuenciaVideo}
              onEditScene={(i, src) => openInEditor(src, { scene: i })}
              onOpenBrand={() => go("marca")}
            />
            )}
          </div>
      </div>
      <div hidden={tab !== "galeria"}>
        <Gallery
          items={gallery}
          ready={galleryStore.ready}
          persistent={galleryStore.persistent}
          storeError={galleryStore.error}
          nube={galleryStore.nube}
          onSubirNube={galleryStore.subirALaNube}
          onQuitarNube={galleryStore.quitarDeLaNube}
          onRemove={galleryStore.remove}
          onClear={galleryStore.clear}
          onEdit={openInEditor}
          onUsar={usarEn}
          visible={tab === "galeria"}
        />
        {conSoporte && (
          <MisTomas visible={tab === "galeria"} onGuardar={(blob, prompt) => galleryStore.add([{ kind: "video", blob, prompt }])} />
        )}
      </div>
      <div hidden={tab !== "marca"}>
        <BrandKit
          brand={brand}
          onSave={guardarMarca}
          nube={uidMarca ? marcaEnNube : null}
        />
      </div>
      <div hidden={tab !== "config"}>
        <Config
          settings={settings}
          wizardOpen={wizardOpen || !hasOwnCf}
          demo={!!demo?.demo}
          onFinish={() => (setWizardOpen(false), setTab("texto"))}
          onSave={(s) => {
            setSettings(s);
            save("its-settings", s);
          }}
        />
      </div>

        <footer>
          <span className="footer-links">
            {/* Instalar como app: vuelve a mostrar la barra de instalación aunque se haya cerrado antes */}
            <a href="#" onClick={(e) => (e.preventDefault(), window.dispatchEvent(new Event("its-instalar")))}>
              Instalar la app
            </a>
            <a href="/terminos" target="_blank" rel="noreferrer">
              Términos
            </a>
            <a href="/privacidad" target="_blank" rel="noreferrer">
              Privacidad
            </a>
            <a href="/creditos" target="_blank" rel="noreferrer">
              Créditos y licencias
            </a>
            <a href="https://github.com/innovationtech1/innovationtech-studio" target="_blank" rel="noreferrer">
              GitHub
            </a>
            {conSoporte ? (
              <a
                href="#soporte"
                onClick={(e) => {
                  e.preventDefault();
                  setSoporteAbierto(true);
                }}
              >
                Sugerencias y ayuda
              </a>
            ) : (
              <a href={reportUrl()} target="_blank" rel="noreferrer">
                Reportar un problema
              </a>
            )}
            <a href="https://github.com/innovationtech1/innovationtech-studio/blob/main/CONTRIBUTING.md" target="_blank" rel="noreferrer">
              Cómo contribuir
            </a>
          </span>
        </footer>
      </main>

      <nav className="bottom-nav" aria-label="Secciones">
        {NAV.map(([id, Icon, , short]) => (
          <button key={id} className={tab === id ? "active" : ""} aria-current={tab === id ? "page" : undefined} onClick={() => go(id)}>
            <Icon size={22} strokeWidth={1.8} aria-hidden />
            {short}
          </button>
        ))}
      </nav>
    </div>
  );
}

/* ---------------- Textos ---------------- */

function TextStudio({
  settings,
  brand,
  gallery,
  onUseImage,
  onUseVideo,
  onToEditor,
  fotoEntrante,
}: {
  settings: Settings;
  brand: Brand;
  gallery: Item[];
  fotoEntrante: { url: string; n: number } | null; // foto traída con «Usar en…» desde la Galería
  onUseImage: (p: string) => void;
  onUseVideo: (p: string) => void;
  onToEditor: (text: string) => void;
}) {
  const [picking, setPicking] = useState(false);
  const [prompt, setPrompt] = usePersistentState("texto:prompt", "");
  const [platform, setPlatform] = usePersistentState("texto:plataforma", "Instagram");
  const [result, setResult] = usePersistentState("texto:resultado", "");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  // Foto adjunta: NOVA la ve y el texto se escribe sabiendo qué hay en ella (lib/foto-contexto.ts)
  const [foto, setFoto] = useState<string | null>(null);
  const [avisoFoto, setAvisoFoto] = useState("");
  useEffect(() => {
    if (!fotoEntrante) return;
    let vigente = true;
    toDataUrl(fotoEntrante.url)
      .then((u) => dataUrlReducida(u, 1024))
      .then((u) => vigente && (setFoto(u), setAvisoFoto("")))
      .catch(() => vigente && setAvisoFoto(tr("No pude abrir esa foto de la galería.")));
    return () => {
      vigente = false;
    };
  }, [fotoEntrante]);

  const encabezados: Record<string, string> =
    settings.textProvider === "cloudflare"
      ? { "content-type": "application/json", "x-cf-account": settings.cfAccountId, "x-cf-token": settings.cfToken }
      : { "content-type": "application/json", "x-anthropic-key": settings.anthropicKey };
  const modeloTexto = settings.textProvider === "cloudflare" ? settings.cfTextModel : settings.textModel;

  // Director en Textos: después de crear, se le piden cambios al texto («más corto», «en inglés»…)
  const [cambio, setCambio] = useState("");
  const [antes, setAntes] = useState(""); // el texto anterior al último cambio, para deshacerlo
  async function ajustar(orden: string) {
    const o = orden.trim();
    if (!o || !result || loading) return;
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/text", {
        method: "POST",
        headers: encabezados,
        body: JSON.stringify({ mode: "ajustar", prompt: o, texto: result, provider: settings.textProvider, model: modeloTexto }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setAntes(result);
      setResult(data.text);
      setCambio("");
    } catch (e) {
      setError(friendlyError((e as Error).message));
    } finally {
      setLoading(false);
    }
  }

  async function generate() {
    setLoading(true);
    setError("");
    setResult("");
    setAntes("");
    // Si el texto nombra la red social («para Facebook»), se elige sola
    const red = plataformaDe(prompt, REDES) ?? platform;
    if (red !== platform) setPlatform(red);
    setAvisoFoto("");
    try {
      let tema = prompt;
      if (foto) {
        const visto = await pedirDescripciones([foto], { "x-cf-account": settings.cfAccountId, "x-cf-token": settings.cfToken });
        tema = temaConFoto(prompt, visto.descripciones[0]);
        if (!visto.descripciones[0]) setAvisoFoto(prompt.trim() ? "No pude ver la foto, así que escribí el texto sin ella." : visto.error || "No pude ver la foto. Escribe qué quieres publicar.");
        if (!tema.trim()) return;
      }
      const res = await fetch("/api/text", {
        method: "POST",
        headers: encabezados,
        body: JSON.stringify({
          prompt: tema,
          platform: red,
          brand: brandContext(brand),
          provider: settings.textProvider,
          model: modeloTexto,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setResult(data.text);
    } catch (e) {
      setError(friendlyError((e as Error).message));
    } finally {
      setLoading(false);
    }
  }

  const imgP = extract(result, "PROMPT DE IMAGEN");
  const vidP = extract(result, "PROMPT DE VIDEO");

  return (
    <section className="card">
      <div className="card-head">
        <h2>Crear textos de marketing</h2>
        {(prompt || result || foto) && (
          <button className="btn ghost small" disabled={loading} onClick={() => (setPrompt(""), setResult(""), setError(""), setFoto(null), setAvisoFoto(""))}>
            Limpiar
          </button>
        )}
      </div>
      <p className="hint">
        Describe tu campaña o publicación. La IA escribe el copy, ganchos, hashtags y las ideas visuales. Si dices la red social («para
        Facebook»), se elige sola.
      </p>
      <div className="row">
        <div>
          <label>Plataforma</label>
          <select value={platform} onChange={(e) => setPlatform(e.target.value)}>
            {REDES.map((p) => (
              <option key={p}>{p}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="label-row">
        <label>¿Qué quieres publicar?</label>
        <MicButton
          cfHeaders={{ "x-cf-account": settings.cfAccountId, "x-cf-token": settings.cfToken }}
          onText={(t) => setPrompt((v) => (v && !v.endsWith(" ") ? `${v} ${t}` : v + t))}
        />
      </div>
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder="Ej.: Promoción de 2x1 en tortas los martes, para jóvenes y familias de San Antonio"
      />
      <div className="texto-foto">
        <FotoAdjunta foto={foto} disabled={loading} onFoto={(f) => (setFoto(f), setAvisoFoto(""))} />
        {foto && <span className="muted">NOVA va a ver tu foto para escribir sobre ella. No se guarda.</span>}
      </div>
      <button className="btn" disabled={loading || (!prompt && !foto)} onClick={generate}>
        {loading ? (foto ? "Viendo la foto y escribiendo…" : "Escribiendo…") : "Generar textos"}
      </button>
      {avisoFoto && <p className="notice">{avisoFoto}</p>}
      {error && <div className="error">{error}</div>}
      {result && (
        <>
          <pre className="result">{result}</pre>
          <div className="dir">
            <div className="dir-titulo">
              <Wand2 size={18} aria-hidden />
              <strong>¿Qué le cambio?</strong>
              <span className="muted">Toca una opción o escribe o dicta el cambio.</span>
            </div>
            <div className="dir-ejemplos">
              {AJUSTES_RAPIDOS.map((a) => (
                <button type="button" key={a.nombre} className="btn ghost small" disabled={loading} onClick={() => void ajustar(a.orden)}>
                  {a.nombre}
                </button>
              ))}
            </div>
            <div className="dir-fila">
              <input
                value={cambio}
                maxLength={MAX_ORDEN}
                disabled={loading}
                onChange={(e) => setCambio(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && void ajustar(cambio)}
                placeholder="Ej.: menciona que hay envío a domicilio"
                aria-label="Cambio para el texto"
              />
              <MicButton
                cfHeaders={{ "x-cf-account": settings.cfAccountId, "x-cf-token": settings.cfToken }}
                disabled={loading}
                onText={(t) => setCambio((c) => `${c} ${t}`.trim().slice(0, MAX_ORDEN))}
              />
              <button type="button" className="btn" disabled={loading || !cambio.trim()} onClick={() => void ajustar(cambio)}>
                {loading ? "Cambiando…" : "Cambiar"}
              </button>
            </div>
            {antes && (
              <button type="button" className="btn ghost small" disabled={loading} onClick={() => (setResult(antes), setAntes(""))}>
                <Undo2 size={15} aria-hidden /> Deshacer cambio
              </button>
            )}
          </div>
          <div className="actions">
            <button className="btn ghost small" onClick={() => navigator.clipboard.writeText(result)}>
              Copiar todo
            </button>
            {imgP && (
              <button className="btn small" onClick={() => onUseImage(imgP)}>
                Crear la imagen
              </button>
            )}
            {vidP && (
              <button className="btn small" onClick={() => onUseVideo(vidP)}>
                Crear el video
              </button>
            )}
            <button className="btn ghost small" onClick={() => setPicking((v) => !v)}>
              Llevar al editor
            </button>
          </div>
          {picking && (
            <div className="phrase-pick">
              <p className="muted">Elige la frase que quieres poner en tu diseño:</p>
              {phrases(result).map((ph) => (
                <button key={ph} onClick={() => (onToEditor(ph), setPicking(false))}>
                  {ph}
                </button>
              ))}
            </div>
          )}
          <PublicarTexto texto={textoParaPublicar(result)} gallery={gallery} inicial={foto} />
        </>
      )}
    </section>
  );
}

/* ---------------- Imágenes ---------------- */

const REDES = ["Instagram", "Facebook", "TikTok", "LinkedIn", "X (Twitter)", "YouTube", "Anuncio pagado", "Email"];

function ImageStudio({
  settings,
  brand,
  gallery,
  prompt,
  setPrompt,
  onDone,
  onAnimate,
  onEdit,
  refEntrante,
}: {
  settings: Settings;
  brand: Brand;
  gallery: Item[];
  prompt: string;
  setPrompt: (p: string) => void;
  refEntrante: { url: string; n: number } | null; // foto traída con «Usar en…» desde la Galería
  onDone: (items: Item[]) => void;
  onAnimate: (url: string, prompt: string) => void;
  onEdit: (url: string) => void;
}) {
  const [ratio, setRatio] = usePersistentState("imagen:formato", "1:1");
  const [count, setCount] = usePersistentState("imagen:cantidad", 1);
  const [useBrand, setUseBrand] = usePersistentState("imagen:marca", true);
  const [warning, setWarning] = useState("");
  const [flagged, setFlagged] = useState(false);
  const [cutSrc, setCutSrc] = useState<string | null>(null);
  const [cutEraser, setCutEraser] = useState(false);
  const [shapeSrc, setShapeSrc] = useState<string | null>(null);
  const [cutResults, setCutResults] = useState<string[]>([]);
  const [refs, setRefs] = useState<string[]>([]);
  const [camara, setCamara] = useState(false);
  const [eligiendo, setEligiendo] = useState(false);
  const miniaturas = useTamanoMiniaturas();
  const [urls, setUrls] = useState<string[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const cfProvider = settings.imageProvider === "cloudflare";
  const maxRefs = cfProvider ? 4 : 1;

  async function addFiles(files: FileList | null) {
    if (!files?.length) return;
    setError("");
    try {
      // Cloudflare exige referencias menores a 512×512; Replicate acepta más grandes.
      const side = cfProvider ? 500 : 1280;
      const room = maxRefs - refs.length;
      const picked = Array.from(files).slice(0, Math.max(room, 0));
      if (picked.length < files.length) setError(`Puedes usar hasta ${maxRefs} imagen(es) con este proveedor.`);
      const urls = await Promise.all(picked.map((f) => fileToResizedDataUrl(f, side)));
      setRefs((r) => [...r, ...urls].slice(0, maxRefs));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // Agrega como referencia una imagen que ya está en el dispositivo (foto de la cámara o de la galería)
  async function addRef(src: string) {
    setError("");
    try {
      const url = await dataUrlReducida(await toDataUrl(src), cfProvider ? 500 : 1280);
      setRefs((r) => (r.length >= maxRefs ? r : [...r, url]));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  // Foto traída desde la Galería con «Usar en…»: entra como referencia (una vez por envío)
  const refVista = useRef(0);
  useEffect(() => {
    if (!refEntrante || refEntrante.n === refVista.current) return;
    refVista.current = refEntrante.n;
    void addRef(refEntrante.url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refEntrante]);

  // Foto tomada con la cámara: se guarda en la galería (para usarla después) y entra como referencia
  async function fotoDeCamara(foto: string) {
    onDone([{ kind: "imagen", url: foto, prompt: "Foto de la cámara", date: new Date().toISOString() }]);
    await addRef(foto);
  }

  const fotosGaleria = gallery.filter((g) => g.kind === "imagen");

  async function generate(withoutRefs = false) {
    setLoading(true);
    setError("");
    setWarning("");
    setFlagged(false);
    setUrls([]);
    const full = prompt + (useBrand ? brandVisual(brand) : "");
    const useRefs = withoutRefs ? [] : refs.slice(0, maxRefs);
    try {
      const cf = settings.imageProvider === "cloudflare";
      const res = await fetch("/api/image", {
        method: "POST",
        headers: cf
          ? { "content-type": "application/json", "x-cf-account": settings.cfAccountId, "x-cf-token": settings.cfToken }
          : { "content-type": "application/json", "x-replicate-key": settings.replicateKey },
        body: JSON.stringify({
          prompt: full,
          aspectRatio: ratio,
          count,
          provider: settings.imageProvider,
          model: cf ? settings.cfImageModel : settings.imageModel,
          refModel: settings.cfRefModel,
          editModel: settings.editModel,
          references: useRefs,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        if (data.flagged) setFlagged(true);
        throw new Error(data.error);
      }
      setUrls(data.urls);
      if (data.warning) setWarning(data.warning);
      const date = new Date().toISOString();
      onDone(data.urls.map((url: string) => ({ kind: "imagen", url, prompt, date })));
    } catch (e) {
      setError(friendlyError((e as Error).message));
    } finally {
      setLoading(false);
    }
  }

  // Director en Imágenes: la orden llena la descripción (en inglés), el formato y la cantidad; antes de gastar, pregunta
  const [ordenando, setOrdenando] = useState(false);
  const [porCrear, setPorCrear] = useState(0); // cuántas imágenes esperan el «sí» (0 = nada pendiente)
  const [dicho, setDicho] = useState<{ mensaje: string; hecho: string[]; avisos: string[] } | null>(null);
  const [previo, setPrevio] = useState<{ prompt: string; ratio: string; count: number; useBrand: boolean } | null>(null);
  async function ordenar(orden: string): Promise<boolean> {
    setOrdenando(true);
    setError("");
    try {
      const res = await fetch("/api/text", {
        method: "POST",
        headers:
          settings.textProvider === "cloudflare"
            ? { "content-type": "application/json", "x-cf-account": settings.cfAccountId, "x-cf-token": settings.cfToken }
            : { "content-type": "application/json", "x-anthropic-key": settings.anthropicKey },
        body: JSON.stringify({
          mode: "director_imagen",
          prompt: orden,
          actual: { descripcion: prompt, formato: ratio, cantidad: count, marca: useBrand, fotos: refs.length },
          brand: brandContext(brand),
          provider: settings.textProvider,
          model: settings.textProvider === "cloudflare" ? settings.cfTextModel : settings.textModel,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setPrevio({ prompt, ratio, count, useBrand });
      const hecho = ["Escribí la descripción en inglés"];
      setPrompt(String(data.descripcion));
      if (data.formato && data.formato !== ratio) (setRatio(data.formato), hecho.push(`Formato: ${data.formato}`));
      const n = typeof data.cantidad === "number" ? data.cantidad : count;
      if (n !== count) (setCount(n), hecho.push(n === 1 ? "Cantidad: 1 imagen" : `Cantidad: ${n} imágenes`));
      if (typeof data.marca === "boolean" && data.marca !== useBrand) (setUseBrand(data.marca), hecho.push(data.marca ? "Con tus colores" : "Sin tus colores"));
      setDicho({ mensaje: String(data.mensaje ?? ""), hecho, avisos: [] });
      setPorCrear(n);
      return true;
    } catch (e) {
      setError(friendlyError((e as Error).message));
      return false;
    } finally {
      setOrdenando(false);
    }
  }
  function deshacerOrden() {
    if (!previo) return;
    setPrompt(previo.prompt);
    setRatio(previo.ratio);
    setCount(previo.count);
    setUseBrand(previo.useBrand);
    setPrevio(null);
    setDicho(null);
    setPorCrear(0);
  }

  // Al abrir una herramienta de recorte (sus botones están abajo), la pantalla sube a donde aparece
  useEffect(() => {
    if (cutSrc || shapeSrc) window.scrollTo({ top: 0, behavior: "smooth" });
  }, [cutSrc, shapeSrc]);
  // «Usar mis fotos» se abre solo cuando ya hay fotos puestas (o llega una desde otra sección)
  const [fotosAbierto, setFotosAbierto] = useState(refs.length > 0);
  useEffect(() => {
    if (refs.length > 0) setFotosAbierto(true);
  }, [refs.length]);
  return (
    <>
    {/* ---------- Herramienta de recorte abierta y sus resultados ---------- */}
    {(cutSrc || shapeSrc || cutResults.length > 0) && (
    <section className="card">
      <h2>Recortar, quitar fondo y borrar</h2>
      {cutSrc && (
        <BgRemover
          src={cutSrc}
          startWithEraser={cutEraser}
          title="tu imagen"
          onClose={() => setCutSrc(null)}
          onApply={(png) => {
            setCutResults((r) => [png, ...r]);
            onDone([{ kind: "imagen", url: png, prompt: "Imagen sin fondo", date: new Date().toISOString() }]);
            setCutSrc(null);
            setTimeout(() => document.getElementById("cut-results")?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
          }}
        />
      )}
      {shapeSrc && (
        <ShapeCrop
          src={shapeSrc}
          title="tu imagen"
          onClose={() => setShapeSrc(null)}
          onApply={(png) => {
            setCutResults((r) => [png, ...r]);
            onDone([{ kind: "imagen", url: png, prompt: "Recorte con forma", date: new Date().toISOString() }]);
            setShapeSrc(null);
            setTimeout(() => document.getElementById("cut-results")?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
          }}
        />
      )}
      {cutResults.length > 0 && (
        <div className="grid" id="cut-results">
          {cutResults.map((u, i) => (
            <div className="media" key={i}>
              <div className="checker" style={{ minHeight: 0, borderRadius: 0 }}>
                <img src={u} alt="Sin fondo" style={{ maxHeight: 260, width: "auto", maxWidth: "100%", background: "transparent" }} />
              </div>
              <div className="meta actions">
                <a href={u} download="innovationtech-sin-fondo.png">
                  <Download size={16} aria-hidden /> Descargar PNG
                </a>
                ·
                <a href="#" onClick={(e) => (e.preventDefault(), onEdit(u))}>
                  <Pencil size={16} aria-hidden /> Editar
                </a>
                · <span className="muted">Guardado en la galería</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
    )}

    <section className="card">
      <h2>Crear imágenes</h2>
      <p className="hint">
        Funciona mejor si describes la imagen en inglés, con estilo, luz y composición. Proveedor:{" "}
        <strong>{settings.imageProvider === "cloudflare" ? "Cloudflare (gratis)" : "Replicate"}</strong>
      </p>
      <Director
        titulo="¿Qué imagen quieres?"
        ayuda="Dilo con tus palabras, escrito o dictado. La IA escribe la descripción en inglés y elige formato y cantidad. Antes de crear, te pregunta."
        ejemplo="Ej.: una torta en mesa rústica con luz cálida, vertical para historia, 2 opciones"
        ejemplos={["Foto de mi producto estrella para un post", "Historia vertical anunciando una promoción", "Ahora con luz más cálida y 2 opciones"]}
        textoDeshacer="Deshacer orden"
        ocupado={ordenando || loading}
        cfHeaders={{ "x-cf-account": settings.cfAccountId, "x-cf-token": settings.cfToken }}
        onEnviar={ordenar}
        confirmar={porCrear > 0 ? { texto: confirmarImagen(porCrear), onSi: () => (setPorCrear(0), void generate()), onNo: () => setPorCrear(0) } : null}
        resultado={dicho}
        onDeshacer={previo ? deshacerOrden : null}
      />
      <label>{refs.length > 0 ? "¿Qué hacer con tus imágenes?" : "Descripción de la imagen"}</label>
      <textarea
        value={prompt}
        onChange={(e) => setPrompt(e.target.value)}
        placeholder={
          refs.length > 0
            ? "Ej.: place this torta on a rustic wooden table, warm restaurant light, food photography"
            : "Ej.: appetizing Mexican torta on a rustic wooden table, warm light, food photography, close-up"
        }
      />
      <details className="plegable" open={fotosAbierto} onToggle={(e) => setFotosAbierto(e.currentTarget.open)}>
        <summary>
          <strong>Usar mis fotos (opcional)</strong>
          <span className="muted">{refs.length > 0 ? (refs.length === 1 ? "1 foto" : `${refs.length} fotos`) : "Subir, tomar foto o elegir de la galería"}</span>
        </summary>
      <div className="upload">
        {refs.map((r, i) => (
          <div className="thumb" key={i}>
            <img src={r} alt={`Referencia ${i + 1}`} />
            <button title="Quitar" onClick={() => setRefs(refs.filter((_, j) => j !== i))}>
              ×
            </button>
          </div>
        ))}
        {refs.length < maxRefs && (
          <label className="pick">
            <input
              type="file"
              accept="image/*"
              multiple={maxRefs > 1}
              onChange={(e) => (addFiles(e.target.files), (e.target.value = ""))}
            />
            <span>＋ Subir foto</span>
          </label>
        )}
        {refs.length < maxRefs && (
          <button type="button" className="pick" onClick={() => setCamara(true)}>
            <span>📷 Tomar foto</span>
          </button>
        )}
        {refs.length < maxRefs && (
          <button type="button" className="pick" onClick={() => setEligiendo((v) => !v)}>
            <span>🖼 De mi galería</span>
          </button>
        )}
      </div>
      {eligiendo && refs.length < maxRefs && fotosGaleria.length > 0 && <div style={{ marginTop: 8 }}>{miniaturas.selector}</div>}
      {eligiendo && refs.length < maxRefs && (
        <div className="picker a-medida" style={{ marginTop: 8, ...miniaturas.columnas }}>
          {fotosGaleria.length === 0 && <span className="muted">Tu galería está vacía.</span>}
          {fotosGaleria.slice(0, 60).map((g, k) => (
            <img key={g.url + k} src={g.url} alt={g.prompt} onClick={() => (void addRef(g.url), setEligiendo(false))} />
          ))}
        </div>
      )}
      {camara && <Camara onFoto={fotoDeCamara} onCerrar={() => setCamara(false)} lleno={refs.length >= maxRefs} />}
      <p className="hint" style={{ marginTop: 8 }}>
        {refs.length > 0
          ? "La IA usará tus fotos como base. Describe qué quieres: por ejemplo, «put this product on a wooden table with warm light» o «same person, now in a professional studio portrait»."
          : `Sube hasta ${maxRefs} foto(s) de tu producto, local o logo para crear imágenes a partir de ellas, o déjalo vacío para crear desde cero.`}
      </p>
      </details>
      <details className="plegable">
        <summary>
          <strong>Formato y opciones</strong>
          <span className="muted" data-no-translate>{`${ratio} · ${count} · `}</span>
          <span className="muted">{useBrand ? "Con mis colores" : "Sin mis colores"}</span>
        </summary>
      <div className="row">
        <div>
          <label>Formato</label>
          <select value={ratio} onChange={(e) => setRatio(e.target.value)}>
            <option value="1:1">Cuadrado 1:1 (post)</option>
            <option value="4:5">Vertical 4:5 (feed)</option>
            <option value="9:16">Historia / Reel 9:16</option>
            <option value="16:9">Horizontal 16:9 (YouTube, web)</option>
          </select>
        </div>
        <div>
          <label>Cantidad</label>
          <select value={count} onChange={(e) => setCount(Number(e.target.value))}>
            {[1, 2, 3, 4].map((n) => (
              <option key={n}>{n}</option>
            ))}
          </select>
        </div>
        <div>
          <label>Kit de marca</label>
          <select value={useBrand ? "si" : "no"} onChange={(e) => setUseBrand(e.target.value === "si")}>
            <option value="si">Aplicar mis colores</option>
            <option value="no">No aplicar</option>
          </select>
        </div>
      </div>
      </details>
      <div className="actions" style={{ marginTop: 14 }}>
      <button className="btn" disabled={loading || !prompt} onClick={() => generate()}>
        {loading ? "Generando… (hasta 1 min)" : "Generar imagen"}
      </button>
      </div>
      {error && (
        <div className="error">
          {error}
          {flagged && (
            <div className="actions" style={{ marginTop: 8 }}>
              <button className="btn small" disabled={loading} onClick={() => generate()}>
                <RefreshCw size={16} aria-hidden /> Intentar otra vez
              </button>
              {refs.length > 0 && (
                <button className="btn ghost small" disabled={loading} onClick={() => generate(true)}>
                  Intentar sin fotos de referencia
                </button>
              )}
            </div>
          )}
        </div>
      )}
      {warning && <div className="notice">{warning}</div>}
      {urls.length > 0 && (
        <div className="grid">
          {urls.map((u) => (
            <div className="media" key={u}>
              <img src={u} alt={prompt} />
              <div className="meta actions">
                <a href={u} target={u.startsWith("data:") ? undefined : "_blank"} rel="noreferrer" download="innovationtech-imagen">
                  Descargar
                </a>
                ·
                <a href="#" onClick={(e) => (e.preventDefault(), onEdit(u))}>
                  <Pencil size={16} aria-hidden /> Editar
                </a>
                ·
                <a
                  href="#"
                  onClick={async (e) => {
                    e.preventDefault();
                    setCutEraser(false);
                    setCutSrc(await toDataUrl(u));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <Scissors size={16} aria-hidden /> Quitar fondo
                </a>
                ·
                <a
                  href="#"
                  onClick={async (e) => {
                    e.preventDefault();
                    setCutSrc(null);
                    setShapeSrc(await toDataUrl(u));
                    window.scrollTo({ top: 0, behavior: "smooth" });
                  }}
                >
                  <Shapes size={16} aria-hidden /> Forma
                </a>
                ·
                <a href="#" onClick={(e) => (e.preventDefault(), onAnimate(u, prompt))}>
                  Animar en video
                </a>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>

    {/* ---------- Recortar, quitar fondo y borrar: plegado hasta que se necesita ---------- */}
    <details className="plegable img-herramientas">
      <summary>
        <strong>Recortar, quitar fondo y borrar</strong>
        <span className="muted">Gratis, en tu dispositivo</span>
      </summary>
      <p className="hint">
        Quita el fondo, recorta con figuras modernas (círculo, arco, corazón, estrella…) o borra a mano zonas. Se descarga en PNG
        transparente.
      </p>
      <div className="actions">
          <label className="btn" style={{ margin: 0 }}>
            <ImagePlus size={16} aria-hidden /> Quitar fondo
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) (setShapeSrc(null), setCutEraser(false), setCutSrc(await fileToResizedDataUrl(f, 2048, 0.95, f.type === "image/png")));
              }}
            />
          </label>
          <label className="btn ghost" style={{ margin: 0 }}>
            <Shapes size={16} aria-hidden /> Recortar con forma
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) (setCutSrc(null), setShapeSrc(await fileToResizedDataUrl(f, 2048, 0.95, f.type === "image/png")));
              }}
            />
          </label>
          <label className="btn ghost" style={{ margin: 0 }}>
            <Eraser size={16} aria-hidden /> Borrador
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={async (e) => {
                const f = e.target.files?.[0];
                e.target.value = "";
                if (f) (setShapeSrc(null), setCutEraser(true), setCutSrc(await fileToResizedDataUrl(f, 2048, 0.95, f.type === "image/png")));
              }}
            />
          </label>
      </div>
    </details>
    </>
  );
}

/* ---------------- Galería ---------------- */

function Gallery({
  items,
  ready,
  persistent,
  storeError,
  nube,
  onSubirNube,
  onQuitarNube,
  onRemove,
  onClear,
  onEdit,
  onUsar,
  visible,
}: {
  nube: EstadoNube;
  onSubirNube: (id: string) => void;
  onQuitarNube: (id: string) => void;
  items: Item[];
  onUsar: (item: Item, destino: DestinoId) => void;
  ready: boolean;
  persistent: boolean;
  storeError: string;
  onRemove: (id: string) => void;
  onClear: () => void;
  onEdit: (url: string) => void;
  visible: boolean;
}) {
  const [filter, setFilter] = useState<"todo" | Item["kind"]>("todo");
  // Tamaño de las miniaturas: chico (caben más), mediano o grande (lib/galeria-vista.ts)
  const miniaturas = useTamanoMiniaturas();
  const tamano = miniaturas.tamano;
  const [usage, setUsage] = useState<{ used: number; quota: number } | null>(null);
  const [open, setOpen] = useState<Item | null>(null);
  // Cerrar la vista en grande cancela una subida a Drive en curso: se pregunta antes.
  const subiendoDrive = useRef(false);
  const cerrarVista = async () => {
    if (subiendoDrive.current && !(await confirmar(tr("La subida a Drive sigue en curso. ¿Cancelarla?")))) return false;
    setOpen(null);
    return true;
  };

  useEffect(() => {
    if (visible) storageUsage().then(setUsage);
  }, [visible, items.length]);

  const shown = items.filter((i) => filter === "todo" || i.kind === filter);
  const nImg = items.filter((i) => i.kind === "imagen").length;
  const nVoz = items.filter((i) => i.kind === "voz").length;
  const nPan = items.filter((i) => i.kind === "pantalla").length;
  const nVid = items.length - nImg - nVoz - nPan;
  const ext = (it: Item) => {
    const m = it.mime || "";
    if (it.kind === "voz") return m.includes("mp4") ? "m4a" : "webm";
    if (it.kind === "video" || it.kind === "pantalla") return m.includes("webm") ? "webm" : "mp4";
    return m.includes("png") ? "png" : m.includes("webp") ? "webp" : "jpg";
  };

  return (
    <section className="card">
      <div className="card-head">
        <h2>Galería</h2>
        {usage && usage.quota > 0 && (
          <span className="muted">
            Usado: {formatBytes(usage.used)} de {formatBytes(usage.quota)} disponibles
          </span>
        )}
      </div>
      <p className="hint">
        Todo lo que creas se guarda aquí, en tu dispositivo, aunque cierres la app.
        {persistent ? " Protegida: el navegador no la borrará." : ""}
      </p>
      {nube.activa && (
        <p className="hint nube-linea" role="status">
          <Cloud size={16} aria-hidden />
          <span>
            {tr("Tus imágenes y videos se copian solos a la nube y aparecen en tus otros dispositivos.")}
            {nube.uso ? ` ${tr("Espacio usado:")} ${textoDeUso(nube.uso.bytes, nube.uso.tope)}.` : ""}
            {nube.subiendo > 0 ? ` ${tr("Subiendo")} ${nube.subiendo}…` : ""}
            {nube.bajando > 0 ? ` ${tr("Bajando")} ${nube.bajando}…` : ""}
          </span>
        </p>
      )}
      {nube.activa && nube.lleno && (
        <div className="notice" role="alert" style={{ margin: "0 0 12px" }}>
          {tr("Tu espacio en la nube está lleno. Lo nuevo se queda guardado en este dispositivo. Para liberar espacio, quita de la nube o elimina lo que ya no uses.")}
        </div>
      )}
      {nube.activa && nube.error && <div className="error">{tr(nube.error)}</div>}
      {storeError && <div className="error">{storeError}</div>}
      {/* Un toque respalda en el Google Drive de la persona todo lo que falte (app/respaldo-drive.tsx) */}
      <RespaldoDrive items={items} alSubir={(a) => (subiendoDrive.current = a)} />

      <div className="seg" style={{ marginBottom: 12 }}>
        <button className={filter === "todo" ? "active" : ""} onClick={() => setFilter("todo")}>
          Todo ({items.length})
        </button>
        <button className={filter === "imagen" ? "active" : ""} onClick={() => setFilter("imagen")}>
          <Images size={16} aria-hidden /> Imágenes ({nImg})
        </button>
        <button className={filter === "video" ? "active" : ""} onClick={() => setFilter("video")}>
          <Clapperboard size={16} aria-hidden /> Videos ({nVid})
        </button>
        <button className={filter === "voz" ? "active" : ""} onClick={() => setFilter("voz")}>
          <Mic size={16} aria-hidden /> Voz ({nVoz})
        </button>
        <button className={filter === "pantalla" ? "active" : ""} onClick={() => setFilter("pantalla")}>
          <MonitorUp size={16} aria-hidden /> Pantalla ({nPan})
        </button>
      </div>

      {miniaturas.selector}

      {!ready && <div className="notice">Cargando galería…</div>}
      {ready && shown.length === 0 && <div className="notice">Aún no hay nada aquí. Lo que crees aparecerá automáticamente.</div>}

      <div className={`gallery-grid ${tamano}`} style={miniaturas.columnas}>
        {shown.map((it) => (
          <div className="gallery-item" key={it.id || it.url}>
            <button className="gallery-thumb" onClick={() => setOpen(it)} aria-label="Ver en grande">
              {it.kind === "imagen" ? (
                <img src={it.url} alt={it.prompt} loading="lazy" />
              ) : it.kind === "voz" ? (
                <span className="gallery-voz">
                  <Mic size={28} aria-hidden />
                  <span className="badge-video">{it.prompt.split("·")[1]?.trim() || "Voz"}</span>
                </span>
              ) : (
                <>
                  <VideoVivo src={it.url} />
                  <span className="badge-video">{it.kind === "pantalla" ? "Pantalla" : "Video"}</span>
                </>
              )}
            </button>
            <div className="gallery-meta">
              <span className="muted">{new Date(it.date).toLocaleDateString(locale(), { day: "numeric", month: "short" })}</span>
              <div className="gallery-actions">
                {it.kind === "imagen" && (
                  <button title="Editar" onClick={() => onEdit(it.url)}>
                    <Pencil size={17} aria-hidden />
                  </button>
                )}
                {destinosDe(it).length > 0 && (
                  <button title="Usar en…" onClick={() => setOpen(it)}>
                    <CornerUpRight size={17} aria-hidden />
                  </button>
                )}
                <a title="Descargar" href={it.url} download={`innovationtech-${it.kind}.${ext(it)}`}>
                  <Download size={17} aria-hidden />
                </a>
                <CompartirBotones compacto src={it.blob ?? it.url} nombre={`innovationtech-${it.kind}.${ext(it)}`} />
                {nube.activa && estadoEnNube(it, nube.enNube, nube.quitados) === "nube" && (
                  <button title={tr("Quitar de la nube (se queda en este dispositivo)")} aria-label={tr("Quitar de la nube")} onClick={() => it.id && onQuitarNube(it.id)}>
                    <CloudOff size={17} aria-hidden />
                  </button>
                )}
                {nube.activa && ["aparato", "quitado"].includes(estadoEnNube(it, nube.enNube, nube.quitados)) && (
                  <button title={tr("Subir a la nube")} aria-label={tr("Subir a la nube")} onClick={() => it.id && onSubirNube(it.id)}>
                    <CloudUpload size={17} aria-hidden />
                  </button>
                )}
                <button
                  title="Eliminar"
                  onClick={async () =>
                    it.id &&
                    (await confirmar(tr(nube.activa && nube.enNube.has(it.id) ? "¿Eliminar este elemento? Se borra de este dispositivo y de la nube." : "¿Eliminar este elemento de la galería?"))) &&
                    onRemove(it.id)
                  }
                >
                  <Trash2 size={17} aria-hidden />
                </button>
              </div>
            </div>
            {nube.activa && estadoEnNube(it, nube.enNube, nube.quitados) !== "no_aplica" && (
              <span className={`nube-estado ${estadoEnNube(it, nube.enNube, nube.quitados) === "nube" ? "si" : ""}`}>
                {estadoEnNube(it, nube.enNube, nube.quitados) === "nube" ? <Cloud size={13} aria-hidden /> : <CloudOff size={13} aria-hidden />}
                {tr(estadoEnNube(it, nube.enNube, nube.quitados) === "nube" ? "En la nube" : "Solo en este dispositivo")}
              </span>
            )}
            {it.external && <span className="muted" style={{ fontSize: 11 }}>Enlace externo: descárgalo para conservarlo</span>}
          </div>
        ))}
      </div>

      {items.length > 0 && (
        <button
          className="btn ghost small"
          onClick={async () => (await confirmar(tr(nube.activa ? "¿Borrar TODA la galería? Se borra de este dispositivo y de la nube. Esto no se puede deshacer." : "¿Borrar TODA la galería? Esto no se puede deshacer."), { aceptar: "Borrar todo" })) && onClear()}
        >
          Vaciar galería
        </button>
      )}

      {open && (
        <div className="lightbox" onClick={() => void cerrarVista()}>
          <div className="lightbox-inner" onClick={(e) => e.stopPropagation()}>
            {open.kind === "imagen" ? <img src={open.url} alt={open.prompt} /> : open.kind === "voz" ? <audio src={open.url} controls autoPlay /> : <video src={open.url} controls autoPlay playsInline />}
            <p className="muted">{open.prompt}</p>
            {destinosDe(open).length > 0 && (
              <div className="usar-en" role="group" aria-label={tr("Usar en")}>
                <span className="muted">
                  <CornerUpRight size={15} aria-hidden /> Usar en
                </span>
                {destinosDe(open).map((d) => (
                  <button key={d.id} className="btn small" title={tr(d.detalle)} onClick={async () => (await cerrarVista()) && onUsar(open, d.id)}>
                    {d.nombre}
                  </button>
                ))}
              </div>
            )}
            <div className="actions">
              <a className="btn ghost small" href={open.url} download={`innovationtech-${open.kind}.${ext(open)}`}>
                <Download size={16} aria-hidden /> Descargar
              </a>
              <CompartirBotones
                key={open.url}
                src={open.blob ?? open.url}
                nombre={`innovationtech-${open.kind}.${ext(open)}`}
                alSubir={(activo) => (subiendoDrive.current = activo)}
              />
              {/* En tamaño chico las miniaturas no traen acciones: borrar también se puede desde aquí */}
              <button
                className="btn ghost small"
                onClick={async () => {
                  if (!open.id || !(await confirmar(tr("¿Borrar este elemento de la galería?")))) return;
                  if (await cerrarVista()) onRemove(open.id);
                }}
              >
                <Trash2 size={16} aria-hidden /> Borrar
              </button>
              <button className="btn ghost small" onClick={() => void cerrarVista()}>
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

/* ---------------- Kit de marca ---------------- */

// nube: null = sin cuenta (la marca vive solo en este aparato); si no, cómo quedó la copia en la nube al guardar
function BrandKit({ brand, onSave, nube }: { brand: Brand; onSave: (b: Brand) => void; nube: "" | "guardada" | "error" | "logo" | null }) {
  const [b, setB] = useState(brand);
  const [saved, setSaved] = useState(false);
  const [logoError, setLogoError] = useState("");
  useEffect(() => setB(brand), [brand]);
  const set = (patch: Partial<Brand>) => (setB((x) => ({ ...x, ...patch })), setSaved(false));
  const f = (k: "name" | "industry" | "audience" | "tone" | "colors" | "extra" | "contact") => ({
    value: b[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => set({ [k]: e.target.value }),
  });
  const accent = brandAccent(b);
  const bg = b.palette[1] || "#0d1630";
  const font = b.font || "Montserrat";

  return (
    <section className="card">
      <h2>Mi marca</h2>
      <p className="hint">
        Guarda tu identidad una sola vez. La IA la usa en cada texto e imagen, y en el editor y los reels la aplicas con un toque.
      </p>

      <div className="brand-kit">
        <div className="brand-kit-form">
          <h3 className="step" style={{ marginTop: 0 }}>Identidad visual</h3>
          <label>Logo</label>
          <div className="actions">
            {b.logo && <img className="brand-logo-prev" src={b.logo} alt="Logo" />}
            <label className="btn ghost small" style={{ margin: 0 }}>
              {b.logo ? "Cambiar logo" : "Subir logo"}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (!file) return;
                  setLogoError("");
                  try {
                    set({ logo: await fileToResizedDataUrl(file, 512, 0.9, true) });
                  } catch {
                    setLogoError("No se pudo leer esa imagen. Prueba con un PNG o JPG.");
                  }
                }}
              />
            </label>
            {b.logo && (
              <button className="btn ghost small" onClick={() => set({ logo: "" })}>
                Quitar
              </button>
            )}
          </div>
          <p className="muted">Lo ideal es un PNG sin fondo. Si tu logo tiene fondo, quítalo en Imágenes → Quitar fondo.</p>
          {logoError && <div className="error">{logoError}</div>}

          <label>Colores (el primero es el principal)</label>
          <div className="palette-edit">
            {b.palette.map((c, i) => (
              <div key={i} className="palette-chip">
                <input
                  type="color"
                  value={c}
                  aria-label={`Color ${i + 1}`}
                  onChange={(e) => set({ palette: b.palette.map((x, k) => (k === i ? e.target.value : x)) })}
                />
                <button aria-label="Quitar color" onClick={() => set({ palette: b.palette.filter((_, k) => k !== i) })}>
                  ×
                </button>
              </div>
            ))}
            {b.palette.length < 5 && (
              <button className="palette-add" onClick={() => set({ palette: [...b.palette, b.palette.length ? "#ffffff" : "#e5243b"] })}>
                + Color
              </button>
            )}
          </div>

          <label>Letra de títulos</label>
          <div className="font-pick">
            {FONTS.map((ft) => (
              <button key={ft} className={font === ft ? "active" : ""} style={{ fontFamily: `${ft}, sans-serif` }} onClick={() => set({ font: ft })}>
                {b.name || "Aa"}
              </button>
            ))}
          </div>

          <h3 className="step">Tu negocio</h3>
          <div className="row">
            <div>
              <label>Nombre del negocio</label>
              <input {...f("name")} placeholder="Ej.: Tortas Tortuga" />
            </div>
            <div>
              <label>Contacto (teléfono, web o redes)</label>
              <input {...f("contact")} placeholder="Ej.: (210) 555-0123 · @tortastortuga" />
            </div>
          </div>
          <div className="row">
            <div>
              <label>Giro</label>
              <input {...f("industry")} placeholder="Ej.: restaurante de tortas mexicanas" />
            </div>
            <div>
              <label>Público objetivo</label>
              <input {...f("audience")} placeholder="Ej.: familias y estudiantes" />
            </div>
          </div>
          <label>Tono de voz</label>
          <input {...f("tone")} placeholder="Ej.: divertido, cercano, con humor" />
          <label>Colores en palabras (para la IA, opcional)</label>
          <input {...f("colors")} placeholder="Ej.: dark navy blue and red" />
          <label>Notas adicionales</label>
          <textarea {...f("extra")} placeholder="Promociones fijas, palabras que sí o no usar, etc." />
        </div>

        <aside className="brand-preview" aria-label="Vista previa">
          <span className="muted">Vista previa</span>
          <div className="brand-post" style={{ background: bg }}>
            {b.logo && <img src={b.logo} alt="" />}
            <div className="brand-post-title" style={{ fontFamily: `${font}, sans-serif`, color: textOn(bg) }}>
              Promo de la semana
            </div>
            <div className="brand-post-tag" style={{ background: accent, color: textOn(accent), fontFamily: `${font}, sans-serif` }}>
              {b.name || "Tu negocio"}
            </div>
            {b.contact && <div className="brand-post-contact" style={{ color: textOn(bg) }}>{b.contact}</div>}
          </div>
        </aside>
      </div>

      <div className="actions">
        <button className="btn" onClick={() => (onSave(b), setSaved(true))}>
          Guardar marca
        </button>
        {saved && <span className="ok" style={{ marginTop: 18 }}>Marca guardada.</span>}
        {saved && nube === "guardada" && <span className="muted" style={{ marginTop: 18 }}>{tr("También quedó en la nube: la verás en tus otros dispositivos y la comparte tu equipo.")}</span>}
        {saved && nube === "logo" && <span className="error" style={{ marginTop: 18 }}>{tr("Se guardó en este dispositivo, pero el logo pesa demasiado para la nube. Sube un logo más chico y guarda otra vez.")}</span>}
        {saved && nube === "error" && <span className="error" style={{ marginTop: 18 }}>{tr("Se guardó en este dispositivo, pero no en la nube. Revisa tu conexión y guarda otra vez.")}</span>}
      </div>
    </section>
  );
}

/* ---------------- Configuración ---------------- */

function Config({
  settings,
  onSave,
  wizardOpen,
  demo,
  onFinish,
}: {
  settings: Settings;
  onSave: (s: Settings) => void;
  wizardOpen: boolean;
  demo: boolean;
  onFinish: () => void;
}) {
  const [s, setS] = useState(settings);
  const [saved, setSaved] = useState(false);
  const [showWizard, setShowWizard] = useState(wizardOpen);
  const { cuenta } = useCuenta();
  const conNegocio = CUENTAS_ON && cuenta && cuenta.usuario ? cuenta : null;
  const [checks, setChecks] = useState<{ ok: boolean; label: string; help?: string }[] | null>(null);
  const [testing, setTesting] = useState(false);
  useEffect(() => setShowWizard((v) => v || wizardOpen), [wizardOpen]);
  useEffect(() => setS(settings), [settings]);
  const f = (k: keyof Settings) => ({
    value: s[k],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => (setS({ ...s, [k]: e.target.value.trim() }), setSaved(false)),
  });

  return (
    <>
    {/* Con las cuentas encendidas la clave de Cloudflare se guarda en la cuenta del negocio (solo el dueño) */}
    {CUENTAS_ON && conNegocio && (conNegocio.esDueno || conNegocio.iaPropia) && (
      <section className="card">
        <CloudflareCuenta
          iaPropia={conNegocio.iaPropia}
          esDueno={conNegocio.esDueno}
          titulo={(t) => <h2>{t}</h2>}
          onFinish={onFinish}
        />
      </section>
    )}
    {!CUENTAS_ON && (
    <section className="card">
      <div className="card-head">
        <h2>Conecta tu cuenta gratis de Cloudflare</h2>
        {!showWizard && (
          <button className="btn ghost small" onClick={() => setShowWizard(true)}>
            Abrir asistente
          </button>
        )}
      </div>
      {settings.cfAccountId && settings.cfToken ? (
        <p className="ok" style={{ marginTop: 0 }}>Tu cuenta de Cloudflare está conectada.</p>
      ) : (
        <p className="hint" style={{ marginTop: 0 }}>
          Con tu cuenta gratis tienes uso diario de IA sin los límites del modo demo{demo ? "" : " (necesaria para crear con IA)"}.
        </p>
      )}
      {showWizard && (
        <CloudflareWizard
          settings={settings}
          onSave={(cfAccountId, cfToken) => {
            const n: Settings = { ...settings, cfAccountId, cfToken, textProvider: "cloudflare", imageProvider: "cloudflare" };
            onSave(n);
            setS(n);
          }}
          onFinish={() => (setShowWizard(false), onFinish())}
        />
      )}
    </section>
    )}
    <section className="card">
      <h2>Activar con tarjeta</h2>
      <p className="hint" style={{ marginTop: 0 }}>
        ¿Tienes una tarjeta de InnovationTECH Studio? Actívala acercándola al celular, con su código QR o escribiendo el código.
      </p>
      <a className="btn" href="/activar">
        Activar con tarjeta
      </a>
    </section>
    <VerificarNfc />
    <section className="card">
      <h2>Configuración avanzada</h2>
      <p className="hint">
        Cada persona usa sus propias claves. Se guardan únicamente en este navegador y en cada pedido pasan por el
        servidor de la plataforma hacia el proveedor, sin guardarse ni registrarse.
      </p>
      <h2 style={{ marginTop: 28 }}>Textos</h2>
      <label>Proveedor de textos</label>
      <select
        value={s.textProvider}
        onChange={(e) => (setS({ ...s, textProvider: e.target.value as Settings["textProvider"] }), setSaved(false))}
      >
        <option value="cloudflare">Cloudflare Workers AI — gratis (límite diario)</option>
        <option value="anthropic">Claude de Anthropic — de pago, máxima calidad</option>
      </select>
      {s.textProvider === "anthropic" && (
        <>
          <label>Clave de Anthropic — console.anthropic.com</label>
          <input type="password" {...f("anthropicKey")} placeholder="sk-ant-…" autoComplete="off" />
        </>
      )}

      <h2 style={{ marginTop: 28 }}>Imágenes</h2>
      <label>Proveedor de imágenes</label>
      <select
        value={s.imageProvider}
        onChange={(e) => (setS({ ...s, imageProvider: e.target.value as Settings["imageProvider"] }), setSaved(false))}
      >
        <option value="cloudflare">Cloudflare Workers AI — gratis (límite diario)</option>
        <option value="replicate">Replicate — de pago, más modelos</option>
      </select>

      {(s.textProvider === "cloudflare" || s.imageProvider === "cloudflare") && (
        <>
          <h2 style={{ marginTop: 28 }}>Cloudflare (gratis)</h2>
          <p className="hint">
            Los mismos datos sirven para textos e imágenes. En dash.cloudflare.com entra a AI → Workers AI → «Use REST
            API»: ahí copias tu Account ID y creas un token de Workers AI. El límite gratuito diario se comparte entre
            textos e imágenes.
          </p>
          <div className="row">
            <div>
              <label>Account ID de Cloudflare</label>
              <input {...f("cfAccountId")} placeholder="32 caracteres" autoComplete="off" />
            </div>
            <div>
              <label>Token de API de Cloudflare</label>
              <input type="password" {...f("cfToken")} placeholder="Token de Workers AI" autoComplete="off" />
            </div>
          </div>
          <div className="actions">
            <button
              className="btn ghost small"
              disabled={testing || !s.cfAccountId || !s.cfToken}
              onClick={async () => {
                setTesting(true);
                setChecks(null);
                try {
                  setChecks((await testCloudflare(s.cfAccountId, s.cfToken)).checks);
                } finally {
                  setTesting(false);
                }
              }}
            >
              <Plug size={16} aria-hidden /> {testing ? "Probando…" : "Probar conexión"}
            </button>
          </div>
          {checks && <CheckList checks={checks} />}
        </>
      )}

      <h2 style={{ marginTop: 28 }}>Replicate (opcional)</h2>
      <label>Clave de Replicate (solo si eliges Replicate para tus imágenes) — replicate.com/account/api-tokens</label>
      <input type="password" {...f("replicateKey")} placeholder="r8_…" autoComplete="off" />

      <h2 style={{ marginTop: 28 }}>Modelos</h2>
      <p className="hint">
        Puedes cambiar de modelo escribiendo su nombre tal como aparece en replicate.com o en el catálogo de Workers AI
        de Cloudflare (empiezan con @cf/).
      </p>
      <div className="row">
        <div>
          <label>Modelo de texto (Cloudflare)</label>
          <input {...f("cfTextModel")} />
        </div>
        <div>
          <label>Modelo de texto (Anthropic)</label>
          <input {...f("textModel")} />
        </div>
        <div>
          <label>Modelo de imagen (Cloudflare)</label>
          <input {...f("cfImageModel")} />
        </div>
        <div>
          <label>Imagen con fotos (Cloudflare)</label>
          <input {...f("cfRefModel")} />
        </div>
        <div>
          <label>Modelo de imagen (Replicate)</label>
          <input {...f("imageModel")} />
        </div>
        <div>
          <label>Imagen con foto (Replicate)</label>
          <input {...f("editModel")} />
        </div>
      </div>
      <button className="btn" onClick={() => (onSave(s), setSaved(true))}>
        Guardar configuración
      </button>
      {saved && <div className="ok">Configuración guardada.</div>}
    </section>
    </>
  );
}
