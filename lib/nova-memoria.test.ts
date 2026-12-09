import { test } from "node:test";
import assert from "node:assert/strict";
import { compactar, recortar, type MsgIA } from "./nova-memoria";

// n mensajes alternados, empezando por la persona: «u1», «a2», «u3»…
const platica = (n: number): MsgIA[] =>
  Array.from({ length: n }, (_, i) => (i % 2 === 0 ? { role: "user", content: `u${i + 1}` } : { role: "assistant", content: `a${i + 1}` }));

test("recortar: no parte palabras y marca el corte", () => {
  assert.equal(recortar("hola mundo", 50), "hola mundo");
  assert.equal(recortar("uno dos tres cuatro", 10), "uno dos…");
  assert.equal(recortar("  muchos   espacios  ", 50), "muchos espacios");
  assert.equal(recortar("x".repeat(400), 300).length, 301); // una sola palabra larga: corte duro + «…»
});

test("compactar: una plática corta viaja completa, sin idea ni resumen", () => {
  const r = compactar(platica(7));
  assert.equal(r.idea, null);
  assert.deepEqual(r.antes, []);
  assert.equal(r.recientes.length, 7);
});

test("compactar: plática de 40 mensajes conserva la idea del inicio", () => {
  const m = platica(39); // termina en user
  m[0].content = "Quiero una campaña de Navidad para mi taquería";
  const r = compactar(m);
  assert.equal(r.idea, "Quiero una campaña de Navidad para mi taquería");
  assert.equal(r.recientes.length, 7); // 8 daría inicio en assistant: se quita ese
  assert.equal(r.recientes[0].role, "user");
  assert.equal(r.recientes.at(-1)!.content, "u39");
  assert.equal(r.antes.length, 8);
  assert.deepEqual(r.antes.slice(-2), ["u29", "u31"]); // de la más vieja a la más nueva
  assert.ok(r.antes.every((l) => l.length <= 141));
  assert.ok(!r.antes.includes(r.idea!)); // la idea no se repite en el resumen
});

test("compactar: en «Conversar» van 6 recientes", () => {
  const r = compactar(platica(21), { conversar: true });
  assert.ok(r.recientes.length <= 6 && r.recientes[0].role === "user");
});

test("compactar: tamaños", () => {
  const m = platica(21);
  m[0].content = "palabra ".repeat(1000);
  m[18].content = "b".repeat(9000);
  m[20].content = "c".repeat(9000);
  const r = compactar(m);
  assert.ok(r.idea!.length <= 301);
  assert.equal(r.recientes.at(-1)!.content.length, 8000);
  assert.ok(r.recientes.find((x) => x.content.startsWith("b"))!.content.length <= 2001);
});

test("compactar: entradas raras", () => {
  assert.deepEqual(compactar([]), { idea: null, antes: [], recientes: [] });
  assert.equal(compactar(platica(500)).antes.length, 8);
  const solo = compactar([{ role: "user", content: "hola" }]);
  assert.deepEqual(solo.recientes, [{ role: "user", content: "hola" }]);
});

test("compactar: en una plática larguísima la idea sigue siendo el primer mensaje de todos", () => {
  const m = platica(499);
  m[0].content = "Abrir mi panadería en enero";
  assert.equal(compactar(m).idea, "Abrir mi panadería en enero");
});

test("compactar: no cambia los mensajes que recibe", () => {
  const m = platica(21);
  m[18].content = "b".repeat(9000);
  compactar(m);
  assert.equal(m[18].content.length, 9000);
});

test("compactar: la última respuesta de NOVA va completa (los ajustes «hazlo más corto» se aplican a esa pieza)", () => {
  const m = platica(21); // …, a20 (la pieza), u21 («hazlo más formal»)
  m[19].content = "guion ".repeat(1000); // 6,000 letras
  m[17].content = "viejo ".repeat(1000);
  const r = compactar(m);
  assert.equal(r.recientes.at(-2)!.content, m[19].content);
  assert.ok(r.recientes.at(-4)!.content.length <= 2001); // las anteriores sí se acortan
});
