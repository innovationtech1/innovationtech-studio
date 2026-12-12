import { test } from "node:test";
import assert from "node:assert/strict";
import { PATRONES_FOTO, movimientoFoto } from "./movimiento-foto";

const pasos = Array.from({ length: 21 }, (_, k) => k / 20);

test("cada foto se mueve de verdad de principio a fin (más que el zoom suave de antes)", () => {
  for (let i = 0; i < PATRONES_FOTO; i++) {
    const a = movimientoFoto(0, i);
    const b = movimientoFoto(1, i);
    const recorrido = Math.abs(b.z - a.z) / 0.12 + Math.abs(b.dx - a.dx) + Math.abs(b.dy - a.dy);
    assert.ok(recorrido >= 1.5, `patrón ${i}: ${recorrido}`);
  }
});

test("la foto siempre cubre el cuadro: zoom, desplazamiento y giro dentro de lo seguro", () => {
  for (let i = 0; i < PATRONES_FOTO * 2; i++)
    for (const t of pasos) {
      const m = movimientoFoto(t, i);
      assert.ok(m.z >= 1 && m.z <= 1.32, `z ${m.z}`);
      assert.ok(Math.abs(m.dx) <= 1 && Math.abs(m.dy) <= 1);
      assert.ok(Math.abs(m.giro) <= 0.03);
      if (m.giro !== 0) assert.ok(m.z >= 1.08 && m.dx === 0 && m.dy === 0, `giro sin margen en ${i}`);
    }
});

test("dos fotos seguidas no se mueven igual y el tiempo fuera de rango no rompe nada", () => {
  for (let i = 0; i < PATRONES_FOTO; i++) assert.notDeepEqual(movimientoFoto(0.5, i), movimientoFoto(0.5, i + 1));
  assert.deepEqual(movimientoFoto(-3, 0), movimientoFoto(0, 0));
  assert.deepEqual(movimientoFoto(9, 0), movimientoFoto(1, 0));
});

test("arranca y frena suave (sin tirones)", () => {
  const z = (t: number) => movimientoFoto(t, 0).z;
  assert.ok(Math.abs(z(0.05) - z(0)) < Math.abs(z(0.55) - z(0.5)));
});
