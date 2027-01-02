import { pintarFiltro } from "./filtros-video";
import { cuesFromWords, drawCue, wordsDeVoz } from "./captions";
import { movimientoFoto } from "./movimiento-foto";
import { type EstiloSub, type PosSub, ajustesDeEstilo, centroDeSub, limpiarEstiloSub, limpiarPosSub } from "./subtitulos-estilo";
import { renderMusic, MusicStyleId } from "./music";
import { loadSong } from "./library";
import { conLimite } from "./limite";
import fixWebmDuration from "fix-webm-duration";
import type { EscenaRender, TextoPos, TextoTam } from "./linea-tiempo";
import { medidasTexto } from "./reel-texto";
import { bajadasDeMusica, gananciaClip, gananciaParaVoz, tramosConSonido } from "./reel-sonido";
import { dibujarTransicion } from "./reel-transicion-dibujo";
import { renderSfx, type SfxItem } from "./sfx";
import { FPS_RAPIDO, MUESTRAS_AUDIO, codecDeVideo, cuadrosDe, momentoDe, momentoDeClip, sirveParaRapido, trozosDeAudio } from "./reel-rapido";
// Motor de reels: arma un video animado dentro del navegador, gratis y sin límite.
// Dibuja cada escena en un <canvas> (zoom/movimiento suave + transiciones + textos)
// y lo graba con MediaRecorder, incluyendo la voz en off si existe.

// La voz arranca un instante después que el video; los subtítulos se recorren lo mismo.
const RETRASO_VOZ = 0.3;

export type ReelFormat = "9:16" | "1:1" | "16:9";

export type ReelOptions = {
  // Una escena por clip, en orden, cada una con su duración (lib/linea-tiempo.ts → aEscenas)
  escenas: EscenaRender[];
  cierre: number; // segundos del cierre con la marca (3, o 0 si no cabe)
  // Volumen de la voz en off y del sonido de los videos propios (0 a 1; por defecto 1). La música usa music.volume.
  volumenes?: { voz: number; clips: number };
  // Efectos de sonido: cuál y en qué segundo del video suena (lib/linea-tiempo.ts → efectosDe)
  efectos?: { kind: string; at: number }[];
  format: ReelFormat;
  accent: string; // color de acento (hex)
  brandName: string;
  cta: string; // texto del cierre
  logo?: string; // data URL opcional
  font?: string; // letra de la marca para los textos
  voice?: string; // data URL de audio opcional
  subtitles?: { script: string; highlight: string; estilo?: EstiloSub; pos?: PosSub } | null; // subtítulos de la voz en off, al ritmo de sus pausas reales
  music?: { style: MusicStyleId; seed: number; volume: number; song?: string; propia?: string } | null; // música de fondo (song: canción de la biblioteca; propia: enlace local de una canción subida)
  filtro?: string; // filtro de color de todo el video (lib/filtros-video.ts); sin dato, los colores como son
  onStatus?: (msg: string) => void;
  onProgress?: (fraction: number) => void;
  previewCanvas?: HTMLCanvasElement; // para ver el reel mientras se graba
};

// avisos: cosas que no salieron como se pidió (un video que no cargó y quedó como imagen fija…)
export type ReelResult = { url: string; blob: Blob; ext: "mp4" | "webm"; seconds: number; avisos: string[] };

const SIZES: Record<ReelFormat, [number, number]> = {
  "9:16": [720, 1280],
  "1:1": [1080, 1080],
  "16:9": [1280, 720],
};
const FPS = 30;
let FONT_STACK = `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
const FADE = 0.6; // segundos de transición

export function supportedRecording(): { mime: string; ext: "mp4" | "webm" } | null {
  if (typeof MediaRecorder === "undefined") return null;
  const ok = (m: string) => MediaRecorder.isTypeSupported(m);
  // 1) MP4 con H.264: el formato que aceptan iPhone, Instagram, TikTok y WhatsApp.
  for (const m of [
    "video/mp4;codecs=avc1.42E01E,mp4a.40.2",
    "video/mp4;codecs=avc1.4D401F,mp4a.40.2",
    "video/mp4;codecs=avc1,mp4a.40.2",
    "video/mp4;codecs=avc1",
  ])
    if (ok(m)) return { mime: m, ext: "mp4" };
  // 2) WebM (Chrome/Edge sin H.264). Se marca como WebM para no confundir.
  for (const m of ["video/webm;codecs=vp9,opus", "video/webm;codecs=vp8,opus", "video/webm"])
    if (ok(m)) return { mime: m, ext: "webm" };
  // 3) Safari: su "video/mp4" genérico ya es H.264.
  if (ok("video/mp4")) return { mime: "video/mp4", ext: "mp4" };
  return null;
}

async function loadImage(src: string): Promise<HTMLImageElement> {
  let url = src;
  if (!src.startsWith("data:") && !src.startsWith("blob:")) {
    // Traemos la imagen como archivo para que el video no quede "bloqueado" por seguridad del navegador.
    const res = await fetch(src).catch(() => null);
    if (!res || !res.ok) throw new Error("No se pudo cargar una de las imágenes (quizá el enlace ya caducó). Descárgala y súbela desde tu dispositivo.");
    url = URL.createObjectURL(await res.blob());
  }
  // La imagen ya cargada no necesita su enlace temporal: se suelta para no acumular memoria
  const soltar = () => url !== src && URL.revokeObjectURL(url);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => (soltar(), resolve(img));
    img.onerror = () => (soltar(), reject(new Error("Una de las imágenes no se pudo abrir.")));
    img.src = url;
  });
}

// Carga un video (toma con IA o video propio) como <video>. Un enlace de internet se baja como archivo
// (igual que las imágenes) para poder grabarlo; un archivo del dispositivo se usa tal cual.
// conSonido: el video no se silencia, porque su audio entra a la mezcla del reel.
async function loadClip(src: string, conSonido = false): Promise<HTMLVideoElement> {
  let url = src;
  let bajado = false;
  if (!src.startsWith("blob:") && !src.startsWith("data:")) {
    // Sin caché: si ese enlace ya se mostró como miniatura, el navegador guardó una copia sin permiso de lectura y con ella falla
    const res = await fetch(src, { cache: "no-store" }).catch(() => null);
    if (!res || !res.ok) throw new Error("No se pudo cargar una toma con IA (quizá el enlace ya caducó).");
    url = URL.createObjectURL(await res.blob());
    bajado = true;
  }
  const v = document.createElement("video");
  v.muted = !conSonido;
  v.playsInline = true;
  v.preload = "auto";
  if (bajado) v.dataset.bajado = "1";
  const listo = new Promise<HTMLVideoElement>((resolve, reject) => {
    v.onloadeddata = () => resolve(v);
    v.oncanplay = () => resolve(v);
    // En iPhone a veces solo llegan los datos básicos hasta que el video se reproduce: con eso basta para seguir
    v.onloadedmetadata = () => setTimeout(() => resolve(v), 2500);
    v.onerror = () => reject(new Error("Un video no se pudo abrir."));
    v.src = url;
    v.load();
  });
  try {
    // Con límite: un video que el teléfono no termina de abrir no deja la grabación colgada
    return await conLimite(listo, 20_000, "Un video tardó demasiado en abrir.");
  } catch (e) {
    soltarVideo(v);
    throw e;
  }
}

// Suelta un video cargado (y su archivo temporal, si se bajó de internet)
function soltarVideo(c: HTMLVideoElement) {
  c.onloadeddata = c.oncanplay = c.onloadedmetadata = c.onerror = null;
  c.pause();
  if (c.dataset.bajado) URL.revokeObjectURL(c.src); // los archivos del dispositivo son de quien los abrió
  c.removeAttribute("src");
  c.load();
}

// Deja el video detenido en el segundo indicado (para que su primer cuadro esté listo al entrar a su escena)
function irA(v: HTMLVideoElement, segundo: number): Promise<void> {
  return new Promise((res) => {
    const listo = () => res();
    v.addEventListener("seeked", listo, { once: true });
    setTimeout(listo, 1500);
    v.currentTime = segundo;
  });
}

// Dibuja el cuadro actual del clip cubriendo todo el lienzo.
function drawClip(ctx: CanvasRenderingContext2D, v: HTMLVideoElement, W: number, H: number) {
  if (!v.videoWidth || !v.videoHeight) return;
  const k = Math.max(W / v.videoWidth, H / v.videoHeight);
  const w = v.videoWidth * k;
  const h = v.videoHeight * k;
  ctx.drawImage(v, (W - w) / 2, (H - h) / 2, w, h);
}

function ease(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

// Dibuja la foto cubriendo todo el lienzo y en movimiento (lib/movimiento-foto.ts): gratis, sin IA.
function drawKenBurns(ctx: CanvasRenderingContext2D, img: HTMLImageElement, W: number, H: number, t: number, i: number) {
  const m = movimientoFoto(t, i);
  const base = Math.max(W / img.width, H / img.height) * m.z;
  const w = img.width * base;
  const h = img.height * base;
  const slackX = (w - W) / 2;
  const slackY = (h - H) / 2;
  const x = -slackX + m.dx * slackX * 0.9;
  const y = -slackY + m.dy * slackY * 0.9;
  if (!m.giro) return void ctx.drawImage(img, x, y, w, h);
  ctx.save();
  ctx.translate(W / 2, H / 2);
  ctx.rotate(m.giro);
  ctx.drawImage(img, x - W / 2, y - H / 2, w, h);
  ctx.restore();
}

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines.slice(0, 5);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function drawCaption(
  ctx: CanvasRenderingContext2D,
  text: string,
  W: number,
  H: number,
  appear: number,
  accent: string,
  pos: TextoPos = "abajo",
  tam: TextoTam = "normal",
) {
  if (!text.trim()) return;
  const unit = Math.min(W, H);
  const m = medidasTexto(pos, tam, H > W);
  const size = Math.round(unit * m.tamano);
  ctx.font = `800 ${size}px ${FONT_STACK}`;
  const pad = unit * 0.045;
  const maxW = W * 0.84 - pad * 2;
  const lines = wrap(ctx, text, maxW);
  const lineH = size * 1.22;
  const boxW = Math.min(W * 0.84, Math.max(...lines.map((l) => ctx.measureText(l).width)) + pad * 2);
  const boxH = lines.length * lineH + pad * 1.4;
  const a = ease(Math.min(1, appear));
  const x = (W - boxW) / 2;
  // Arriba nunca tapa el logo: el recuadro no sube de cierto margen
  const y = Math.max(H * 0.13, H * m.centroY - boxH / 2) + (1 - a) * unit * 0.04;

  ctx.save();
  ctx.globalAlpha = a;
  ctx.fillStyle = "rgba(7, 13, 31, 0.78)";
  roundRect(ctx, x, y, boxW, boxH, unit * 0.025);
  ctx.fill();
  ctx.fillStyle = accent;
  roundRect(ctx, x, y, unit * 0.014, boxH, unit * 0.007);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  lines.forEach((l, k) => ctx.fillText(l, W / 2, y + pad * 0.7 + k * lineH));
  ctx.restore();
}

function drawLogo(ctx: CanvasRenderingContext2D, logo: HTMLImageElement | null, W: number, H: number) {
  if (!logo) return;
  const s = Math.min(W, H) * 0.13;
  const r = s / Math.max(logo.width, logo.height);
  const w = logo.width * r;
  const h = logo.height * r;
  ctx.save();
  ctx.globalAlpha = 0.92;
  ctx.drawImage(logo, W - w - s * 0.25, s * 0.25 + (H > W ? s * 0.4 : 0), w, h);
  ctx.restore();
}

function drawOutro(
  ctx: CanvasRenderingContext2D,
  W: number,
  H: number,
  t: number,
  o: { brandName: string; cta: string; accent: string; logo: HTMLImageElement | null }
) {
  const unit = Math.min(W, H);
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#0d1630");
  g.addColorStop(1, "#070d1f");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  const a = ease(Math.min(1, t * 2.2));
  ctx.save();
  ctx.globalAlpha = a;
  let y = H / 2 - unit * 0.18;
  if (o.logo) {
    const s = unit * 0.3;
    const r = s / Math.max(o.logo.width, o.logo.height);
    ctx.drawImage(o.logo, (W - o.logo.width * r) / 2, y - s * 0.6, o.logo.width * r, o.logo.height * r);
    y += s * 0.55;
  }
  ctx.textAlign = "center";
  ctx.textBaseline = "top";
  ctx.fillStyle = "#ffffff";
  ctx.font = `800 ${Math.round(unit * 0.075)}px ${FONT_STACK}`;
  if (o.brandName) {
    wrap(ctx, o.brandName, W * 0.85).forEach((l) => {
      ctx.fillText(l, W / 2, y);
      y += unit * 0.09;
    });
  }
  ctx.fillStyle = o.accent;
  ctx.fillRect(W / 2 - unit * 0.08, y + unit * 0.01, unit * 0.16 * a, unit * 0.008);
  y += unit * 0.05;
  if (o.cta) {
    ctx.fillStyle = "#dbe2f3";
    ctx.font = `600 ${Math.round(unit * 0.05)}px ${FONT_STACK}`;
    wrap(ctx, o.cta, W * 0.82).forEach((l) => {
      ctx.fillText(l, W / 2, y);
      y += unit * 0.065;
    });
  }
  ctx.restore();
}

// Todo lo que comparten grabar y la vista previa: lo cargado, los tiempos y cómo se dibuja cada instante.
type Montaje = {
  W: number;
  H: number;
  total: number; // segundos del video completo (escenas + cierre)
  slidesTime: number;
  starts: number[];
  canvas: HTMLCanvasElement;
  clips: (HTMLVideoElement | null)[];
  escenas: EscenaRender[];
  durs: number[];
  ganancias: (GainNode | null)[]; // el volumen del sonido de cada video propio (se mueve cuadro a cuadro)
  audioCtx: AudioContext | null;
  voiceBuffer: AudioBuffer | null;
  musicBuffer: AudioBuffer | null;
  efectosBuffer: AudioBuffer | null;
  avisos: string[]; // lo que no salió como se pidió
  draw: (time: number) => void;
  soltar: () => void;
  // Las tomas sin sonido no se abren todas a la vez (un celular se queda sin memoria con una docena de videos abiertos):
  // al entrar a la escena k se abre la que sigue y se cierran las que ya pasaron.
  ventana: (k: number) => void;
  abierta: (k: number) => Promise<void>; // termina cuando el video de esa escena ya abrió (o se supo que no abre)
};

// Lo que montar() va abriendo: si algo falla a medias, se cierra todo (audio y videos) en vez de quedar vivo
type Abiertos = { audio: AudioContext | null; videos: HTMLVideoElement[] };
async function montar(o: ReelOptions): Promise<Montaje> {
  const abiertos: Abiertos = { audio: null, videos: [] };
  try {
    return await montarCon(o, abiertos);
  } catch (e) {
    abiertos.videos.forEach(soltarVideo);
    abiertos.audio?.close().catch(() => {});
    throw e;
  }
}
async function montarCon(o: ReelOptions, abiertos: Abiertos): Promise<Montaje> {
  const nuevoAudio = () => (abiertos.audio = new AudioContext());
  const avisos: string[] = [];
  const SYSTEM = `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
  FONT_STACK = SYSTEM;
  if (o.font && typeof document !== "undefined") {
    try {
      await Promise.race([document.fonts.load(`800 48px "${o.font}"`), new Promise((r) => setTimeout(r, 2500))]);
      if (document.fonts.check(`800 48px "${o.font}"`)) FONT_STACK = `"${o.font}", ${SYSTEM}`;
    } catch {
      /* se usa la letra del sistema */
    }
  }
  const escenas = o.escenas;
  if (escenas.length === 0) throw new Error("Elige al menos una imagen para el reel.");

  const [W, H] = SIZES[o.format];
  // La misma foto puede estar en varios clips (duplicados): se carga una sola vez
  const cargadas = new Map<string, Promise<HTMLImageElement>>();
  const imgs = await Promise.all(
    escenas.map((e) => {
      // Un video propio puede no tener portada todavía: se verá el video (o negro si tampoco carga)
      if (!e.imagen) return null;
      if (!cargadas.has(e.imagen)) cargadas.set(e.imagen, loadImage(e.imagen));
      return cargadas.get(e.imagen)!;
    }),
  );
  const logo = o.logo ? await loadImage(o.logo) : null;

  let audioCtx: AudioContext | null = null;
  let voiceBuffer: AudioBuffer | null = null;
  if (o.voice) {
    audioCtx = nuevoAudio();
    const bytes = await (await fetch(o.voice)).arrayBuffer();
    voiceBuffer = await audioCtx.decodeAudioData(bytes);
  }
  // Cada escena dura lo que dice su clip; el cierre, lo que se haya decidido (3 s o nada)
  const durs = escenas.map((e) => Math.max(0.5, e.segundos));
  const outro = Math.max(0, o.cierre);
  const clips: (HTMLVideoElement | null)[] = escenas.map(() => null);
  // Los videos sin sonido (las tomas con IA) se abren de a pocos: su archivo se baja una sola vez (aunque la toma se repita)
  // y el <video> se crea justo antes de su escena. Los que llevan sonido se abren desde el inicio: entran a la mezcla de audio.
  const archivos = new Map<string, Promise<string | null>>();
  const bajados: string[] = [];
  const archivoDe = (src: string) => {
    if (src.startsWith("blob:") || src.startsWith("data:")) return Promise.resolve(src);
    if (!archivos.has(src))
      archivos.set(
        src,
        // Sin caché: si ese enlace ya se mostró como miniatura, la copia que guardó el navegador no sirve para leerlo
        fetch(src, { cache: "no-store" })
          .then(async (res) => {
            if (!res.ok) return null;
            const url = URL.createObjectURL(await res.blob());
            bajados.push(url);
            return url;
          })
          .catch(() => null),
      );
    return archivos.get(src)!;
  };
  let cerrado = false;
  const abriendo = new Map<number, Promise<void>>();
  const abrir = (i: number): Promise<void> => {
    const e = escenas[i];
    if (!e?.video || clips[i] || cerrado) return Promise.resolve();
    if (!abriendo.has(i)) {
      const tramo = e.video;
      abriendo.set(
        i,
        (async () => {
          const url = tramo.sonido ? tramo.src : await archivoDe(tramo.src);
          // Si un video no carga, esa escena se queda con su imagen animada con zoom
          const v = url ? await loadClip(url, tramo.sonido).catch(() => null) : null;
          if (!v) return void avisos.push(`El video del clip ${i + 1} no se pudo abrir: en esa parte se ve su imagen fija.`);
          abiertos.videos.push(v);
          await irA(v, tramo.inicio);
          // Mientras abría, la escena pudo pasar (o terminar todo): ya no hace falta
          if (cerrado || !abriendo.has(i)) return soltarVideo(v);
          clips[i] = v;
        })(),
      );
    }
    return abriendo.get(i)!;
  };
  const cerrar = (i: number) => {
    abriendo.delete(i);
    const v = clips[i];
    if (!v) return;
    clips[i] = null;
    soltarVideo(v);
  };
  const ventana = (k: number) => {
    escenas.forEach((e, i) => {
      if (!e.video || e.video.sonido) return;
      if (i < k) cerrar(i);
      else if (i <= k + 1) void abrir(i);
    });
  };
  if (escenas.some((e) => e.video)) {
    o.onStatus?.("🎬 Cargando videos…");
    // De entrada: los que llevan sonido y las dos primeras escenas; de paso se bajan ya los archivos de las demás tomas
    escenas.forEach((e) => e.video && !e.video.sonido && void archivoDe(e.video.src));
    await Promise.all(escenas.map((e, i) => (e.video && (e.video.sonido || i <= 1) ? abrir(i) : null)));
  }
  // El sonido de un video propio necesita la mezcla de audio aunque no haya voz ni música
  if (!audioCtx && escenas.some((e, i) => e.video?.sonido && clips[i])) audioCtx = nuevoAudio();
  const starts: number[] = [];
  durs.reduce((a, d, i) => ((starts[i] = a), a + d), 0);
  const slidesTime = durs.reduce((a, d) => a + d, 0);
  // Subtítulos de la voz: las palabras siguen las pausas reales del audio (lib/captions.ts)
  const subCues = voiceBuffer && o.subtitles?.script.trim() ? cuesFromWords(wordsDeVoz(o.subtitles.script, voiceBuffer, RETRASO_VOZ)) : [];
  const subEstilo = ajustesDeEstilo(limpiarEstiloSub(o.subtitles?.estilo));
  const subPos = limpiarPosSub(o.subtitles?.pos);
  const total = slidesTime + outro;

  // Música de fondo (se compone a la medida exacta del reel)
  let musicBuffer: AudioBuffer | null = null;
  if (o.music) {
    if (!audioCtx) audioCtx = nuevoAudio();
    if (o.music.propia) {
      o.onStatus?.("🎵 Cargando canción…");
      musicBuffer = await audioCtx.decodeAudioData(await (await fetch(o.music.propia)).arrayBuffer());
    } else if (o.music.song) {
      o.onStatus?.("🎵 Cargando canción…");
      musicBuffer = await loadSong(o.music.song);
    } else {
      o.onStatus?.("🎵 Componiendo música…");
      musicBuffer = await renderMusic({ style: o.music.style, seed: o.music.seed, duration: total + 0.3 });
    }
    if (!audioCtx) audioCtx = nuevoAudio();
  }

  // Efectos de sonido: se arman en una sola pista del largo del video
  let efectosBuffer: AudioBuffer | null = null;
  if (o.efectos?.length) {
    const items = o.efectos.map((e, i) => ({ id: String(i), kind: e.kind, at: e.at, volume: 1 })) as unknown as SfxItem[];
    efectosBuffer = await renderSfx(items, total).catch(() => null);
    if (efectosBuffer && !audioCtx) audioCtx = nuevoAudio();
  }

  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d")!;
  const pctx = o.previewCanvas?.getContext("2d") || null;
  if (o.previewCanvas) {
    o.previewCanvas.width = W;
    o.previewCanvas.height = H;
  }

  const draw = (time: number) => {
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
    // Una escena: su clip de IA si lo tiene; si no, la foto con zoom y paneo
    const scene = (k: number, t: number) => {
      const clip = clips[k];
      const img = imgs[k];
      // Un video que el dispositivo no logró decodificar (pasa en celulares con poca memoria) no deja la escena en negro:
      // mientras no tenga un cuadro que dibujar, se ve su imagen
      if (clip && clip.videoWidth > 0 && clip.readyState >= 2) drawClip(ctx, clip, W, H);
      else if (img) drawKenBurns(ctx, img, W, H, t, k);
    };
    if (time < slidesTime || outro === 0) {
      let i = escenas.length - 1;
      while (i > 0 && time < starts[i]) i--;
      const per = durs[i];
      const local = Math.min(per, time - starts[i]);
      // La transición ocupa el final del clip: lo elegido (rápida, normal o lenta), sin comerse más de un tercio
      const fade = Math.min(escenas[i].transicionSeg || FADE, per / 3);
      if (local > per - fade && i < escenas.length - 1) {
        dibujarTransicion(escenas[i].transicion, {
          ctx,
          W,
          H,
          p: (local - (per - fade)) / fade,
          sale: () => scene(i, local / per),
          entra: () => scene(i + 1, 0),
          acento: o.accent,
        });
      } else scene(i, local / per);
      pintarFiltro(ctx, W, H, o.filtro); // el look del video, debajo de los textos, el logo y los subtítulos
      const fadeOut = local > per - fade ? 1 - (local - (per - fade)) / fade : 1;
      ctx.save();
      ctx.globalAlpha = fadeOut;
      const e = escenas[i];
      drawCaption(ctx, e.texto || "", W, H, (local - 0.15) / 0.5, o.accent, e.textoPos, e.textoTam);
      ctx.restore();
      drawLogo(ctx, logo, W, H);
      const cue = subCues.find((c) => time >= c.start && time <= c.end + 0.05);
      if (cue)
        drawCue(ctx, cue, time, {
          W,
          centerY: H * centroDeSub(subPos, H > W),
          size: Math.round(Math.min(W, H) * 0.062),
          font: FONT_STACK,
          color: "#ffffff",
          highlight: o.subtitles!.highlight,
          mode: subEstilo.mode,
          uppercase: subEstilo.uppercase,
        });
    } else {
      const t = time - slidesTime;
      if (t < FADE) {
        scene(escenas.length - 1, 1);
        ctx.save();
        ctx.globalAlpha = t / FADE;
        drawOutro(ctx, W, H, t, { brandName: o.brandName, cta: o.cta, accent: o.accent, logo });
        ctx.restore();
      } else drawOutro(ctx, W, H, t, { brandName: o.brandName, cta: o.cta, accent: o.accent, logo });
    }
    pctx?.drawImage(canvas, 0, 0);
  };

  const soltar = () => {
    cerrado = true;
    clips.forEach((c) => c && soltarVideo(c));
    bajados.forEach((u) => URL.revokeObjectURL(u));
    audioCtx?.close().catch(() => {});
  };
  return { ventana, abierta: (k: number) => abriendo.get(k) ?? Promise.resolve(), W, H, total, slidesTime, starts, canvas, clips, escenas, durs, ganancias: escenas.map(() => null), audioCtx, voiceBuffer, musicBuffer, efectosBuffer, avisos, draw, soltar };
}

// Conecta la voz, la música y el sonido de los videos propios a `salida` (la grabación o las bocinas)
// y devuelve cómo arrancar la voz y la música.
// `en`: dónde se mezcla. Por defecto, el audio en vivo del montaje; en la exportación rápida,
// una mezcla que se calcula de golpe (OfflineAudioContext).
function prepararAudio(m: Montaje, o: ReelOptions, salida: AudioNode, en?: BaseAudioContext): () => void {
  const { voiceBuffer, musicBuffer, total } = m;
  const audioCtx = en ?? m.audioCtx;
  if (!audioCtx) return () => {};
  const vol = { voz: o.volumenes?.voz ?? 1, clips: o.volumenes?.clips ?? 1 };
  let source: AudioBufferSourceNode | null = null;
  let musicSource: AudioBufferSourceNode | null = null;
  let musicGain: GainNode | null = null;
  if (voiceBuffer) {
    source = audioCtx.createBufferSource();
    source.buffer = voiceBuffer;
    const g = audioCtx.createGain();
    // La voz va siempre al mismo nivel: se sube hasta un pico fijo (la que baja es la música, nunca la voz)
    g.gain.value = Math.max(0, Math.min(1, vol.voz)) * gananciaParaVoz(voiceBuffer.getChannelData(0));
    source.connect(g).connect(salida);
  }
  if (musicBuffer && o.music) {
    musicSource = audioCtx.createBufferSource();
    musicSource.buffer = musicBuffer;
    musicSource.loop = !!(o.music.song || o.music.propia) && musicBuffer.duration < total;
    musicGain = audioCtx.createGain();
    musicGain.gain.value = o.music.volume;
    musicSource.connect(musicGain).connect(salida);
  }
  let efectos: AudioBufferSourceNode | null = null;
  if (m.efectosBuffer) {
    efectos = audioCtx.createBufferSource();
    efectos.buffer = m.efectosBuffer;
    efectos.connect(salida);
  }
  // Sonido de los videos propios: cada uno con su volumen, que empieza en cero (lo mueve `reproducir`)
  m.escenas.forEach((e, i) => {
    const v = m.clips[i];
    if (!v || !e.video?.sonido || !("createMediaElementSource" in audioCtx)) return;
    try {
      const g = audioCtx.createGain();
      g.gain.value = 0;
      (audioCtx as AudioContext).createMediaElementSource(v).connect(g).connect(salida);
      m.ganancias[i] = g;
    } catch {
      v.muted = true; // si el navegador no deja mezclarlo, ese video va sin sonido
    }
  });
  const conSonido = tramosConSonido(m.escenas.map((e, i) => ({ segundos: m.durs[i], video: e.video && m.ganancias[i] ? { sonido: true } : undefined })));
  return () => {
    if (musicSource && musicGain && o.music) {
      const now = audioCtx.currentTime;
      const v = o.music.volume;
      musicSource.start(now);
      musicGain.gain.setValueAtTime(v, now);
      // La música baja mientras habla la voz o suena un video propio, y vuelve a subir al terminar
      for (const b of bajadasDeMusica(voiceBuffer?.duration ?? null, conSonido)) {
        musicGain.gain.setValueAtTime(v, now + Math.max(0, b.desde - 0.3));
        musicGain.gain.linearRampToValueAtTime(v * 0.35, now + Math.max(0.05, b.desde));
        musicGain.gain.setValueAtTime(v * 0.35, now + b.hasta);
        musicGain.gain.linearRampToValueAtTime(v, now + b.hasta + 0.5);
      }
      if (o.music.song || o.music.propia) {
        // Una canción (de la biblioteca o propia) se desvanece al terminar el reel
        const fadeAt = Math.max(now + 0.9 + (voiceBuffer?.duration || 0), now + total - 1.5);
        musicGain.gain.setValueAtTime(v, fadeAt);
        musicGain.gain.linearRampToValueAtTime(0, now + total);
      }
    }
    if (source) source.start(audioCtx.currentTime + RETRASO_VOZ);
    if (efectos) efectos.start(audioCtx.currentTime);
  };
}

// Recorre el video en tiempo real dibujando cada cuadro. Termina al llegar al final o si se cancela.
function reproducir(m: Montaje, o: ReelOptions, signal?: AbortSignal): Promise<void> {
  const { total, slidesTime, starts, clips } = m;
  const volClips = Math.max(0, Math.min(1, o.volumenes?.clips ?? 1));
  const start = performance.now();
  // Usamos un temporizador (no requestAnimationFrame) para que siga grabando
  // aunque la ventana pierda el foco por un momento.
  let sonando = -1; // escena cuyo video se está reproduciendo
  let vueltas = 0; // cuántas veces ya se repitió el video de esa escena
  let arrancado = false; // el video de esa escena ya empezó a reproducirse (puede terminar de abrir un instante después de entrar)
  const parar = (k: number) => {
    if (k < 0) return;
    clips[k]?.pause();
    const g = m.ganancias[k];
    if (g) g.gain.value = 0;
  };
  return new Promise<void>((resolve) => {
    const tick = () => {
      if (signal?.aborted) {
        parar(sonando);
        return resolve();
      }
      const time = (performance.now() - start) / 1000;
      let actual = starts.length - 1;
      while (actual > 0 && time < starts[actual]) actual--;
      if (time >= slidesTime) {
        parar(sonando);
        sonando = -1;
      } else {
        const tramo = m.escenas[actual].video;
        // Al entrar a una escena con video, arranca desde el inicio de su recorte y a su velocidad
        if (actual !== sonando) {
          parar(sonando);
          sonando = actual;
          vueltas = 0;
          arrancado = false;
          m.ventana(actual); // abre la toma que sigue y cierra las que ya pasaron
        }
        const clip = clips[actual];
        if (clip && tramo && !arrancado) {
          arrancado = true;
          clip.currentTime = tramo.inicio;
          clip.playbackRate = tramo.velocidad;
          clip.play().catch(() => {});
        }
        if (clip && tramo) {
          // Al llegar al final de su recorte: si le quedan repeticiones vuelve a empezar; si no, se queda en ese cuadro
          if (clip.currentTime >= tramo.fin - 0.03 || clip.ended) {
            if (vueltas < (tramo.repetir ?? 1) - 1) {
              vueltas++;
              clip.currentTime = tramo.inicio;
              clip.play().catch(() => {});
            } else if (!clip.paused) clip.pause();
          }
          const g = m.ganancias[actual];
          if (g) g.gain.value = gananciaClip(time - starts[actual], m.durs[actual]) * volClips;
        }
      }
      if (time >= total) {
        m.draw(total - 0.001);
        resolve();
        return;
      }
      m.draw(time);
      o.onProgress?.(time / total);
      setTimeout(tick, 1000 / FPS);
    };
    tick();
  });
}

// Crea el video y lo devuelve como archivo. Si el video es solo de fotos y el dispositivo puede,
// se exporta rápido (cuadro por cuadro); si no, o si algo falla, se graba mientras se reproduce.
export async function renderReel(o: ReelOptions): Promise<ReelResult> {
  if (sirveParaRapido(o.escenas)) {
    const rapido = await exportarRapido(o).catch(() => null);
    if (rapido) return rapido;
    o.onProgress?.(0);
  }
  return grabarEnVivo(o);
}

// Exportación rápida: dibuja cada cuadro, lo codifica en H.264 y arma el MP4 con su audio (AAC).
// Devuelve null si este navegador no puede (entonces se usa la grabación en vivo).
async function exportarRapido(o: ReelOptions): Promise<ReelResult | null> {
  if (typeof VideoEncoder === "undefined" || typeof VideoFrame === "undefined") return null;
  const [W, H] = SIZES[o.format];
  const video = { codec: codecDeVideo(W, H), width: W, height: H, bitrate: 6_000_000, framerate: FPS_RAPIDO, avc: { format: "avc" as const } };
  if (!(await VideoEncoder.isConfigSupported(video).catch(() => null))?.supported) return null;
  const audio = { codec: "mp4a.40.2", sampleRate: MUESTRAS_AUDIO, numberOfChannels: 2, bitrate: 128_000 };
  if (o.voice || o.music || o.efectos?.length) {
    // Sin AAC el archivo no sonaría en iPhone ni en Instagram: mejor grabar en vivo
    if (typeof AudioEncoder === "undefined" || typeof AudioData === "undefined") return null;
    if (!(await AudioEncoder.isConfigSupported(audio).catch(() => null))?.supported) return null;
  }
  const { Muxer, ArrayBufferTarget } = await import("mp4-muxer");
  const m = await montar(o);
  // Los codificadores se cierran pase lo que pase (si no, se quedan ocupando memoria del teléfono)
  const codificadores: { state: string; close: () => void }[] = [];
  try {
    const conAudio = !!(m.voiceBuffer || m.musicBuffer || m.efectosBuffer);
    if (conAudio && typeof AudioEncoder === "undefined") return null;
    const destino = new ArrayBufferTarget();
    const muxer = new Muxer({
      target: destino,
      video: { codec: "avc", width: W, height: H, frameRate: FPS_RAPIDO },
      audio: conAudio ? { codec: "aac", numberOfChannels: 2, sampleRate: MUESTRAS_AUDIO } : undefined,
      fastStart: "in-memory", // los datos del video van al principio: empieza a verse sin bajarlo completo
      firstTimestampBehavior: "offset",
    });
    let fallo: unknown = null;
    const respiro = (ms = 0) => new Promise((r) => setTimeout(r, ms));

    // Imagen
    const codVideo = new VideoEncoder({ output: (c, meta) => muxer.addVideoChunk(c, meta), error: (e) => (fallo = e) });
    codificadores.push(codVideo);
    codVideo.configure(video);
    o.onStatus?.("");
    const cuadros = cuadrosDe(m.total);
    const parteVideo = conAudio ? 0.92 : 1;
    let escena = -1;
    let saltos = 0;
    let enSaltos = 0;
    for (let i = 0; i < cuadros; i++) {
      if (fallo) throw fallo;
      const t = Math.min(m.total - 0.001, momentoDe(i));
      // Las tomas: se pone cada una en el cuadro exacto de este instante (no se reproducen: así el video sale parejo
      // aunque el dispositivo sea lento)
      if (t < m.slidesTime) {
        let k = m.starts.length - 1;
        while (k > 0 && t < m.starts[k]) k--;
        if (k !== escena) {
          escena = k;
          m.ventana(k);
          await Promise.all([m.abierta(k), m.abierta(k + 1)]);
        }
        const tramo = m.escenas[k].video;
        const clip = m.clips[k];
        if (clip && tramo) {
          const pos = momentoDeClip(t - m.starts[k], tramo);
          if (Math.abs(clip.currentTime - pos) > 0.004) {
            const antes = performance.now();
            await irA(clip, pos);
            // Si este dispositivo tarda demasiado en poner cada cuadro, no se sigue así: se graba en vivo, como antes
            saltos++;
            enSaltos += performance.now() - antes;
            if (saltos === 20 && enSaltos / saltos > 450) throw new Error("poner cada cuadro tarda demasiado");
          }
        }
      }
      m.draw(t);
      const cuadro = new VideoFrame(m.canvas, { timestamp: Math.round(momentoDe(i) * 1e6), duration: Math.round(1e6 / FPS_RAPIDO) });
      codVideo.encode(cuadro, { keyFrame: i % (FPS_RAPIDO * 2) === 0 });
      cuadro.close();
      // Sin esto la pantalla se congela y la memoria se llena de cuadros por codificar
      if (i % 6 === 0) {
        o.onProgress?.((i / cuadros) * parteVideo);
        await respiro();
      }
      while (codVideo.encodeQueueSize > 10) await respiro(4);
    }
    await codVideo.flush();
    codVideo.close();
    if (fallo) throw fallo;

    // Sonido: la misma mezcla que al grabar en vivo (voz, música que baja con la voz, efectos), calculada de golpe
    if (conAudio) {
      const mezcla = new OfflineAudioContext(2, Math.ceil(m.total * MUESTRAS_AUDIO), MUESTRAS_AUDIO);
      prepararAudio(m, o, mezcla.destination, mezcla)();
      const pista = await mezcla.startRendering();
      const codAudio = new AudioEncoder({ output: (c, meta) => muxer.addAudioChunk(c, meta), error: (e) => (fallo = e) });
      codificadores.push(codAudio);
      codAudio.configure(audio);
      const izq = pista.getChannelData(0);
      const der = pista.numberOfChannels > 1 ? pista.getChannelData(1) : izq;
      for (const t of trozosDeAudio(pista.length)) {
        const datos = new Float32Array(t.cuantas * 2);
        datos.set(izq.subarray(t.desde, t.desde + t.cuantas), 0);
        datos.set(der.subarray(t.desde, t.desde + t.cuantas), t.cuantas);
        const bloque = new AudioData({
          format: "f32-planar",
          sampleRate: MUESTRAS_AUDIO,
          numberOfFrames: t.cuantas,
          numberOfChannels: 2,
          timestamp: Math.round((t.desde / MUESTRAS_AUDIO) * 1e6),
          data: datos,
        });
        codAudio.encode(bloque);
        bloque.close();
        if (codAudio.encodeQueueSize > 20) await respiro(2);
      }
      await codAudio.flush();
      codAudio.close();
      if (fallo) throw fallo;
    }

    muxer.finalize();
    const blob = new Blob([destino.buffer], { type: "video/mp4" });
    if (blob.size < 1000) throw new Error("archivo vacío");
    // Antes de entregarlo se comprueba que el propio navegador lo abre y dura lo que debe;
    // si no, se descarta y el video se graba en vivo
    const url = URL.createObjectURL(blob);
    if (!(await seAbre(url, m.total))) {
      URL.revokeObjectURL(url);
      throw new Error("el archivo no se abre");
    }
    o.onProgress?.(1);
    return { url, blob, ext: "mp4", seconds: Math.round(m.total), avisos: m.avisos };
  } finally {
    for (const c of codificadores) if (c.state !== "closed") try { c.close(); } catch { /* ya estaba cerrado */ }
    m.soltar();
  }
}

// ¿El navegador abre el video y dura lo esperado (con un segundo de margen)?
function seAbre(url: string, segundos: number): Promise<boolean> {
  return new Promise((res) => {
    const v = document.createElement("video");
    const fin = (ok: boolean) => {
      v.removeAttribute("src");
      v.load();
      res(ok);
    };
    v.muted = true;
    v.preload = "metadata";
    v.onloadedmetadata = () => fin(Number.isFinite(v.duration) && Math.abs(v.duration - segundos) < 1 && v.videoWidth > 0);
    v.onerror = () => fin(false);
    setTimeout(() => fin(false), 5000);
    v.src = url;
  });
}

// Graba el video mientras se reproduce (sirve en todos los navegadores y con clips de video).
async function grabarEnVivo(o: ReelOptions): Promise<ReelResult> {
  const rec = supportedRecording();
  if (!rec) throw new Error("Este navegador no puede grabar video. Usa Chrome, Edge o Safari actualizados.");
  const m = await montar(o);
  const { audioCtx, total } = m;
  let stream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  try {
    m.draw(0);
    stream = m.canvas.captureStream(FPS);
    let arrancarAudio = () => {};
    if (audioCtx) {
      const dest = audioCtx.createMediaStreamDestination();
      arrancarAudio = prepararAudio(m, o, dest);
      for (const tr of dest.stream.getAudioTracks()) stream.addTrack(tr);
    }

    recorder = new MediaRecorder(stream, { mimeType: rec.mime, videoBitsPerSecond: 6_000_000 });
    const chunks: Blob[] = [];
    recorder.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    const grabadora = recorder;
    const done = new Promise<Blob>((resolve) => {
      grabadora.onstop = () => resolve(new Blob(chunks, { type: rec.mime.split(";")[0] }));
    });

    recorder.start(250);
    o.onStatus?.("");
    if (audioCtx) {
      // Con límite: en iPhone el audio puede no arrancar si pasó mucho desde el toque; el video no se cuelga por eso
      await conLimite(audioCtx.resume(), 2000, null, undefined).catch(() => {});
      if (audioCtx.state !== "running") m.avisos.push("El sonido no pudo arrancar en este dispositivo. Toca «Crear reel» otra vez para grabarlo con sonido.");
    }
    arrancarAudio();
    await reproducir(m, o);

    await new Promise((r) => setTimeout(r, 300));
    recorder.stop();
    let blob = await done;
    // WebM grabado en el navegador no trae la duración: se la escribimos
    if (rec.ext === "webm") blob = await fixWebmDuration(blob, total * 1000, { logger: false }).catch(() => blob);
    o.onProgress?.(1);
    return { url: URL.createObjectURL(blob), blob, ext: rec.ext, seconds: Math.round(total), avisos: m.avisos };
  } finally {
    // Pase lo que pase: se apaga la grabadora, se sueltan la imagen y el audio
    if (recorder && recorder.state !== "inactive") try { recorder.stop(); } catch { /* ya estaba detenida */ }
    stream?.getTracks().forEach((t) => t.stop());
    m.soltar();
  }
}

// Vista previa: reproduce el video en `previewCanvas` con su sonido, sin grabar nada.
// Termina sola al acabar el video, o antes si se cancela con `signal`.
export async function vistaPrevia(o: ReelOptions, signal: AbortSignal): Promise<void> {
  if (!o.previewCanvas) throw new Error("Falta dónde mostrar la vista previa.");
  const m = await montar(o);
  try {
    if (signal.aborted) return;
    m.draw(0);
    o.onStatus?.("");
    if (m.audioCtx) {
      const arrancar = prepararAudio(m, o, m.audioCtx.destination);
      await conLimite(m.audioCtx.resume(), 2000, null, undefined).catch(() => {});
      arrancar();
    }
    await reproducir(m, o, signal);
  } finally {
    m.soltar(); // cerrar el audio corta la voz y la música
  }
}
