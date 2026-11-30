import { test } from "node:test";
import assert from "node:assert/strict";
import { restoDePrueba } from "./prueba-gratis";

test("restoDePrueba: con días por delante se dice en días, no en minutos", () => {
  const DIA = 24 * 60 * 60 * 1000;
  assert.equal(restoDePrueba(30 * DIA - 2 * 60 * 1000, false), "te quedan 30 días");
  assert.equal(restoDePrueba(29.4 * DIA, false), "te quedan 30 días");
  assert.equal(restoDePrueba(2 * DIA, false), "te quedan 2 días");
  assert.equal(restoDePrueba(29.4 * DIA, true), "30 days left");
});

test("restoDePrueba: el último día se dice en horas y la última hora corre en minutos y segundos", () => {
  const H = 60 * 60 * 1000;
  assert.equal(restoDePrueba(23 * H + 10 * 60 * 1000, false), "te quedan 23 h 10 min");
  assert.equal(restoDePrueba(1 * H, false), "te queda 1 h 0 min");
  assert.equal(restoDePrueba(5 * H, true), "5 h 0 min left");
  assert.equal(restoDePrueba(9 * 60 * 1000 + 5000, false), "te quedan 09:05");
  assert.equal(restoDePrueba(-5, false), "te quedan 00:00");
});
