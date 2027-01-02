import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoSinMinutos, minutosPorCobrar } from "./nova-minutos";
import { DEFAULT_CONFIG, limiteMes } from "./plans";

test("minutos de NOVA en vivo: el minuto se cobra al empezarlo", () => {
  assert.equal(minutosPorCobrar(0, 0), 1); // al abrir la plática
  assert.equal(minutosPorCobrar(30_000, 1), 0); // a medio minuto, ya cobrado
  assert.equal(minutosPorCobrar(60_000, 1), 1); // empieza el segundo
  assert.equal(minutosPorCobrar(185_000, 1), 3); // se atrasó: cobra los que faltan
  assert.equal(minutosPorCobrar(185_000, 4), 0);
  assert.equal(minutosPorCobrar(-5, 0), 0);
  assert.equal(minutosPorCobrar(NaN, 0), 0);
});

test("minutos de NOVA en vivo: lo que trae cada plan", () => {
  assert.equal(limiteMes(DEFAULT_CONFIG, "prueba", "minutos_nova"), 15);
  assert.equal(limiteMes(DEFAULT_CONFIG, "basico", "minutos_nova"), 60);
  assert.equal(limiteMes(DEFAULT_CONFIG, "pro", "minutos_nova"), 300);
});

test("minutos de NOVA en vivo: el aviso al acabarse dice qué sigue", () => {
  assert.match(avisoSinMinutos("prueba", 5, "1 de enero", true), /Elige un plan/);
  assert.match(avisoSinMinutos("basico", 60, "1 de enero", true), /plan Pro/);
  assert.match(avisoSinMinutos("basico", 60, "1 de enero", false), /dueño/);
  assert.match(avisoSinMinutos("pro", 300, "1 de enero", true), /300 minutos.*1 de enero/);
});

test("avisoSinMinutos en el plan Gratis: son una sola vez (no dice que vuelven) e invita a la prueba o a un plan, sin prometer que puede escribirle", () => {
  const t = avisoSinMinutos("gratis", 5, "1 de enero", true);
  assert.match(t, /Se acabaron tus 5 minutos gratis de NOVA en vivo\. Prueba Studio completo o elige un plan/);
  assert.doesNotMatch(t, /Vuelven/);
  assert.doesNotMatch(t, /escribi/);
});
