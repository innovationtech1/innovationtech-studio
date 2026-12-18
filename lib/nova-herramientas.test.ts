import { test } from "node:test";
import assert from "node:assert/strict";
import { HERRAMIENTAS_RESPALDO, herramientaPedida, herramientasPara, mensajeResultado, MAX_RESULTADO, reglaHerramientas, sinHerramienta } from "./nova-herramientas";
import { HERRAMIENTAS_LIVE } from "./nova-live";
import { instruccionesNova } from "./nova";
import { sinAcciones } from "./nova-foto";

test("una sola caja: toda herramienta del respaldo existe en el cerebro en vivo", () => {
  const vivas = HERRAMIENTAS_LIVE.map((h) => h.name);
  for (const n of Object.keys(HERRAMIENTAS_RESPALDO)) assert.ok(vivas.includes(n), n);
});

test("herramientasPara: solo las que tocan a la pregunta", () => {
  assert.deepEqual(herramientasPara("¿Cómo está el clima hoy?"), ["dar_clima"]);
  assert.deepEqual(herramientasPara("va a llover mañana en Houston?"), ["dar_clima"]);
  assert.deepEqual(herramientasPara("What's the weather like?"), ["dar_clima"]);
  assert.deepEqual(herramientasPara("empecemos de cero"), ["nueva_conversacion"]);
  assert.deepEqual(herramientasPara("ábreme la galería"), ["abrir_seccion"]);
  assert.deepEqual(herramientasPara("escríbeme un post para mi taquería"), []);
  assert.deepEqual(herramientasPara(undefined), []);
});

test("reglaHerramientas: explica la línea y describe solo las herramientas que tocan", () => {
  assert.equal(reglaHerramientas("escríbeme un post"), "");
  const r = reglaHerramientas("¿qué temperatura hay?");
  assert.match(r, /USAR HERRAMIENTA: nombre/);
  assert.match(r, /- dar_clima:/);
  assert.match(r, /"latitud"/);
  assert.doesNotMatch(r, /nueva_conversacion/);
  assert.match(reglaHerramientas("empezar de cero"), /Sin datos: \{\}/);
});

test("las instrucciones del respaldo llevan la regla solo cuando la pregunta lo pide", () => {
  const cuenta = null;
  assert.match(instruccionesNova({ english: false, cuenta, pregunta: "¿cómo está el clima?" }), /## Herramientas de Studio/);
  assert.doesNotMatch(instruccionesNova({ english: false, cuenta, pregunta: "escríbeme un post" }), /## Herramientas de Studio/);
  assert.doesNotMatch(instruccionesNova({ english: false, cuenta }), /## Herramientas de Studio/);
});

test("herramientaPedida: lee nombre y datos, tolera adornos y JSON roto, e ignora lo que no es del respaldo", () => {
  assert.deepEqual(herramientaPedida('Va.\nUSAR HERRAMIENTA: dar_clima {"latitud": 29.42, "longitud": -98.49}'), { nombre: "dar_clima", args: { latitud: 29.42, longitud: -98.49 } });
  assert.deepEqual(herramientaPedida("Va.\n**USAR HERRAMIENTA:** dar_clima {}"), { nombre: "dar_clima", args: {} });
  assert.deepEqual(herramientaPedida("USAR HERRAMIENTA: nueva_conversacion"), { nombre: "nueva_conversacion", args: {} });
  assert.deepEqual(herramientaPedida("USAR HERRAMIENTA: dar_clima {latitud: mal}"), { nombre: "dar_clima", args: {} });
  assert.deepEqual(herramientaPedida('USAR HERRAMIENTA: dar_clima [1,2]'), { nombre: "dar_clima", args: {} });
  assert.equal(herramientaPedida('USAR HERRAMIENTA: crear_video {"pedido": "x"}'), null);
  assert.equal(herramientaPedida("USAR HERRAMIENTA: borrar_todo {}"), null);
  assert.equal(herramientaPedida("Puedo usar una herramienta para el clima."), null);
});

test("sinHerramienta: quita la línea, también a medias mientras llega; sinAcciones ya la quita", () => {
  assert.equal(sinHerramienta('Va.\nUSAR HERRAMIENTA: dar_clima {"latitud": 1}'), "Va.");
  assert.equal(sinHerramienta("Va.\nUSAR HERRA"), "Va.");
  assert.equal(sinHerramienta("USAR HERRAMIENTA: dar_clima {}"), "");
  assert.equal(sinHerramienta("USA más color en el logo"), "USA más color en el logo");
  assert.equal(sinAcciones("Va.\nUSAR HERRAMIENTA: dar_clima {}"), "Va.");
  assert.equal(sinAcciones("Va.\nUSAR HERRAMI"), "Va.");
});

test("mensajeResultado: empieza con [Studio], trae los datos con tope y pide no repetir", () => {
  const m = mensajeResultado("dar_clima", { ok: true, clima: { lugar: "San Antonio, TX" } });
  assert.ok(m.startsWith("[Studio] Resultado de dar_clima: "));
  assert.match(m, /San Antonio, TX/);
  assert.match(m, /No uses la herramienta otra vez/);
  assert.ok(mensajeResultado("x", { t: "a".repeat(9000) }).length < MAX_RESULTADO + 300);
});
