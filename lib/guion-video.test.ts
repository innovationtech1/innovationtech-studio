import { test } from "node:test";
import assert from "node:assert/strict";
import { esInformativo, guionesAEvitar, limpiarGuionVideo, muletillasEn, promptGuionVideo, puntasDeGuion, recordarGuion } from "./guion-video";

test("el guionista pide el largo del video, un gancho sin saludo y no inventar", () => {
  const p = promptGuionVideo({ orden: "video de un minuto que explique qué es la inteligencia artificial general", segundos: 56, ingles: false });
  assert.match(p.system, /unas 129 palabras/);
  assert.match(p.system, /Prohibido empezar saludando/);
  assert.match(p.system, /No inventes cifras/);
  assert.match(p.system, /todavía no existe/);
  assert.match(p.system, /explica el concepto central/); // informativo
  assert.match(p.user, /inteligencia artificial general/);
});

test("un video para vender lleva el desarrollo de venta, no el de explicar", () => {
  assert.equal(esInformativo("promo 2x1 en tortas los martes"), false);
  assert.equal(esInformativo("las noticias más recientes de tecnología"), true);
  const p = promptGuionVideo({ orden: "promo 2x1 en tortas los martes", segundos: 30, ingles: false, marca: "Marca: Tortas Tortuga" });
  assert.match(p.system, /qué ofrece la marca/);
  assert.match(p.system, /Tortas Tortuga/);
});

test("las escenas y los guiones anteriores entran a las instrucciones", () => {
  const p = promptGuionVideo({ orden: "qué son los agentes de IA", segundos: 40, ingles: false, textos: ["¿Qué es un agente?", " "], evitar: "- Bienvenidos a X. / No te pierdas nada." });
  assert.match(p.system, /1\. ¿Qué es un agente\?/);
  assert.doesNotMatch(p.system, /\n2\. \n/);
  assert.match(p.system, /claramente distinta/);
});

test("una respuesta demasiado corta no es un guion; las muletillas se detectan", () => {
  assert.equal(limpiarGuionVideo("Guion: Listo.", 40), "");
  const bueno = "¿Una máquina que aprende cualquier cosa? " + "Eso es la inteligencia artificial general y todavía no existe. ".repeat(6);
  assert.ok(limpiarGuionVideo(bueno, 40).startsWith("¿Una máquina"));
  assert.deepEqual(muletillasEn("Bienvenidos a InnovationTECH. La IA está aquí para quedarse."), ["bienvenidos a", "esta aqui para quedarse"]);
  assert.deepEqual(muletillasEn(bueno), []);
});

test("se recuerdan la primera y la última frase de los tres últimos guiones", () => {
  assert.equal(puntasDeGuion("¿Sabías esto? Dato uno. Comenta abajo."), "¿Sabías esto? / Comenta abajo.");
  let g: string | null = null;
  for (const n of [1, 2, 3, 4]) g = recordarGuion(g, `Inicio ${n}. Medio. Cierre ${n}.`);
  const lista = JSON.parse(g!);
  assert.equal(lista.length, 3);
  assert.equal(lista[0], "Inicio 4. / Cierre 4.");
  assert.match(guionesAEvitar(g), /^- Inicio 4\. \/ Cierre 4\./);
  assert.equal(guionesAEvitar("no es json"), "");
  assert.equal(recordarGuion("no es json", ""), "[]");
});
