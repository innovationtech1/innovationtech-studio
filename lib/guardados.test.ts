import { test } from "node:test";
import assert from "node:assert/strict";
import { elegirGuardados, palabrasClave, parecido, type Candidato } from "./guardados";

test("las palabras clave ignoran acentos, plurales y palabras vacías", () => {
  assert.deepEqual([...palabrasClave("Los Tacos de la Promoción")], ["taco", "promocion"]);
  assert.equal(parecido(palabrasClave("robot humanoide en una fábrica"), palabrasClave("fabrica con robots")), 1 / Math.sqrt(3 * 2) * 2);
  assert.equal(parecido(palabrasClave(""), palabrasClave("robot")), 0);
});

test("cada clip recibe la toma guardada que más se le parece, sin repetir", () => {
  const tomas: Candidato[] = [
    { id: "a", tipo: "toma", texto: "a chef cooking tacos in a kitchen" },
    { id: "b", tipo: "toma", texto: "a humanoid robot in a factory" },
  ];
  const r = elegirGuardados(["Robots en la fábrica. humanoid robot working in a modern factory", "Cocina mexicana. chef preparing tacos"], tomas);
  assert.deepEqual(r.map((c) => c?.id), ["b", "a"]);
});

test("las tomas se usan aunque no se parezcan; las imágenes solo si tienen que ver", () => {
  const cosas: Candidato[] = [
    { id: "t1", tipo: "toma", texto: "the camera slowly pushes in" },
    { id: "i1", tipo: "imagen", texto: "close-up of a Mexican torta on a wooden table" },
    { id: "i2", tipo: "imagen", texto: "glowing microchip on a circuit board" },
  ];
  const r = elegirGuardados(["Inteligencia artificial. glowing AI microchip", "El futuro. city skyline at night", "Datos. server room"], cosas);
  // La toma entra en el primer clip libre; el microchip va con su clip; la torta no viene al caso y no se usa
  assert.deepEqual(r.map((c) => c?.id ?? null).sort(), ["i2", "t1", null].sort());
  assert.equal(r.some((c) => c?.id === "i1"), false);
});

test("sin nada guardado, ningún clip recibe nada", () => {
  assert.deepEqual(elegirGuardados(["a", "b"], []), [null, null]);
});
