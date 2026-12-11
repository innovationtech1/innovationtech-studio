import { test } from "node:test";
import assert from "node:assert/strict";
import { cortesAlRitmo, detectarRitmo, duracionAlGolpe, inicioDeClip, ritmoDeBpm, tiempoDeGolpe } from "./ritmo";

const RATE = 11025;
// Pista de prueba: un golpe corto en cada pulso, con algo de ruido de fondo.
function pista(bpm: number, fase: number, segundos: number, ruido = 0.02): Float32Array {
  const a = new Float32Array(Math.round(segundos * RATE));
  let s = 12345;
  const azar = () => {
    s = (s + 0x6d2b79f5) | 0; // mulberry32
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (((t ^ (t >>> 14)) >>> 0) / 4294967296) * 2 - 1;
  };
  for (let i = 0; i < a.length; i++) a[i] = ruido * azar();
  const periodo = 60 / bpm;
  for (let t = fase; t < segundos; t += periodo) {
    const i0 = Math.round(t * RATE);
    for (let k = 0; k < RATE * 0.06 && i0 + k < a.length; k++) a[i0 + k] += 0.8 * Math.exp(-k / (RATE * 0.012)) * Math.sin((2 * Math.PI * 90 * k) / RATE);
  }
  return a;
}
// ¿Dos tempos son el mismo pulso (o su doble o su mitad, que también caen en el golpe)?
const mismoPulso = (a: number, b: number) => [0.5, 1, 2].some((m) => Math.abs(a - b * m) < 0.6);
// Distancia de un instante al golpe más cercano
const alGolpe = (t: number, r: { periodo: number; fase: number }) => {
  const x = (((t - r.fase) % r.periodo) + r.periodo) % r.periodo;
  return Math.min(x, r.periodo - x);
};

test("detectarRitmo: encuentra el tempo y dónde caen los golpes", () => {
  for (const [bpm, fase] of [[120, 0.13], [96, 0.3], [140, 0.05]] as const) {
    const r = detectarRitmo(pista(bpm, fase, 30), RATE);
    assert.ok(r, `sin ritmo para ${bpm}`);
    assert.ok(mismoPulso(r!.bpm, bpm), `${bpm} BPM → ${r!.bpm}`);
    // Los golpes reales caen en la rejilla encontrada, al principio y al final (sin desfase acumulado)
    for (const k of [0, 10, 40]) assert.ok(alGolpe(fase + (k * 60) / bpm, r!) < 0.04, `${bpm} BPM: golpe ${k} a ${alGolpe(fase + (k * 60) / bpm, r!)} s`);
  }
});

test("detectarRitmo: ruido sin pulso, silencio o un audio muy corto no dan ritmo", () => {
  const ruido = pista(120, 99, 30, 0.3); // fase fuera de la pista: solo queda el ruido
  assert.equal(detectarRitmo(ruido, RATE), null);
  // Un tono parejo (un pad, un zumbido) tampoco tiene pulso
  assert.equal(detectarRitmo(Float32Array.from({ length: RATE * 20 }, (_, i) => 0.4 * Math.sin((2 * Math.PI * 220 * i) / RATE)), RATE), null);
  assert.equal(detectarRitmo(new Float32Array(RATE * 20), RATE), null);
  assert.equal(detectarRitmo(pista(120, 0, 2), RATE), null);
});

test("ritmoDeBpm: la música compuesta por la app empieza en el golpe", () => {
  assert.deepEqual(ritmoDeBpm(120), { periodo: 0.5, fase: 0, bpm: 120 });
});

test("tiempoDeGolpe: el golpe más cercano", () => {
  const r = { periodo: 0.5, fase: 0.1, bpm: 120 };
  assert.ok(Math.abs(tiempoDeGolpe(2.3, r) - 2.1) < 1e-9);
  assert.ok(Math.abs(tiempoDeGolpe(2.4, r) - 2.6) < 1e-9);
});

test("cortesAlRitmo: cada cambio de foto cae en un golpe", () => {
  const r = ritmoDeBpm(120);
  const { segundos, cambiadas } = cortesAlRitmo([2.7, 3.3, 4.2, 2.6], [true, true, true, true], r);
  let t = 0;
  for (const s of segundos) {
    t += s;
    assert.ok(alGolpe(t, r) < 0.011, `corte en ${t}`);
  }
  assert.deepEqual(segundos, [2.5, 3.5, 4, 2.5]);
  assert.equal(cambiadas, 4);
});

test("cortesAlRitmo: un video o una toma no cambia de duración; la foto siguiente compensa", () => {
  const r = ritmoDeBpm(120);
  const { segundos, cambiadas } = cortesAlRitmo([2.0, 5.3, 3.0], [true, false, true], r);
  assert.equal(segundos[1], 5.3);
  assert.equal(segundos[0], 2);
  assert.ok(alGolpe(segundos[0] + 5.3 + segundos[2], r) < 0.011);
  assert.equal(cambiadas, 1);
});

test("cortesAlRitmo: respeta el mínimo y el máximo de una foto", () => {
  const r = ritmoDeBpm(60); // un golpe por segundo
  const { segundos } = cortesAlRitmo([1.5, 15], [true, true], r, { min: 1.5, max: 15 });
  assert.ok(segundos[0] >= 1.5 && segundos[1] <= 15);
  assert.equal(segundos[0], 2); // 1 s quedaría bajo el mínimo: sube al golpe siguiente
  assert.equal(segundos[1], 15); // 2 + 15 = 17 ya cae en golpe
});

test("cortesAlRitmo: con un tempo muy rápido corta cada dos golpes", () => {
  const r = ritmoDeBpm(176); // 0.34 s por golpe
  const { segundos } = cortesAlRitmo([2.5, 2.5], [true, true], r);
  const paso = (60 / 176) * 2;
  assert.ok(Math.abs(segundos[0] / paso - Math.round(segundos[0] / paso)) < 0.02);
});

test("cortesAlRitmo: si ya estaban al ritmo no cuenta cambios; sin fotos no hace nada", () => {
  assert.equal(cortesAlRitmo([2, 3], [true, true], ritmoDeBpm(120)).cambiadas, 0);
  assert.deepEqual(cortesAlRitmo([], [], ritmoDeBpm(120)), { segundos: [], cambiadas: 0 });
});

// ---------- Imán al ritmo (10 dic 2026): al cambiar a mano la duración de una foto, el corte se pega al golpe ----------

test("duracionAlGolpe: el final del clip cae en el golpe más cercano", () => {
  const r = ritmoDeBpm(120); // un golpe cada 0.5 s
  assert.equal(duracionAlGolpe(0, 3.2, r), 3);
  assert.equal(duracionAlGolpe(0, 3.3, r), 3.5);
  // el clip no empieza en un golpe (antes hay un video de 2.2 s): lo que se alinea es su FINAL
  assert.equal(duracionAlGolpe(2.2, 3, r), 2.8); // 2.2 + 2.8 = 5.0
});

test("duracionAlGolpe: con la música desfasada, el golpe cuenta desde su fase", () => {
  const r = { periodo: 0.5, fase: 0.2, bpm: 120 };
  assert.equal(duracionAlGolpe(0, 3, r), 3.2); // golpes en 0.2, 0.7, … 3.2
});

test("duracionAlGolpe: respeta el mínimo y el máximo de una foto sin salirse del golpe", () => {
  const r = ritmoDeBpm(60); // un golpe por segundo
  assert.equal(duracionAlGolpe(0, 1.5, r, { min: 1.5, max: 15 }), 2); // 1 queda corto: el siguiente golpe
  assert.equal(duracionAlGolpe(0, 15, r, { min: 1.5, max: 15 }), 15);
  assert.equal(duracionAlGolpe(0.4, 15, r, { min: 1.5, max: 15 }), 14.6); // 15.4 se pasa: un golpe antes
});

test("duracionAlGolpe: con un tempo muy rápido se pega cada dos golpes (como «Fotos al ritmo»)", () => {
  const r = ritmoDeBpm(170); // 0.353 s por golpe → paso de 0.706
  const d = duracionAlGolpe(0, 3, r);
  assert.ok(Math.abs(d / (r.periodo * 2) - Math.round(d / (r.periodo * 2))) < 0.02, String(d));
});

test("duracionAlGolpe y cortesAlRitmo dan lo mismo para la primera foto", () => {
  const r = ritmoDeBpm(100);
  for (const s of [2.7, 3.3, 4.2, 7.9]) assert.equal(duracionAlGolpe(0, s, r), cortesAlRitmo([s], [true], r).segundos[0]);
});

test("inicioDeClip: en qué segundo empieza cada clip", () => {
  assert.equal(inicioDeClip([3, 2.5, 4], 0), 0);
  assert.equal(inicioDeClip([3, 2.5, 4], 2), 5.5);
});
