import { test } from "node:test";
import assert from "node:assert/strict";
import { borrarCarpeta, crearCarpeta, cuentaPorCarpeta, leerCarpetas, limpiarNombre, MAX_CARPETAS, MAX_NOMBRE, moverVideo, SIN_CARPETA, sinCarpetas, sinHuerfanos, TODOS, videosDeVista, vistaValida } from "./nova-carpetas";
import type { Item } from "./types";

const video = (id: string): Item => ({ id, kind: "video", url: `blob:${id}`, prompt: id, date: "2026-12-20T10:00:00Z" });
const crear = (c: ReturnType<typeof sinCarpetas>, n: string) => {
  const r = crearCarpeta(c, n);
  assert.ok("carpetas" in r, JSON.stringify(r));
  return r.carpetas;
};

test("crearCarpeta: limpia el nombre, no repite (sin importar mayúsculas) y tiene tope", () => {
  let c = crear(sinCarpetas(), "  Tortas   Tortuga  ");
  assert.deepEqual(c.nombres, ["Tortas Tortuga"]);
  assert.deepEqual(crearCarpeta(c, "tortas tortuga"), { error: "Ya tienes una carpeta con ese nombre." });
  assert.deepEqual(crearCarpeta(c, "   "), { error: "Escribe un nombre para la carpeta." });
  assert.equal(limpiarNombre("x".repeat(99)).length, MAX_NOMBRE);
  assert.equal(limpiarNombre("Promo * martes"), "Promo martes");
  for (let i = 1; i < MAX_CARPETAS; i++) c = crear(c, `Carpeta ${i}`);
  assert.ok("error" in crearCarpeta(c, "Una más"));
});

test("moverVideo y las vistas: todos, sin carpeta y cada carpeta", () => {
  let c = crear(crear(sinCarpetas(), "Fantasmas"), "Promos");
  c = moverVideo(c, "a", "Fantasmas");
  c = moverVideo(c, "b", "Promos");
  c = moverVideo(c, "x", "No existe"); // una carpeta que no existe no guarda nada
  const videos = [video("a"), video("b"), video("c")];
  assert.deepEqual(videosDeVista(videos, c, TODOS).map((v) => v.id), ["a", "b", "c"]);
  assert.deepEqual(videosDeVista(videos, c, "Fantasmas").map((v) => v.id), ["a"]);
  assert.deepEqual(videosDeVista(videos, c, SIN_CARPETA).map((v) => v.id), ["c"]);
  assert.deepEqual(cuentaPorCarpeta(videos, c), { Fantasmas: 1, Promos: 1 });
  // Sacarlo de su carpeta
  c = moverVideo(c, "a", null);
  assert.deepEqual(videosDeVista(videos, c, SIN_CARPETA).map((v) => v.id), ["a", "c"]);
});

test("borrarCarpeta no borra los videos: quedan sin carpeta; y la vista vuelve a Todos", () => {
  let c = moverVideo(crear(sinCarpetas(), "Fantasmas"), "a", "Fantasmas");
  c = borrarCarpeta(c, "Fantasmas");
  assert.deepEqual(c, { nombres: [], de: {} });
  assert.equal(vistaValida(c, "Fantasmas"), TODOS);
  assert.equal(vistaValida(c, SIN_CARPETA), SIN_CARPETA);
});

test("sinHuerfanos olvida los videos borrados y no cambia nada si todos existen", () => {
  const c = moverVideo(moverVideo(crear(sinCarpetas(), "P"), "a", "P"), "b", "P");
  assert.equal(sinHuerfanos(c, ["a", "b", "z"]), c);
  assert.deepEqual(sinHuerfanos(c, ["b"]).de, { b: "P" });
});

test("leerCarpetas tolera basura y descarta lo que no cuadra", () => {
  assert.deepEqual(leerCarpetas(null), sinCarpetas());
  assert.deepEqual(leerCarpetas("no es json"), sinCarpetas());
  assert.deepEqual(leerCarpetas('{"nombres":"x","de":[1]}'), sinCarpetas());
  assert.deepEqual(leerCarpetas(JSON.stringify({ nombres: ["A", "a", 7, " B "], de: { v1: "A", v2: "Fantasma", v3: 5 } })), { nombres: ["A", "B"], de: { v1: "A" } });
});
