import { test } from "node:test";
import assert from "node:assert/strict";
import { anotar, leerAnotados, MAX_ANOTADOS, nombreDeRespaldo, pendientes, textoAvance, avanceGeneral, tomasParaRespaldo } from "./respaldo-drive";

test("leerAnotados tolera basura y anotar no repite ni crece sin fin", () => {
  assert.deepEqual(leerAnotados(null), []);
  assert.deepEqual(leerAnotados("no es json"), []);
  assert.deepEqual(leerAnotados('{"a":1}'), []);
  assert.deepEqual(leerAnotados('["a", 3, "", "b"]'), ["a", "b"]);
  assert.deepEqual(anotar(["a"], "a"), ["a"]);
  assert.deepEqual(anotar(["a"], "b"), ["a", "b"]);
  const lleno = Array.from({ length: MAX_ANOTADOS }, (_, i) => `id${i}`);
  const mas = anotar(lleno, "nuevo");
  assert.equal(mas.length, MAX_ANOTADOS);
  assert.equal(mas.at(-1), "nuevo");
  assert.equal(mas[0], "id1");
});

test("pendientes: lo que no se ha respaldado, de lo más viejo a lo más nuevo", () => {
  const e = [
    { id: "c", kind: "video" as const, date: "2026-12-17T10:00:00Z" },
    { id: "a", kind: "imagen" as const, date: "2026-12-15T10:00:00Z" },
    { id: "b", kind: "voz" as const, date: "2026-12-16T10:00:00Z" },
    { kind: "imagen" as const, date: "2026-12-14T10:00:00Z" },
  ];
  assert.deepEqual(pendientes(e, ["b"]).map((x) => x.id), ["a", "c"]);
  assert.deepEqual(pendientes(e, ["a", "b", "c"]), []);
});

test("nombreDeRespaldo: tipo, fecha y la extensión que toca", () => {
  const fecha = new Date(2026, 11, 17, 21, 5).toISOString();
  assert.equal(nombreDeRespaldo({ kind: "video", date: fecha, mime: "video/mp4" }), "innovationtech-video-2026-12-17-2105.mp4");
  assert.equal(nombreDeRespaldo({ kind: "pantalla", date: fecha, mime: "video/webm" }), "innovationtech-pantalla-2026-12-17-2105.webm");
  assert.equal(nombreDeRespaldo({ kind: "imagen", date: fecha }, "image/png"), "innovationtech-imagen-2026-12-17-2105.png");
  assert.equal(nombreDeRespaldo({ kind: "imagen", date: fecha }), "innovationtech-imagen-2026-12-17-2105.jpg");
  assert.equal(nombreDeRespaldo({ kind: "voz", date: "sin fecha", mime: "audio/mp4" }), "innovationtech-voz.m4a");
});

test("textoAvance", () => {
  // El porcentaje es de todo el respaldo: sube con cada archivo terminado y con lo que lleva el actual
  assert.equal(textoAvance(0, 12, 40.4), "1 / 12 · 3%");
  assert.equal(textoAvance(6, 12, 0), "7 / 12 · 50%");
  assert.equal(textoAvance(6, 12, 50), "7 / 12 · 54%");
  assert.equal(textoAvance(49, 155, 0), "50 / 155 · 31%");
  assert.equal(textoAvance(12, 12, 140), "12 / 12 · 100%");
  assert.equal(avanceGeneral(0, 0, 50), 0);
});

test("tomas con IA en el respaldo: su id lleva «toma:», se nombran toma-ia y las que no tienen clip no entran", () => {
  const fecha = new Date(2026, 11, 17, 21, 30).getTime();
  const t = tomasParaRespaldo([{ id: "a1", fecha, clipUrl: "https://x/clip.mp4" }, { id: "b2", fecha, clipUrl: "" }]);
  assert.equal(t.length, 1);
  assert.equal(t[0].id, "toma:a1");
  assert.equal(t[0].url, "https://x/clip.mp4");
  assert.equal(nombreDeRespaldo(t[0], "video/mp4"), "innovationtech-toma-ia-2026-12-17-2130.mp4");
  // ya anotada: no se vuelve a subir
  assert.deepEqual(pendientes(t, ["toma:a1"]), []);
});
