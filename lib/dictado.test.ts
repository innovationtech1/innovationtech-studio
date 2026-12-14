import { test } from "node:test";
import assert from "node:assert/strict";
import { PAUSA_DICTADO_MS, nivelDeVoz, terminoDeHablar } from "./dictado";

test("el dictado termina solo cuando la persona ya habló y lleva callada la pausa completa", () => {
  assert.equal(terminoDeHablar({ hablo: true, ultimoSonido: 1000, ahora: 1000 + PAUSA_DICTADO_MS }), true);
  assert.equal(terminoDeHablar({ hablo: true, ultimoSonido: 1000, ahora: 1000 + PAUSA_DICTADO_MS - 1 }), false);
});
test("si todavía no ha dicho nada, el dictado sigue esperando", () => {
  assert.equal(terminoDeHablar({ hablo: false, ultimoSonido: 0, ahora: 60_000 }), false);
});
test("el nivel de voz distingue hablar de silencio", () => {
  const silencio = new Uint8Array(256).fill(128);
  const voz = Uint8Array.from({ length: 256 }, (_, i) => 128 + Math.round(60 * Math.sin(i / 3)));
  assert.ok(nivelDeVoz(silencio) < 0.01);
  assert.ok(nivelDeVoz(voz) > 0.2);
});
