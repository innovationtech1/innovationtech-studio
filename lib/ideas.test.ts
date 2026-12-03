import { test } from "node:test";
import assert from "node:assert/strict";
import { aplicarAgrupacion, continuaciones, encargoDe, leerAgrupacion, ordenarIdeas, promptAgrupar, quitarNegocio, sumarContinuaciones, type Idea } from "./ideas";

const idea = (id: string, titulo: string, negocios: string[], estado: Idea["estado"] = "nueva"): Idea => ({
  id, titulo, resumen: "", estado, creada: 1, actualizada: 1,
  apoyos: negocios.map((n, i) => ({ negocioId: n, mensajeId: `${id}-m${i}` })),
});
const P = [
  { id: "m1", negocioId: "n1", texto: "Quiero plantillas para taquerías" },
  { id: "m2", negocioId: "n2", texto: "Estaría bien tener plantillas de tacos" },
  { id: "m3", negocioId: "n3", texto: "Que se pueda programar la publicación" },
];

test("promptAgrupar numera mensajes e ideas y no manda quién lo escribió", () => {
  const p = promptAgrupar([idea("a", "Programar publicaciones", ["n9"])], P);
  assert.match(p.user, /E1: Programar publicaciones/);
  assert.match(p.user, /1\. Quiero plantillas/);
  assert.doesNotMatch(p.user, /n1|n9|m1/);
});

test("leerAgrupacion entiende el JSON aunque venga con texto alrededor", () => {
  const r = leerAgrupacion('Claro:\n[{"m":1,"nueva":"Plantillas para taquerías","resumen":"Piden plantillas de tacos."},{"m":2,"nueva":"plantillas para taquerias"},{"m":3,"idea":"E1"}]\nListo', 3, 1);
  assert.deepEqual(r.get(1), { titulo: "Plantillas para taquerías", resumen: "Piden plantillas de tacos." });
  assert.deepEqual(r.get(3), { existente: 0 });
});

test("leerAgrupacion ignora números que no existen y respuestas rotas", () => {
  assert.equal(leerAgrupacion("no sé", 3, 1).size, 0);
  const r = leerAgrupacion('[{"m":9,"nueva":"x"},{"m":1,"idea":"E7"},{"m":2,"nueva":""}]', 3, 1);
  assert.equal(r.size, 0);
});

test("aplicarAgrupacion junta las repetidas, suma a una idea que ya existía y no pierde ninguna", () => {
  const antes = [idea("a", "Programar publicaciones", ["n9"], "construir")];
  const asign = leerAgrupacion('[{"m":1,"nueva":"Plantillas para taquerías","resumen":"R"},{"m":2,"nueva":"plantillas para taquerias"},{"m":3,"idea":"E1"}]', 3, 1);
  let k = 0;
  const r = aplicarAgrupacion(antes, P, asign, 50, () => `nueva${++k}`);
  assert.equal(r.length, 2);
  const a = r.find((i) => i.id === "a")!;
  assert.deepEqual(a.apoyos.map((x) => x.negocioId), ["n9", "n3"]);
  assert.equal(a.estado, "construir");
  assert.equal(a.actualizada, 50);
  const n = r.find((i) => i.id === "nueva1")!;
  assert.deepEqual(n.apoyos.map((x) => x.mensajeId), ["m1", "m2"]);
  assert.equal(n.resumen, "R");
});

test("aplicarAgrupacion: lo que la IA no acomodó queda como idea propia con su texto recortado", () => {
  const r = aplicarAgrupacion([], [{ id: "m1", negocioId: "n1", texto: "x".repeat(200) }], new Map(), 5, () => "z");
  assert.equal(r.length, 1);
  assert.ok(r[0].titulo.length <= 80);
  assert.deepEqual(r[0].apoyos, [{ negocioId: "n1", mensajeId: "m1" }]);
});

test("aplicarAgrupacion no cuenta dos veces el mismo mensaje", () => {
  const una = aplicarAgrupacion([], P.slice(0, 1), new Map(), 5, () => "z");
  const dos = aplicarAgrupacion(una, P.slice(0, 1), new Map([[1, { existente: 0 }]]), 6, () => "y");
  assert.equal(dos[0].apoyos.length, 1);
});

test("ordenarIdeas: primero las que vas a construir, luego por cuántos negocios la pidieron; hechas y descartadas al final", () => {
  const r = ordenarIdeas([idea("a", "A", ["n1"]), idea("b", "B", ["n1", "n2", "n2"]), idea("c", "C", ["n1"], "construir"), idea("d", "D", ["n1", "n2", "n3"], "hecha")]);
  assert.deepEqual(r.map((i) => i.id), ["c", "b", "a", "d"]);
});

test("quitarNegocio borra sus apoyos y las ideas que se quedan sin nadie", () => {
  const r = quitarNegocio([idea("a", "A", ["n1"]), idea("b", "B", ["n1", "n2"])], "n1");
  assert.deepEqual(r.map((i) => [i.id, i.apoyos.length]), [["b", 1]]);
});

test("encargoDe arma el texto para pedir la función, con lo que dijeron y sin correos", () => {
  const t = encargoDe({ ...idea("a", "Plantillas para taquerías", ["n1", "n2"]), resumen: "Piden plantillas." }, ["Quiero plantillas", "De tacos"]);
  assert.match(t, /Plantillas para taquerías/);
  assert.match(t, /2 negocios/);
  assert.match(t, /«Quiero plantillas»/);
});

test("leerAgrupacion entiende cuando NOVA dice que un mensaje no es una idea", () => {
  const r = leerAgrupacion('[{"m":1,"basura":true},{"m":2,"nueva":"Plantillas"}]', 2, 0);
  assert.deepEqual(r.get(1), { basura: true });
});

test("lo que NOVA descarta no entra a la lista: queda aparte, descartado por NOVA, y se puede rescatar", () => {
  const r = aplicarAgrupacion([], [{ id: "mx", negocioId: "n1", texto: "Hola estoy haciendo pruebas" }, P[0]], new Map<number, never>([[1, { basura: true } as never], [2, { titulo: "Plantillas", resumen: "" } as never]]), 5, (() => { let k = 0; return () => `z${++k}`; })());
  const basura = r.find((i) => i.apoyos[0].mensajeId === "mx")!;
  assert.equal(basura.estado, "descartada");
  assert.equal(basura.porNova, true);
  assert.equal(basura.titulo, "Hola estoy haciendo pruebas");
  assert.equal(r.find((i) => i.titulo === "Plantillas")!.estado, "nueva");
});

test("promptAgrupar le pide a NOVA separar saludos, pruebas y quejas sin propuesta", () => {
  assert.match(promptAgrupar([], P).system, /"basura": true/);
});

// ---------- Respuestas a la pregunta de NOVA ----------
const hilo = (...x: [de: "cliente" | "nova" | "soporte", texto: string, tipo?: "idea" | "problema" | "mensaje"][]) =>
  x.map(([de, texto, tipo], i) => ({ id: `h${i}`, negocioId: "n1", de, autor: de, texto, tipo: tipo ?? (de === "cliente" ? "idea" : "mensaje"), conImagen: false, fecha: i }) as never);

test("continuaciones: lo que el cliente contesta a una pregunta de NOVA es parte de la misma idea", () => {
  const c = continuaciones(hilo(["cliente", "Quiero programar un mes"], ["nova", "¡Excelente! ¿Para qué redes?"], ["cliente", "Facebook, Instagram y YouTube"]));
  assert.deepEqual([...c], [["h2", "h0"]]);
});

test("continuaciones: si NOVA ya no preguntó nada, lo siguiente es una idea nueva", () => {
  const c = continuaciones(hilo(["cliente", "Quiero programar"], ["nova", "¿Para qué redes?"], ["cliente", "Facebook"], ["nova", "Entendido, queda anotada."], ["cliente", "También quiero modo claro"]));
  assert.deepEqual([...c], [["h2", "h0"]]);
});

test("continuaciones: un problema en medio corta el tema, y sin NOVA no hay continuación", () => {
  assert.equal(continuaciones(hilo(["cliente", "Idea A"], ["nova", "¿Para qué?"], ["cliente", "No guarda", "problema"], ["nova", "¿Qué mensaje viste?"], ["cliente", "Idea B"])).size, 0);
  assert.equal(continuaciones(hilo(["cliente", "Idea A"], ["cliente", "Idea B"])).size, 0);
});

test("sumarContinuaciones: la respuesta se suma a la idea de su mensaje original y no cuenta como otro negocio", () => {
  const antes = [idea("a", "Programar", ["n1"])];
  antes[0].apoyos[0].mensajeId = "h0";
  const r = sumarContinuaciones(antes, [{ id: "h2", negocioId: "n1", raizId: "h0" }, { id: "x", negocioId: "n2", raizId: "no-esta" }], 9);
  assert.deepEqual(r[0].apoyos.map((x) => x.mensajeId), ["h0", "h2"]);
  assert.equal(r[0].actualizada, 9);
});
