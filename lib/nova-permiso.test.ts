import { test } from "node:test";
import assert from "node:assert/strict";
import { memoryStore } from "./account-store-memory";
import { permisoDeMinutos } from "./nova-permiso";
import { mesChicago, type Contador, type Negocio } from "./plans";

const AHORA = Date.parse("2026-12-22T18:00:00Z");
const MES = mesChicago(AHORA);
const MIN = 60_000;

const negocio: Negocio = {
  id: "n1",
  nombre: "Tortas de prueba",
  duenoUid: "u1",
  miembros: ["u1"],
  plan: "basico",
  estado: "activo",
  origen: "manual",
  pagadoHasta: AHORA + 30 * 24 * 60 * MIN,
  creado: AHORA,
  actualizado: AHORA,
};
const tienda = (usados: number) => memoryStore({ negocios: [negocio], uso: { [`n1_${MES}`]: { minutos_nova: usados } as Partial<Record<Contador, number>> } });
const pedir = (usados: number, n: Negocio = negocio, plan: "basico" | "pro" | "prueba" = "basico", uid = "u1") => permisoDeMinutos(tienda(usados), n, plan, uid, AHORA);

test("permiso de NOVA en vivo: con minutos, dura según lo que queda", async () => {
  assert.deepEqual(await pedir(0), { ok: true, vidaMs: 30 * MIN });
  assert.deepEqual(await pedir(59), { ok: true, vidaMs: 11 * MIN });
});

test("permiso de NOVA en vivo: sin minutos no hay permiso y se dice qué sigue", async () => {
  const r = await pedir(60);
  assert.equal(r.ok, false);
  assert.match(r.ok ? "" : r.mensaje, /Se acabaron tus 60 minutos.*1 de enero/);
  const pasado = await pedir(75); // el tope bajó y ya se había pasado
  assert.equal(pasado.ok, false);
});

test("permiso de NOVA en vivo: a quien no es dueño se le manda con el dueño", async () => {
  const r = await pedir(60, negocio, "basico", "u2");
  assert.match(r.ok ? "" : r.mensaje, /dueño/);
});

test("permiso de NOVA en vivo: cuenta el saldo comprado y no gasta nada al revisar", async () => {
  assert.deepEqual(await pedir(60, { ...negocio, paquetes: { minutos_nova: 3 } }), { ok: true, vidaMs: 13 * MIN });
  const t = tienda(10);
  await permisoDeMinutos(t, negocio, "basico", "u1", AHORA);
  assert.equal((await t.getUso("n1", MES)).minutos_nova, 10);
});
