import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoSinMinutos, minutosPorCobrar, sinCobrar, vidaDelPermisoMs } from "./nova-minutos";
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
  assert.equal(limiteMes(DEFAULT_CONFIG, "prueba", "minutos_nova"), 5);
  assert.equal(limiteMes(DEFAULT_CONFIG, "basico", "minutos_nova"), 60);
  assert.equal(limiteMes(DEFAULT_CONFIG, "pro", "minutos_nova"), 300);
});

test("minutos de NOVA en vivo: el aviso al acabarse dice qué sigue", () => {
  assert.match(avisoSinMinutos("prueba", 5, "1 de enero", true), /Elige un plan/);
  assert.match(avisoSinMinutos("basico", 60, "1 de enero", true), /plan Pro/);
  assert.match(avisoSinMinutos("basico", 60, "1 de enero", false), /dueño/);
  assert.match(avisoSinMinutos("pro", 300, "1 de enero", true), /300 minutos.*1 de enero/);
});

test("minutos de NOVA en vivo: si los minutos no se pueden cobrar, la plática se corta", () => {
  assert.equal(sinCobrar(0, 0), false); // recién abierta: el primer cobro va en camino
  assert.equal(sinCobrar(119_000, 0), false); // una falla corta del servidor no corta la plática
  assert.equal(sinCobrar(120_000, 0), true); // dos minutos completos sin poder cobrar
  assert.equal(sinCobrar(120_000, 2), false); // se atrasó solo un cobro
  assert.equal(sinCobrar(600_000, 11), false); // al corriente
  assert.equal(sinCobrar(600_000, 8), true); // dejó de cobrarse a media plática
});

test("minutos de NOVA en vivo: el permiso dura según lo que queda, sin pasar de media hora", () => {
  const MIN = 60_000;
  assert.equal(vidaDelPermisoMs(300), 30 * MIN);
  assert.equal(vidaDelPermisoMs(5), 15 * MIN); // con margen para pausas y para lo escrito
  assert.equal(vidaDelPermisoMs(1), 11 * MIN);
  assert.equal(vidaDelPermisoMs(null), 30 * MIN); // sin límite (administrador)
});
