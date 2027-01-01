import { test } from "node:test";
import assert from "node:assert/strict";
import { esCambioAlGuion, guionGrafico, ordenConCambio, resumenGuionGrafico, textoGuionGrafico } from "./guion-grafico";
import { MAX_ORDEN } from "./orden";
import type { Accion } from "./director";

const armar: Accion = { tipo: "armar", tema: "tortas", clips: 3, segundosPorFoto: 8, textos: [], imagenes: [], cta: "", guion: "", conIa: true, planos: ["Plano general del puesto al atardecer; la cámara se acerca.", "Manos armando una torta", ""] };
const clips = [
  { caption: "¿Antojo de torta?", tipo: "toma" as const },
  { caption: "Recién hechas", tipo: "foto" as const },
  { caption: "", tipo: "toma" as const },
  { caption: "sobra", tipo: "foto" as const },
];

test("el guion gráfico sale del plan del Director: una escena por clip, con su texto y si gasta toma", () => {
  const g = guionGrafico([armar, { tipo: "generar_ia" }], clips)!;
  assert.deepEqual(g, [
    { n: 1, plano: "Plano general del puesto al atardecer; la cámara se acerca.", texto: "¿Antojo de torta?", toma: true },
    { n: 2, plano: "Manos armando una torta", texto: "Recién hechas", toma: false },
    { n: 3, plano: "", texto: "", toma: true },
  ]);
  assert.equal(guionGrafico([{ tipo: "crear_video" }], clips), null); // un cambio suelto no lleva guion gráfico
});

test("el guion gráfico se escribe en una lista y se dice en una frase", () => {
  const g = guionGrafico([armar], clips)!;
  assert.equal(
    textoGuionGrafico(g),
    "**Guion gráfico** (3 escenas)\n\n1. **Plano general del puesto al atardecer; la cámara se acerca.** · Texto: «¿Antojo de torta?» · *Toma con IA*\n2. **Manos armando una torta.** · Texto: «Recién hechas» · Imagen\n3. *Toma con IA*",
  );
  assert.equal(resumenGuionGrafico(g), "Te dejé el guion gráfico en pantalla: 3 escenas, 2 con toma con IA.");
});

test("un cambio pedido antes de aprobar se suma al pedido original; un video nuevo no", () => {
  assert.equal(esCambioAlGuion("la escena 2, que sea un robot"), true);
  assert.equal(esCambioAlGuion("quita el texto de la última"), true);
  assert.equal(esCambioAlGuion("mejor hazme un video de otra cosa"), false);
  assert.equal(esCambioAlGuion("arma un video nuevo de tacos"), false);
  const o = ordenConCambio("arma un video de tortas con IA y graba el video.", "la escena 2, que sea de noche");
  assert.ok(o.startsWith("arma un video de tortas con IA") && o.endsWith("la escena 2, que sea de noche"));
  assert.ok(ordenConCambio("x".repeat(5000), "cambio").length <= MAX_ORDEN);
  assert.ok(ordenConCambio("x".repeat(5000), "cambio").endsWith("cambio"));
});
