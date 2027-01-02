import test from "node:test";
import assert from "node:assert/strict";
import { FILTROS, esFiltro, filtroDe, pintarFiltro } from "./filtros-video";

function lienzo() {
  const pasos: string[] = [];
  const ctx = {
    globalCompositeOperation: "source-over",
    globalAlpha: 1,
    fillStyle: "" as unknown,
    save: () => pasos.push("save"),
    restore: () => pasos.push("restore"),
    fillRect: () => pasos.push(`rect ${ctx.globalCompositeOperation} ${ctx.globalAlpha}`),
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  return { ctx, pasos };
}

test("filtros de video: la lista, y lo desconocido cuenta como sin filtro", () => {
  assert.equal(FILTROS[0].id, "ninguno");
  assert.equal(new Set(FILTROS.map((f) => f.id)).size, FILTROS.length);
  assert.ok(esFiltro("cine") && !esFiltro("otro") && !esFiltro(undefined));
  assert.equal(filtroDe("no-existe").id, "ninguno");
  for (const f of FILTROS) assert.ok(f.nombre && f.ayuda, f.id);
});

test("pintarFiltro: sin filtro no toca el lienzo; cada filtro pinta lo suyo y deja el lienzo como estaba", () => {
  const nada = lienzo();
  pintarFiltro(nada.ctx, 100, 100, "ninguno");
  pintarFiltro(nada.ctx, 100, 100, "raro");
  assert.deepEqual(nada.pasos, []);
  const bn = lienzo();
  pintarFiltro(bn.ctx, 100, 100, "bn");
  assert.deepEqual(bn.pasos, ["save", "rect saturation 1", "rect source-over 1", "restore"]); // quita el color y oscurece las orillas
  const cine = lienzo();
  pintarFiltro(cine.ctx, 100, 100, "cine");
  assert.deepEqual(cine.pasos, ["save", "rect soft-light 0.38", "rect source-over 0.14", "rect source-over 1", "restore"]);
  const drama = lienzo();
  pintarFiltro(drama.ctx, 100, 100, "drama");
  assert.equal(drama.pasos.length, 5); // gris, oscuro y viñeta
});
