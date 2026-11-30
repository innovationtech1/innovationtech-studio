import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryStore } from "./account-store-memory";
import { MENSAJES_POR_DIA } from "./soporte";
import { borrarHilo, enviarCliente, hiloAdmin, hiloCliente, imagenDe, listarHilos, responder, sinLeerDeCliente } from "./soporte-api";

const ADMIN = { uid: "adm", email: "dueno@ejemplo.com", emailVerified: true };
const ANA = { uid: "u1", email: "ana@tortas.com", emailVerified: true };
const LUIS = { uid: "u2", email: "luis@barber.com", emailVerified: true };
const IMG = "data:image/jpeg;base64," + "A".repeat(200);

const negocio = (id: string, nombre: string, duenoUid: string) => ({ id, nombre, duenoUid, miembros: [duenoUid], plan: "pro" as const, estado: "activo" as const, origen: "manual" as const, creado: 1, actualizado: 1 });
const tienda = () =>
  memoryStore({
    usuarios: [
      { uid: "u1", email: ANA.email, negocioId: "n1", rol: "dueno", creado: 1 },
      { uid: "u2", email: LUIS.email, negocioId: "n2", rol: "dueno", creado: 1 },
    ],
    negocios: [negocio("n1", "Tortas Ana", "u1"), negocio("n2", "Barber Luis", "u2")],
  });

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

test("enviarCliente: guarda el mensaje del negocio de quien escribe y le avisa a soporte", async () => {
  const s = tienda();
  const r = await enviarCliente(s, ANA, { texto: "Una idea: plantillas para taquerías", tipo: "idea", contexto: { seccion: "video" } }, 1000, "m1");
  assert.ok(r.ok);
  const hilos = await conAdmin(() => listarHilos(s, ADMIN));
  assert.ok(hilos.ok);
  if (hilos.ok) {
    assert.equal(hilos.hilos.length, 1);
    assert.deepEqual(
      { ...hilos.hilos[0] },
      { negocioId: "n1", negocio: "Tortas Ana", correo: ANA.email, actualizado: 1000, ultimo: "Una idea: plantillas para taquerías", sinLeerSoporte: 1, sinLeerCliente: 0 },
    );
  }
});

test("enviarCliente: sin cuenta de negocio o con un mensaje vacío no guarda nada", async () => {
  const s = tienda();
  const sin = await enviarCliente(s, { uid: "nadie", email: "x@x.com", emailVerified: true }, { texto: "hola" }, 1, "a");
  assert.equal(sin.ok, false);
  const vacio = await enviarCliente(s, ANA, { texto: "  " }, 1, "b");
  assert.ok(!vacio.ok && vacio.status === 400);
  assert.deepEqual(await s.soporteMensajes("n1"), []);
});

test("enviarCliente: tope de mensajes por día", async () => {
  const s = tienda();
  const DIA = 24 * 60 * 60 * 1000;
  for (let i = 0; i < MENSAJES_POR_DIA; i++) assert.ok((await enviarCliente(s, ANA, { texto: `m${i}` }, 1000 + i, `id${i}`)).ok);
  const tope = await enviarCliente(s, ANA, { texto: "uno más" }, 5000, "x");
  assert.ok(!tope.ok && tope.status === 429);
  assert.ok((await enviarCliente(s, ANA, { texto: "al día siguiente" }, 1000 + DIA + 5000, "y")).ok);
});

test("la conversación: el cliente ve lo suyo y la respuesta de soporte, en orden", async () => {
  const s = tienda();
  await enviarCliente(s, ANA, { texto: "No me deja crear la voz", tipo: "problema" }, 1000, "m1");
  await conAdmin(() => responder(s, ADMIN, { negocioId: "n1", texto: "Ya lo reviso, gracias" }, 2000, "m2"));
  assert.equal(await sinLeerDeCliente(s, ANA), 1);
  const h = await hiloCliente(s, ANA, { leer: true });
  assert.ok(h.ok);
  if (h.ok) {
    assert.deepEqual(h.mensajes.map((m) => [m.de, m.texto]), [["cliente", "No me deja crear la voz"], ["soporte", "Ya lo reviso, gracias"]]);
    assert.equal(h.mensajes[1].autor, "Soporte"); // el correo del administrador no se le muestra al cliente
  }
  assert.equal(await sinLeerDeCliente(s, ANA), 0);
});

test("privacidad: un negocio nunca ve la conversación ni las imágenes de otro", async () => {
  const s = tienda();
  await enviarCliente(s, ANA, { texto: "captura", imagen: IMG }, 1000, "m1");
  const deLuis = await hiloCliente(s, LUIS, {});
  assert.ok(deLuis.ok && deLuis.mensajes.length === 0);
  assert.equal((await imagenDe(s, LUIS, "m1")).ok, false);
  const propia = await imagenDe(s, ANA, "m1");
  assert.ok(propia.ok && propia.imagen === IMG);
  const admin = await conAdmin(() => imagenDe(s, ADMIN, "m1"));
  assert.ok(admin.ok);
  assert.equal((await imagenDe(s, ANA, "no-existe")).ok, false);
});

test("administrador: solo él lista, abre y responde; al abrir se marcan como leídos", async () => {
  const s = tienda();
  await enviarCliente(s, ANA, { texto: "uno" }, 1000, "m1");
  await enviarCliente(s, LUIS, { texto: "dos" }, 3000, "m2");
  assert.equal((await listarHilos(s, ANA)).ok, false);
  assert.equal((await hiloAdmin(s, ANA, "n2")).ok, false);
  assert.equal((await responder(s, ANA, { negocioId: "n2", texto: "hola" }, 1, "z")).ok, false);
  await conAdmin(async () => {
    const l = await listarHilos(s, ADMIN);
    assert.ok(l.ok && l.hilos.map((h) => h.negocioId).join() === "n2,n1"); // el más reciente primero
    const h = await hiloAdmin(s, ADMIN, "n1");
    assert.ok(h.ok && h.mensajes.length === 1 && h.mensajes[0].autor === ANA.email);
    const l2 = await listarHilos(s, ADMIN);
    assert.ok(l2.ok && l2.hilos.find((x) => x.negocioId === "n1")?.sinLeerSoporte === 0);
    assert.equal((await responder(s, ADMIN, { negocioId: "no-existe", texto: "hola" }, 1, "q")).ok, false);
  });
});

test("al borrar la cuenta de un negocio se borra también su conversación con soporte", async () => {
  const s = tienda();
  await enviarCliente(s, ANA, { texto: "captura", imagen: IMG }, 1000, "m1");
  await s.borrarNegocio("n1");
  assert.deepEqual(await s.soporteMensajes("n1"), []);
  assert.equal(await s.soporteImagen("m1"), null);
  assert.equal(await s.soporteHilo("n1"), null);
});

test("el administrador puede eliminar una conversación completa: mensajes, imágenes y resumen", async () => {
  const s = tienda();
  await conAdmin(async () => {
    const e = await enviarCliente(s, ANA, { tipo: "problema", texto: "Mira", imagen: IMG }, 100, "m-img");
    assert.ok(e.ok);
    await enviarCliente(s, LUIS, { tipo: "mensaje", texto: "Hola" }, 200);
    assert.equal((await borrarHilo(s, ANA, "n1")).ok, false);
    assert.ok((await borrarHilo(s, ADMIN, "n1")).ok);
    assert.equal((await s.soporteMensajes("n1")).length, 0);
    assert.equal(await s.soporteImagen("m-img"), null);
    const l = await listarHilos(s, ADMIN);
    assert.ok(l.ok && l.hilos.length === 1 && l.hilos[0].negocioId === "n2");
  });
});
