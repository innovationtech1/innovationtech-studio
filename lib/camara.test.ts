import { test } from "node:test";
import assert from "node:assert/strict";
import { estaOcupada, intentosConOtras, intentosDeCamara, mensajeCamara, tamanoCaptura, MAX_GRABACION, formatoGrabacion, relojGrabacion, camarasDe, esFrontal, pedidoDeCamara, siguienteCamara, nombreArchivoCamara, guardarCelularEncendido } from "./camara";

test("mensajeCamara: cada problema de la cámara se explica en palabras claras", () => {
  assert.match(mensajeCamara("NotAllowedError"), /Permite el uso de la cámara/);
  assert.match(mensajeCamara("NotFoundError"), /No encontramos una cámara/);
  assert.match(mensajeCamara("NotReadableError"), /otra aplicación/);
  assert.match(mensajeCamara("OverconstrainedError"), /No encontramos una cámara/);
  assert.match(mensajeCamara("SinSoporte"), /no permite usar la cámara/);
  assert.match(mensajeCamara("OtraCosa"), /No se pudo abrir la cámara/);
});

test("tamanoCaptura: reduce al lado máximo sin deformar y nunca agranda", () => {
  assert.deepEqual(tamanoCaptura(4000, 3000, 1600), { w: 1600, h: 1200 });
  assert.deepEqual(tamanoCaptura(1080, 1920, 1600), { w: 900, h: 1600 });
  assert.deepEqual(tamanoCaptura(640, 480, 1600), { w: 640, h: 480 });
  assert.deepEqual(tamanoCaptura(0, 0, 1600), { w: 1, h: 1 });
});

test("relojGrabacion: lo grabado y el máximo", () => {
  assert.equal(MAX_GRABACION, 60);
  assert.equal(relojGrabacion(0), "0:00 / 1:00");
  assert.equal(relojGrabacion(7), "0:07 / 1:00");
  assert.equal(relojGrabacion(7.9), "0:07 / 1:00");
  assert.equal(relojGrabacion(60), "1:00 / 1:00");
  assert.equal(relojGrabacion(75), "1:00 / 1:00");
});

test("formatoGrabacion: MP4 si se puede, si no WebM, si nada null", () => {
  assert.match(formatoGrabacion(() => true)!, /^video\/mp4/);
  assert.match(formatoGrabacion((m) => m.startsWith("video/webm"))!, /^video\/webm/);
  assert.equal(formatoGrabacion((m) => m === "video/mp4"), "video/mp4");
  assert.equal(formatoGrabacion(() => false), null);
});

test("mensajeCamara: sin micrófono se graba sin sonido", () => {
  assert.equal(mensajeCamara("SinMicrofono"), "No hay permiso de micrófono: el video se grabará sin sonido.");
});

// ---------- Detectar y elegir la cámara ----------

const aparatos = [
  { kind: "audioinput", deviceId: "mic1", label: "Micrófono" },
  { kind: "videoinput", deviceId: "c1", label: "FaceTime HD Camera (Built-in)" },
  { kind: "videoinput", deviceId: "c2", label: "" },
  { kind: "videoinput", deviceId: "c1", label: "FaceTime HD Camera (Built-in)" }, // repetida
  { kind: "videoinput", deviceId: "", label: "" }, // sin permiso todavía: no sirve para elegir
];

test("camarasDe: solo las cámaras, sin repetir, con nombre aunque el navegador no lo dé", () => {
  assert.deepEqual(camarasDe(aparatos), [
    { id: "c1", nombre: "FaceTime HD Camera (Built-in)" },
    { id: "c2", nombre: "Cámara 2" },
  ]);
  assert.deepEqual(camarasDe([]), []);
});

test("pedidoDeCamara: una cámara elegida va por su id; si no, por delantera o trasera", () => {
  assert.deepEqual(pedidoDeCamara({ id: "c2", frente: false }), { deviceId: { exact: "c2" }, width: { ideal: 1920 }, height: { ideal: 1080 } });
  assert.deepEqual(pedidoDeCamara({ frente: true }), { facingMode: "user", width: { ideal: 1920 }, height: { ideal: 1080 } });
  assert.deepEqual(pedidoDeCamara({ frente: false, ancho: 1280, alto: 720 }), { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } });
});

test("siguienteCamara: da la vuelta por la lista", () => {
  const lista = camarasDe(aparatos);
  assert.equal(siguienteCamara(lista, "c1"), "c2");
  assert.equal(siguienteCamara(lista, "c2"), "c1");
  assert.equal(siguienteCamara(lista, "otra"), "c1");
  assert.equal(siguienteCamara([], "c1"), null);
  assert.equal(siguienteCamara([lista[0]], "c1"), null); // con una sola no hay a cuál cambiar
});

test("esFrontal: por lo que dice el navegador o por el nombre", () => {
  assert.equal(esFrontal("user", ""), true);
  assert.equal(esFrontal("environment", "Front Camera"), false);
  assert.equal(esFrontal(undefined, "Cámara frontal"), true);
  assert.equal(esFrontal(undefined, "front camera"), true);
  assert.equal(esFrontal(undefined, "Logitech C920"), false);
});

test("mensajeCamara: sin ninguna cámara detectada", () => {
  assert.match(mensajeCamara("SinCamaras"), /No detectamos ninguna cámara/);
});

test("nombreArchivoCamara: fecha, hora y la extensión del formato real", () => {
  const f = new Date(2026, 10, 16, 16, 25, 1);
  assert.equal(nombreArchivoCamara("foto", "image/jpeg", f), "studio-foto-20261116-162501.jpg");
  assert.equal(nombreArchivoCamara("video", "video/mp4", f), "studio-video-20261116-162501.mp4");
  assert.equal(nombreArchivoCamara("video", "video/webm", f), "studio-video-20261116-162501.webm");
});

test("guardarCelularEncendido: encendido hasta que la persona lo apaga", () => {
  assert.equal(guardarCelularEncendido(null), true);
  assert.equal(guardarCelularEncendido("1"), true);
  assert.equal(guardarCelularEncendido("0"), false);
});

// ---------- Cámara ocupada (10 dic 2026): antes de rendirse, esperar a que se suelte y probar las otras cámaras ----------

test("intentosDeCamara: de lo más preciso a lo más general, con y sin sonido", () => {
  const pedida = { deviceId: { exact: "a" } };
  assert.deepEqual(intentosDeCamara(pedida, true), [
    { video: pedida, audio: true },
    { video: pedida, audio: false },
    { video: true, audio: true },
    { video: true, audio: false },
  ]);
  assert.deepEqual(intentosDeCamara(pedida, false), [
    { video: pedida, audio: false },
    { video: true, audio: false },
  ]);
});

test("intentosConOtras: cada una de las otras cámaras detectadas, por su id, con y sin sonido", () => {
  const lista = [{ id: "a", nombre: "Delantera" }, { id: "b", nombre: "Trasera" }, { id: "c", nombre: "USB" }];
  assert.deepEqual(intentosConOtras(lista, "a", true), [
    { video: { deviceId: { exact: "b" } }, audio: true },
    { video: { deviceId: { exact: "b" } }, audio: false },
    { video: { deviceId: { exact: "c" } }, audio: true },
    { video: { deviceId: { exact: "c" } }, audio: false },
  ]);
  // sin saber cuál se pidió, se prueban todas
  assert.equal(intentosConOtras(lista, "", false).length, 3);
  assert.deepEqual(intentosConOtras([{ id: "a", nombre: "Única" }], "a", true), []);
});

test("estaOcupada: solo «ocupada» amerita esperar y volver a intentar", () => {
  assert.equal(estaOcupada("NotReadableError"), true);
  assert.equal(estaOcupada("AbortError"), true);
  assert.equal(estaOcupada("NotAllowedError"), false);
  assert.equal(estaOcupada("NotFoundError"), false);
  assert.equal(estaOcupada(""), false);
});

test("mensaje de cámara ocupada: dice por qué, qué hacer y que se puede subir el archivo", () => {
  const m = mensajeCamara("NotReadableError");
  assert.match(m, /otra aplicación/);
  assert.match(m, /solo deja que una la use a la vez/);
  assert.match(m, /sube el archivo/);
});
