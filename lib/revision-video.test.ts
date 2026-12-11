import { test } from "node:test";
import assert from "node:assert/strict";
import { nuevoClip, type Clip } from "./linea-tiempo";
import type { Ajustes, Estado } from "./director";
import { MAX_HALLAZGOS, firmaDe, revisarVideo } from "./revision-video";

const foto = (extra: Partial<Clip> = {}) => nuevoClip({ image: "data:image/png;base64,AAAA", segundos: 6, caption: "Promo", ...extra });
// Un video «bien hecho»: 4 clips, textos, cierre con llamado, guion, voz, subtítulos y música baja
const AJUSTES: Ajustes = { formato: "9:16", tema: "Promo de Navidad", negocio: "Tortas Tortuga", cta: "Pide la tuya hoy", guion: "Esta Navidad…", vozId: "v1", hayVoz: true, subtitulos: true, musica: true, estilo: "alegre", volumen: 0.25 };
const video = (clips: Clip[], ajustes: Partial<Ajustes> = {}): Estado => ({ clips, ajustes: { ...AJUSTES, ...ajustes } });
const BUENO = [foto(), foto(), foto(), foto()];
const ids = (e: Estado) => revisarVideo(e).map((h) => h.id);

test("un video completo no tiene nada que corregir", () => {
  assert.deepEqual(revisarVideo(video(BUENO)), []);
});

test("un proyecto sin ninguna foto no se revisa (no hay video que crear)", () => {
  assert.deepEqual(revisarVideo(video([nuevoClip(), nuevoClip()], { cta: "" })), []);
});

// Un clip vacío es solo un espacio por llenar del editor (empieza con 4): no sale en el video, así que no se marca
test("los clips vacíos no se marcan: no salen en el video", () => {
  assert.deepEqual(revisarVideo(video([foto(), nuevoClip(), foto(), foto()])), []);
});

test("sin llamado a la acción", () => {
  const h = revisarVideo(video(BUENO, { cta: "  " }))[0];
  assert.equal(h.id, "sin-cta");
  assert.match(h.orden, /llamado a la acción/);
});

test("voz: sin guion ni voz, guion sin voz, y voz sin subtítulos", () => {
  assert.ok(ids(video(BUENO, { guion: "", hayVoz: false, subtitulos: false })).includes("sin-voz"));
  assert.ok(ids(video(BUENO, { hayVoz: false, subtitulos: false })).includes("voz-sin-generar"));
  assert.deepEqual(ids(video(BUENO, { subtitulos: false })), ["sin-subtitulos"]);
  // sin voz no se piden subtítulos (no hay qué subtitular)
  assert.ok(!ids(video(BUENO, { guion: "", hayVoz: false, subtitulos: false })).includes("sin-subtitulos"));
});

test("música: falta, o está tan alta que tapa la voz", () => {
  assert.deepEqual(ids(video(BUENO, { musica: false })), ["sin-musica"]);
  assert.deepEqual(ids(video(BUENO, { volumen: 0.8 })), ["musica-alta"]);
  assert.deepEqual(ids(video(BUENO, { volumen: 0.8, hayVoz: false, guion: "", subtitulos: false })).includes("musica-alta"), false); // sin voz no tapa nada
});

test("texto en pantalla largo y foto fija demasiado tiempo", () => {
  const largo = "x".repeat(61);
  assert.deepEqual(ids(video([foto(), foto({ caption: largo }), foto(), foto()])), ["texto-largo-2"]);
  assert.deepEqual(ids(video([foto(), foto(), foto({ segundos: 12 }), foto()])), ["foto-larga-3"]);
  assert.deepEqual(ids(video([foto(), foto(), foto({ segundos: 10 }), foto()])), []); // 10 s todavía está bien
  const h = revisarVideo(video([foto(), foto(), foto({ segundos: 12 }), foto()]))[0];
  assert.equal(h.orden, "Que el clip 3 dure 6 segundos");
});

test("duración total: muy corto o muy largo", () => {
  assert.ok(ids(video([foto({ segundos: 2 }), foto({ segundos: 2 })])).includes("muy-corto"));
  const largo = Array.from({ length: 12 }, () => foto({ segundos: 6 }));
  assert.ok(ids(video(largo)).includes("muy-largo"));
});

test("un solo clip; y ningún texto cuando tampoco hay voz", () => {
  assert.ok(ids(video([foto({ segundos: 9 })])).includes("un-clip"));
  const mudos = BUENO.map(() => foto({ caption: "" }));
  assert.ok(ids(video(mudos, { guion: "", hayVoz: false, subtitulos: false })).includes("sin-textos"));
  assert.ok(!ids(video(mudos)).includes("sin-textos")); // con voz, los textos no son obligatorios
});

test("lo más importante primero y con tope; cada hallazgo trae su botón y su orden", () => {
  const malo = video([foto({ caption: "" }), nuevoClip()], { cta: "", guion: "", hayVoz: false, subtitulos: false, musica: false });
  const h = revisarVideo(malo);
  assert.ok(h.length <= MAX_HALLAZGOS);
  assert.equal(h[0].id, "sin-cta"); // lo que más cambia el resultado va primero
  assert.ok(!h.some((x) => x.id.startsWith("vacio")));
  for (const x of h) assert.ok(x.texto && x.hazlo && x.orden, JSON.stringify(x));
});

test("revisarVideo no cambia lo que recibe", () => {
  const e = video([foto(), nuevoClip()], { cta: "" });
  const copia = JSON.stringify(e);
  revisarVideo(e);
  assert.equal(JSON.stringify(e), copia);
});

test("firmaDe: la misma lista de hallazgos da la misma firma; otra lista, otra", () => {
  const a = revisarVideo(video(BUENO, { cta: "" }));
  assert.equal(firmaDe(a), firmaDe(revisarVideo(video(BUENO, { cta: "" }))));
  assert.notEqual(firmaDe(a), firmaDe(revisarVideo(video(BUENO, { cta: "", musica: false }))));
  assert.equal(firmaDe([]), "");
});

test("el volumen de música con el que viene la app (60 %) no se marca como alto", () => {
  assert.deepEqual(ids(video(BUENO, { volumen: 0.6 })), []);
  assert.deepEqual(ids(video(BUENO, { volumen: 0.75 })), []);
});
