import { test } from "node:test";
import assert from "node:assert/strict";
import { borrarGaleriaDePersona, confirmarSubidaGaleria, listarGaleria, llaveGaleria, pedirSubidaGaleria, quitarDeGaleria, topeGaleria, type DepsGaleria } from "./galeria-nube";
import { memoryGaleriaStore } from "./galeria-nube-store-memory";
import type { Usuario } from "./account-store";
import { memoryStore } from "./account-store-memory";
import type { Negocio } from "./plans";

const AHORA = Date.parse("2026-12-14T18:00:00Z");
const DIA = 24 * 60 * 60 * 1000;
const MB = 1024 * 1024;
const CFG = { accountId: "cuenta123", accessKeyId: "AKIDEJEMPLO", secretAccessKey: "secreto-de-prueba", bucket: "studio-videos" };

function negocio(extra: Partial<Negocio> = {}): Negocio {
  return {
    id: "n1", nombre: "Tortas", duenoUid: "u1", miembros: ["u1", "u2"], plan: "pro", estado: "activo", origen: "manual",
    pagadoHasta: AHORA + 30 * DIA, creado: AHORA, actualizado: AHORA, ...extra,
  };
}
const dueno: Usuario = { uid: "u1", email: "d@x.com", negocioId: "n1", rol: "dueno", creado: AHORA };
const miembro: Usuario = { uid: "u2", email: "m@x.com", negocioId: "n1", rol: "miembro", creado: AHORA };

function mundo(n: Partial<Negocio> = {}, env: Record<string, string> = { GALERIA_TOPE_GB: "0.001" }) {
  const galeria = memoryGaleriaStore();
  const borrados: string[] = [];
  const deps: DepsGaleria = {
    store: memoryStore({ usuarios: [dueno, miembro], negocios: [negocio(n)] }),
    galeria,
    cfg: CFG,
    now: AHORA,
    stripeLive: false,
    env,
    borrar: async (llave) => void borrados.push(llave),
  };
  return { galeria, deps, borrados };
}
const foto = (id: string, bytes = 100_000, extra: Record<string, unknown> = {}) => ({ id, kind: "imagen", tipo: "image/png", bytes, prompt: "torta", date: "2026-12-14T17:00:00.000Z", ...extra });

async function subir(m: ReturnType<typeof mundo>, uid: string, datos: Record<string, unknown>) {
  const r = await pedirSubidaGaleria(uid, datos, m.deps);
  assert.ok(r.ok && "url" in r, JSON.stringify(r));
  assert.ok((await confirmarSubidaGaleria(uid, datos.id, m.deps)).ok);
  return r;
}

test("topeGaleria: 3 GB si no se dice otra cosa; GALERIA_TOPE_GB lo cambia", () => {
  assert.equal(topeGaleria({}), 3 * 1024 * MB);
  assert.equal(topeGaleria({ GALERIA_TOPE_GB: "5" }), 5 * 1024 * MB);
  assert.equal(topeGaleria({ GALERIA_TOPE_GB: "nada" }), 3 * 1024 * MB);
  assert.equal(topeGaleria({ GALERIA_TOPE_GB: "-1" }), 3 * 1024 * MB);
});

test("subir: da un enlace firmado a la carpeta de la persona y cuenta el espacio del negocio", async () => {
  const m = mundo();
  const r = await subir(m, "u1", foto("a1"));
  assert.ok("url" in r && r.url.includes("/studio-videos/negocios/n1/galeria/u1/a1.png?"));
  assert.ok("url" in r && r.url.includes("X-Amz-SignedHeaders=content-length%3Bcontent-type%3Bhost"));
  const l = await listarGaleria("u1", m.deps);
  assert.ok(l.ok);
  assert.deepEqual(l.elementos.map((e) => [e.id, e.kind, e.bytes, e.prompt]), [["a1", "imagen", 100_000, "torta"]]);
  assert.ok(l.elementos[0].url.includes("/negocios/n1/galeria/u1/a1.png?"));
  assert.deepEqual(l.uso, { bytes: 100_000, tope: topeGaleria({ GALERIA_TOPE_GB: "0.001" }) });
  assert.equal(l.planPago, true);
});

test("subir: el tipo con códecs se limpia y lo que no es imagen o video no entra", async () => {
  const m = mundo();
  const r = await pedirSubidaGaleria("u1", { id: "v1", kind: "video", tipo: "video/webm;codecs=vp9,opus", bytes: 5000, prompt: "", date: "" }, m.deps);
  assert.ok(r.ok && "url" in r && r.tipo === "video/webm" && r.url.includes("/v1.webm?"));
  for (const malo of [
    foto("b1", 100, { kind: "voz", tipo: "audio/webm" }),
    foto("b2", 100, { tipo: "image/svg+xml" }),
    foto("b3", 0),
    foto("b4", 26 * MB),
    foto("../x"),
    foto("b5", 100, { kind: "video", tipo: "image/png" }),
  ]) {
    const x = await pedirSubidaGaleria("u1", malo, m.deps);
    assert.equal(x.ok, false, JSON.stringify(malo));
  }
  assert.equal(await m.galeria.usado("n1"), 5000);
});

test("subir: lo que ya está en la nube no se sube otra vez; pedirlo de nuevo a medias no cuenta doble", async () => {
  const m = mundo();
  assert.ok((await pedirSubidaGaleria("u1", foto("a1"), m.deps)).ok);
  assert.ok((await pedirSubidaGaleria("u1", foto("a1"), m.deps)).ok); // se cortó y se reintenta
  assert.equal(await m.galeria.usado("n1"), 100_000);
  assert.ok((await confirmarSubidaGaleria("u1", "a1", m.deps)).ok);
  assert.deepEqual(await pedirSubidaGaleria("u1", foto("a1"), m.deps), { ok: true, ya: true });
});

test("tope: al llenarse el espacio del negocio no se sube nada más y se dice cuánto hay", async () => {
  const m = mundo(); // tope ≈ 1.07 MB
  await subir(m, "u1", foto("a1", 600_000));
  await subir(m, "u2", foto("a2", 400_000)); // el espacio es de todo el negocio
  const r = await pedirSubidaGaleria("u1", foto("a3", 200_000), m.deps);
  assert.deepEqual(r, { ok: true, lleno: true, uso: { bytes: 1_000_000, tope: topeGaleria({ GALERIA_TOPE_GB: "0.001" }) } });
  assert.equal(m.galeria.todos().length, 2);
  // Al quitar algo vuelve a caber
  assert.ok((await quitarDeGaleria("u2", ["a2"], m.deps)).ok);
  assert.ok((await pedirSubidaGaleria("u1", foto("a3", 200_000), m.deps)).ok);
});

test("cada persona ve solo lo suyo", async () => {
  const m = mundo();
  await subir(m, "u1", foto("a1"));
  await subir(m, "u2", foto("a2"));
  const l = await listarGaleria("u2", m.deps);
  assert.ok(l.ok);
  assert.deepEqual(l.elementos.map((e) => e.id), ["a2"]);
  assert.equal(l.uso.bytes, 200_000);
});

test("quitar: borra el archivo, libera el espacio y deja la marca para que no se vuelva a subir solo", async () => {
  const m = mundo();
  await subir(m, "u1", foto("a1"));
  const q = await quitarDeGaleria("u1", ["a1", "nunca-subido"], m.deps);
  assert.ok(q.ok);
  assert.deepEqual(q.quitados, ["a1", "nunca-subido"]);
  assert.equal(q.uso.bytes, 0);
  assert.deepEqual(m.borrados, ["negocios/n1/galeria/u1/a1.png"]);
  const l = await listarGaleria("u1", m.deps);
  assert.ok(l.ok);
  assert.deepEqual(l.elementos, []);
  assert.deepEqual(l.quitados.sort(), ["a1", "nunca-subido"]);
  // La subida automática lo respeta; «Subir a la nube» (forzar) lo vuelve a subir
  assert.deepEqual(await pedirSubidaGaleria("u1", foto("a1"), m.deps), { ok: true, quitado: true });
  const otra = await pedirSubidaGaleria("u1", foto("a1", 100_000, { forzar: true }), m.deps);
  assert.ok(otra.ok && "url" in otra);
});

test("quitar: no toca lo de otra persona y rechaza listas vacías", async () => {
  const m = mundo();
  await subir(m, "u1", foto("a1"));
  assert.ok((await quitarDeGaleria("u2", ["a1"], m.deps)).ok);
  assert.deepEqual(m.borrados, []);
  const l = await listarGaleria("u1", m.deps);
  assert.ok(l.ok && l.elementos.length === 1);
  assert.equal((await quitarDeGaleria("u1", [], m.deps)).ok, false);
  assert.equal((await quitarDeGaleria("u1", "a1", m.deps)).ok, false);
  assert.equal((await quitarDeGaleria("nadie", ["a1"], m.deps)).ok, false);
});

test("listar: suelta las subidas que nunca terminaron (más de una hora) y su espacio", async () => {
  const m = mundo();
  assert.ok((await pedirSubidaGaleria("u1", foto("a1"), { ...m.deps, now: AHORA - 2 * 60 * 60 * 1000 })).ok);
  assert.ok((await pedirSubidaGaleria("u1", foto("a2"), m.deps)).ok); // reciente: sigue apartada
  const l = await listarGaleria("u1", m.deps);
  assert.ok(l.ok);
  assert.deepEqual(l.elementos, []);
  assert.equal(l.uso.bytes, 100_000);
  assert.deepEqual(m.galeria.todos().map((e) => e.id), ["a2"]);
  assert.deepEqual(m.borrados, ["negocios/n1/galeria/u1/a1.png"]);
});

test("prueba gratis: va bajo demo/, vence a los 30 días y al pagar se sube de nuevo a la carpeta fija", async () => {
  const prueba = { plan: undefined, estado: "prueba" as const, pruebaHasta: AHORA + 40 * DIA, pagadoHasta: undefined };
  const m = mundo(prueba);
  const r = await subir(m, "u1", foto("a1"));
  assert.ok("url" in r && r.url.includes("/studio-videos/demo/negocios/n1/galeria/u1/a1.png?"));
  const l = await listarGaleria("u1", m.deps);
  assert.ok(l.ok && l.elementos[0].temporal === true && l.planPago === false);
  // Pasados 30 días R2 ya lo borró: deja de listarse y de contar
  const tarde = await listarGaleria("u1", { ...m.deps, now: AHORA + 30 * DIA });
  assert.ok(tarde.ok);
  assert.deepEqual(tarde.elementos, []);
  assert.equal(tarde.uso.bytes, 0);

  // Otro negocio en prueba que pasa a Pro: el mismo elemento se sube a su carpeta fija y se borra el temporal
  const m2 = mundo(prueba);
  await subir(m2, "u1", foto("a1"));
  const pago = { ...m2.deps, store: memoryStore({ usuarios: [dueno], negocios: [negocio()] }) };
  const de = await pedirSubidaGaleria("u1", foto("a1"), pago);
  assert.ok(de.ok && "url" in de && de.url.includes("/studio-videos/negocios/n1/galeria/u1/a1.png?"));
  assert.deepEqual(m2.borrados, ["demo/negocios/n1/galeria/u1/a1.png"]);
  assert.equal(await m2.galeria.usado("n1"), 100_000);
});

test("sin cuenta activa o sin almacén no hay nube", async () => {
  const m = mundo({ estado: "pausado", pagadoHasta: AHORA - DIA });
  assert.equal((await pedirSubidaGaleria("u1", foto("a1"), m.deps)).ok, false);
  assert.equal((await listarGaleria("u1", m.deps)).ok, false);
  const sin = mundo();
  const r = await listarGaleria("u1", { ...sin.deps, cfg: null });
  assert.ok(!r.ok && r.status === 503);
  assert.equal(llaveGaleria("n1", "u1", "pro", "a1", "jpg"), "negocios/n1/galeria/u1/a1.jpg");
});

test("un miembro que se va: se borra lo suyo (archivos y espacio) y lo de los demás se queda", async () => {
  const m = mundo();
  await subir(m, "u1", foto("a1"));
  await subir(m, "u2", foto("a2"));
  assert.equal(await borrarGaleriaDePersona("n1", "u2", m.deps), 1);
  assert.deepEqual(m.borrados, ["negocios/n1/galeria/u2/a2.png"]);
  assert.deepEqual(m.galeria.todos().map((e) => e.id), ["a1"]);
  assert.equal(await m.galeria.usado("n1"), 100_000);
});

test("plan Gratis (prueba vencida): la galería en la nube no viene; se dice por qué y no se guarda nada", async () => {
  const m = mundo({ plan: null, estado: "prueba", origen: null, pagadoHasta: undefined, pruebaHasta: AHORA - 1 });
  const lista = await listarGaleria("u1", m.deps);
  assert.ok(!lista.ok && lista.status === 403 && /plan Gratis/.test(lista.error));
  const subida = await pedirSubidaGaleria("u1", foto("a1"), m.deps);
  assert.ok(!subida.ok && subida.status === 403);
  assert.equal(await m.galeria.usado("n1"), 0);
});
