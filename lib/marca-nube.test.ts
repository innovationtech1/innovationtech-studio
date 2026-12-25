import { test } from "node:test";
import assert from "node:assert/strict";
import { guardarMarca, leerMarca, limpiarMarcaNube, MAX_LOGO, type DepsMarca } from "./marca-nube";
import { memoryMarcaStore } from "./marca-nube-store";
import { decidirMarca, leerTs, marcaVacia, mismaMarca } from "./marca-sync";
import { emptyBrand, type Brand } from "./brand";
import type { Usuario } from "./account-store";
import { memoryStore } from "./account-store-memory";
import type { Negocio } from "./plans";

const AHORA = Date.parse("2026-12-17T18:00:00Z");
const DIA = 24 * 60 * 60 * 1000;
const LOGO = "data:image/png;base64,iVBORw0KGgo=";

function negocio(extra: Partial<Negocio> = {}): Negocio {
  return { id: "n1", nombre: "Tortas", duenoUid: "u1", miembros: ["u1", "u2"], plan: "pro", estado: "activo", origen: "manual", pagadoHasta: AHORA + 30 * DIA, creado: AHORA, actualizado: AHORA, ...extra };
}
const dueno: Usuario = { uid: "u1", email: "d@x.com", negocioId: "n1", rol: "dueno", creado: AHORA };
const miembro: Usuario = { uid: "u2", email: "m@x.com", negocioId: "n1", rol: "miembro", creado: AHORA };
const otro: Usuario = { uid: "u9", email: "o@x.com", negocioId: "n9", rol: "dueno", creado: AHORA };

function mundo(n: Partial<Negocio> = {}) {
  const marcas = memoryMarcaStore();
  const deps: DepsMarca = { store: memoryStore({ usuarios: [dueno, miembro, otro], negocios: [negocio(n), negocio({ id: "n9", duenoUid: "u9", miembros: ["u9"] })] }), marcas, now: AHORA, stripeLive: false };
  return { marcas, deps };
}
const marca = (extra: Partial<Brand> = {}): Brand => ({ ...emptyBrand, name: "Tortas Tortuga", industry: "restaurante", palette: ["#e5243b", "#0d1630"], logo: LOGO, ...extra });

test("guardar y leer: la marca es del negocio, la comparte el equipo y no se cruza con otro negocio", async () => {
  const m = mundo();
  assert.deepEqual(await leerMarca("u1", m.deps), { ok: true, marca: null, actualizada: 0, negocioId: "n1" });
  assert.deepEqual(await guardarMarca("u1", { marca: marca() }, m.deps), { ok: true, actualizada: AHORA, negocioId: "n1" });
  const delMiembro = await leerMarca("u2", m.deps);
  assert.ok(delMiembro.ok && delMiembro.marca);
  assert.equal(delMiembro.marca.name, "Tortas Tortuga");
  assert.equal(delMiembro.marca.logo, LOGO);
  assert.equal(delMiembro.actualizada, AHORA);
  assert.deepEqual(await leerMarca("u9", m.deps), { ok: true, marca: null, actualizada: 0, negocioId: "n9" });
  // El miembro también la puede guardar: manda la última
  assert.ok((await guardarMarca("u2", { marca: marca({ name: "Tortas T." }) }, { ...m.deps, now: AHORA + 5 })).ok);
  assert.deepEqual(m.marcas.todas().map((x) => [x.negocioId, x.marca.name, x.por, x.actualizada]), [["n1", "Tortas T.", "u2", AHORA + 5]]);
});

test("sin sesión, sin negocio o con la cuenta vencida no se lee ni se guarda", async () => {
  const m = mundo();
  assert.deepEqual([(await leerMarca("", m.deps)).ok, (await guardarMarca("nadie", { marca: marca() }, m.deps)).ok], [false, false]);
  const vencida = mundo({ estado: "pausado" });
  const r = await guardarMarca("u1", { marca: marca() }, vencida.deps);
  assert.equal(r.ok, false);
  assert.deepEqual(vencida.marcas.todas(), []);
});

test("limpiarMarcaNube: recorta textos, valida colores y rechaza un logo que no es imagen o pesa de más", () => {
  const limpia = limpiarMarcaNube({ name: "  Tortas  ", extra: "x".repeat(5000), palette: ["#e5243b", "rojo", 7], logo: LOGO, intruso: "no entra" });
  assert.ok(limpia && limpia !== "logo");
  assert.equal(limpia.name, "Tortas");
  assert.equal(limpia.extra.length, 2000);
  assert.deepEqual(limpia.palette, ["#e5243b"]);
  assert.equal("intruso" in limpia, false);
  assert.equal(limpiarMarcaNube({ logo: "https://sitio.example/logo.png" }), "logo");
  assert.equal(limpiarMarcaNube({ logo: "data:text/html;base64,PHNjcmlwdD4=" }), "logo");
  assert.equal(limpiarMarcaNube({ logo: `data:image/png;base64,${"A".repeat(MAX_LOGO)}` }), "logo");
  for (const x of [null, "texto", 5, []]) assert.equal(limpiarMarcaNube(x), null);
});

test("guardarMarca avisa claro si el logo no sirve o falta la marca", async () => {
  const m = mundo();
  const logo = await guardarMarca("u1", { marca: { logo: "x" } }, m.deps);
  assert.ok(!logo.ok && logo.status === 400 && /logo/.test(logo.error));
  const sin = await guardarMarca("u1", {}, m.deps);
  assert.ok(!sin.ok && sin.status === 400);
});

test("decidirMarca: una vacía nunca pisa a una llena; si las dos tienen algo, gana la más reciente", () => {
  const a = marca();
  const b = marca({ name: "Otra" });
  assert.equal(decidirMarca({ local: emptyBrand, tsLocal: 0, nube: null, tsNube: 0 }), "nada");
  assert.equal(decidirMarca({ local: a, tsLocal: 0, nube: null, tsNube: 0 }), "subir");
  assert.equal(decidirMarca({ local: emptyBrand, tsLocal: 999, nube: b, tsNube: 1 }), "bajar");
  assert.equal(decidirMarca({ local: a, tsLocal: 5, nube: marca(), tsNube: 9 }), "nada");
  assert.equal(decidirMarca({ local: a, tsLocal: 10, nube: b, tsNube: 9 }), "subir");
  assert.equal(decidirMarca({ local: a, tsLocal: 8, nube: b, tsNube: 9 }), "bajar");
  // Entró otra cuenta en este aparato: la marca de aquí nunca se sube al negocio nuevo
  assert.equal(decidirMarca({ local: a, tsLocal: 99, nube: null, tsNube: 0, deOtroNegocio: true }), "nada");
  assert.equal(decidirMarca({ local: a, tsLocal: 99, nube: b, tsNube: 1, deOtroNegocio: true }), "bajar");
  // Una marca de antes de este cambio (sin fecha) cede ante la de la nube
  assert.equal(decidirMarca({ local: a, tsLocal: 0, nube: b, tsNube: 9 }), "bajar");
});

test("marcaVacia, mismaMarca y leerTs", () => {
  assert.equal(marcaVacia(emptyBrand), true);
  assert.equal(marcaVacia(null), true);
  assert.equal(marcaVacia({ ...emptyBrand, palette: ["#ffffff"] }), false);
  assert.equal(mismaMarca(marca(), marca()), true);
  assert.equal(mismaMarca(marca(), marca({ palette: ["#e5243b"] })), false);
  assert.deepEqual([leerTs("123"), leerTs(null), leerTs("abc"), leerTs("-4")], [123, 0, 0, 0]);
});

test("plan Gratis (prueba vencida): «Mi marca en la nube» sigue funcionando", async () => {
  const m = mundo({ plan: null, estado: "prueba", origen: null, pagadoHasta: undefined, pruebaHasta: AHORA - 1 });
  assert.deepEqual(await guardarMarca("u1", { marca: marca() }, m.deps), { ok: true, actualizada: AHORA, negocioId: "n1" });
  const leida = await leerMarca("u1", m.deps);
  assert.ok(leida.ok && leida.marca?.name === "Tortas Tortuga");
});
