import { test } from "node:test";
import assert from "node:assert/strict";
import { cuesFromWords, tramosDeVoz, wordsConPausas, wordsDeVoz, wordsFromScript } from "./captions";

const RATE = 8000;
// Audio de prueba: tramos con «voz» (un tono) y silencios, en segundos.
function audio(partes: [("voz" | "silencio"), number][]): Float32Array {
  const total = partes.reduce((s, [, d]) => s + d, 0);
  const a = new Float32Array(Math.round(total * RATE));
  let i = 0;
  for (const [tipo, d] of partes) {
    const n = Math.round(d * RATE);
    if (tipo === "voz") for (let k = 0; k < n; k++) a[i + k] = 0.5 * Math.sin((2 * Math.PI * 220 * k) / RATE);
    i += n;
  }
  return a;
}
const cerca = (a: number, b: number, margen = 0.06) => assert.ok(Math.abs(a - b) <= margen, `${a} no está cerca de ${b}`);

test("tramosDeVoz: encuentra dónde se habla y dónde hay pausa", () => {
  const t = tramosDeVoz(audio([["silencio", 0.3], ["voz", 1], ["silencio", 0.6], ["voz", 1.5], ["silencio", 0.2]]), RATE);
  assert.equal(t.length, 2);
  cerca(t[0].start, 0.3);
  cerca(t[0].end, 1.3);
  cerca(t[1].start, 1.9);
  cerca(t[1].end, 3.4);
});

test("tramosDeVoz: un hueco muy corto (entre sílabas) no parte el tramo", () => {
  const t = tramosDeVoz(audio([["voz", 0.5], ["silencio", 0.08], ["voz", 0.5]]), RATE);
  assert.equal(t.length, 1);
});

test("tramosDeVoz: puro silencio o nada no da tramos", () => {
  assert.deepEqual(tramosDeVoz(new Float32Array(RATE), RATE), []);
  assert.deepEqual(tramosDeVoz(new Float32Array(0), RATE), []);
});

test("wordsConPausas: ninguna palabra cae dentro de una pausa", () => {
  const tramos = [{ start: 0.2, end: 1.2 }, { start: 2.2, end: 3.2 }];
  const w = wordsConPausas("uno dos tres cuatro cinco seis", tramos, 3.4);
  assert.equal(w.length, 6);
  for (const p of w) {
    const dentro = tramos.some((t) => p.start >= t.start - 0.001 && p.end <= t.end + 0.001);
    assert.ok(dentro, `«${p.w}» ${p.start}–${p.end} cae en una pausa`);
  }
  assert.ok(w.every((p, i) => i === 0 || p.start >= w[i - 1].end - 0.001));
});

test("wordsConPausas: cada oración empieza justo después de su pausa", () => {
  // Dos oraciones de largo muy distinto: repartir parejo las desfasaría; la pausa las ancla.
  const tramos = [{ start: 0, end: 1 }, { start: 1.6, end: 5.6 }];
  const w = wordsConPausas("Hola. Hoy tenemos una promoción muy especial para todos nuestros clientes.", tramos, 5.6);
  assert.equal(w[0].w, "Hola.");
  cerca(w[0].start, 0, 0.01);
  cerca(w[0].end, 1, 0.01);
  cerca(w[1].start, 1.6, 0.01); // «Hoy» arranca al terminar la pausa
  cerca(w[w.length - 1].end, 5.6, 0.01);
});

test("wordsConPausas: si las pausas no cuadran con las oraciones, igual salta los silencios", () => {
  // Tres oraciones y una sola pausa larga: no se puede anclar una por una.
  const tramos = [{ start: 0, end: 2 }, { start: 3, end: 5 }];
  const w = wordsConPausas("Uno dos. Tres cuatro. Cinco seis.", tramos, 5);
  assert.equal(w.length, 6);
  assert.ok(w.every((p) => !(p.start > 2.001 && p.start < 2.999)));
  cerca(w[5].end, 5, 0.01);
});

test("wordsConPausas: una pausa larga a media oración no se toma por fin de oración si desfasa", () => {
  // La pausa cae tras la primera palabra, pero la primera oración tiene 6: anclar ahí sería absurdo.
  const tramos = [{ start: 0, end: 0.4 }, { start: 1, end: 4 }];
  const w = wordsConPausas("Bueno pues hoy les quiero contar algo. Vengan.", tramos, 4);
  const vengan = w[w.length - 1];
  assert.ok(vengan.start > 3, `«Vengan.» debería ir al final, no en ${vengan.start}`);
});

test("wordsConPausas: sin tramos reparte como antes", () => {
  assert.deepEqual(wordsConPausas("uno dos tres", [], 3), wordsFromScript("uno dos tres", 3));
  assert.deepEqual(wordsConPausas("", [{ start: 0, end: 1 }], 1), []);
});

test("cuesFromWords: una pausa larga cierra la frase en pantalla", () => {
  const tramos = [{ start: 0, end: 1 }, { start: 2, end: 3 }];
  const cues = cuesFromWords(wordsConPausas("uno dos tres cuatro", tramos, 3));
  assert.equal(cues.length, 2);
  assert.ok(cues[0].end <= 1.001);
});

test("wordsDeVoz: mide el audio y recorre los tiempos si la voz arranca después que el video", () => {
  const muestras = audio([["silencio", 0.5], ["voz", 1], ["silencio", 0.5]]);
  const voz = { duration: 2, sampleRate: RATE, getChannelData: () => muestras };
  const sin = wordsDeVoz("hola mundo", voz);
  cerca(sin[0].start, 0.5);
  cerca(sin[1].end, 1.5);
  const con = wordsDeVoz("hola mundo", voz, 0.3);
  cerca(con[0].start, 0.8);
  cerca(con[1].end, 1.8);
});
