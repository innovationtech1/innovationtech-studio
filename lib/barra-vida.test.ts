import test from "node:test";
import assert from "node:assert/strict";
import { barraDeVida } from "./barra-vida";

test("la barra empieza llena y baja con lo gastado; el color avisa cuando queda poco", () => {
  assert.deepEqual(barraDeVida(1000, 0), { quedan: 1000, total: 1000, delMes: 1000, pct: 100, nivel: "bien" });
  assert.equal(barraDeVida(1000, 52).pct, 94.8);
  assert.equal(barraDeVida(250, 150).nivel, "medio"); // queda 40 %
  assert.equal(barraDeVida(20, 18).nivel, "poco"); // queda 10 %
  assert.deepEqual(barraDeVida(20, 25), { quedan: 0, total: 20, delMes: 0, pct: 0, nivel: "poco" });
});

test("lo comprado en paquetes cuenta: 0 del mes + 16 de paquete son 16 de 36", () => {
  const v = barraDeVida(20, 20, 16);
  assert.deepEqual([v.quedan, v.total, v.delMes, v.nivel], [16, 36, 0, "medio"]);
  assert.ok(Math.abs(v.pct - 44.44) < 0.01);
  assert.equal(barraDeVida(0, 0, 0).pct, 0);
});
