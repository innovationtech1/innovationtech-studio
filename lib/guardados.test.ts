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
  // La toma va donde las imágenes no tienen nada que ofrecer; el microchip, con su clip; la torta no viene al caso
  assert.deepEqual(r.map((c) => c?.id ?? null), ["i2", "t1", null]);
});

test("pedidas juntas, las tomas entran aunque haya imágenes de sobra que se parezcan", () => {
  const cosas: Candidato[] = [
    ...["a", "b", "c", "d", "e", "f"].map((id): Candidato => ({ id: `i${id}`, tipo: "imagen", texto: "artificial intelligence robot technology future" })),
    ...["1", "2", "3", "4", "5"].map((id): Candidato => ({ id: `t${id}`, tipo: "toma", texto: "the camera slowly pushes in" })),
  ];
  const r = elegirGuardados(Array.from({ length: 4 }, () => "Avances de la inteligencia artificial. robot technology"), cosas);
  assert.deepEqual(r.map((c) => c?.tipo), ["toma", "toma", "toma", "toma"]);
  // Con más clips que tomas, las tomas entran todas y el resto lo llenan las imágenes que sí se parecen
  const largo = elegirGuardados(Array.from({ length: 8 }, () => "Avances de la inteligencia artificial. robot technology"), cosas);
  assert.equal(largo.filter((c) => c?.tipo === "toma").length, 5);
  assert.equal(largo.filter((c) => c?.tipo === "imagen").length, 3);
});

test("sin nada guardado, ningún clip recibe nada", () => {
  assert.deepEqual(elegirGuardados(["a", "b"], []), [null, null]);
});

test("una toma de la que se sabe qué muestra se elige por su contenido, y la que no viene al caso se queda fuera", () => {
  const tomas: Candidato[] = [
    { id: "torta", tipo: "toma", texto: "Tortas Tortuga. close-up of a Mexican torta. the camera slowly pushes in", conocida: true },
    { id: "robot", tipo: "toma", texto: "inteligencia artificial. humanoid robot typing on a laptop. the camera orbits", conocida: true },
    { id: "vieja", tipo: "toma", texto: "the camera slowly pushes in" },
  ];
  const r = elegirGuardados(["Claude y Gemini. humanoid robot assistant with a laptop", "Herramientas de 2026. glowing neural network"], tomas);
  // El robot va con su clip; la toma vieja (sin descripción) llena el otro; la de tortas se sabe que no va
  assert.deepEqual(r.map((c) => c?.id ?? null), ["robot", "vieja"]);
});

test("por su cuenta, NOVA solo pone tomas conocidas que de verdad se parecen", () => {
  const tomas: Candidato[] = [
    { id: "torta", tipo: "toma", texto: "Tortas Tortuga. close-up of a Mexican torta on a table", conocida: true },
    { id: "robot", tipo: "toma", texto: "humanoid robot assistant typing on a laptop", conocida: true },
    { id: "vieja", tipo: "toma", texto: "the camera slowly pushes in" },
  ];
  const r = elegirGuardados(["humanoid robot assistant with a laptop", "city skyline at night"], tomas, { minimoTomas: 0.25 });
  assert.deepEqual(r.map((c) => c?.id ?? null), ["robot", null]);
});

test("solo tomas: si no alcanzan para todos los clips se repiten, nunca la misma dos veces seguidas", () => {
  const tomas: Candidato[] = ["a", "b", "c"].map((id) => ({ id, tipo: "toma", texto: "the camera pushes in" }));
  const r = elegirGuardados(Array.from({ length: 8 }, () => "inteligencia artificial"), [...tomas, { id: "i", tipo: "imagen", texto: "inteligencia artificial robot" }].filter((c) => c.tipo === "toma") as Candidato[], { repetirTomas: true });
  assert.equal(r.every((c) => c?.tipo === "toma"), true);
  assert.equal(r.some((c, i) => i > 0 && c?.id === r[i - 1]?.id), false);
  assert.deepEqual(new Set(r.map((c) => c?.id)).size, 3);
});

test("elegirGuardados: no mete más tomas distintas de las que caben en el video", () => {
  const tomas: Candidato[] = Array.from({ length: 12 }, (_, i) => ({ id: `t:${i}`, tipo: "toma", texto: `robot fabrica ${i}`, conocida: true }));
  const clips = Array.from({ length: 12 }, () => "Robots en la fábrica. robot");
  const r = elegirGuardados(clips, tomas, { maxTomas: 8 });
  assert.equal(new Set(r.filter((x) => x?.tipo === "toma").map((x) => x!.id)).size, 8);
  assert.equal(r.filter((x) => x === null).length, 4);
  // «Solo tomas»: los clips que faltan repiten las 8 que ya entraron, sin sumar otra distinta
  const soloTomas = elegirGuardados(clips, tomas, { maxTomas: 8, repetirTomas: true });
  assert.equal(soloTomas.filter((x) => x === null).length, 0);
  assert.equal(new Set(soloTomas.map((x) => x!.id)).size, 8);
  // Sin lugar para tomas: ninguna
  assert.equal(elegirGuardados(clips, tomas, { maxTomas: 0, repetirTomas: true }).filter((x) => x?.tipo === "toma").length, 0);
});
