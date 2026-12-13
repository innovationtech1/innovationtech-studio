import { test } from "node:test";
import assert from "node:assert/strict";
import { ESPERA_EDITOR, alPedirEditor, avisarDirector, conectarVideo, escucharDirector, ordenarAlDirector, type AvisoDirector } from "./puente-video";

ESPERA_EDITOR.cada = 10;
ESPERA_EDITOR.tope = 80;
const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("sin editor y sin quien lo abra, la orden no se toma", () => {
  assert.equal(ordenarAlDirector("ponle música"), false);
});

test("sin editor abierto, la orden lo pide y se entrega cuando se conecta", async () => {
  let pedidos = 0;
  const quitar = alPedirEditor(() => pedidos++);
  assert.equal(ordenarAlDirector("  hazme un video de tacos  "), true);
  assert.equal(pedidos, 1);
  const recibidas: string[] = [];
  const cerrar = conectarVideo(() => null, (o) => void recibidas.push(o));
  await espera(20);
  assert.deepEqual(recibidas, ["hazme un video de tacos"]);
  cerrar();
  quitar();
});

test("si el editor está ocupado al conectarse, la orden se reintenta hasta que la toma", async () => {
  const quitar = alPedirEditor(() => {});
  ordenarAlDirector("que dure 30 segundos");
  let intentos = 0;
  const cerrar = conectarVideo(() => null, () => ++intentos >= 3, undefined);
  await espera(120);
  assert.equal(intentos, 3);
  cerrar();
  quitar();
});

test("dos órdenes seguidas sin editor: se entrega solo la última", async () => {
  const quitar = alPedirEditor(() => {});
  ordenarAlDirector("primera");
  ordenarAlDirector("segunda");
  const recibidas: string[] = [];
  const cerrar = conectarVideo(() => null, (o) => void recibidas.push(o));
  await espera(40);
  assert.deepEqual(recibidas, ["segunda"]);
  cerrar();
  quitar();
});

test("si el editor nunca toma la orden, se avisa el error una vez", async () => {
  const quitar = alPedirEditor(() => {});
  const avisos: AvisoDirector[] = [];
  const dejar = escucharDirector((e) => avisos.push(e));
  ordenarAlDirector("algo");
  const cerrar = conectarVideo(() => null, () => false);
  await espera(200);
  assert.equal(avisos.length, 1);
  assert.equal(avisos[0].tipo, "error");
  cerrar();
  dejar();
  quitar();
});

test("el video terminado viaja con su dirección", () => {
  const avisos: AvisoDirector[] = [];
  const dejar = escucharDirector((e) => avisos.push(e));
  avisarDirector({ tipo: "video", texto: "Reel: tacos", url: "blob:x", nombre: "reel.mp4" });
  assert.deepEqual(avisos, [{ tipo: "video", texto: "Reel: tacos", url: "blob:x", nombre: "reel.mp4" }]);
  dejar();
});

import { esDirecta, ponerDirecta } from "./puente-video";

test("ejecución directa: encendida de entrada y se puede apagar", () => {
  assert.equal(esDirecta(), true);
  ponerDirecta(false);
  assert.equal(esDirecta(), false);
  ponerDirecta(true);
  assert.equal(esDirecta(), true);
});
