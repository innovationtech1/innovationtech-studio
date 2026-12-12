import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_SEGUNDOS, mimeDeGrabacion, nombreDeGrabacion, ordenDeGrabar, reloj, tituloDeGrabacion } from "./grabadora";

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
