import { test } from "node:test";
import assert from "node:assert/strict";
import { estadoDelPanel, imagenesRecientes, renglonesDeEstado, renglonesDeUso, usoDelPlan } from "./nova-panel";
import type { Item } from "./types";

const it = (kind: Item["kind"], date: string, id = date): Item => ({ id, kind, url: `blob:${id}`, prompt: id, date });

test("las creaciones recientes son solo imágenes, de la más nueva a la más vieja, con tope", () => {
  const g = [it("imagen", "2026-12-01"), it("video", "2026-12-05"), it("imagen", "2026-12-10"), it("voz", "2026-12-11"), it("imagen", "2026-12-03")];
  assert.deepEqual(imagenesRecientes(g, 2).map((x) => x.id), ["2026-12-10", "2026-12-03"]);
  assert.deepEqual(imagenesRecientes([], 5), []);
});
test("el uso del plan dice lo que queda de cada cosa, en singular y plural", () => {
  const c = { limites: { imagenes: 20, voces: 5 }, uso: { imagenes: 8, voces: 4 }, saldo: { tomas_ia: 3 } };
  assert.equal(usoDelPlan(c), "Te quedan: 12 imágenes · 1 voz · 3 tomas con IA");
});
test("sin cuenta o sin límites conocidos no se muestra nada", () => {
  assert.equal(usoDelPlan(null), null);
  assert.equal(usoDelPlan({ limites: {}, uso: {}, saldo: {} }), null);
});
test("al agotarse algo se dice claro", () => {
  assert.equal(usoDelPlan({ limites: { imagenes: 5 }, uso: { imagenes: 5 }, saldo: {} }), "Te quedan: 0 imágenes");
});
test("el estado del panel dice lo que NOVA está haciendo de verdad", () => {
  const base = { conectando: false, enVoz: true, pausa: false, hablando: false, avance: null as string | null };
  assert.equal(estadoDelPanel({ ...base, enVoz: false }), "Toca «En vivo» y háblale: te escucha, te contesta y crea lo que le pidas.");
  assert.equal(estadoDelPanel({ ...base, conectando: true }), "Conectando con NOVA…");
  assert.equal(estadoDelPanel({ ...base, pausa: true }), "En pausa: NOVA no te escucha ni habla.");
  assert.equal(estadoDelPanel({ ...base, avance: "Grabando tu reel…" }), "Trabajando: Grabando tu reel…");
  assert.equal(estadoDelPanel({ ...base, enVoz: false, avance: "Creando imágenes 1–2 de 2…" }), "Trabajando: Creando imágenes 1–2 de 2…");
  assert.equal(estadoDelPanel({ ...base, hablando: true }), "NOVA está hablando… puedes interrumpirla.");
  assert.equal(estadoDelPanel(base), "Te escucho. Pídeme una imagen o un video.");
});

test("el panel de voz muestra el uso y el estado en renglones", () => {
  assert.deepEqual(renglonesDeUso("Te quedan: 701 imágenes · 201 voces · 16 tomas con IA"), ["Te quedan", "701 imágenes", "201 voces", "16 tomas con IA"]);
  assert.deepEqual(renglonesDeUso(null), []);
  assert.deepEqual(renglonesDeEstado("Trabajando: Grabando tu reel…"), ["Trabajando", "Grabando tu reel…"]);
  assert.deepEqual(renglonesDeEstado("En pausa: NOVA no te escucha ni habla."), ["En pausa: NOVA no te escucha ni habla."]);
});

test("barras de vida del panel de voz: lo que queda de cada cosa, con paquetes, y solo lo que la cuenta trae", async () => {
  const { barrasDeUso } = await import("./nova-panel");
  const cuenta = { limites: { imagenes: 1000, voces: 250, tomas_ia: 20, minutos_nova: 0 }, uso: { imagenes: 52, voces: 11, tomas_ia: 20 }, saldo: { tomas_ia: 16 } };
  const b = barrasDeUso(cuenta);
  assert.deepEqual(b.map((x) => x.texto), ["948 imágenes", "239 voces", "16 tomas con IA"]);
  assert.deepEqual(b.map((x) => x.nivel), ["bien", "bien", "medio"]);
  assert.deepEqual(barrasDeUso(null), []);
});
