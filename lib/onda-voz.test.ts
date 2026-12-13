import { test } from "node:test";
import assert from "node:assert/strict";
import { alturasDeBarras, nivelDeOnda, suavizar } from "./onda-voz";

test("nivel: silencio da 0, una voz fuerte se acerca a 1 y nunca se pasa", () => {
  assert.equal(nivelDeOnda(new Uint8Array(256).fill(128)), 0);
  const fuerte = new Uint8Array(256).map((_, i) => 128 + Math.round(Math.sin(i / 3) * 120));
  const suave = new Uint8Array(256).map((_, i) => 128 + Math.round(Math.sin(i / 3) * 8));
  assert.ok(nivelDeOnda(fuerte) > 0.8 && nivelDeOnda(fuerte) <= 1);
  assert.ok(nivelDeOnda(suave) > 0.03 && nivelDeOnda(suave) < nivelDeOnda(fuerte) / 2);
  assert.equal(nivelDeOnda(new Uint8Array(0)), 0);
});

test("suavizar: sube rápido y baja despacio, para que la barra no parpadee", () => {
  assert.ok(suavizar(0, 1) >= 0.5);
  const baja = suavizar(1, 0);
  assert.ok(baja > 0.8 && baja < 1);
});

test("barras: en silencio quedan en su mínimo; con voz crecen, más al centro, y cambian con el tiempo", () => {
  const quietas = alturasDeBarras(0, 0, 24);
  assert.equal(quietas.length, 24);
  assert.ok(quietas.every((h) => h > 0 && h <= 0.12));
  const a = alturasDeBarras(0.9, 1.0, 24);
  const b = alturasDeBarras(0.9, 1.2, 24);
  assert.ok(a.every((h) => h > 0 && h <= 1));
  assert.ok(Math.max(...a.slice(9, 15)) > Math.max(a[0], a[23]));
  assert.notDeepEqual(a, b);
  assert.ok(a.reduce((x, y) => x + y) > quietas.reduce((x, y) => x + y) * 3);
});
