import { test } from "node:test";
import assert from "node:assert/strict";
import { VISTA_INICIAL, ajusteDeCamara, aplicarAjuste, claseDeCamara, ladoContrario, siguienteTamano } from "./nova-camara";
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
test("lo que NOVA pide por voz se entiende aunque venga con otras palabras, y lo raro se ignora", () => {
  assert.deepEqual(ajusteDeCamara({ tamano: "Grande" }), { tamano: "grande" });
  assert.deepEqual(ajusteDeCamara({ tamano: "pequeña", cuadrada: true }), { tamano: "chica", cuadrada: true });
  assert.deepEqual(ajusteDeCamara({ tamano: "medium", girar: true }), { tamano: "mediana", girar: true });
  assert.deepEqual(ajusteDeCamara({ cuadrada: false }), { cuadrada: false });
  assert.equal(ajusteDeCamara({ tamano: "enorme" }), null);
  assert.equal(ajusteDeCamara({}), null);
  assert.equal(ajusteDeCamara(null), null);
});
test("aplicar un ajuste cambia solo lo pedido; girar voltea el lado", () => {
  assert.deepEqual(aplicarAjuste(VISTA_INICIAL, { cuadrada: true }), { ...VISTA_INICIAL, cuadrada: true });
  assert.deepEqual(aplicarAjuste({ tamano: "chica", cuadrada: true, lado: "atras" }, { tamano: "grande", girar: true }), { tamano: "grande", cuadrada: true, lado: "frente" });
});
test("la vista se traduce a clases: tamaño, cuadrada y espejo con la cámara de enfrente", () => {
  assert.equal(claseDeCamara(VISTA_INICIAL), "nova-panel-camara tam-mediana");
  assert.equal(claseDeCamara({ tamano: "grande", cuadrada: true, lado: "frente" }), "nova-panel-camara tam-grande cuadrada espejo");
});
test("NOVA en vivo tiene la herramienta para ajustar la cámara y sus reglas la mencionan", () => {
  const h = HERRAMIENTAS_LIVE.find((x) => x.name === "ajustar_camara");
  assert.ok(h);
  assert.deepEqual(Object.keys(h.parameters.properties).sort(), ["cuadrada", "girar", "tamano"]);
  assert.match(REGLAS_LIVE, /ajustar_camara/);
});
