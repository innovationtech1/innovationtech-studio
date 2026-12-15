import { test } from "node:test";
import assert from "node:assert/strict";
import { VISTA_INICIAL, hayOtraCamara, medidaDeFoto, tituloDeFoto, ajusteDeCamara, aplicarAjuste, claseDeCamara, ladoContrario, siguienteForma, siguienteTamano, vistaValida } from "./nova-camara";
import { HERRAMIENTAS_LIVE, REGLAS_LIVE } from "./nova-live";

test("el tamaño de la cámara da la vuelta: chica, mediana, grande y otra vez chica", () => {
  assert.equal(siguienteTamano("chica"), "mediana");
  assert.equal(siguienteTamano("mediana"), "grande");
  assert.equal(siguienteTamano("grande"), "chica");
});
test("girar cambia entre la cámara de enfrente y la de atrás", () => {
  assert.equal(ladoContrario("atras"), "frente");
  assert.equal(ladoContrario("frente"), "atras");
});
test("la forma da la vuelta: normal, cuadrada, circular y otra vez normal", () => {
  assert.equal(siguienteForma("normal"), "cuadrada");
  assert.equal(siguienteForma("cuadrada"), "circular");
  assert.equal(siguienteForma("circular"), "normal");
});
test("lo que NOVA pide por voz se entiende aunque venga con otras palabras, y lo raro se ignora", () => {
  assert.deepEqual(ajusteDeCamara({ tamano: "Grande" }), { tamano: "grande" });
  assert.deepEqual(ajusteDeCamara({ tamano: "pequeña", forma: "cuadrado" }), { tamano: "chica", forma: "cuadrada" });
  assert.deepEqual(ajusteDeCamara({ tamano: "medium", girar: true }), { tamano: "mediana", girar: true });
  assert.deepEqual(ajusteDeCamara({ forma: "Círculo" }), { forma: "circular" });
  assert.deepEqual(ajusteDeCamara({ forma: "redonda" }), { forma: "circular" });
  assert.deepEqual(ajusteDeCamara({ forma: "normal" }), { forma: "normal" });
  assert.equal(ajusteDeCamara({ tamano: "enorme" }), null);
  assert.equal(ajusteDeCamara({ forma: "triangular" }), null);
  assert.equal(ajusteDeCamara({}), null);
  assert.equal(ajusteDeCamara(null), null);
});
test("aplicar un ajuste cambia solo lo pedido; girar voltea el lado", () => {
  assert.deepEqual(aplicarAjuste(VISTA_INICIAL, { forma: "circular" }), { ...VISTA_INICIAL, forma: "circular" });
  assert.deepEqual(aplicarAjuste({ tamano: "chica", forma: "cuadrada", lado: "atras" }, { tamano: "grande", girar: true }), { tamano: "grande", forma: "cuadrada", lado: "frente" });
});
test("la vista se traduce a clases: tamaño, forma y espejo con la cámara de enfrente", () => {
  assert.equal(claseDeCamara(VISTA_INICIAL), "nova-panel-camara tam-mediana");
  assert.equal(claseDeCamara({ tamano: "grande", forma: "cuadrada", lado: "frente" }), "nova-panel-camara tam-grande cuadrada espejo");
  assert.equal(claseDeCamara({ tamano: "chica", forma: "circular", lado: "atras" }), "nova-panel-camara tam-chica circular");
});
test("una vista guardada incompleta o vieja se repara en vez de romper el panel", () => {
  assert.deepEqual(vistaValida({ tamano: "grande", cuadrada: true, lado: "frente" }), { tamano: "grande", forma: "cuadrada", lado: "frente" });
  assert.deepEqual(vistaValida({ tamano: "x", forma: "y" }), VISTA_INICIAL);
  assert.deepEqual(vistaValida(null), VISTA_INICIAL);
});
test("NOVA en vivo tiene la herramienta para ajustar la cámara y sus reglas la mencionan", () => {
  const h = HERRAMIENTAS_LIVE.find((x) => x.name === "ajustar_camara");
  assert.ok(h);
  assert.deepEqual(Object.keys(h.parameters.properties).sort(), ["forma", "girar", "tamano"]);
  assert.match(REGLAS_LIVE, /ajustar_camara/);
});

// ---------- Tomar fotos con la cámara de NOVA ----------
test("la foto se guarda a buen tamaño: se achica si es enorme y nunca se agranda", () => {
  assert.deepEqual(medidaDeFoto(1920, 1080), { ancho: 1280, alto: 720 });
  assert.deepEqual(medidaDeFoto(1080, 1920), { ancho: 720, alto: 1280 });
  assert.deepEqual(medidaDeFoto(640, 480), { ancho: 640, alto: 480 });
  assert.equal(medidaDeFoto(0, 0), null);
});
test("el nombre de la foto dice de dónde salió y cuándo", () => {
  assert.equal(tituloDeFoto(new Date(2026, 11, 14, 1, 5)), "Foto de la cámara · 14/12 01:05");
});
test("NOVA en vivo puede tomar una foto y llevarla al editor de video con herramientas", () => {
  const nombres = HERRAMIENTAS_LIVE.map((h) => h.name);
  assert.ok(nombres.includes("tomar_foto"));
  assert.ok(nombres.includes("foto_a_video"));
  assert.match(REGLAS_LIVE, /tomar_foto/);
});

test("girar solo tiene sentido si el aparato tiene dos cámaras o más", () => {
  const cam = { kind: "videoinput" }, mic = { kind: "audioinput" };
  assert.equal(hayOtraCamara([cam, mic]), false);
  assert.equal(hayOtraCamara([cam, cam, mic]), true);
  assert.equal(hayOtraCamara([]), false);
});
