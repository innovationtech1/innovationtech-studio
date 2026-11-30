import { test } from "node:test";
import assert from "node:assert/strict";
import { IMAGEN_MAXIMA, MENSAJES_POR_DIA, TEXTO_MAXIMO, TIPOS_SOPORTE, etiquetaTipo, limpiarContexto, resumenDe, validarMensaje, validarRespuesta } from "./soporte";

const IMG = "data:image/jpeg;base64," + "A".repeat(500);

test("validarMensaje: una idea con texto", () => {
  const v = validarMensaje({ texto: "  Me gustaría   poder\nprogramar publicaciones ", tipo: "idea" });
  assert.ok(v.ok);
  if (v.ok) assert.deepEqual({ texto: v.texto, tipo: v.tipo, imagen: v.imagen }, { texto: "Me gustaría poder\nprogramar publicaciones", tipo: "idea", imagen: undefined });
});

test("validarMensaje: una captura sola también vale, y sin tipo es un mensaje normal", () => {
  const v = validarMensaje({ imagen: IMG });
  assert.ok(v.ok);
  if (v.ok) assert.deepEqual({ texto: v.texto, tipo: v.tipo, imagen: v.imagen }, { texto: "", tipo: "mensaje", imagen: IMG });
});

test("validarMensaje: vacío, texto demasiado largo o un tipo inventado se arreglan o se rechazan", () => {
  assert.equal(validarMensaje({}).ok, false);
  assert.equal(validarMensaje({ texto: "   " }).ok, false);
  assert.equal(validarMensaje(null).ok, false);
  const largo = validarMensaje({ texto: "x".repeat(TEXTO_MAXIMO + 50) });
  assert.equal(largo.ok, false);
  const raro = validarMensaje({ texto: "hola", tipo: "admin" });
  assert.ok(raro.ok && raro.tipo === "mensaje");
});

test("validarMensaje: solo imágenes de verdad y de tamaño razonable", () => {
  assert.equal(validarMensaje({ imagen: "https://sitio.com/a.jpg" }).ok, false);
  assert.equal(validarMensaje({ imagen: "data:text/html;base64,AAAA" }).ok, false);
  assert.equal(validarMensaje({ texto: "mira", imagen: "data:image/png;base64," + "A".repeat(IMAGEN_MAXIMA) }).ok, false);
});

test("limpiarContexto: guarda solo datos cortos y conocidos de dónde estaba la persona", () => {
  assert.deepEqual(limpiarContexto({ seccion: "editor", pantalla: "390x800", app: "play", idioma: "es", otro: "x", navegador: "N".repeat(400) }), {
    seccion: "editor",
    pantalla: "390x800",
    app: "play",
    idioma: "es",
    navegador: "N".repeat(160),
  });
  assert.deepEqual(limpiarContexto(null), {});
  assert.deepEqual(limpiarContexto({ seccion: 5 }), {});
});

test("validarRespuesta: la respuesta de soporte necesita texto y a quién va", () => {
  assert.deepEqual(validarRespuesta({ negocioId: "n1", texto: " Gracias,  ya lo reviso " }), { ok: true, negocioId: "n1", texto: "Gracias, ya lo reviso" });
  assert.equal(validarRespuesta({ negocioId: "n1", texto: "" }).ok, false);
  assert.equal(validarRespuesta({ texto: "hola" }).ok, false);
});

test("resumenDe: lo que se ve en la lista de conversaciones", () => {
  assert.equal(resumenDe({ texto: "Hola, tengo una idea para los videos que podría servir mucho a los restaurantes de la zona", conImagen: false }).length <= 80, true);
  assert.equal(resumenDe({ texto: "", conImagen: true }), "📷 Imagen");
  assert.equal(resumenDe({ texto: "Mira esto", conImagen: true }), "📷 Mira esto");
});

test("tipos y límites", () => {
  assert.deepEqual([...TIPOS_SOPORTE], ["idea", "problema", "mensaje"]);
  for (const t of TIPOS_SOPORTE) assert.ok(etiquetaTipo(t).length > 3);
  assert.ok(MENSAJES_POR_DIA >= 20);
});
