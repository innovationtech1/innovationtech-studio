import test from "node:test";
import assert from "node:assert/strict";
import { alEntrarFoto } from "./foto-nueva";

test("sin foto abierta, la que entra se abre directo", () => {
  assert.equal(alEntrarFoto({ hayFoto: false }), "abrir");
  assert.equal(alEntrarFoto({ hayFoto: false, deReel: true }), "abrir");
});

test("con una foto ya abierta se pregunta: no se cambia sin que la persona lo decida", () => {
  assert.equal(alEntrarFoto({ hayFoto: true }), "preguntar");
  assert.equal(alEntrarFoto({ hayFoto: true, deReel: false }), "preguntar");
});

test("la escena de un reel abre limpia aunque haya una foto: es otro trabajo", () => {
  assert.equal(alEntrarFoto({ hayFoto: true, deReel: true }), "abrir");
});
