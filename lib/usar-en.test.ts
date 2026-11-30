import { test } from "node:test";
import assert from "node:assert/strict";
import { destinosDe } from "./usar-en";

test("destinosDe: una foto se puede llevar al Editor, a un video, a Imágenes y a Textos", () => {
  assert.deepEqual(destinosDe({ kind: "imagen", id: "1" }).map((d) => d.id), ["editor", "video", "imagen", "texto"]);
});

test("destinosDe: un video guardado en la galería se lleva a un video nuevo o abierto", () => {
  assert.deepEqual(destinosDe({ kind: "video", id: "9" }).map((d) => d.id), ["video"]);
});

test("destinosDe: un video que es solo un enlace externo o que no está guardado no se puede llevar", () => {
  assert.deepEqual(destinosDe({ kind: "video", id: "9", external: true }), []);
  assert.deepEqual(destinosDe({ kind: "video" }), []);
});

test("destinosDe: cada destino dice con pocas palabras para qué sirve", () => {
  for (const d of destinosDe({ kind: "imagen", id: "1" })) {
    assert.ok(d.nombre.length >= 4 && d.nombre.length <= 12, d.nombre);
    assert.ok(d.detalle.length > 10 && d.detalle.length < 70, d.detalle);
  }
});
