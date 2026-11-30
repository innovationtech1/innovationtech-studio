import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryStore } from "./account-store-memory";
import { NOVA_POR_DIA, PAUSA_POR_PERSONA, type MensajeSoporte } from "./soporte";
import { debeResponderNova, limpiarRespuesta, promptSoporte } from "./soporte-nova";
import { enviarCliente, hiloCliente, responder, responderNova } from "./soporte-api";

const ADMIN = { uid: "adm", email: "dueno@ejemplo.com", emailVerified: true };
const ANA = { uid: "u1", email: "ana@tortas.com", emailVerified: true };
const m = (de: MensajeSoporte["de"], texto: string, fecha: number, x: Partial<MensajeSoporte> = {}): MensajeSoporte => ({ id: `m${fecha}`, negocioId: "n1", de, autor: de, texto, tipo: de === "cliente" ? "idea" : "mensaje", conImagen: false, fecha, ...x });
const MIN = 60_000;
const tienda = () =>
  memoryStore({
    usuarios: [{ uid: "u1", email: ANA.email, negocioId: "n1", rol: "dueno", creado: 1 }],
    negocios: [{ id: "n1", nombre: "Tortas Ana", duenoUid: "u1", miembros: ["u1"], plan: "pro", estado: "activo", origen: "manual", creado: 1 }],
  } as never);
async function conAdmin<T>(fn: () => Promise<T>): Promise<T> {
  const antes = process.env.STUDIO_ADMIN_EMAILS;
  process.env.STUDIO_ADMIN_EMAILS = ADMIN.email;
  try {
    return await fn();
  } finally {
    if (antes === undefined) delete process.env.STUDIO_ADMIN_EMAILS;
    else process.env.STUDIO_ADMIN_EMAILS = antes;
  }
}

test("NOVA responde cuando lo último es del cliente", () => {
  assert.equal(debeResponderNova([m("cliente", "Quiero plantillas", 10 * MIN)], 11 * MIN), true);
  assert.equal(debeResponderNova([], 1), false);
  assert.equal(debeResponderNova([m("cliente", "a", 1), m("nova", "b", 2)], 3), false);
});

test("NOVA se calla si una persona de InnovationTECH contestó hace poco, y vuelve después", () => {
  const charla = [m("cliente", "a", 0), m("soporte", "Hola, soy Hector", 5 * MIN), m("cliente", "gracias", 6 * MIN)];
  assert.equal(debeResponderNova(charla, 7 * MIN), false);
  assert.equal(debeResponderNova(charla, 5 * MIN + PAUSA_POR_PERSONA + 1), true);
});

test("NOVA tiene un tope de respuestas al día por negocio", () => {
  const charla: MensajeSoporte[] = [];
  for (let i = 0; i < NOVA_POR_DIA; i++) charla.push(m("cliente", "x", i * 2), m("nova", "y", i * 2 + 1));
  charla.push(m("cliente", "otra", 1000));
  assert.equal(debeResponderNova(charla, 1001), false);
});

test("promptSoporte: pregunta para qué sirve la idea, no promete construirla, usa el manual y no manda el correo", () => {
  const p = promptSoporte([m("cliente", "Quiero programar publicaciones", 1, { autor: "ana@tortas.com" })], "MANUAL-DE-PRUEBA");
  assert.match(p.system, /para qué/i);
  assert.match(p.system, /no prometas/i);
  assert.match(p.system, /MANUAL-DE-PRUEBA/);
  assert.match(p.user, /\[Idea para mejorar\] Quiero programar publicaciones/);
  assert.doesNotMatch(p.user + p.system, /ana@tortas\.com/);
});

test("promptSoporte avisa cuando el mensaje trae una imagen que NOVA no puede ver", () => {
  assert.match(promptSoporte([m("cliente", "", 1, { conImagen: true, tipo: "problema" })], "M").user, /imagen/);
});

test("limpiarRespuesta quita adornos y recorta respuestas enormes", () => {
  assert.equal(limpiarRespuesta('  NOVA: **Hola**, ¿para qué lo usarías?  '), "Hola, ¿para qué lo usarías?");
  assert.ok(limpiarRespuesta("a ".repeat(2000)).length <= 700);
  assert.equal(limpiarRespuesta("   "), "");
});

test("responderNova guarda la respuesta de NOVA en la conversación y no contesta dos veces lo mismo", async () => {
  const s = tienda();
  await enviarCliente(s, ANA, { tipo: "idea", texto: "Quiero programar publicaciones" }, 1000);
  let llamadas = 0;
  const ia = async () => (llamadas++, "¡Buena idea! ¿Para qué días la usarías?");
  const r = await responderNova(s, ANA, ia, "MANUAL", 2000);
  assert.ok(r.ok && r.mensaje?.de === "nova" && r.mensaje.autor === "NOVA");
  const otra = await responderNova(s, ANA, ia, "MANUAL", 3000);
  assert.ok(otra.ok && otra.mensaje === null);
  assert.equal(llamadas, 1);
  const h = await hiloCliente(s, ANA, {});
  assert.ok(h.ok && h.mensajes.length === 2 && h.mensajes[1].texto.startsWith("¡Buena idea!"));
  assert.equal((await s.soporteHilo("n1"))?.sinLeerSoporte, 1, "el administrador sigue viendo el mensaje del cliente como sin leer");
});

test("si la IA falla o contesta vacío, no se guarda nada y no hay error para el cliente", async () => {
  const s = tienda();
  await enviarCliente(s, ANA, { tipo: "mensaje", texto: "Hola" }, 1000);
  const a = await responderNova(s, ANA, async () => { throw new Error("sin red"); }, "M", 2000);
  const b = await responderNova(s, ANA, async () => "  ", "M", 2000);
  assert.ok(a.ok && a.mensaje === null && b.ok && b.mensaje === null);
  assert.equal((await s.soporteMensajes("n1")).length, 1);
});

test("cuando una persona ya contestó, NOVA no se mete", async () => {
  const s = tienda();
  await conAdmin(async () => {
    await enviarCliente(s, ANA, { tipo: "mensaje", texto: "Hola" }, 1000);
    await responder(s, ADMIN, { negocioId: "n1", texto: "Hola, soy Hector" }, 2000);
    await enviarCliente(s, ANA, { tipo: "mensaje", texto: "Gracias" }, 3000);
    const r = await responderNova(s, ANA, async () => "no debería", "M", 4000);
    assert.ok(r.ok && r.mensaje === null);
  });
});
