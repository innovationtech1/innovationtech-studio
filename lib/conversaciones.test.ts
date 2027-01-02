import test from "node:test";
import assert from "node:assert/strict";
import { buscar, grupoDe, porGrupos, resumenDe, sinVencidas, textoDeBorrado } from "./conversaciones";

const DIA = 24 * 60 * 60 * 1000;
const AHORA = new Date(2027, 0, 15, 12, 0, 0).getTime();
const c = (id: string, diasAtras: number, title = id, texto = "hola") => ({ id, title, updated: AHORA - diasAtras * DIA, messages: [{ role: "user", content: texto }] });

test("borrado automático: quita las que llevan más días sin tocarse; «no borrar» deja todo", () => {
  const todas = [c("a", 1), c("b", 10), c("c", 20), c("d", 40)];
  assert.deepEqual(sinVencidas(todas, 15, AHORA).map((x) => x.id), ["a", "b"]);
  assert.deepEqual(sinVencidas(todas, 30, AHORA).map((x) => x.id), ["a", "b", "c"]);
  assert.equal(sinVencidas(todas, 0, AHORA), todas);
  // un valor raro guardado no borra nada
  assert.equal(sinVencidas(todas, 3 as never, AHORA), todas);
});

test("borrado automático: la conversación abierta no se borra sola, y sin nada que quitar devuelve la misma lista", () => {
  const todas = [c("a", 1), c("vieja", 60)];
  assert.deepEqual(sinVencidas(todas, 7, AHORA, "vieja").map((x) => x.id), ["a", "vieja"]);
  const nuevas = [c("a", 1), c("b", 2)];
  assert.equal(sinVencidas(nuevas, 7, AHORA), nuevas);
});

test("grupos por fecha: hoy, ayer, esta semana, este mes y antes; solo salen los que tienen algo", () => {
  assert.equal(grupoDe(AHORA - 60 * 1000, AHORA), "Hoy");
  assert.equal(grupoDe(AHORA - DIA, AHORA), "Ayer");
  assert.equal(grupoDe(AHORA - 4 * DIA, AHORA), "Esta semana");
  assert.equal(grupoDe(AHORA - 20 * DIA, AHORA), "Este mes");
  assert.equal(grupoDe(AHORA - 90 * DIA, AHORA), "Antes");
  const g = porGrupos([c("vieja", 90), c("hoy2", 0.1), c("hoy1", 0)], AHORA);
  assert.deepEqual(g.map((x) => [x.grupo, x.items.map((i) => i.id)]), [["Hoy", ["hoy1", "hoy2"]], ["Antes", ["vieja"]]]);
});

test("buscar: en el título y en lo que se dijo, sin importar acentos ni mayúsculas", () => {
  const lista = [c("a", 1, "Promoción de tortas", "hola"), c("b", 2, "Otra", "noticias de tecnología")];
  assert.deepEqual(buscar(lista, "PROMOCION").map((x) => x.id), ["a"]);
  assert.deepEqual(buscar(lista, "tecnologia").map((x) => x.id), ["b"]);
  assert.equal(buscar(lista, "  "), lista);
  assert.deepEqual(buscar(lista, "nada de esto"), []);
});

test("resumen: lo último que se dijo, en un renglón y recortado", () => {
  const larga = { id: "x", title: "t", updated: AHORA, messages: [{ role: "user", content: "primero" }, { role: "assistant", content: `uno\n\ndos ${"palabra ".repeat(40)}` }, { role: "assistant", content: "  " }] };
  const r = resumenDe(larga, 30);
  assert.ok(r.startsWith("uno dos palabra"));
  assert.ok(r.length <= 30 && r.endsWith("…"));
  assert.equal(resumenDe({ id: "v", title: "t", updated: AHORA, messages: [] }), "");
});

test("texto del borrado automático", () => {
  assert.equal(textoDeBorrado(0), "No borrar");
  assert.equal(textoDeBorrado(15), "A los 15 días");
});
