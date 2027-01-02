"use client";

// «Crear video con NOVA»: el camino guiado de la pestaña Videos. Cuatro pasos (fotos, de qué trata,
// qué se ve en cada foto, armar) con NOVA diciendo qué hacer en cada uno. Las reglas viven en
// lib/video-guiado.ts; aquí solo se pinta. Al armar, las fotos entran al editor por el mismo camino que
// «Secuencia de fotos», y ahí NOVA escribe el guion y graba la voz (tarjeta «Video de NOVA»).

import { confirmar } from "@/lib/confirmar";
import { PLANTILLAS_VIDEO, plantillaDe } from "@/lib/plantillas-video";
import { useTamanoMiniaturas } from "./tamano-miniaturas";
import MiniaturaToma from "./miniatura-toma";
import { escucharGuiado } from "@/lib/puente-guiado";
import { useLeerEnVoz } from "./leer-en-voz";
import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Clapperboard, Download, Eye, ImagePlus, Images, Loader2, PenLine, RotateCcw, Sparkles, Trash2, Volume2, VolumeX } from "lucide-react";
import { tr } from "@/lib/i18n";
import { deleteFile, getFile, putFile, toBlob } from "@/lib/media-store";
import { usePersistentState } from "@/lib/persist";
import type { ReelFormat } from "@/lib/reel";
import { dataUrlReducida, fileToResizedDataUrl } from "@/lib/resize";
import { MAX_FOTOS } from "@/lib/secuencia";
import { MUSIC_STYLES, musicaParaTema } from "@/lib/music";
import { vocesNova, vozNova } from "@/lib/nova-voz";
import { getLang } from "@/lib/i18n";
import { duracionesPara, duracionNatural, duracionRecomendada, textoDeMaterial } from "@/lib/secuencia-video";
import { quedanDe } from "@/lib/secuencia-pantalla";
import type { Item, Settings } from "@/lib/types";
import { pedirDescripciones } from "@/lib/ver-fotos-cliente";
import { misTomas, type TomaMia } from "@/lib/video-ia-cliente";
import { leerVideo } from "@/lib/video-propio";
import {
  archivoDeFoto,
  avanceDe,
  limpiarAvance,
  retomar,
  GUIADO_VACIO,
  MAX_LINEA_GUIADA,
  MAX_TEMA_GUIADO,
  PASOS_GUIADO,
  PASO_LISTO,
  aSecuencia,
  agregarFotos,
  alternarAnimar,
  avanzar,
  faltaPara,
  fotosSinLinea,
  limpiarTextoGuiado,
  llenarLineas,
  mensajeNova,
  moverFoto,
  quitarFoto,
  regresar,
  type EstadoGuiado,
  type EstadoVision,
  type FotoGuiada,
} from "@/lib/video-guiado";
import { useCuenta } from "./account-context";
import MicButton from "./mic-button";
import NovaAvatar from "./nova-avatar";
import type { SecuenciaParaVideo } from "./secuencia-fotos";

const LADO_FOTO = 1280; // las fotos se achican en el teléfono antes de guardarse en memoria
const FORMATOS: { id: ReelFormat; nombre: string }[] = [
  { id: "9:16", nombre: "Vertical (Reels, TikTok)" },
  { id: "1:1", nombre: "Cuadrado (publicación)" },
  { id: "16:9", nombre: "Horizontal (YouTube)" },
];
const TITULOS = ["Tus fotos", "De qué trata", "Qué se ve en cada foto", "La voz", "La música", "Tu video"];
const AVISO_LENTO = 12_000; // a partir de aquí se ofrece volver a intentar o escribirlas a mano

let cuenta = 0;
const idFoto = () => `g${Date.now().toString(36)}-${++cuenta}`;
const LLAVE_AVANCE = "its-draft:guiado:avance";
const aDataUrl = (b: Blob) =>
  new Promise<string>((res, rej) => {
    const l = new FileReader();
    l.onload = () => res(String(l.result));
    l.onerror = () => rej(l.error);
    l.readAsDataURL(b);
  });

type Resto = Omit<EstadoGuiado, "tema" | "formato" | "giro">;
const RESTO_VACIO: Resto = { paso: 1, fotos: [], lineas: {}, animar: [] };

export default function VideoGuiado({
  settings,
  gallery,
  onArmar,
  onEditor,
}: {
  settings: Settings;
  gallery: Item[];
  onArmar: (s: SecuenciaParaVideo) => void; // entrega las fotos al editor (el mismo camino que la secuencia)
  onEditor: () => void; // abre el editor avanzado sin armar nada
}) {
  // El tema y el formato se guardan en el aparato; las fotos solo viven mientras la app está abierta
  const [texto, setTexto] = usePersistentState<{ tema: string; formato: ReelFormat; giro?: string }>("guiado:texto", { tema: "", formato: "9:16", giro: "" });
  const [resto, setResto] = useState<Resto>(RESTO_VACIO);
  const [ocupado, setOcupado] = useState(false);
  const [aviso, setAviso] = useState("");
  const [sobraron, setSobraron] = useState(0);
  const [galeria, setGaleria] = useState(false);
  // Tamaño de las miniaturas al elegir de la galería: el mismo ajuste que en la pestaña Galería
  const miniaturas = useTamanoMiniaturas();
  const voz = useLeerEnVoz("guiado:leer");
  const [intento, setIntento] = useState(false); // ya tocó «Siguiente»: se muestra lo que falta

  // NOVA ve las fotos al llegar al paso 3
  const [vision, setVision] = useState<EstadoVision | undefined>(undefined);
  const [lento, setLento] = useState(false);
  const [motivo, setMotivo] = useState("");
  const viendo = useRef<AbortController | null>(null);

  const estado: EstadoGuiado = { ...resto, ...limpiarTextoGuiado(texto) };
  const plantilla = plantillaDe(estado.giro);

  // —— Retomar donde se quedó: el avance en localStorage y las fotos como archivos del dispositivo ——
  const retomado = useRef(false); // hasta revisar lo guardado no se escribe nada (no pisar el avance con el estado vacío)
  const guardadas = useRef(new Set<string>()); // fotos que ya tienen su archivo
  useEffect(() => {
    let vigente = true;
    (async () => {
      let avance: ReturnType<typeof limpiarAvance> = null;
      try {
        avance = limpiarAvance(JSON.parse(localStorage.getItem(LLAVE_AVANCE) || "null"));
      } catch {
        /* sin almacenamiento o dato roto: se empieza de cero */
      }
      if (avance) {
        const fotos: FotoGuiada[] = [];
        for (const id of avance.fotos) {
          const blob = await getFile(archivoDeFoto(id));
          const src = blob ? await aDataUrl(blob).catch(() => "") : "";
          if (src) fotos.push({ id, src });
        }
        if (!vigente) return;
        for (const id of avance.fotos) guardadas.current.add(id); // las que falten se limpian al guardar
        const r = retomar(avance, fotos);
        if (r.fotos.length) {
          setResto(r);
          setAviso("Aquí está tu video como lo dejaste.");
        }
      }
      retomado.current = true;
    })();
    return () => {
      vigente = false;
    };
  }, []);
  useEffect(() => {
    if (!retomado.current) return;
    const avance = avanceDe(estado);
    try {
      if (avance) localStorage.setItem(LLAVE_AVANCE, JSON.stringify(avance));
      else localStorage.removeItem(LLAVE_AVANCE);
    } catch {
      /* sin almacenamiento: el avance vive solo mientras la app esté abierta */
    }
    const quedan = new Set(avance?.fotos ?? []);
    for (const id of [...guardadas.current]) {
      if (quedan.has(id)) continue;
      guardadas.current.delete(id);
      void deleteFile(archivoDeFoto(id));
    }
    for (const f of avance ? estado.fotos : []) {
      if (guardadas.current.has(f.id)) continue;
      guardadas.current.add(f.id);
      void toBlob(f.src)
        .then((b) => (b ? putFile(archivoDeFoto(f.id), b) : Promise.reject(new Error("sin foto"))))
        .catch(() => guardadas.current.delete(f.id)); // no se pudo: se intenta en el siguiente cambio
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resto]);
  const ultimo = useRef(estado); // lo más reciente, para cuando NOVA termina de ver
  ultimo.current = estado;
  const cambiar = (fn: (e: EstadoGuiado) => EstadoGuiado) => {
    const { tema, formato, giro, ...r } = fn(estado);
    setResto(r);
    if (tema !== estado.tema || formato !== estado.formato || giro !== estado.giro) setTexto({ tema, formato, giro });
  };

  const { activo, cuenta: datos } = useCuenta();
  const tomasQuedan = activo && datos && "limites" in datos ? quedanDe(datos, "tomas_ia") : undefined;
  const cfHeaders = { "x-cf-account": settings.cfAccountId, "x-cf-token": settings.cfToken };
  const falta = faltaPara(estado);
  const imagenes = gallery.filter((g) => g.kind === "imagen");

  function meter(nuevas: FotoGuiada[], fallaron: number) {
    const r = agregarFotos(estado, nuevas);
    setResto(({ paso, lineas, animar }) => ({ paso, lineas, animar, fotos: r.estado.fotos }));
    setSobraron(r.sobraron);
    setAviso(fallaron > 0 ? (fallaron === 1 ? "No pude leer 1 foto. Las demás ya están." : `No pude leer ${fallaron} fotos. Las demás ya están.`) : "");
    setIntento(false);
  }

  // Una foto que no se puede leer no detiene a las demás
  async function subir(archivos: File[]) {
    if (!archivos.length || ocupado) return;
    setOcupado(true);
    const nuevas: FotoGuiada[] = [];
    let fallaron = 0;
    for (const f of archivos.slice(0, MAX_FOTOS * 2)) {
      try {
        nuevas.push({ id: idFoto(), src: await fileToResizedDataUrl(f, LADO_FOTO) });
      } catch {
        fallaron++;
      }
    }
    meter(nuevas, fallaron);
    setOcupado(false);
  }

  // —— Tomas con IA guardadas: se eligen igual que una imagen; en el video sale la toma, sin gastar otra ——
  const [pestana, setPestana] = useState<"imagenes" | "tomas">("imagenes");
  const [tomasMias, setTomasMias] = useState<TomaMia[] | null>(null);
  const [tomasAviso, setTomasAviso] = useState("");
  const pidiendoTomas = useRef(false);
  const cargarTomas = () => {
    if (pidiendoTomas.current) return;
    pidiendoTomas.current = true;
    setTomasAviso("");
    const cuando = Date.now();
    misTomas()
      .then((r) => setTomasMias(r.tomas.map((t) => ({ ...t, fecha: cuando })))) // fecha = cuándo se obtuvo su enlace
      .catch(() => {
        setTomasMias([]);
        setTomasAviso("No pude traer tus tomas con IA. Revisa tu conexión y vuelve a abrir esta lista.");
      })
      .finally(() => (pidiendoTomas.current = false));
  };
  async function deToma(t: TomaMia) {
    if (ocupado) return;
    setOcupado(true);
    let paso = "bajar";
    let detalle = "";
    try {
      const res = await fetch(t.clipUrl, { cache: "no-store" }); // sin caché: la miniatura ya la pidió sin permiso de lectura y esa copia no sirve aquí
      detalle = String(res.status);
      if (!res.ok) throw new Error("toma");
      const blob = await res.blob();
      paso = "leer";
      detalle = `${blob.type || "sin-tipo"} ${Math.round(blob.size / 1024)}k`;
      const src = (await leerVideo(blob)).portada;
      if (!src) throw new Error("sin portada");
      meter([{ id: idFoto(), src, toma: { id: t.id, movimiento: t.movimiento, clipUrl: t.clipUrl, cuando: t.fecha } }], 0);
    } catch (e) {
      setAviso("No pude abrir esa toma. Cierra y vuelve a abrir la lista e intenta de nuevo.");
      // Queda anotado en qué paso falló (sin datos de la persona), para poder revisarlo
      const m = `${detalle} ${(e as Error)?.name ?? ""} ${(e as Error)?.message ?? ""}`.replace(/[^\p{L}\p{N} .:,/-]/gu, " ").trim().slice(0, 110);
      void fetch(`/api/status?${new URLSearchParams({ toma: paso, m, v: String(document.querySelectorAll("video").length) })}`, { cache: "no-store" }).catch(() => {});
    }
    setOcupado(false);
  }
  const tomasPuestas = new Set(estado.fotos.map((f) => f.toma?.id).filter(Boolean));

  async function deGaleria(g: Item) {
    if (ocupado) return;
    setOcupado(true);
    try {
      meter([{ id: idFoto(), src: await dataUrlReducida(g.url, LADO_FOTO) }], 0);
    } catch {
      meter([], 1);
    }
    setOcupado(false);
  }

  const dejarDeVer = () => {
    viendo.current?.abort();
    viendo.current = null;
    setLento(false);
  };
  useEffect(() => () => viendo.current?.abort(), []);

  // NOVA mira las fotos que aún no tienen línea y la escribe. Nunca pisa lo que la persona ya puso,
  // y si falla o tarda siempre se puede seguir a mano.
  async function ver() {
    const pendientes = fotosSinLinea(ultimo.current);
    if (!pendientes.length) return;
    dejarDeVer();
    const control = new AbortController();
    viendo.current = control;
    setVision("viendo");
    setMotivo("");
    const reloj = setTimeout(() => setLento(true), AVISO_LENTO);
    const r = await pedirDescripciones(pendientes.map((f) => f.src), cfHeaders, control.signal);
    clearTimeout(reloj);
    if (viendo.current !== control) return; // se canceló o se volvió a intentar
    viendo.current = null;
    setLento(false);
    const lleno = llenarLineas(ultimo.current, pendientes.map((f) => f.id), r.descripciones);
    setResto((r) => ({ ...r, lineas: lleno.estado.lineas }));
    setVision(lleno.llenas === 0 ? "fallo" : lleno.faltaron > 0 ? "parcial" : "lista");
    setMotivo(lleno.llenas === 0 && r.error ? r.error : "");
  }

  function escribirlasYo() {
    dejarDeVer();
    setVision(undefined);
    setMotivo("");
  }

  function siguiente() {
    if (falta) return setIntento(true);
    setIntento(false);
    setAviso("");
    setSobraron(0);
    setGaleria(false);
    const alPaso3 = estado.paso === 2;
    cambiar(avanzar);
    if (alPaso3) void ver();
  }

  // «Crear mi video»: el editor lo hace oculto y aquí se ve cómo va y el video terminado (lib/puente-guiado.ts)
  const [haciendo, setHaciendo] = useState<{ estado: "trabajando"; texto: string; progreso?: number } | { estado: "listo"; url: string; nombre: string; segundos: number } | { estado: "fallo"; texto: string } | null>(null);
  useEffect(
    () =>
      escucharGuiado((e) =>
        setHaciendo((h) => {
          if (!h || h.estado !== "trabajando") return h; // solo mientras este recorrido espera su video
          if (e.tipo === "avance") return { estado: "trabajando", texto: e.texto, ...(e.progreso !== undefined ? { progreso: e.progreso } : {}) };
          if (e.tipo === "video") return { estado: "listo", url: e.url, nombre: e.nombre, segundos: e.segundos };
          return { estado: "fallo", texto: e.texto };
        }),
      ),
    [],
  );
  // La voz y la música elegidas en sus fases (se recuerdan para el siguiente video)
  const [opciones, setOpciones] = usePersistentState<{ conVoz: boolean; voz: string; conMusica: boolean; estilo: string }>("guiado:opciones", { conVoz: true, voz: "", conMusica: true, estilo: "" });
  const musicaSola = musicaParaTema(`${estado.tema}. ${estado.fotos.map((f) => estado.lineas[f.id] ?? "").join(". ")}`);
  const nombreMusicaSola = MUSIC_STYLES.find((e) => e.id === (plantilla?.musica ?? musicaSola))?.label;
  const voces = vocesNova(getLang());
  const vozActual = vozNova(opciones.voz || undefined, getLang()).id;
  // Cuánto dura el video: solo las duraciones que esas fotos pueden llenar (cada foto dura a lo más 15 s)
  // La recomendada sale de lo que la persona eligió: cada toma con IA dura 5 s y cada foto unos 8 s, más el cierre.
  const [segundos, setSegundos] = useState<number | null>(null); // null = la recomendada
  const duraciones = duracionesPara(estado.fotos.length);
  const nTomas = estado.fotos.filter((f) => f.toma).length;
  const natural = duracionNatural(estado.fotos.length - nTomas, nTomas);
  const recomendada = duracionRecomendada(natural, duraciones);
  const duracion = segundos !== null && duraciones.includes(segundos as (typeof duraciones)[number]) ? (segundos as (typeof duraciones)[number]) : recomendada;
  // auto: NOVA escribe el guion, graba la voz y arma el video sola. Sin auto, se abre en el editor para hacerlo a mano.
  function armar(auto = false) {
    dejarDeVer();
    onArmar({
      ...aSecuencia(estado),
      segundos: duracion,
      voz: opciones.conVoz ? vozNova(opciones.voz || undefined, getLang()).id : false,
      // «Que NOVA elija»: el estilo sale del tema y de lo que se ve; si no se reconoce, la del tipo de negocio o la de siempre
      ...(opciones.conMusica ? (opciones.estilo || (!plantilla && musicaSola) ? { musica: opciones.estilo || musicaSola! } : {}) : { musica: false as const }),
      ...(auto ? { auto: true } : {}),
    });
    setHaciendo(auto ? { estado: "trabajando", texto: tr("Empezando tu video…") } : null);
    cambiar((e) => ({ ...e, paso: PASO_LISTO })); // las fotos se conservan aquí por si el editor no las tomó
  }

  async function empezarDeNuevo() {
    const hay = estado.fotos.length > 0 || !!estado.tema.trim();
    if (hay && !(await confirmar(tr("¿Empezar de nuevo? Se quitan las fotos y lo que escribiste.")))) return;
    escribirlasYo();
    setResto(RESTO_VACIO);
    setTexto({ tema: "", formato: estado.formato, giro: "" });
    setAviso("");
    setSobraron(0);
    setIntento(false);
    setGaleria(false);
  }

  // Lo que dice NOVA en este momento; con la voz encendida también lo lee (la voz del aparato, gratis)
  const dicho = mensajeNova(estado, { tomasQuedan, sobraron, vision });
  const decir = voz.decir;
  useEffect(() => {
    decir(tr(dicho));
  }, [dicho, decir]);

  return (
    <section className="card guiado">
      <div className="guiado-nova" role="status" aria-live="polite">
        <NovaAvatar estado={ocupado || vision === "viendo" ? "pensando" : "hablando"} tamano={44} />
        <p>{dicho}</p>
        {voz.disponible && (
          <button
            type="button"
            className={`guiado-voz${voz.activo ? " activa" : ""}`}
            aria-pressed={voz.activo}
            title={voz.activo ? tr("NOVA está leyendo en voz alta. Toca para apagar.") : tr("Que NOVA lea en voz alta")}
            aria-label={voz.activo ? tr("Apagar la voz de NOVA") : tr("Que NOVA lea en voz alta")}
            onClick={() => voz.alternar(tr(dicho))}
          >
            {voz.activo ? <Volume2 size={18} aria-hidden /> : <VolumeX size={18} aria-hidden />}
          </button>
        )}
      </div>
      <p className="guiado-paso">
        <span data-no-translate>
          {tr("Paso")} {estado.paso} {tr("de")} {PASOS_GUIADO}
        </span>
        <strong>{TITULOS[estado.paso - 1]}</strong>
      </p>
      <div className="guiado-barra" aria-hidden>
        {TITULOS.map((_, i) => (
          <span key={i} className={i < estado.paso ? "hecho" : ""} />
        ))}
      </div>

      {estado.paso === 1 && (
        <>
          <div className="actions">
            <label className={`btn${ocupado ? " disabled" : ""}`} style={{ margin: 0 }}>
              {ocupado ? <Loader2 size={16} className="spin" aria-hidden /> : <ImagePlus size={16} aria-hidden />} Subir fotos
              <input
                type="file"
                accept="image/*"
                multiple
                hidden
                disabled={ocupado}
                onChange={(e) => {
                  const lista = Array.from(e.target.files ?? []);
                  e.target.value = "";
                  void subir(lista);
                }}
              />
            </label>
            <button
              className="btn ghost"
              disabled={ocupado}
              onClick={() => {
                if (!galeria) cargarTomas();
                setGaleria((v) => !v);
              }}
              aria-expanded={galeria}
            >
              <Images size={16} aria-hidden /> Elegir de mi galería
            </button>
          </div>
          {galeria && (
            <div className="varias-pestanas" role="tablist">
              {(
                [
                  ["imagenes", "Imágenes", imagenes.length],
                  ["tomas", "Tomas con IA", tomasMias?.length ?? 0],
                ] as const
              ).map(([id, nombre, cuantos]) => (
                <button type="button" key={id} role="tab" aria-selected={pestana === id} className={pestana === id ? "active" : ""} onClick={() => setPestana(id)}>
                  {nombre}
                  <span data-no-translate> ({cuantos})</span>
                </button>
              ))}
            </div>
          )}
          {galeria && pestana === "tomas" && <p className="hint" style={{ margin: 0 }}>Toca las tomas que quieras, una por una. Son tus tomas ya guardadas: usarlas no gasta tomas de tu plan.</p>}
          {galeria && pestana === "tomas" && tomasAviso && <div className="notice">{tomasAviso}</div>}
          {galeria && miniaturas.selector}
          {galeria && pestana === "imagenes" && (
            <div className="picker a-medida" style={miniaturas.columnas}>
              {imagenes.length === 0 && <span className="muted">No tienes imágenes en tu galería.</span>}
              {imagenes.slice(0, 60).map((g, k) => (
                <button key={g.url + k} className="pick-item" disabled={ocupado} onClick={() => void deGaleria(g)} aria-label={tr("Agregar esta foto")}>
                  <img src={g.url} alt="" />
                </button>
              ))}
            </div>
          )}
          {galeria && pestana === "tomas" && (
            <div className="picker a-medida" style={miniaturas.columnas}>
              {!tomasMias && <span className="muted">Cargando tus tomas…</span>}
              {tomasMias && tomasMias.length === 0 && !tomasAviso && <span className="muted">Aún no tienes tomas con IA guardadas.</span>}
              {(tomasMias ?? []).slice(0, 60).map((t) => (
                <button key={t.id} className={`pick-item${tomasPuestas.has(t.id) ? " puesta" : ""}`} disabled={ocupado || tomasPuestas.has(t.id)} onClick={() => void deToma(t)} aria-label={tr("Usar esta toma")}>
                  <MiniaturaToma src={t.clipUrl} titulo={t.descripcion || t.movimiento} />
                </button>
              ))}
            </div>
          )}
          <p className="muted">
            <span data-no-translate>
              {estado.fotos.length} / {MAX_FOTOS}
            </span>{" "}
            fotos. Saldrán en este orden.
          </p>
          <ol className="guiado-fotos">
            {estado.fotos.map((f, i) => (
              <li key={f.id}>
                <img src={f.src} alt={`${tr("Foto")} ${i + 1}`} />
                <span className="guiado-num" data-no-translate>
                  {i + 1}
                </span>
                {f.toma && <span className="guiado-es-toma">Toma con IA</span>}
                <span className="guiado-mover">
                  <button className="btn ghost small" disabled={ocupado || i === 0} onClick={() => cambiar((e) => moverFoto(e, f.id, -1))} aria-label={tr("Mover antes")}>
                    <ArrowUp size={14} aria-hidden />
                  </button>
                  <button className="btn ghost small" disabled={ocupado || i === estado.fotos.length - 1} onClick={() => cambiar((e) => moverFoto(e, f.id, 1))} aria-label={tr("Mover después")}>
                    <ArrowDown size={14} aria-hidden />
                  </button>
                  <button className="btn ghost small" disabled={ocupado} onClick={() => cambiar((e) => quitarFoto(e, f.id))} aria-label={tr("Quitar foto")}>
                    <Trash2 size={14} aria-hidden />
                  </button>
                </span>
              </li>
            ))}
          </ol>
        </>
      )}

      {estado.paso === 2 && (
        <>
          <label id="guiado-giro">Tipo de negocio (opcional)</label>
          <div className="guiado-giros" role="radiogroup" aria-labelledby="guiado-giro">
            {PLANTILLAS_VIDEO.map((p) => (
              <button
                key={p.id}
                role="radio"
                aria-checked={estado.giro === p.id}
                className={estado.giro === p.id ? "active" : ""}
                onClick={() => cambiar((x) => ({ ...x, giro: x.giro === p.id ? "" : p.id }))}
              >
                <span aria-hidden>{p.emoji}</span> {p.nombre}
              </button>
            ))}
          </div>
          {plantilla && (
            <p className="hint" style={{ margin: 0 }}>
              {tr("Tu video llegará con música, subtítulos y transiciones pensados para este tipo de negocio. Después puedes cambiarlos.")}
            </p>
          )}
          <label htmlFor="guiado-tema">De qué trata tu video</label>
          <div className="guiado-tema">
            <textarea
              id="guiado-tema"
              rows={3}
              maxLength={MAX_TEMA_GUIADO}
              value={estado.tema}
              placeholder={plantilla ? `${tr("Ejemplo:")} ${tr(plantilla.ejemplo)}` : tr("Ejemplo: promoción de tortas 2x1 todos los martes")}
              onChange={(e) => cambiar((x) => ({ ...x, tema: e.target.value }))}
            />
            <MicButton cfHeaders={cfHeaders} onText={(t) => cambiar((x) => ({ ...x, tema: `${x.tema} ${t}`.trim().slice(0, MAX_TEMA_GUIADO) }))} />
          </div>
          <label id="guiado-formato">Para dónde es</label>
          <div className="seg" role="radiogroup" aria-labelledby="guiado-formato">
            {FORMATOS.map((f) => (
              <button key={f.id} role="radio" aria-checked={estado.formato === f.id} className={estado.formato === f.id ? "active" : ""} onClick={() => cambiar((x) => ({ ...x, formato: f.id }))}>
                {f.nombre}
              </button>
            ))}
          </div>
        </>
      )}

      {estado.paso === 3 && (vision === "viendo" ? lento : vision === "fallo" || vision === "parcial") && (
        <div className="guiado-ver">
          {motivo && <p className="notice">{motivo}</p>}
          <div className="actions">
            <button className="btn ghost small" onClick={() => void ver()}>
              <Eye size={15} aria-hidden /> Volver a intentar
            </button>
            {vision === "viendo" && (
              <button className="btn ghost small" onClick={escribirlasYo}>
                <PenLine size={15} aria-hidden /> Escribirlas yo
              </button>
            )}
          </div>
        </div>
      )}
      {estado.paso === 3 && <p className="muted guiado-privado">NOVA ve tus fotos para escribir el guion. Solo se guardan en tu dispositivo.</p>}
      {estado.paso === 3 && (
        <ol className="guiado-lineas">
          {estado.fotos.map((f, i) => (
            <li key={f.id}>
              <img src={f.src} alt={`${tr("Foto")} ${i + 1}`} />
              <div>
                <label htmlFor={`linea-${f.id}`}>
                  <span data-no-translate>{i + 1}.</span> Qué se ve en esta foto
                </label>
                <input
                  id={`linea-${f.id}`}
                  type="text"
                  maxLength={MAX_LINEA_GUIADA}
                  value={estado.lineas[f.id] ?? ""}
                  placeholder={vision === "viendo" && !estado.lineas[f.id] ? tr("NOVA está viendo esta foto…") : tr("Ejemplo: la torta recién hecha")}
                  onChange={(e) => cambiar((x) => ({ ...x, lineas: { ...x.lineas, [f.id]: e.target.value } }))}
                />
                {f.toma ? (
                  <p className="guiado-animar" style={{ cursor: "default" }}>
                    <Sparkles size={14} aria-hidden /> Toma con IA guardada: ya sale animada
                  </p>
                ) : (
                  <label className="guiado-animar">
                    <input
                      type="checkbox"
                      checked={estado.animar.includes(f.id)}
                      disabled={!estado.animar.includes(f.id) && tomasQuedan !== undefined && estado.animar.length >= tomasQuedan}
                      onChange={() => cambiar((x) => alternarAnimar(x, f.id, tomasQuedan))}
                    />
                    <Sparkles size={14} aria-hidden /> Animar con IA
                  </label>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}

      {estado.paso === PASO_LISTO && (
        <div className="guiado-listo">
          {!haciendo && (
            <>
              <p>Tus fotos ya están en el editor. Ahí NOVA escribe el guion y graba la voz, y puedes cambiar lo que quieras.</p>
              <div className="actions">
                <button className="btn" onClick={onEditor}>
                  <Clapperboard size={16} aria-hidden /> Ir al editor
                </button>
                <button className="btn ghost" onClick={() => armar()}>
                  Enviar las fotos otra vez
                </button>
              </div>
            </>
          )}
          {haciendo?.estado === "trabajando" && (
            <div className="guiado-haciendo" role="status" aria-live="polite">
              <p>
                <Loader2 size={16} className="spin" aria-hidden /> <strong>{haciendo.texto}</strong>
              </p>
              <div className="guiado-avance" aria-hidden>
                <span style={{ width: `${Math.round((haciendo.progreso ?? 0) * 100)}%` }} className={haciendo.progreso === undefined ? "sin-medida" : ""} />
              </div>
              <p className="muted">Escribo el guion, grabo la voz y armo el video. No cierres esta pestaña; tarda uno o dos minutos.</p>
            </div>
          )}
          {haciendo?.estado === "listo" && (
            <div className="guiado-resultado">
              <p>
                <strong>Tu video está listo.</strong> <span data-no-translate>({haciendo.segundos} s)</span> También quedó guardado en «Tus videos».
              </p>
              <video src={haciendo.url} controls playsInline />
              <div className="actions">
                <a className="btn" href={haciendo.url} download={haciendo.nombre}>
                  <Download size={16} aria-hidden /> Descargar video
                </a>
                <button className="btn ghost" onClick={onEditor}>
                  Cambiarle algo en el editor
                </button>
              </div>
            </div>
          )}
          {haciendo?.estado === "fallo" && (
            <div className="guiado-resultado">
              <p className="error" role="alert">
                {haciendo.texto}
              </p>
              <div className="actions">
                <button className="btn" onClick={() => armar(true)}>
                  Intentar otra vez
                </button>
                <button className="btn ghost" onClick={onEditor}>
                  Verlo en el editor
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {aviso && <p className="notice">{aviso}</p>}
      {intento && falta && (
        <p className="error" role="alert">
          {falta}
        </p>
      )}

      {estado.paso === 3 && estado.fotos.length > 0 && (
        <p className="notice guiado-promedio">
          {tr("Con lo que elegiste")} <span data-no-translate>({textoDeMaterial(estado.fotos.length - nTomas, nTomas)})</span> {tr("tu video dura unos")} <strong data-no-translate>{natural} s</strong>.{" "}
          {tr("En el siguiente paso puedes dejarlo así o alargarlo.")}
        </p>
      )}

      {estado.paso === 4 && (
        <div className="guiado-fase">
          <div className="seg" role="radiogroup" aria-label={tr("¿Con voz?")}>
            <button type="button" role="radio" aria-checked={opciones.conVoz} className={opciones.conVoz ? "active" : ""} onClick={() => setOpciones({ ...opciones, conVoz: true })}>
              Con voz que narra
            </button>
            <button type="button" role="radio" aria-checked={!opciones.conVoz} className={!opciones.conVoz ? "active" : ""} onClick={() => setOpciones({ ...opciones, conVoz: false })}>
              Sin voz
            </button>
          </div>
          {opciones.conVoz && (
            <>
              <label>¿Qué voz?</label>
              <div className="guiado-chips" role="radiogroup" aria-label={tr("¿Qué voz?")}>
                {voces.map((v) => (
                  <button key={v.id} type="button" role="radio" aria-checked={vozActual === v.id} className={vozActual === v.id ? "active" : ""} onClick={() => setOpciones({ ...opciones, voz: v.id })}>
                    <span data-no-translate>{v.name}</span> · {v.gender === "mujer" ? "mujer" : "hombre"}
                  </button>
                ))}
              </div>
              <p className="hint" style={{ margin: 0 }}>NOVA escribe el guion y lo graba con esa voz. Usa 1 voz en off de tu plan.</p>
            </>
          )}
          <div className="guiado-duracion">
            <label htmlFor="guiado-duracion">¿Cuánto debe durar tu video?</label>
            <p className="hint" style={{ margin: 0 }}>
              {tr("Con lo que elegiste")} <span data-no-translate>({textoDeMaterial(estado.fotos.length - nTomas, nTomas)})</span> {tr("tu video dura unos")} <strong data-no-translate>{natural} s</strong>. {tr("Te recomiendo")}{" "}
              <strong data-no-translate>{recomendada} s</strong>.
            </p>
            <div className="seg" id="guiado-duracion" role="radiogroup" aria-label={tr("¿Cuánto debe durar tu video?")}>
              {duraciones.map((d) => (
                <button key={d} type="button" role="radio" aria-checked={duracion === d} className={duracion === d ? "active" : ""} onClick={() => setSegundos(d)} data-no-translate>
                  {d} s{d === recomendada ? " ★" : ""}
                </button>
              ))}
            </div>
            {duracion > natural + 5 && (
              <p className="hint" style={{ margin: 0 }}>
                Para llegar a esa duración las fotos duran más{nTomas > 0 ? <> y las tomas con IA van en cámara lenta</> : null}. Si prefieres, agrega más fotos.
              </p>
            )}
            <div className="actions">
              <button type="button" className="btn ghost small" onClick={() => cambiar((e) => ({ ...e, paso: 1 }))}>
                <ImagePlus size={15} aria-hidden /> Agregar más fotos o tomas
              </button>
            </div>
          </div>
        </div>
      )}

      {estado.paso === 5 && (
        <div className="guiado-fase">
          <div className="seg" role="radiogroup" aria-label={tr("¿Con música?")}>
            <button type="button" role="radio" aria-checked={opciones.conMusica} className={opciones.conMusica ? "active" : ""} onClick={() => setOpciones({ ...opciones, conMusica: true })}>
              Con música
            </button>
            <button type="button" role="radio" aria-checked={!opciones.conMusica} className={!opciones.conMusica ? "active" : ""} onClick={() => setOpciones({ ...opciones, conMusica: false })}>
              Sin música
            </button>
          </div>
          {opciones.conMusica && (
            <>
              <label>¿Qué estilo?</label>
              <div className="guiado-chips" role="radiogroup" aria-label={tr("¿Qué estilo?")}>
                <button type="button" role="radio" aria-checked={!opciones.estilo} className={!opciones.estilo ? "active" : ""} onClick={() => setOpciones({ ...opciones, estilo: "" })}>
                  Que NOVA elija
                  {nombreMusicaSola && !opciones.estilo ? <> ({nombreMusicaSola})</> : null}
                </button>
                {MUSIC_STYLES.map((e) => (
                  <button key={e.id} type="button" role="radio" aria-checked={opciones.estilo === e.id} className={opciones.estilo === e.id ? "active" : ""} title={tr(e.desc)} onClick={() => setOpciones({ ...opciones, estilo: e.id })}>
                    <span aria-hidden data-no-translate>{e.emoji}</span> {e.label}
                  </button>
                ))}
              </div>
              <p className="hint" style={{ margin: 0 }}>Si dejas «Que NOVA elija», la música sale de lo que trata tu video. Es gratis y puedes cambiarla después en el editor.</p>
            </>
          )}
          <p className="hint" style={{ margin: 0 }}>«Crear mi video»: NOVA escribe el guion, graba la voz y arma el video sola.</p>
        </div>
      )}

      <div className="guiado-pie">
        {estado.paso > 1 && (
          <button className="btn ghost" onClick={() => (setIntento(false), estado.paso === 3 && escribirlasYo(), cambiar(regresar))}>
            <ArrowLeft size={16} aria-hidden /> Atrás
          </button>
        )}
        {estado.paso < 5 && (
          <button className="btn" disabled={ocupado} onClick={siguiente}>
            Siguiente <ArrowRight size={16} aria-hidden />
          </button>
        )}
        {estado.paso === 5 && (
          <button className="btn" onClick={() => armar(true)}>
            <Clapperboard size={16} aria-hidden /> Crear mi video
          </button>
        )}
        {estado.paso === 5 && (
          <button className="btn ghost" onClick={() => armar()}>
            Abrirlo en el editor
          </button>
        )}
        <button className="btn ghost small guiado-reinicio" onClick={empezarDeNuevo}>
          <RotateCcw size={14} aria-hidden /> Empezar de nuevo
        </button>
      </div>
    </section>
  );
}
