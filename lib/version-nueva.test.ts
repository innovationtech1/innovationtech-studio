import test from "node:test";
import assert from "node:assert/strict";
import { esPorVersionNueva, tocaRecargar } from "./version-nueva";

test("reconoce el error de una pantalla que ya no existe en la versión publicada", () => {
  assert.equal(esPorVersionNueva({ name: "ChunkLoadError", message: "Loading chunk 6193 failed." }), true);
  assert.equal(esPorVersionNueva({ name: "TypeError", message: "Failed to fetch dynamically imported module: https://x/a.js" }), true);
  assert.equal(esPorVersionNueva({ name: "TypeError", message: "Cannot read properties of undefined" }), false);
  assert.equal(esPorVersionNueva(null), false);
});

test("se recarga sola una vez por minuto, no sin fin", () => {
  const ahora = 1_800_000_000_000;
  assert.equal(tocaRecargar(null, ahora), true);
  assert.equal(tocaRecargar(String(ahora - 5_000), ahora), false);
  assert.equal(tocaRecargar(String(ahora - 120_000), ahora), true);
});
