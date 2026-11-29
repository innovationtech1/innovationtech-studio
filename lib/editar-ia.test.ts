import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AVISO_FINA,
  EJEMPLOS_EDICION,
  costoEnImagenes,
  entradaFal,
  factorDeMejora,
  imagenDeFal,
  ladoDeEnvio,
  LADO_EDITAR,
  clasificarEdicion,
  formatoDeExtension,
  instruccionEdicion,
  limpiarPedido,
  mensajeNovaEdicion,
  planDeEdicion,
  tamanoSalida,
  validarEdicion,
} from "./editar-ia";

const FOTO = "data:image/jpeg;base64," + "A".repeat(200);

test("LADO_EDITAR: la foto viaja por debajo de 512, el límite del modelo", () => {
  assert.ok(LADO_EDITAR < 512);
});

test("limpiarPedido: quita espacios de sobra, saltos de línea y corta lo muy largo", () => {
  assert.equal(limpiarPedido("  quita   la\n servilleta  "), "quita la servilleta");
  assert.equal(limpiarPedido(null), "");
  assert.equal(limpiarPedido(42), "");
  assert.equal(limpiarPedido("x".repeat(900)).length, 300);
});

test("clasificarEdicion: borrar", () => {
  for (const t of ["Quita la servilleta de la mesa", "borra el letrero", "elimina a la persona del fondo", "remove the cup"])
    assert.equal(clasificarEdicion(t), "borrar", t);
});

test("clasificarEdicion: extender", () => {
  for (const t of ["Hazla vertical para historia", "extiende la imagen a los lados", "amplía el fondo", "ponla en formato cuadrado", "make it vertical", "necesito más espacio arriba"])
    assert.equal(clasificarEdicion(t), "extender", t);
});

test("clasificarEdicion: mejorar", () => {
  for (const t of ["Mejora la calidad", "hazla más nítida", "se ve pixelada, arréglala", "improve the quality", "upscale"])
    assert.equal(clasificarEdicion(t), "mejorar", t);
});

test("clasificarEdicion: todo lo demás es cambiar", () => {
  for (const t of ["Pon el fondo de una playa", "cambia el mantel a rojo", "que sea de noche", ""])
    assert.equal(clasificarEdicion(t), "cambiar", t);
});

test("formatoDeExtension: lee el formato pedido", () => {
  assert.equal(formatoDeExtension("hazla vertical para historia", 1200, 800), "9:16");
  assert.equal(formatoDeExtension("para un reel", 1200, 800), "9:16");
  assert.equal(formatoDeExtension("ponla cuadrada", 1200, 800), "1:1");
  assert.equal(formatoDeExtension("hazla horizontal", 800, 1200), "16:9");
  assert.equal(formatoDeExtension("para youtube", 800, 1200), "16:9");
  assert.equal(formatoDeExtension("para el feed de instagram", 1200, 800), "4:5");
});

test("formatoDeExtension: sin formato dicho, vertical; y si ya es muy vertical, cuadrada", () => {
  assert.equal(formatoDeExtension("extiende el fondo", 1200, 800), "9:16");
  assert.equal(formatoDeExtension("extiende el fondo", 1000, 1000), "9:16");
  assert.equal(formatoDeExtension("extiende el fondo", 720, 1280), "1:1");
});

test("tamanoSalida: conserva la proporción, en múltiplos de 16 y dentro de lo que acepta el modelo", () => {
  const [w, h] = tamanoSalida(4000, 3000);
  assert.equal(w % 16, 0);
  assert.equal(h % 16, 0);
  assert.equal(Math.max(w, h), 1344);
  assert.ok(Math.abs(w / h - 4 / 3) < 0.03);
  assert.deepEqual(tamanoSalida(1000, 1000), [1008, 1008]);
});

test("tamanoSalida: una foto chica sube a un tamaño usable y una muy alargada no baja de 256", () => {
  const [w, h] = tamanoSalida(300, 200);
  assert.equal(Math.max(w, h), 768);
  const [a, b] = tamanoSalida(3000, 300);
  assert.equal(a, 1344);
  assert.equal(b, 256);
});

test("tamanoSalida: medidas que no sirven dan un cuadrado", () => {
  assert.deepEqual(tamanoSalida(0, 0), [1024, 1024]);
  assert.deepEqual(tamanoSalida(NaN, 100), [1024, 1024]);
});

test("planDeEdicion: cambiar y borrar conservan la proporción de la foto", () => {
  const p = planDeEdicion("quita la servilleta", 1600, 1200);
  assert.equal(p.tipo, "borrar");
  assert.equal(p.formato, undefined);
  assert.deepEqual([p.ancho, p.alto], tamanoSalida(1600, 1200));
});

test("planDeEdicion: extender usa el tamaño del formato pedido", () => {
  const p = planDeEdicion("hazla vertical para historia", 1600, 1200);
  assert.equal(p.tipo, "extender");
  assert.equal(p.formato, "9:16");
  assert.deepEqual([p.ancho, p.alto], [768, 1344]);
});

test("instruccionEdicion: lleva el pedido tal cual y pide no tocar lo demás", () => {
  const t = instruccionEdicion("cambiar", "pon el fondo de una playa");
  assert.match(t, /pon el fondo de una playa/);
  assert.match(t, /keep/i);
  assert.ok(t.length <= 2048);
});

test("instruccionEdicion: al extender pide continuar el fondo sin cambiar lo principal ni agregar texto", () => {
  const t = instruccionEdicion("extender", "hazla vertical");
  assert.match(t, /extend/i);
  assert.match(t, /text/i);
});

test("instruccionEdicion: al borrar pide rellenar con el fondo", () => {
  assert.match(instruccionEdicion("borrar", "quita la servilleta"), /remove/i);
});

test("validarEdicion: acepta una foto y un pedido", () => {
  const v = validarEdicion({ foto: FOTO, pedido: " quita  el vaso ", ancho: 1600, alto: 1200 });
  assert.ok(v.ok);
  if (v.ok) {
    assert.equal(v.pedido, "quita el vaso");
    assert.equal(v.plan.tipo, "borrar");
    assert.equal(v.foto, FOTO);
  }
});

test("validarEdicion: sin foto, sin pedido o con algo que no es imagen, explica qué falta", () => {
  for (const cuerpo of [null, {}, { foto: FOTO }, { foto: FOTO, pedido: "   " }, { foto: "https://x.com/a.jpg", pedido: "quita" }, { foto: "data:text/html;base64,AAAA", pedido: "quita" }]) {
    const v = validarEdicion(cuerpo);
    assert.equal(v.ok, false);
    if (!v.ok) assert.ok(v.error.length > 5);
  }
});

test("validarEdicion: una foto demasiado pesada se rechaza antes de gastar", () => {
  const v = validarEdicion({ foto: "data:image/jpeg;base64," + "A".repeat(1_500_000), pedido: "quita el vaso" });
  assert.equal(v.ok, false);
});

test("validarEdicion: «mejorar la calidad» se acepta en una foto chica", () => {
  const v = validarEdicion({ foto: FOTO, pedido: "mejora la calidad", ancho: 800, alto: 600 });
  assert.ok(v.ok);
  if (v.ok) {
    assert.equal(v.plan.tipo, "mejorar");
    assert.equal(v.motor, "calidad");
  }
});

test("validarEdicion: una foto que ya es grande no se manda a mejorar y lo dice sin gastar", () => {
  const v = validarEdicion({ foto: FOTO, pedido: "mejora la calidad", ancho: 3000, alto: 2000 });
  assert.equal(v.ok, false);
  if (!v.ok) {
    assert.equal(v.codigo, "YA_BUENA");
    assert.match(v.error, /buena/i);
  }
});

test("validarEdicion: el motor es rápido salvo que se pida la edición fina", () => {
  const r = validarEdicion({ foto: FOTO, pedido: "quita el vaso", ancho: 800, alto: 600 });
  const f = validarEdicion({ foto: FOTO, pedido: "quita el vaso", ancho: 800, alto: 600, fina: true });
  assert.ok(r.ok && f.ok);
  if (r.ok && f.ok) {
    assert.equal(r.motor, "rapida");
    assert.equal(f.motor, "fina");
  }
});

test("validarEdicion: la foto para fal puede pesar más que la de Cloudflare, pero también tiene tope", () => {
  const mediana = "data:image/jpeg;base64," + "A".repeat(1_500_000);
  assert.equal(validarEdicion({ foto: mediana, pedido: "quita el vaso", fina: true }).ok, true);
  assert.equal(validarEdicion({ foto: mediana, pedido: "mejora la calidad", ancho: 900, alto: 900 }).ok, true);
  assert.equal(validarEdicion({ foto: "data:image/jpeg;base64," + "A".repeat(3_600_000), pedido: "quita el vaso", fina: true }).ok, false);
});

test("ladoDeEnvio: chica para Cloudflare, mediana para la edición fina y más grande para mejorar", () => {
  assert.equal(ladoDeEnvio("rapida"), LADO_EDITAR);
  assert.equal(ladoDeEnvio("fina"), 1024);
  assert.equal(ladoDeEnvio("calidad"), 1280);
});

test("costoEnImagenes: la edición fina cuenta doble", () => {
  assert.equal(costoEnImagenes("rapida"), 1);
  assert.equal(costoEnImagenes("calidad"), 1);
  assert.equal(costoEnImagenes("fina"), 2);
});

test("factorDeMejora: duplica, sin pasar de 2048 px en el lado largo", () => {
  assert.equal(factorDeMejora(800, 600), 2);
  assert.equal(factorDeMejora(1024, 1024), 2);
  assert.equal(factorDeMejora(1700, 900), 1.6); // viaja a 1280 → 2048
  assert.equal(factorDeMejora(0, 0), 2);
});

test("entradaFal: mejorar la calidad usa el agrandador con el factor calculado", () => {
  const v = validarEdicion({ foto: FOTO, pedido: "mejora la calidad", ancho: 800, alto: 600 });
  assert.ok(v.ok);
  if (!v.ok) return;
  const e = entradaFal(v, 800, 600);
  assert.equal(e.modelo, "fal-ai/seedvr/upscale/image");
  assert.deepEqual(e.input, { image_url: FOTO, upscale_mode: "factor", upscale_factor: 2, output_format: "jpg" });
});

test("entradaFal: la edición fina manda la foto, la instrucción y el tamaño del plan", () => {
  const v = validarEdicion({ foto: FOTO, pedido: "quita el vaso", ancho: 1600, alto: 1200, fina: true });
  assert.ok(v.ok);
  if (!v.ok) return;
  const e = entradaFal(v, 1600, 1200);
  assert.equal(e.modelo, "fal-ai/flux-2/klein/4b/edit");
  assert.deepEqual(e.input.image_urls, [FOTO]);
  assert.deepEqual(e.input.image_size, { width: v.plan.ancho, height: v.plan.alto });
  assert.match(String(e.input.prompt), /quita el vaso/);
  assert.equal(e.input.output_format, "jpeg");
  assert.equal(e.input.num_images, 1);
});

test("imagenDeFal: encuentra la imagen en las dos formas de respuesta", () => {
  assert.deepEqual(imagenDeFal({ images: [{ url: "https://v3.fal.media/a.jpg" }], has_nsfw_concepts: [false] }), { url: "https://v3.fal.media/a.jpg" });
  assert.deepEqual(imagenDeFal({ image: { url: "https://v3.fal.media/b.jpg" } }), { url: "https://v3.fal.media/b.jpg" });
});

test("imagenDeFal: una imagen bloqueada por el filtro o una respuesta sin imagen no sirve", () => {
  assert.deepEqual(imagenDeFal({ images: [{ url: "https://v3.fal.media/a.jpg" }], has_nsfw_concepts: [true] }), { bloqueada: true });
  assert.equal(imagenDeFal({}), null);
  assert.equal(imagenDeFal(null), null);
  assert.equal(imagenDeFal({ image: { url: "http://sin-candado/a.jpg" } }), null);
});

test("validarEdicion: sin medidas usa un cuadrado", () => {
  const v = validarEdicion({ foto: FOTO, pedido: "cambia el color" });
  assert.ok(v.ok);
  if (v.ok) assert.deepEqual([v.plan.ancho, v.plan.alto], [1024, 1024]);
});

test("EJEMPLOS_EDICION: pocos y uno de cada tipo", () => {
  assert.ok(EJEMPLOS_EDICION.length >= 3 && EJEMPLOS_EDICION.length <= 5);
  assert.deepEqual(new Set(EJEMPLOS_EDICION.map(clasificarEdicion)), new Set(["borrar", "cambiar", "extender", "mejorar"]));
});

test("mensajeNovaEdicion: guía cada momento", () => {
  assert.match(mensajeNovaEdicion({ paso: "pedir" }), /dime/i);
  assert.match(mensajeNovaEdicion({ paso: "trabajando", tipo: "borrar" }), /borr|quit/i);
  assert.match(mensajeNovaEdicion({ paso: "trabajando", tipo: "extender" }), /extend/i);
  assert.match(mensajeNovaEdicion({ paso: "trabajando", tipo: "mejorar" }), /calidad/i);
  assert.match(mensajeNovaEdicion({ paso: "trabajando", tipo: "cambiar", lento: true }), /tard/i);
  assert.match(mensajeNovaEdicion({ paso: "listo", motor: "rapida" }), /antes/i);
  assert.match(mensajeNovaEdicion({ paso: "listo", motor: "rapida" }), /edición fina/i);
  assert.doesNotMatch(mensajeNovaEdicion({ paso: "listo", motor: "fina" }), /edición fina/i);
  assert.doesNotMatch(mensajeNovaEdicion({ paso: "listo", motor: "calidad" }), /edición fina/i);
  assert.match(mensajeNovaEdicion({ paso: "error", error: "Se acabaron tus imágenes." }), /Se acabaron tus imágenes/);
  assert.equal(mensajeNovaEdicion({ paso: "aviso", texto: "Tu foto ya tiene buena calidad." }), "Tu foto ya tiene buena calidad.");
});

test("AVISO_FINA: dice que cuenta como 2 imágenes", () => {
  assert.match(AVISO_FINA, /2 imágenes/);
});
