import test from "node:test";
import assert from "node:assert/strict";
import { CAMBIOS_RAPIDOS, cambioRapido } from "./cambios-rapidos";
import { validarAcciones } from "./director";
import { MUSIC_STYLES } from "./music";
import { VOICES } from "./voices";

test("cambios rápidos: cada botón es una orden que el Director acepta tal cual", () => {
  const catalogo = { estilos: MUSIC_STYLES.map((e) => e.id), voces: VOICES.map((v) => ({ id: v.id, genero: v.gender })) };
  const ids = new Set<string>();
  for (const g of CAMBIOS_RAPIDOS) {
    assert.ok(g.cambios.length > 0, g.id);
    for (const c of g.cambios) {
      assert.ok(!ids.has(c.id), `repetido: ${c.id}`);
      ids.add(c.id);
      const r = validarAcciones({ acciones: c.acciones }, catalogo as never);
      assert.equal(r.acciones.length, c.acciones.length, `el Director no acepta «${c.nombre}»`);
      assert.ok(c.hecho.endsWith("."), c.id);
    }
  }
  assert.equal(cambioRapido("dinamico")?.nombre, "Dinámico");
  assert.equal(cambioRapido("no-existe"), null);
  // Solo las voces nuevas gastan algo, y lo dicen
  assert.deepEqual(CAMBIOS_RAPIDOS.flatMap((g) => g.cambios).filter((c) => c.nota).map((c) => c.id), ["voz-mujer", "voz-hombre"]);
});
