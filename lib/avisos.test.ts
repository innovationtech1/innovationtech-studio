import { test } from "node:test";
import assert from "node:assert/strict";
import { avisoDeMensaje, validarSuscripcion } from "./avisos";
import type { MensajeSoporte } from "./soporte";

const SUB = { endpoint: "https://fcm.googleapis.com/fcm/send/abc", keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } };
const m = (x: Partial<MensajeSoporte>): MensajeSoporte => ({ id: "m", negocioId: "n1", de: "cliente", autor: "ana@tortas.com", texto: "No guarda el video", tipo: "problema", conImagen: false, fecha: 1, ...x });

test("validarSuscripcion acepta la que da el navegador", () => {
  const r = validarSuscripcion(SUB);
  assert.ok(r.ok && r.endpoint === SUB.endpoint && r.p256dh.length === 87 && r.auth.length === 22);
});

test("validarSuscripcion rechaza direcciones que no son https, llaves raras y cuerpos vacíos", () => {
  assert.equal(validarSuscripcion(null).ok, false);
  assert.equal(validarSuscripcion({ ...SUB, endpoint: "http://x.com/a" }).ok, false);
  assert.equal(validarSuscripcion({ ...SUB, endpoint: "https://localhost/a" }).ok, false);
  assert.equal(validarSuscripcion({ ...SUB, endpoint: "https://10.0.0.5/a" }).ok, false);
  assert.equal(validarSuscripcion({ ...SUB, endpoint: "https://fcm.googleapis.com.malo.com/a" }).ok, false);
  assert.equal(validarSuscripcion({ ...SUB, endpoint: "https://web.push.apple.com/abc" }).ok, true);
  assert.equal(validarSuscripcion({ ...SUB, keys: { p256dh: "con espacios", auth: "a".repeat(22) } }).ok, false);
  assert.equal(validarSuscripcion({ endpoint: SUB.endpoint }).ok, false);
});

test("aviso al administrador: dice qué tipo es y de qué negocio, y abre el panel", () => {
  const a = avisoDeMensaje(m({}), "Tortas Ana");
  assert.equal(a.titulo, "Algo no funciona · Tortas Ana");
  assert.equal(a.cuerpo, "No guarda el video");
  assert.equal(a.url, "/admin");
});

test("aviso al cliente: InnovationTECH respondió y abre «Sugerencias y ayuda»", () => {
  const a = avisoDeMensaje(m({ de: "soporte", tipo: "mensaje", texto: "Ya quedó. ".repeat(40) }), "Tortas Ana");
  assert.equal(a.titulo, "InnovationTECH te respondió");
  assert.ok(a.cuerpo.length <= 140);
  assert.equal(a.url, "/?soporte=1");
});

test("un mensaje con solo imagen avisa «Mandó una imagen»", () => {
  assert.equal(avisoDeMensaje(m({ texto: "", conImagen: true }), "Tortas Ana").cuerpo, "Mandó una imagen.");
});
