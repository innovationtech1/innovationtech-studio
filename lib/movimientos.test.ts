import test from "node:test";
import assert from "node:assert/strict";
import { MOVIMIENTOS, movimientoAlAzar, promptDeMovimiento } from "./movimientos";
import { normalizarMovimiento } from "./plans";

test("movimientos: una docena de opciones con nombre corto y descripción que cabe en el campo", () => {
  assert.ok(MOVIMIENTOS.length >= 10 && MOVIMIENTOS.length <= 14);
  assert.equal(new Set(MOVIMIENTOS.map((m) => m.id)).size, MOVIMIENTOS.length);
  assert.equal(new Set(MOVIMIENTOS.map((m) => m.nombre)).size, MOVIMIENTOS.length);
  for (const m of MOVIMIENTOS) {
    assert.ok(m.nombre.length > 0 && m.nombre.length <= 18, m.nombre);
    assert.ok(m.texto.length >= 20 && m.texto.length <= 300, m.id);
  }
});

test("al azar: combina cámara, ambiente y luz en una frase que cabe en el campo", () => {
  const t = movimientoAlAzar("", () => 0);
  assert.ok(t.length > 40 && t.length <= 300);
  assert.equal(movimientoAlAzar("", () => 0), t); // mismo azar, mismo resultado
  assert.notEqual(movimientoAlAzar("", () => 0.99), t);
});

test("al azar: nunca repite el que ya está puesto", () => {
  const t = movimientoAlAzar("", () => 0);
  assert.notEqual(movimientoAlAzar(t, () => 0), t);
});

test("al azar: con el azar de verdad siempre devuelve algo válido", () => {
  for (let i = 0; i < 50; i++) {
    const t = movimientoAlAzar("");
    assert.ok(t.length > 40 && t.length <= 300);
  }
});

test("al modelo le llega inglés: los movimientos de la lista, tal como los guarda el servidor", () => {
  for (const m of MOVIMIENTOS) {
    assert.ok(/^[\x20-\x7E]+$/.test(m.en) && m.en.length >= 20 && m.en.length <= 300, m.id);
    assert.equal(promptDeMovimiento(m.texto), m.en);
    assert.equal(promptDeMovimiento(normalizarMovimiento(m.texto)), m.en); // en minúsculas, como llega
  }
  // Ya no piden lentitud (salvo «Cámara lenta», que es justo eso)
  for (const m of MOVIMIENTOS.filter((x) => x.id !== "lenta")) {
    assert.ok(!/despacio|lentamente|\blent[oa]\b/i.test(m.texto), m.id);
    assert.ok(!/\bslow/i.test(m.en), m.id);
  }
});

test("al modelo le llega inglés: los textos de antes (videos ya armados) y los «Sorpréndeme»", () => {
  assert.equal(promptDeMovimiento("la cámara se acerca despacio al sujeto, con movimiento suave y cinematográfico"), MOVIMIENTOS[0].en);
  for (const azar of [0, 0.3, 0.6, 0.99]) {
    const t = movimientoAlAzar("", () => azar);
    const en = promptDeMovimiento(normalizarMovimiento(t));
    assert.ok(/^[\x20-\x7E]+$/.test(en), en);
    assert.ok(en.endsWith("Cinematic style, fluid and realistic motion."), en);
  }
  for (let i = 0; i < 60; i++) assert.ok(/^[\x20-\x7E]+$/.test(promptDeMovimiento(movimientoAlAzar(""))));
});

test("lo que escribe el cliente con sus palabras se manda tal cual", () => {
  assert.equal(promptDeMovimiento("  que el taco gire y salga humo  "), "que el taco gire y salga humo");
  assert.equal(promptDeMovimiento(""), "");
  assert.equal(promptDeMovimiento("zoom"), "zoom");
});
