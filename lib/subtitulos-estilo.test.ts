import { test } from "node:test";
import assert from "node:assert/strict";
import { ESTILOS_SUB, POSICIONES_SUB, ajustesDeEstilo, centroDeSub, limpiarEstiloSub, limpiarPosSub, nombreEstiloSub, nombrePosSub } from "./subtitulos-estilo";

test("ESTILOS_SUB: cuatro estilos, el primero es el de siempre", () => {
  assert.deepEqual([...ESTILOS_SUB], ["resaltado", "color", "aparece", "clasico"]);
  assert.deepEqual(ajustesDeEstilo("resaltado"), { mode: "karaoke", uppercase: true });
});

test("ajustesDeEstilo: cada estilo dibuja distinto", () => {
  assert.equal(ajustesDeEstilo("color").mode, "color");
  assert.equal(ajustesDeEstilo("aparece").mode, "words");
  assert.deepEqual(ajustesDeEstilo("clasico"), { mode: "plain", uppercase: false });
});

test("limpiar: un valor guardado raro vuelve al de siempre", () => {
  assert.equal(limpiarEstiloSub("color"), "color");
  assert.equal(limpiarEstiloSub("x"), "resaltado");
  assert.equal(limpiarEstiloSub(undefined), "resaltado");
  assert.equal(limpiarPosSub("arriba"), "arriba");
  assert.equal(limpiarPosSub(3), "abajo");
});

test("centroDeSub: abajo queda donde siempre; arriba y centro dentro de la pantalla", () => {
  assert.equal(centroDeSub("abajo", true), 0.86);
  assert.equal(centroDeSub("abajo", false), 0.85);
  assert.equal(centroDeSub("centro", true), 0.5);
  const arriba = centroDeSub("arriba", true);
  assert.ok(arriba > 0.1 && arriba < 0.3);
});

test("nombres para la pantalla", () => {
  for (const e of ESTILOS_SUB) assert.ok(nombreEstiloSub(e).length > 3);
  for (const p of POSICIONES_SUB) assert.ok(nombrePosSub(p).length > 3);
});
