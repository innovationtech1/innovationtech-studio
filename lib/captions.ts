// Subtítulos animados (estilo TikTok): textos que aparecen palabra por palabra
// o con la palabra que se está diciendo resaltada. Se usan en reels y en el editor de video.

export type Word = { w: string; start: number; end: number };
export type Cue = { start: number; end: number; words: Word[] };
// karaoke: caja de color en la palabra que se dice · words: aparecen una por una ·
// color: la palabra que se dice cambia de color · plain: la frase completa, sin animación
export type CaptionMode = "karaoke" | "words" | "color" | "plain";

// Reparte las palabras de un guion a lo largo de la duración de la voz
// (las palabras largas y las pausas de puntuación duran un poco más).
export function wordsFromScript(script: string, duration: number, offset = 0): Word[] {
  const raw = script.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!raw.length || duration <= 0) return [];
  const weight = (w: string) => 1 + w.replace(/[^\p{L}\p{N}]/gu, "").length / 6 + (/[.,;:!?…]$/.test(w) ? 0.6 : 0);
  const total = raw.reduce((s, w) => s + weight(w), 0);
  const usable = duration * 0.97;
  let t = offset + duration * 0.015;
  return raw.map((w) => {
    const d = (weight(w) / total) * usable;
    const word = { w, start: t, end: t + d };
    t += d;
    return word;
  });
}

// ---------- Sincronía con la voz real (sin costo: se mide el audio en el dispositivo) ----------

export type Tramo = { start: number; end: number };

// Dónde se habla y dónde hay pausa: energía del audio en ventanas de 20 ms.
// Un hueco de menos de 0.18 s (entre sílabas) no cuenta como pausa.
export function tramosDeVoz(muestras: Float32Array, rate: number): Tramo[] {
  const paso = Math.max(1, Math.round(rate * 0.02));
  const n = Math.floor(muestras.length / paso);
  if (n === 0) return [];
  const rms = new Float32Array(n);
  let tope = 0;
  for (let i = 0; i < n; i++) {
    let suma = 0;
    for (let k = i * paso, fin = k + paso; k < fin; k++) suma += muestras[k] * muestras[k];
    rms[i] = Math.sqrt(suma / paso);
    if (rms[i] > tope) tope = rms[i];
  }
  if (tope < 0.005) return [];
  const umbral = Math.max(0.004, tope * 0.12);
  const dt = paso / rate;
  const crudos: Tramo[] = [];
  let desde = -1;
  for (let i = 0; i <= n; i++) {
    const suena = i < n && rms[i] >= umbral;
    if (suena && desde < 0) desde = i;
    if (!suena && desde >= 0) {
      crudos.push({ start: desde * dt, end: i * dt });
      desde = -1;
    }
  }
  const unidos: Tramo[] = [];
  for (const t of crudos) {
    const ultimo = unidos[unidos.length - 1];
    if (ultimo && t.start - ultimo.end < 0.18) ultimo.end = t.end;
    else unidos.push({ ...t });
  }
  return unidos.filter((t) => t.end - t.start >= 0.06);
}

const pesoHablado = (w: string) => 1 + w.replace(/[^\p{L}\p{N}]/gu, "").length / 6 + (/[.,;:!?…]$/.test(w) ? 0.25 : 0);

// Reparte palabras solo sobre el tiempo en que se habla (se saltan los silencios).
function repartirEnTramos(palabras: string[], tramos: Tramo[]): Word[] {
  const hablado = tramos.reduce((s, t) => s + (t.end - t.start), 0);
  const total = palabras.reduce((s, w) => s + pesoHablado(w), 0);
  if (!(hablado > 0) || !(total > 0)) return [];
  // Tiempo hablado acumulado al empezar cada tramo
  const antes: number[] = [];
  tramos.reduce((a, t, i) => ((antes[i] = a), a + (t.end - t.start)), 0);
  let v = 0;
  return palabras.map((w) => {
    const d = (pesoHablado(w) / total) * hablado;
    const medio = v + d / 2;
    // El tramo donde cae el centro de la palabra: la palabra entera se queda en él (nunca dentro de una pausa)
    let i = tramos.length - 1;
    for (let k = 0; k < tramos.length; k++) {
      if (medio < antes[k] + (tramos[k].end - tramos[k].start)) {
        i = k;
        break;
      }
    }
    const t = tramos[i];
    const start = Math.min(t.end, Math.max(t.start, t.start + (v - antes[i])));
    const end = Math.max(start, Math.min(t.end, t.start + (v + d - antes[i])));
    v += d;
    return { w, start, end };
  });
}

// Las palabras del guion con sus tiempos, usando las pausas reales de la voz:
// si las pausas largas cuadran con los puntos del guion, cada oración arranca justo tras su pausa;
// si no cuadran, al menos ninguna palabra cae en un silencio. Sin tramos, reparte parejo (como antes).
export function wordsConPausas(script: string, tramos: Tramo[], duration: number): Word[] {
  const palabras = script.replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!palabras.length || duration <= 0) return [];
  if (!tramos.length) return wordsFromScript(script, duration);

  const oraciones: string[][] = [[]];
  palabras.forEach((w, i) => {
    oraciones[oraciones.length - 1].push(w);
    if (/[.!?…]$/.test(w) && i < palabras.length - 1) oraciones.push([]);
  });
  const S = oraciones.length;
  const pausas = tramos
    .slice(1)
    .map((t, i) => ({ despuesDe: i, dura: t.start - tramos[i].end }))
    .filter((p) => p.dura >= 0.3);
  if (S >= 2 && pausas.length >= S - 1) {
    const cortes = [...pausas].sort((a, b) => b.dura - a.dura).slice(0, S - 1).map((p) => p.despuesDe).sort((a, b) => a - b);
    const grupos = oraciones.map((_, k) => tramos.slice(k === 0 ? 0 : cortes[k - 1] + 1, k === S - 1 ? tramos.length : cortes[k] + 1));
    const hablado = tramos.reduce((s, t) => s + (t.end - t.start), 0);
    const peso = palabras.reduce((s, w) => s + pesoHablado(w), 0);
    // ¿Cada oración dura más o menos lo que le toca por su largo? Si no, esas pausas no eran los puntos.
    const cuadra = oraciones.every((o, k) => {
      const parteVoz = grupos[k].reduce((s, t) => s + (t.end - t.start), 0) / hablado;
      const partePeso = o.reduce((s, w) => s + pesoHablado(w), 0) / peso;
      const razon = parteVoz / partePeso;
      return razon >= 0.4 && razon <= 2.5;
    });
    if (cuadra) return oraciones.flatMap((o, k) => repartirEnTramos(o, grupos[k]));
  }
  return repartirEnTramos(palabras, tramos);
}

// Lo mismo, directo del audio ya abierto (la voz del video).
// `retraso`: segundos que la voz arranca después del inicio del video.
export function wordsDeVoz(script: string, voz: { duration: number; sampleRate: number; getChannelData(c: number): Float32Array }, retraso = 0): Word[] {
  const palabras = wordsConPausas(script, tramosDeVoz(voz.getChannelData(0), voz.sampleRate), voz.duration);
  return retraso ? palabras.map((p) => ({ ...p, start: p.start + retraso, end: p.end + retraso })) : palabras;
}

// Agrupa palabras en frases cortas para la pantalla (máx. 4 palabras, corta en signos de puntuación o pausas).
export function cuesFromWords(words: Word[], maxWords = 4, maxGap = 0.7): Cue[] {
  const cues: Cue[] = [];
  let cur: Word[] = [];
  const flush = () => {
    if (cur.length) cues.push({ start: cur[0].start, end: cur[cur.length - 1].end, words: cur });
    cur = [];
  };
  words.forEach((w, i) => {
    const prev = words[i - 1];
    if (cur.length && (cur.length >= maxWords || (prev && w.start - prev.end > maxGap))) flush();
    cur.push(w);
    if (/[.!?…;:]$/.test(w.w)) flush();
  });
  flush();
  // Que cada frase se quede en pantalla hasta que empiece la siguiente (sin parpadeos)
  for (let i = 0; i < cues.length - 1; i++) {
    const gap = cues[i + 1].start - cues[i].end;
    if (gap > 0 && gap < 0.6) cues[i].end = cues[i + 1].start;
  }
  return cues;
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

const easeOut = (x: number) => 1 - Math.pow(1 - Math.min(1, Math.max(0, x)), 3);

// Dibuja una frase en el tiempo t. centerY = centro vertical del bloque de texto.
export function drawCue(
  ctx: CanvasRenderingContext2D,
  cue: Cue,
  t: number,
  o: { W: number; centerY: number; size: number; font: string; color: string; highlight: string; mode: CaptionMode; maxWidth?: number; uppercase?: boolean }
) {
  if (t < cue.start || t > cue.end + 0.05) return;
  const { W, size } = o;
  ctx.save();
  ctx.font = `800 ${size}px ${o.font}`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const words = cue.words.map((w) => ({ ...w, text: o.uppercase ? w.w.toUpperCase() : w.w }));
  const space = ctx.measureText(" ").width;
  const maxW = o.maxWidth ?? W * 0.86;
  // Repartir en líneas
  const lines: (typeof words)[] = [];
  let line: typeof words = [];
  let lw = 0;
  for (const w of words) {
    const ww = ctx.measureText(w.text).width;
    if (line.length && lw + space + ww > maxW) {
      lines.push(line);
      line = [];
      lw = 0;
    }
    lw += (line.length ? space : 0) + ww;
    line.push(w);
  }
  if (line.length) lines.push(line);
  const lh = size * 1.28;
  let y = o.centerY - ((lines.length - 1) * lh) / 2;
  const padX = size * 0.22;
  // La palabra que se está diciendo: la última que ya empezó (una sola a la vez, y se queda en las pausas cortas)
  const dicha = [...words].reverse().find((w) => t >= w.start);
  for (const ln of lines) {
    const widths = ln.map((w) => ctx.measureText(w.text).width);
    const total = widths.reduce((a, b) => a + b, 0) + space * (ln.length - 1);
    let x = W / 2 - total / 2;
    ln.forEach((w, k) => {
      const ww = widths[k];
      const active = w === dicha;
      const shown = o.mode !== "words" || t >= w.start;
      if (shown) {
        const p = easeOut((t - w.start) / 0.18);
        const scale =
          o.mode === "plain" ? 1 : o.mode === "words" ? 0.6 + 0.4 * p : active ? 1 + 0.08 * (1 - Math.abs(2 * Math.min(1, (t - w.start) / Math.max(0.1, w.end - w.start)) - 1)) : 1;
        ctx.save();
        ctx.translate(x + ww / 2, y);
        ctx.scale(scale, scale);
        if (active && o.mode === "karaoke") {
          ctx.fillStyle = o.highlight;
          roundRect(ctx, -ww / 2 - padX, -size * 0.62, ww + padX * 2, size * 1.24, size * 0.22);
          ctx.fill();
        }
        ctx.lineJoin = "round";
        ctx.lineWidth = size * 0.16;
        ctx.strokeStyle = "rgba(0,0,0,0.85)";
        if (!(active && o.mode === "karaoke")) ctx.strokeText(w.text, -ww / 2, 0);
        ctx.fillStyle = active && (o.mode === "words" || o.mode === "color") ? o.highlight : o.color;
        ctx.globalAlpha = o.mode === "words" ? p : 1;
        ctx.fillText(w.text, -ww / 2, 0);
        ctx.restore();
      }
      x += ww + space;
    });
    y += lh;
  }
  ctx.restore();
}

// ---------- Transcripción (subtítulos automáticos de un video) ----------

// Convierte audio a WAV mono de 16 kHz (lo que necesita el reconocimiento de voz)
export async function toWav16k(buffer: AudioBuffer, from = 0, to = buffer.duration): Promise<Blob> {
  const rate = 16000;
  const len = Math.max(1, Math.ceil((to - from) * rate));
  const off = new OfflineAudioContext(1, len, rate);
  const src = off.createBufferSource();
  src.buffer = buffer;
  src.connect(off.destination);
  src.start(0, from, to - from);
  const out = await off.startRendering();
  const data = out.getChannelData(0);
  const ab = new ArrayBuffer(44 + data.length * 2);
  const v = new DataView(ab);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, "RIFF");
  v.setUint32(4, 36 + data.length * 2, true);
  str(8, "WAVE");
  str(12, "fmt ");
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, 1, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * 2, true);
  v.setUint16(32, 2, true);
  v.setUint16(34, 16, true);
  str(36, "data");
  v.setUint32(40, data.length * 2, true);
  for (let i = 0; i < data.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, data[i])) * 0x7fff, true);
  return new Blob([ab], { type: "audio/wav" });
}

export async function blobToBase64(b: Blob): Promise<string> {
  const buf = new Uint8Array(await b.arrayBuffer());
  let s = "";
  for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return btoa(s);
}
