import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { MANUAL_STUDIO, PARTES_MANUAL, manualPara, partesPara } from "./nova-manual";

// El manual al 9 dic 2026, con la foto de referencia: no debe cambiar ni una letra sin querer
const LARGO_HOY = 6183;
const HUELLA_HOY = "2658cde1c20bf49556fe4496f74a082111d4c0270092ce88b07f5ec75e7cda9b";

test("MANUAL_STUDIO no cambió ni una letra", () => {
  assert.equal(MANUAL_STUDIO.length, LARGO_HOY);
  assert.equal(createHash("sha256").update(MANUAL_STUDIO).digest("hex"), HUELLA_HOY);
});

test("partesPara: la sección donde está la persona", () => {
  assert.deepEqual(partesPara({ seccion: "Imágenes", pregunta: "hola" }), ["inicio", "imagenes"]);
  assert.deepEqual(partesPara({ seccion: "Videos → Editor avanzado", pregunta: "" }), ["inicio", "videos"]);
  assert.deepEqual(partesPara({ seccion: "Mi marca" }), ["inicio", "galeria"]);
  assert.deepEqual(partesPara({ seccion: "Configuración" }), ["inicio", "galeria"]);
});

test("partesPara: la pregunta trae otras partes (sin acentos, dictado, inglés)", () => {
  assert.deepEqual(partesPara({ seccion: "Imágenes", pregunta: "¿cómo le pongo música?" }), ["inicio", "imagenes", "videos"]);
  assert.deepEqual(partesPara({ seccion: "Textos → Asistente", pregunta: "como quito el fondo" }), ["inicio", "textos", "imagenes"]);
  assert.deepEqual(partesPara({ seccion: "Galería", pregunta: "how do I remove the background" }), ["inicio", "imagenes", "galeria"]);
  assert.deepEqual(partesPara({ seccion: "Editor", pregunta: "quiero guardarlo en drive" }), ["inicio", "editor", "compartir"]);
});

test("partesPara: un problema trae «Si algo falla»", () => {
  assert.deepEqual(partesPara({ seccion: "Videos → Crear video con NOVA", pregunta: "no me deja subir la foto" }), ["inicio", "videos", "fallas"]);
  assert.deepEqual(partesPara({ seccion: "Imágenes", pregunta: "llegué al límite" }), ["inicio", "imagenes", "fallas"]);
});

test("partesPara: sin sección y sin palabra clave, todo", () => {
  assert.equal(partesPara({ pregunta: "¿qué puedes hacer?" }), "todo");
  assert.equal(partesPara({ seccion: "Sección inventada", pregunta: "hola" }), "todo");
});

test("partesPara: una palabra clave dentro de otra palabra no cuenta", () => {
  // «contexto» trae «texto» adentro y «postre» trae «post»: no son la sección de Textos
  assert.deepEqual(partesPara({ seccion: "Imágenes", pregunta: "dame contexto del postre" }), ["inicio", "imagenes"]);
});

test("manualPara: completo cuando es «todo»; por partes con índice cuando no", () => {
  assert.equal(manualPara({ pregunta: "¿qué puedes hacer?" }), MANUAL_STUDIO);
  const m = manualPara({ seccion: "Imágenes", pregunta: "hola" });
  assert.ok(m.includes(PARTES_MANUAL.inicio) && m.includes(PARTES_MANUAL.imagenes));
  assert.ok(!m.includes(PARTES_MANUAL.videos));
  assert.match(m, /No tienes aquí el detalle de: .*Videos/);
  assert.match(m, /sin inventar pasos/);
  assert.ok(m.length < MANUAL_STUDIO.length * 0.5);
});

test("manualPara mínimo (voz): sin coincidencias solo va el inicio", () => {
  assert.equal(manualPara({ pregunta: "cuéntame un chiste", minimo: true }).startsWith(PARTES_MANUAL.inicio), true);
  assert.ok(manualPara({ pregunta: "cuéntame un chiste", minimo: true }).length < 900);
  // en voz, estar en una sección no basta: solo si es duda de uso o un problema
  assert.ok(!manualPara({ seccion: "Imágenes", pregunta: "dame una idea para mi promoción", minimo: true }).includes(PARTES_MANUAL.imagenes));
  assert.ok(manualPara({ seccion: "Imágenes", pregunta: "como le hago aqui", minimo: true }).includes(PARTES_MANUAL.imagenes));
  assert.ok(manualPara({ seccion: "Imágenes", pregunta: "ponle música al video", minimo: true }).includes(PARTES_MANUAL.videos));
});

test("partesPara: dudas comunes desde Textos llegan a su parte", () => {
  const desdeTextos = (pregunta: string) => partesPara({ seccion: "Textos → Asistente", pregunta });
  assert.deepEqual(desdeTextos("¿dónde subo mi logo?"), ["inicio", "textos", "editor", "galeria"]);
  assert.deepEqual(desdeTextos("quiero cambiar la voz"), ["inicio", "textos", "videos"]);
  assert.deepEqual(desdeTextos("ponle subtítulos"), ["inicio", "textos", "videos"]);
});

test("manual: el aviso de la Galería por el ajuste del navegador trae cómo arreglarlo", () => {
  for (const pregunta of ["me sale un aviso de que no se pudo guardar en la galería", "algunos archivos de mi nube no se pudieron copiar", "se borra mi galería al cerrar Chrome"]) {
    const m = manualPara({ pregunta, minimo: true });
    assert.match(m, /chrome:\/\/settings\/content\/siteData/, pregunta);
    assert.match(m, /Nunca le digas que borre los datos del sitio/, pregunta);
  }
});
