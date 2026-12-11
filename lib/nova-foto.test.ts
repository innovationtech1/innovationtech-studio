import { test } from "node:test";
import assert from "node:assert/strict";
import { OPCIONES_FOTO, PEDIDO_MEJORAR, REGLAS_FOTO, textoAlActuar, accionDeFoto, avisoDeEdicion, ofrecerOpciones, queHacer, sinAcciones } from "./nova-foto";
import { clasificarEdicion } from "./editar-ia";

test("accionDeFoto: lee cada acción", () => {
  assert.deepEqual(accionDeFoto("Va, la adapto.\nEDITAR FOTO: pon un fondo navideño con luces"), { tipo: "editar", pedido: "pon un fondo navideño con luces" });
  assert.deepEqual(accionDeFoto("Listo.\n**MEJORAR FOTO**"), { tipo: "mejorar" });
  assert.deepEqual(accionDeFoto("Te hago una nueva.\n- IDEA CON FOTO: Mexican torta sandwich on a festive table"), { tipo: "idea", prompt: "Mexican torta sandwich on a festive table" });
  assert.equal(accionDeFoto("Puedo adaptarla o mejorarla, ¿qué prefieres?"), null);
  assert.equal(accionDeFoto("EDITAR FOTO: a"), null);
});

test("accionDeFoto: solo la primera acción cuenta", () => {
  assert.deepEqual(accionDeFoto("MEJORAR FOTO\nEDITAR FOTO: quita la servilleta"), { tipo: "mejorar" });
  assert.deepEqual(accionDeFoto("EDITAR FOTO: quita la servilleta\nIDEA CON FOTO: a new scene"), { tipo: "editar", pedido: "quita la servilleta" });
});

test("accionDeFoto: una frase que solo menciona «mejorar foto» no es una acción", () => {
  assert.equal(accionDeFoto("Si quieres puedo mejorar foto y fondo."), null);
  assert.equal(accionDeFoto("MEJORAR FOTO de producto es buena idea"), null);
});

test("accionDeFoto: el pedido se limpia y tiene tope", () => {
  assert.deepEqual(accionDeFoto("EDITAR FOTO: **pon nieve**  "), { tipo: "editar", pedido: "pon nieve" });
  const a = accionDeFoto(`IDEA CON FOTO: ${"x".repeat(900)}`);
  assert.ok(a?.tipo === "idea" && a.prompt.length === 600);
});

test("sinAcciones: la etiqueta nunca se ve, ni entera ni a medias", () => {
  assert.equal(sinAcciones("Va, la adapto.\nEDITAR FOTO: pon un fondo navideño"), "Va, la adapto.");
  assert.equal(sinAcciones("Va, la adapto.\nEDITAR FO"), "Va, la adapto.");
  assert.equal(sinAcciones("Va.\nIDEA CON"), "Va.");
  assert.equal(sinAcciones("Listo.\nMEJORAR FOTO"), "Listo.");
  assert.equal(sinAcciones("Te la creo.\nCREAR IMAGEN: a torta"), "Te la creo.");
  assert.equal(sinAcciones("EDITA tu foto cuando quieras"), "EDITA tu foto cuando quieras"); // una frase normal no se toca
  assert.equal(sinAcciones("Tu IDEA me gusta"), "Tu IDEA me gusta");
});

test("ofrecerOpciones: solo tras un mensaje con foto, ya terminado, sin acción y con referencia", () => {
  const base = { mensajeTraeFoto: true, respuesta: "Se ve rica; la luz está algo oscura.", escribiendo: false, hayReferencia: true };
  assert.equal(ofrecerOpciones(base), true);
  assert.equal(ofrecerOpciones({ ...base, mensajeTraeFoto: false }), false);
  assert.equal(ofrecerOpciones({ ...base, escribiendo: true }), false);
  assert.equal(ofrecerOpciones({ ...base, hayReferencia: false }), false);
  assert.equal(ofrecerOpciones({ ...base, respuesta: "" }), false);
  assert.equal(ofrecerOpciones({ ...base, respuesta: "Va.\nMEJORAR FOTO" }), false);
  assert.equal(ofrecerOpciones({ ...base, respuesta: "Va.\nCREAR IMAGEN: a torta" }), false);
});

test("queHacer: sin foto completa no se ejecuta ni se cobra", () => {
  assert.equal(queHacer({ tipo: "mejorar" }, true), "ejecutar");
  assert.equal(queHacer({ tipo: "mejorar" }, false), "pedir-foto");
  assert.equal(queHacer(null, true), "nada");
  assert.equal(queHacer(null, false), "nada");
});

test("avisoDeEdicion: una foto que ya es buena no es un error", () => {
  assert.deepEqual(avisoDeEdicion("YA_BUENA", "Tu foto ya tiene buena calidad: mejorarla no cambiaría nada."), { texto: "Tu foto ya tiene buena calidad: mejorarla no cambiaría nada.", reintentar: false });
  assert.deepEqual(avisoDeEdicion(undefined, undefined), { texto: "No pude editar la foto en este momento.", reintentar: true });
  assert.deepEqual(avisoDeEdicion("OTRO", "El filtro de seguridad bloqueó este cambio."), { texto: "El filtro de seguridad bloqueó este cambio.", reintentar: true });
});

test("las opciones: tres botones; «Mejorar calidad» actúa directo y su pedido lo entiende el editor como mejora", () => {
  assert.deepEqual(OPCIONES_FOTO.map((o) => o.etiqueta), ["Adaptarla", "Mejorar calidad", "Idea nueva"]);
  assert.equal(OPCIONES_FOTO[1].mensaje, undefined);
  assert.ok(OPCIONES_FOTO[0].mensaje && OPCIONES_FOTO[2].mensaje);
  assert.equal(clasificarEdicion(PEDIDO_MEJORAR), "mejorar");
});

test("REGLAS_FOTO: las tres acciones, el costo, no gastar sin que lo pidan y conservar el logo editando", () => {
  for (const r of [/EDITAR FOTO:/, /MEJORAR FOTO/, /IDEA CON FOTO:/, /1 imagen/, /no ejecutes ninguna hasta que la persona lo pida/, /logotipo/, /Nunca digas que ya quedó/]) assert.match(REGLAS_FOTO, r);
});

// 9 dic 2026: Hector mandó la foto sola y NOVA la rediseñó sin preguntar (gastó 1 imagen). Candado en el código:
// con la foto sola nunca se ejecuta nada, diga lo que diga el modelo; se muestran las opciones.
test("queHacer: con la foto sola nunca se ejecuta; se ofrecen las opciones", () => {
  assert.equal(queHacer({ tipo: "editar", pedido: "rediséñala" }, true, true), "ofrecer");
  assert.equal(queHacer({ tipo: "mejorar" }, false, true), "ofrecer");
  assert.equal(queHacer(null, true, true), "nada");
  assert.equal(queHacer({ tipo: "editar", pedido: "hazla navideña" }, true, false), "ejecutar"); // con contexto, directo
});

// 10 dic 2026 (ejecución directa): al crear o editar una imagen, NOVA no repite ni describe: solo confirma en corto
test("textoAlActuar: cuando NOVA actúa, lo que se ve es una confirmación corta, diga lo que diga el modelo", () => {
  const largo = "Claro, voy a crear una imagen de una torta de jamón navideña con luces, un fondo cálido y…";
  assert.equal(textoAlActuar(largo, "crear"), "Va, la estoy creando.");
  assert.equal(textoAlActuar(largo, "editar"), "Va, trabajo en tu foto.");
  assert.equal(textoAlActuar("", "crear"), "Va, la estoy creando.");
});

test("REGLAS_FOTO: al actuar, sin descripciones previas", () => {
  assert.match(REGLAS_FOTO, /no repitas lo que pidió ni describas lo que vas a hacer/);
  assert.doesNotMatch(REGLAS_FOTO, /di en una frase qué vas a hacer/);
});
