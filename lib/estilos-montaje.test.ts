import { test } from "node:test";
import assert from "node:assert/strict";
import { nuevoClip, type Clip } from "./linea-tiempo";
import { esTransicion } from "./reel-transicion";
import { ESTILOS_MONTAJE, aplicarEstilo, estiloActual } from "./estilos-montaje";

const foto = (extra: Partial<Clip> = {}) => nuevoClip({ image: "data:image/png;base64,AAAA", segundos: 6, ...extra });
const CINCO = [foto(), foto(), foto(), foto(), foto()];

test("hay tres estilos de un toque, con nombre y explicación", () => {
  assert.deepEqual(ESTILOS_MONTAJE.map((e) => e.id), ["rapido", "suave", "dinamico"]);
  for (const e of ESTILOS_MONTAJE) assert.ok(e.nombre && e.ayuda && e.transiciones.every(esTransicion) && e.transiciones.length > 0, e.id);
});

test("Rápido: cortes secos y transiciones cortas", () => {
  const r = aplicarEstilo(CINCO, "rapido");
  assert.ok(r.every((c) => c.transicionDur === "rapida"));
  assert.equal(r[0].transicion, "corte");
  assert.ok(r.filter((c) => c.transicion === "corte").length >= 3); // la mayoría son cortes
});

test("Suave: fundidos lentos en todos", () => {
  const r = aplicarEstilo(CINCO, "suave");
  assert.ok(r.every((c) => c.transicion === "fundido" && c.transicionDur === "lenta"));
});

test("Dinámico: variedad sin repetir dos seguidas, a velocidad normal", () => {
  const r = aplicarEstilo(CINCO, "dinamico");
  assert.ok(r.every((c) => c.transicionDur === undefined)); // normal = sin marca
  assert.ok(new Set(r.map((c) => c.transicion)).size >= 4);
  for (let i = 1; i < r.length; i++) assert.notEqual(r[i].transicion, r[i - 1].transicion);
});

test("aplicarEstilo: no toca nada más de los clips ni cambia lo que recibe; un estilo que no existe no hace nada", () => {
  const antes = JSON.stringify(CINCO);
  const r = aplicarEstilo(CINCO, "rapido");
  assert.equal(JSON.stringify(CINCO), antes);
  r.forEach((c, i) => {
    assert.equal(c.id, CINCO[i].id);
    assert.equal(c.segundos, 6);
    assert.equal(c.image, CINCO[i].image);
  });
  assert.equal(aplicarEstilo(CINCO, "inventado" as never), CINCO);
  assert.deepEqual(aplicarEstilo([], "suave"), []);
});

test("estiloActual: reconoce el estilo puesto; si se cambió algo a mano, ninguno", () => {
  for (const e of ESTILOS_MONTAJE) assert.equal(estiloActual(aplicarEstilo(CINCO, e.id)), e.id);
  const tocado = aplicarEstilo(CINCO, "suave").map((c, i) => (i === 2 ? { ...c, transicion: "giro" as const } : c));
  assert.equal(estiloActual(tocado), null);
  assert.equal(estiloActual([]), null);
});
