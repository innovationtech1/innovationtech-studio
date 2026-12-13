import { test } from "node:test";
import assert from "node:assert/strict";
import { conTope } from "./con-tope";

test("lo que termina a tiempo devuelve su resultado (o su propio error)", async () => {
  assert.equal(await conTope(Promise.resolve(7), 50, "tarde"), 7);
  await assert.rejects(conTope(Promise.reject(new Error("propio")), 50, "tarde"), /propio/);
});

test("lo que no termina se corta con el mensaje dado, y no deja el reloj corriendo", async () => {
  const nunca = new Promise<number>(() => {});
  const t0 = Date.now();
  await assert.rejects(conTope(nunca, 30, "La voz tardó demasiado."), /La voz tardó demasiado\./);
  assert.ok(Date.now() - t0 < 500);
});
