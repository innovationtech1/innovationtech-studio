import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_SEGUNDOS, MAX_SUBIDA_BYTES, revisarSubida, tituloDeSubida, mimeDeGrabacion, nombreDeGrabacion, ordenDeGrabar, reloj, tituloDeGrabacion } from "./grabadora";

test("lo que se pide por texto o voz: grabar voz, grabar pantalla o detener", () => {
  for (const t of ["graba mi voz", "Grábame una nota de voz", "quiero grabar un audio", "abre la grabadora de voz", "record my voice"]) assert.equal(ordenDeGrabar(t), "voz", t);
  for (const t of ["graba la pantalla", "Grabar pantalla", "empieza a grabar mi pantalla", "record my screen"]) assert.equal(ordenDeGrabar(t), "pantalla", t);
  for (const t of ["detén la grabación", "deja de grabar", "para de grabar", "stop recording"]) assert.equal(ordenDeGrabar(t), "detener", t);
});

test("un pedido de video, de imagen o una plática normal no prende la grabadora", () => {
  for (const t of ["hazme un video de tacos y graba el video", "graba el video", "créame una imagen de una grabadora", "hola", "¿cómo grabo un reel con mi voz en off en el editor, paso a paso, por favor?", ""]) assert.equal(ordenDeGrabar(t), null, t);
});

test("formato: el primero que el aparato soporte; si ninguno, el que elija el navegador", () => {
  assert.equal(mimeDeGrabacion("voz", (m) => m === "audio/mp4"), "audio/mp4");
  assert.equal(mimeDeGrabacion("voz", () => true), "audio/webm;codecs=opus");
  assert.equal(mimeDeGrabacion("pantalla", (m) => m.startsWith("video/webm")), "video/webm;codecs=vp9,opus");
  assert.equal(mimeDeGrabacion("pantalla", () => false), "");
});

test("nombre del archivo y título para la Galería", () => {
  const f = new Date(2026, 11, 11, 23, 5);
  assert.equal(nombreDeGrabacion("voz", "audio/webm;codecs=opus", f), "voz-2026-12-11-2305.webm");
  assert.equal(nombreDeGrabacion("voz", "audio/mp4", f), "voz-2026-12-11-2305.m4a");
  assert.equal(nombreDeGrabacion("pantalla", "video/mp4", f), "pantalla-2026-12-11-2305.mp4");
  assert.equal(tituloDeGrabacion("voz", 75), "Grabación de voz · 1:15");
  assert.equal(tituloDeGrabacion("pantalla", 9), "Grabación de pantalla · 0:09");
});

test("reloj y topes", () => {
  assert.equal(reloj(0), "0:00");
  assert.equal(reloj(605.9), "10:05");
  assert.ok(MAX_SEGUNDOS.voz >= 300 && MAX_SEGUNDOS.pantalla >= 120);
});

// ---------- Subir a Studio la grabación de pantalla hecha con el teléfono ----------
test("se acepta un video del teléfono (mp4, mov, webm), aunque el aparato no diga su tipo", () => {
  assert.deepEqual(revisarSubida({ type: "video/mp4", size: 20_000_000, name: "Screen_Recording.mp4" }), { ok: true });
  assert.deepEqual(revisarSubida({ type: "video/quicktime", size: 5_000_000, name: "RPReplay.MOV" }), { ok: true });
  assert.deepEqual(revisarSubida({ type: "", size: 5_000_000, name: "pantalla.webm" }), { ok: true });
});
test("lo que no es video, está vacío o pesa demasiado se rechaza diciendo por qué", () => {
  const foto = revisarSubida({ type: "image/png", size: 1000, name: "captura.png" });
  assert.equal(foto.ok, false);
  assert.match(foto.ok ? "" : foto.motivo, /video/);
  assert.equal(revisarSubida({ type: "video/mp4", size: 0, name: "a.mp4" }).ok, false);
  const grande = revisarSubida({ type: "video/mp4", size: MAX_SUBIDA_BYTES + 1, name: "largo.mp4" });
  assert.match(grande.ok ? "" : grande.motivo, /300 MB/);
});
test("el título de lo subido lleva el nombre del archivo sin extensión, y uno genérico si no tiene", () => {
  assert.equal(tituloDeSubida("Screen_Recording_20261213.mp4"), "Grabación de pantalla · Screen_Recording_20261213");
  assert.equal(tituloDeSubida(""), "Grabación de pantalla");
  assert.equal(tituloDeSubida("x".repeat(90) + ".mov").length <= 70, true);
});

test("grabadora: video con la cámara de NOVA", () => {
  for (const t of ["graba video con la cámara", "Graba con la cámara", "empieza a grabar la cámara", "record with the camera"]) assert.equal(ordenDeGrabar(t), "camara", t);
  assert.equal(ordenDeGrabar("graba la pantalla"), "pantalla");
  assert.equal(ordenDeGrabar("graba el video"), null);
  // mp4 primero (se comparte y se edita mejor); si el aparato no lo da, webm
  assert.equal(mimeDeGrabacion("camara", () => true), "video/mp4;codecs=avc1.42E01E,mp4a.40.2");
  assert.equal(mimeDeGrabacion("camara", (m) => m.startsWith("video/webm")), "video/webm;codecs=vp9,opus");
  assert.equal(mimeDeGrabacion("camara", (m) => !m.includes("avc1")), "video/webm;codecs=vp9,opus"); // un mp4 sin H.264 no sirve para compartir
  assert.equal(mimeDeGrabacion("camara", (m) => m === "video/mp4"), "video/mp4");
  const f = new Date(2026, 11, 15, 20, 5);
  assert.equal(nombreDeGrabacion("camara", "video/mp4", f), "camara-2026-12-15-2005.mp4");
  assert.equal(nombreDeGrabacion("camara", "video/webm;codecs=vp9,opus", f), "camara-2026-12-15-2005.webm");
  assert.equal(tituloDeGrabacion("camara", 42), "Video de la cámara · 0:42");
  assert.ok(MAX_SEGUNDOS.camara >= 60 && MAX_SEGUNDOS.camara <= 120);
});
