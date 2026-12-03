import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryStore } from "./account-store-memory";
import { enviarCliente, responderNova } from "./soporte-api";
import { agruparIdeas, listarIdeas, marcarIdea } from "./ideas-api";

const ADMIN = { uid: "adm", email: "dueno@ejemplo.com", emailVerified: true };
const ANA = { uid: "u1", email: "ana@tortas.com", emailVerified: true };
const LUIS = { uid: "u2", email: "luis@barber.com", emailVerified: true };
const negocio = (id: string, nombre: string, duenoUid: string) => ({ id, nombre, duenoUid, miembros: [duenoUid], plan: "pro" as const, estado: "activo" as const, origen: "manual" as const, creado: 1 });
const tienda = () =>
  memoryStore({
    usuarios: [
      { uid: "u1", email: ANA.email, negocioId: "n1", rol: "dueno", creado: 1 },
      { uid: "u2", email: LUIS.email, negocioId: "n2", rol: "dueno", creado: 1 },
    ],
    negocios: [negocio("n1", "Tortas Ana", "u1"), negocio("n2", "Barber Luis", "u2")],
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
const IA_JUNTA = async () => '[{"m":1,"nueva":"Plantillas para taquerías","resumen":"Piden plantillas."},{"m":2,"nueva":"Plantillas para taquerías"}]';

async function conDosIdeas() {
  const s = tienda();
  await enviarCliente(s, ANA, { tipo: "idea", texto: "Quiero plantillas para taquerías" }, 100);
  await enviarCliente(s, LUIS, { tipo: "idea", texto: "Plantillas de tacos por favor" }, 200);
  await enviarCliente(s, LUIS, { tipo: "problema", texto: "No guarda" }, 300);
  return s;
}

test("solo el administrador ve y agrupa las ideas", async () => {
  const s = await conDosIdeas();
  await conAdmin(async () => {
    assert.equal((await listarIdeas(s, ANA)).ok, false);
    assert.equal((await agruparIdeas(s, ANA, IA_JUNTA, 1)).ok, false);
    assert.equal((await marcarIdea(s, ANA, { id: "x", estado: "construir" }, 1)).ok, false);
  });
});

test("antes de agrupar, la lista dice cuántas ideas faltan por leer (los problemas no cuentan)", async () => {
  const s = await conDosIdeas();
  await conAdmin(async () => {
    const r = await listarIdeas(s, ADMIN);
    assert.ok(r.ok && r.pendientes === 2 && r.ideas.length === 0);
  });
});

test("agrupar junta las repetidas: una idea, dos negocios, con lo que escribieron y quién", async () => {
  const s = await conDosIdeas();
  await conAdmin(async () => {
    const r = await agruparIdeas(s, ADMIN, IA_JUNTA, 500);
    assert.ok(r.ok);
    const l = await listarIdeas(s, ADMIN);
    assert.ok(l.ok && l.pendientes === 0 && l.ideas.length === 1);
    if (!l.ok) return;
    assert.equal(l.ideas[0].negocios, 2);
    assert.deepEqual(l.ideas[0].citas.map((c) => c.negocio), ["Tortas Ana", "Barber Luis"]);
    assert.match(l.ideas[0].encargo, /2 negocios/);
  });
});

test("si la IA falla no se pierde nada: las ideas siguen pendientes y se avisa", async () => {
  const s = await conDosIdeas();
  await conAdmin(async () => {
    const r = await agruparIdeas(s, ADMIN, async () => { throw new Error("sin red"); }, 500);
    assert.equal(r.ok, false);
    const l = await listarIdeas(s, ADMIN);
    assert.ok(l.ok && l.pendientes === 2);
  });
});

test("marcar «construir» se guarda y esa idea sube al principio", async () => {
  const s = await conDosIdeas();
  await enviarCliente(s, ANA, { tipo: "idea", texto: "Programar publicaciones" }, 250);
  await conAdmin(async () => {
    await agruparIdeas(s, ADMIN, async () => '[{"m":1,"nueva":"Plantillas"},{"m":2,"nueva":"Plantillas"},{"m":3,"nueva":"Programar"}]', 500);
    const l = await listarIdeas(s, ADMIN);
    if (!l.ok) return assert.fail();
    const programar = l.ideas.find((i) => i.titulo === "Programar")!;
    assert.equal(l.ideas[0].titulo, "Plantillas");
    assert.ok((await marcarIdea(s, ADMIN, { id: programar.id, estado: "construir" }, 600)).ok);
    const l2 = await listarIdeas(s, ADMIN);
    assert.ok(l2.ok && l2.ideas[0].titulo === "Programar" && l2.ideas[0].estado === "construir");
    assert.equal((await marcarIdea(s, ADMIN, { id: "no-existe", estado: "hecha" }, 1)).ok, false);
  });
});

test("al borrar una cuenta se van sus apoyos de las ideas", async () => {
  const s = await conDosIdeas();
  await conAdmin(async () => {
    await agruparIdeas(s, ADMIN, IA_JUNTA, 500);
    await s.borrarNegocio("n2");
    const l = await listarIdeas(s, ADMIN);
    assert.ok(l.ok && l.ideas.length === 1 && l.ideas[0].negocios === 1);
  });
});

test("la respuesta del cliente a la pregunta de NOVA se junta con su idea: una sola idea y la IA la ve completa", async () => {
  const s = tienda();
  await enviarCliente(s, ANA, { tipo: "idea", texto: "Quiero programar un mes de publicaciones" }, 100);
  await responderNova(s, ANA, async () => "¡Excelente idea! ¿Para qué redes sociales?", "M", 110);
  await enviarCliente(s, ANA, { tipo: "idea", texto: "Facebook, Instagram y YouTube" }, 120);
  await conAdmin(async () => {
    let visto = "";
    const r = await agruparIdeas(s, ADMIN, async (p) => ((visto = p.user), '[{"m":1,"nueva":"Programar publicaciones"}]'), 500);
    assert.ok(r.ok);
    assert.match(visto, /1\. Quiero programar un mes de publicaciones .*Facebook, Instagram y YouTube/);
    assert.doesNotMatch(visto, /\n2\. /);
    const l = await listarIdeas(s, ADMIN);
    assert.ok(l.ok && l.pendientes === 0 && l.ideas.length === 1 && l.ideas[0].mensajes === 2 && l.ideas[0].negocios === 1);
  });
});

test("si la idea original ya estaba anotada, la respuesta se le suma sin gastar IA", async () => {
  const s = tienda();
  await enviarCliente(s, ANA, { tipo: "idea", texto: "Quiero programar publicaciones" }, 100);
  await conAdmin(async () => {
    await agruparIdeas(s, ADMIN, async () => '[{"m":1,"nueva":"Programar publicaciones"}]', 200);
    await responderNova(s, ANA, async () => "¿Para qué redes?", "M", 210);
    await enviarCliente(s, ANA, { tipo: "idea", texto: "Para Facebook" }, 220);
    let llamadas = 0;
    await agruparIdeas(s, ADMIN, async () => (llamadas++, "[]"), 300);
    assert.equal(llamadas, 0);
    const l = await listarIdeas(s, ADMIN);
    assert.ok(l.ok && l.pendientes === 0 && l.ideas.length === 1 && l.ideas[0].mensajes === 2);
  });
});
