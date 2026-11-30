import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryStore } from "./account-store-memory";
import { MAX_APARATOS } from "./avisos";
import { avisarPorMensaje, clavesPush, desuscribir, suscribir } from "./avisos-api";
import type { MensajeSoporte } from "./soporte";

const ADMIN = { uid: "adm", email: "dueno@ejemplo.com", emailVerified: true };
const ANA = { uid: "u1", email: "ana@tortas.com", emailVerified: true };
const LUIS = { uid: "u2", email: "luis@barber.com", emailVerified: true };
const negocio = (id: string, nombre: string, duenoUid: string) => ({ id, nombre, duenoUid, miembros: [duenoUid], plan: "pro" as const, estado: "activo" as const, origen: "manual" as const, creado: 1 });
const tienda = () =>
  memoryStore({
    usuarios: [
      { uid: "u1", email: ANA.email, negocioId: "n1", rol: "dueno", creado: 1 },
      { uid: "u2", email: LUIS.email, negocioId: "n2", rol: "dueno", creado: 1 },
      { uid: "adm", email: ADMIN.email, negocioId: "n0", rol: "dueno", creado: 1 },
    ],
    negocios: [negocio("n1", "Tortas Ana", "u1"), negocio("n2", "Barber Luis", "u2"), negocio("n0", "InnovationTECH", "adm")],
  } as never);
const sub = (n: string) => ({ endpoint: `https://fcm.googleapis.com/fcm/send/${n}`, keys: { p256dh: "B".repeat(87), auth: "a".repeat(22) } });
const msg = (x: Partial<MensajeSoporte>): MensajeSoporte => ({ id: "m", negocioId: "n1", de: "cliente", autor: ANA.email, texto: "Hola", tipo: "idea", conImagen: false, fecha: 1, ...x });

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
function buzon(estado: (endpoint: string) => number = () => 201) {
  const enviados: { endpoint: string; titulo: string }[] = [];
  return { enviados, mandar: async (s: { endpoint: string }, carga: string) => (enviados.push({ endpoint: s.endpoint, titulo: JSON.parse(carga).titulo }), estado(s.endpoint)) };
}

test("lo que escribe un cliente le avisa solo al administrador", async () => {
  const s = tienda();
  await conAdmin(async () => {
    await suscribir(s, ADMIN, sub("adm"), 1);
    await suscribir(s, ANA, sub("ana"), 1);
    await suscribir(s, LUIS, sub("luis"), 1);
    const b = buzon();
    assert.equal(await avisarPorMensaje(s, b.mandar, msg({}), "Tortas Ana"), 1);
    assert.deepEqual(b.enviados, [{ endpoint: "https://fcm.googleapis.com/fcm/send/adm", titulo: "Idea para mejorar · Tortas Ana" }]);
  });
});

test("la respuesta de soporte le avisa solo al negocio de esa conversación", async () => {
  const s = tienda();
  await conAdmin(async () => {
    await suscribir(s, ADMIN, sub("adm"), 1);
    await suscribir(s, ANA, sub("ana"), 1);
    await suscribir(s, LUIS, sub("luis"), 1);
    const b = buzon();
    await avisarPorMensaje(s, b.mandar, msg({ de: "soporte", tipo: "mensaje" }), "Tortas Ana");
    assert.deepEqual(b.enviados.map((e) => e.endpoint), ["https://fcm.googleapis.com/fcm/send/ana"]);
  });
});

test("quien deja de ser administrador deja de recibir los avisos de clientes", async () => {
  const s = tienda();
  await conAdmin(() => suscribir(s, ADMIN, sub("adm"), 1));
  const b = buzon();
  assert.equal(await avisarPorMensaje(s, b.mandar, msg({}), "Tortas Ana"), 0);
});

test("un aparato que ya no existe (410) se borra; un error del servicio no rompe nada", async () => {
  const s = tienda();
  await suscribir(s, ANA, sub("viejo"), 1);
  await suscribir(s, ANA, sub("bueno"), 2);
  const r = msg({ de: "soporte", tipo: "mensaje" });
  await avisarPorMensaje(s, buzon((e) => (e.endsWith("viejo") ? 410 : 201)).mandar, r, "Tortas Ana");
  assert.deepEqual((await s.pushDeNegocio("n1")).map((x) => x.endpoint), ["https://fcm.googleapis.com/fcm/send/bueno"]);
  const falla = async () => { throw new Error("sin red"); };
  assert.equal(await avisarPorMensaje(s, falla, r, "Tortas Ana"), 0);
  assert.equal((await s.pushDeNegocio("n1")).length, 1);
});

test("suscribir dos veces el mismo aparato no lo duplica, y se guardan a lo más MAX_APARATOS por persona", async () => {
  const s = tienda();
  await suscribir(s, ANA, sub("a"), 1);
  await suscribir(s, ANA, sub("a"), 2);
  assert.equal((await s.pushDeNegocio("n1")).length, 1);
  for (let i = 0; i < MAX_APARATOS + 2; i++) await suscribir(s, ANA, sub(`x${i}`), 10 + i);
  const quedan = await s.pushDeNegocio("n1");
  assert.equal(quedan.length, MAX_APARATOS);
  assert.ok(quedan.some((x) => x.endpoint.endsWith(`x${MAX_APARATOS + 1}`)));
});

test("desuscribir quita solo mi aparato; sin cuenta no se puede suscribir", async () => {
  const s = tienda();
  await suscribir(s, ANA, sub("ana"), 1);
  await desuscribir(s, LUIS, { endpoint: sub("ana").endpoint });
  assert.equal((await s.pushDeNegocio("n1")).length, 1);
  await desuscribir(s, ANA, { endpoint: sub("ana").endpoint });
  assert.equal((await s.pushDeNegocio("n1")).length, 0);
  assert.equal((await suscribir(s, { uid: "nadie", email: "x@y.com", emailVerified: true }, sub("z"), 1)).ok, false);
});

test("al borrar la cuenta se van sus aparatos", async () => {
  const s = tienda();
  await suscribir(s, ANA, sub("ana"), 1);
  await s.borrarNegocio("n1");
  assert.equal((await s.pushDeNegocio("n1")).length, 0);
});

test("las llaves del servidor se crean una sola vez", async () => {
  const s = tienda();
  let n = 0;
  const generar = () => ({ publica: `pub${++n}`, privada: `priv${n}` });
  const a = await clavesPush(s, generar);
  const b = await clavesPush(s, generar);
  assert.deepEqual(a, b);
  assert.equal(a.publica, "pub1");
});
