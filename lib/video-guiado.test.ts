import { test } from "node:test";
import assert from "node:assert/strict";
import {
  GUIADO_VACIO,
  MAX_LINEA_GUIADA,
  aSecuencia,
  archivoDeFoto,
  avanceDe,
  limpiarAvance,
  retomar,
  agregarFotos,
  alternarAnimar,
  avanzar,
  faltaPara,
  limpiarTextoGuiado,
  mensajeNova,
  moverFoto,
  quitarFoto,
  regresar,
  type EstadoGuiado,
  type FotoGuiada,
} from "./video-guiado";

const fotos = (n: number, desde = 1): FotoGuiada[] => Array.from({ length: n }, (_, i) => ({ id: `f${desde + i}`, src: `data:image/jpeg;base64,${desde + i}` }));
const con = (n: number, extra: Partial<EstadoGuiado> = {}): EstadoGuiado => ({ ...GUIADO_VACIO, fotos: fotos(n), ...extra });

test("agregarFotos: entran hasta 8 y avisa cuántas sobraron", () => {
  const r = agregarFotos(con(6), fotos(5, 7));
  assert.equal(r.estado.fotos.length, 8);
  assert.equal(r.sobraron, 3);
  assert.deepEqual(r.estado.fotos.map((f) => f.id), ["f1", "f2", "f3", "f4", "f5", "f6", "f7", "f8"]);
});

test("agregarFotos: no repite una foto que ya estaba", () => {
  const r = agregarFotos(con(2), [{ id: "f2", src: "x" }, { id: "f9", src: "y" }]);
  assert.deepEqual(r.estado.fotos.map((f) => f.id), ["f1", "f2", "f9"]);
  assert.equal(r.sobraron, 0);
});

test("quitarFoto: se lleva también su línea y su marca de animar", () => {
  const e = quitarFoto(con(3, { lineas: { f1: "uno", f2: "dos" }, animar: ["f2", "f3"] }), "f2");
  assert.deepEqual(e.fotos.map((f) => f.id), ["f1", "f3"]);
  assert.deepEqual(e.lineas, { f1: "uno" });
  assert.deepEqual(e.animar, ["f3"]);
});

test("moverFoto: cambia de lugar con la vecina y no hace nada en los extremos", () => {
  assert.deepEqual(moverFoto(con(3), "f2", -1).fotos.map((f) => f.id), ["f2", "f1", "f3"]);
  assert.deepEqual(moverFoto(con(3), "f2", 1).fotos.map((f) => f.id), ["f1", "f3", "f2"]);
  assert.deepEqual(moverFoto(con(3), "f1", -1).fotos.map((f) => f.id), ["f1", "f2", "f3"]);
  assert.deepEqual(moverFoto(con(3), "f3", 1).fotos.map((f) => f.id), ["f1", "f2", "f3"]);
});

test("faltaPara: dice qué falta en cada paso, o null si se puede seguir", () => {
  assert.equal(faltaPara(con(1)), "Sube al menos 2 fotos.");
  assert.equal(faltaPara(con(2)), null);
  assert.equal(faltaPara(con(2, { paso: 2, tema: "   " })), "Escribe de qué trata el video.");
  assert.equal(faltaPara(con(2, { paso: 2, tema: "Promo de tortas" })), null);
  assert.equal(faltaPara(con(2, { paso: 3 })), null); // una línea vacía no detiene
});

test("avanzar y regresar: no se saltan lo que falta, no se salen de 1 a 4 y no borran nada", () => {
  assert.equal(avanzar(con(1)).paso, 1);
  const dos = avanzar(con(2));
  assert.equal(dos.paso, 2);
  assert.equal(avanzar(dos).paso, 2); // falta el tema
  const tres = avanzar({ ...dos, tema: "Promo" });
  assert.equal(tres.paso, 3);
  assert.equal(avanzar(tres).paso, 4);
  assert.equal(avanzar(avanzar(tres)).paso, 5);
  assert.equal(avanzar(avanzar(avanzar(tres))).paso, 5); // al 6 (listo) solo se llega creando el video
  const atras = regresar({ ...tres, lineas: { f1: "torta" } });
  assert.equal(atras.paso, 2);
  assert.equal(atras.tema, "Promo");
  assert.deepEqual(atras.lineas, { f1: "torta" });
  assert.equal(atras.fotos.length, 2);
  assert.equal(regresar(con(2)).paso, 1);
});

test("alternarAnimar: marca y desmarca, sin pasarse de las tomas que quedan", () => {
  const una = alternarAnimar(con(3), "f1", 1);
  assert.deepEqual(una.animar, ["f1"]);
  assert.deepEqual(alternarAnimar(una, "f2", 1).animar, ["f1"]); // ya no queda otra
  assert.deepEqual(alternarAnimar(una, "f1", 1).animar, []); // desmarcar siempre se puede
  assert.deepEqual(alternarAnimar(con(3), "f1", 0).animar, []);
  assert.deepEqual(alternarAnimar(una, "f2").animar, ["f1", "f2"]); // sin tope conocido
  assert.deepEqual(alternarAnimar(con(3), "no-existe").animar, []);
});

test("mensajeNova: una instrucción corta por paso", () => {
  assert.equal(mensajeNova(con(0)), "Sube las fotos de tu video, en el orden en que quieres que salgan.");
  assert.equal(mensajeNova(con(2, { paso: 2 })), "Cuéntame en una frase de qué es el video.");
  assert.equal(mensajeNova(con(2, { paso: 3 })), "Escribe en pocas palabras qué se ve en cada foto. Con eso escribo el guion.");
  assert.equal(mensajeNova(con(2, { paso: 6 })), "Listo. Tu video ya está en el editor.");
  assert.match(mensajeNova(con(2, { paso: 4 })), /voz/);
  assert.match(mensajeNova(con(2, { paso: 5 })), /música/);
});

test("mensajeNova: avisa del máximo de fotos y de que no quedan animaciones", () => {
  assert.match(mensajeNova(con(8), { sobraron: 2 }), /El máximo son 8 fotos\.$/);
  assert.doesNotMatch(mensajeNova(con(8), { sobraron: 0 }), /máximo/);
  assert.match(mensajeNova(con(2, { paso: 3 }), { tomasQuedan: 0 }), /Hoy no te quedan animaciones con IA\.$/);
  assert.doesNotMatch(mensajeNova(con(2, { paso: 3 }), { tomasQuedan: 2 }), /no te quedan/);
  assert.doesNotMatch(mensajeNova(con(2, { paso: 3 })), /no te quedan/);
});

test("aSecuencia: una línea por foto en orden; la vacía viaja como «Foto N» y la larga se recorta", () => {
  const larga = "a".repeat(MAX_LINEA_GUIADA + 30);
  const s = aSecuencia(con(3, { tema: "  Promo de tortas  ", formato: "1:1", lineas: { f1: "  torta   cubana ", f3: larga }, animar: ["f3"] }));
  assert.equal(s.tema, "Promo de tortas");
  assert.equal(s.formato, "1:1");
  assert.deepEqual(s.fotos, ["data:image/jpeg;base64,1", "data:image/jpeg;base64,2", "data:image/jpeg;base64,3"]);
  assert.deepEqual(s.momentos, ["torta cubana", "Foto 2", "a".repeat(MAX_LINEA_GUIADA)]);
  assert.deepEqual(s.animar, [false, false, true]);
});

test("limpiarTextoGuiado: lo guardado que no sirve vuelve a lo de fábrica, sin romperse", () => {
  assert.deepEqual(limpiarTextoGuiado(null), { tema: "", formato: "9:16", giro: "" });
  assert.deepEqual(limpiarTextoGuiado({ tema: 5, formato: "raro", giro: "inventado" }), { tema: "", formato: "9:16", giro: "" });
  assert.deepEqual(limpiarTextoGuiado({ tema: "Promo", formato: "16:9", giro: "tienda" }), { tema: "Promo", formato: "16:9", giro: "tienda" });
  assert.equal(limpiarTextoGuiado({ tema: "x".repeat(500), formato: "1:1" }).tema.length, 200);
});

import { fotosSinLinea, llenarLineas } from "./video-guiado";

test("fotosSinLinea: las fotos que todavía no tienen escrito qué se ve", () => {
  assert.deepEqual(fotosSinLinea(con(3, { lineas: { f1: "torta", f2: "   " } })).map((f) => f.id), ["f2", "f3"]);
  assert.deepEqual(fotosSinLinea(con(2, { lineas: { f1: "a", f2: "b" } })), []);
});

test("llenarLineas: pone lo que NOVA vio solo donde la persona no había escrito nada", () => {
  const e = con(3, { lineas: { f1: "Lo que yo escribí" } });
  const r = llenarLineas(e, ["f1", "f2", "f3"], ["Otra cosa", "Una torta en la mesa", null]);
  assert.deepEqual(r.estado.lineas, { f1: "Lo que yo escribí", f2: "Una torta en la mesa" });
  assert.equal(r.llenas, 1);
  assert.equal(r.faltaron, 1);
});

test("llenarLineas: ignora fotos que ya no están y respuestas que no son texto", () => {
  const r = llenarLineas(con(2), ["f1", "se-fue", "f2"], ["Un local", "Fantasma", 5 as unknown as string]);
  assert.deepEqual(r.estado.lineas, { f1: "Un local" });
  assert.equal(r.llenas, 1);
  assert.equal(r.faltaron, 1);
});

test("mensajeNova: en el paso 3 cuenta cómo le fue viendo las fotos", () => {
  const e = con(2, { paso: 3 });
  assert.equal(mensajeNova(e, { vision: "viendo" }), "Estoy viendo tus fotos…");
  assert.equal(mensajeNova(e, { vision: "lista" }), "Vi tus fotos y escribí lo que se ve en cada una. Cambia lo que no te guste.");
  assert.equal(mensajeNova(e, { vision: "parcial" }), "Vi casi todas tus fotos. Escribe tú las que quedaron vacías.");
  assert.equal(mensajeNova(e, { vision: "fallo" }), "No pude ver tus fotos. Escribe en pocas palabras qué se ve en cada una.");
  assert.match(mensajeNova(e, { vision: "lista", tomasQuedan: 0 }), /Hoy no te quedan animaciones con IA\.$/);
  assert.equal(mensajeNova(con(2, { paso: 2 }), { vision: "viendo" }), "Cuéntame en una frase de qué es el video.");
});

test("aSecuencia: lleva la plantilla del giro elegido, y no lleva nada si no se eligió", () => {
  assert.equal(aSecuencia(con(2, { giro: "restaurante" })).plantilla, "restaurante");
  assert.equal("plantilla" in aSecuencia(con(2)), false);
  assert.equal("plantilla" in aSecuencia(con(2, { giro: "inventado" })), false);
});

// —— Retomar el video donde se quedó ——

test("avanceDe: guarda el paso, el orden de las fotos, sus líneas y cuáles se animan (las fotos van aparte)", () => {
  const a = avanceDe(con(3, { paso: 3, lineas: { f1: "torta", f3: "local" }, animar: ["f2"] }));
  assert.deepEqual(a, { paso: 3, fotos: ["f1", "f2", "f3"], lineas: { f1: "torta", f3: "local" }, animar: ["f2"] });
});

test("avanceDe: sin fotos, o con el video ya entregado al editor, no hay nada que retomar", () => {
  assert.equal(avanceDe(con(0)), null);
  assert.equal(avanceDe(con(3, { paso: 6 })), null);
  assert.equal(avanceDe(con(3, { paso: 4 }))?.paso, 4);
});

test("limpiarAvance: lo guardado que no sirve se descarta sin romperse", () => {
  assert.equal(limpiarAvance(null), null);
  assert.equal(limpiarAvance({ paso: 2, fotos: "x" }), null);
  assert.equal(limpiarAvance({ paso: 2, fotos: [] }), null);
  const a = limpiarAvance({ paso: 9, fotos: ["f1", 5, "f2", "f1"], lineas: { f1: "a".repeat(300), f9: 3 }, animar: ["f2", "zz", 1] });
  assert.deepEqual(a, { paso: 1, fotos: ["f1", "f2"], lineas: { f1: "a".repeat(80) }, animar: ["f2"] });
});

test("retomar: vuelve con las fotos en su orden, sus líneas y el paso donde iba", () => {
  const a = { paso: 3 as const, fotos: ["f1", "f2", "f3"], lineas: { f1: "torta", f2: "agua" }, animar: ["f3"] };
  const r = retomar(a, [{ id: "f3", src: "c" }, { id: "f1", src: "a" }, { id: "f2", src: "b" }]);
  assert.deepEqual(r.fotos.map((f) => f.id), ["f1", "f2", "f3"]);
  assert.equal(r.paso, 3);
  assert.deepEqual(r.lineas, { f1: "torta", f2: "agua" });
  assert.deepEqual(r.animar, ["f3"]);
});

test("retomar: una foto que ya no está en el dispositivo se quita con su línea; si quedan menos de 2, se vuelve al paso 1", () => {
  const a = { paso: 3 as const, fotos: ["f1", "f2", "f3"], lineas: { f1: "torta", f2: "agua" }, animar: ["f2"] };
  const r = retomar(a, [{ id: "f1", src: "a" }, { id: "f3", src: "c" }]);
  assert.deepEqual(r.fotos.map((f) => f.id), ["f1", "f3"]);
  assert.deepEqual(r.lineas, { f1: "torta" });
  assert.deepEqual(r.animar, []);
  assert.equal(r.paso, 3);
  assert.equal(retomar(a, [{ id: "f1", src: "a" }]).paso, 1);
  assert.deepEqual(retomar(a, []), { paso: 1, fotos: [], lineas: {}, animar: [] });
});

test("archivoDeFoto: cada foto guardada tiene un nombre propio que la limpieza de videos no toca", () => {
  assert.equal(archivoDeFoto("g1"), "guiado-g1");
});

test("tomas con IA guardadas: entran como foto, no se animan otra vez y viajan al editor", async () => {
  const { limpiarAvance: limpiar, avanceDe: avance, retomar: retoma } = await import("./video-guiado");
  const { limpiarEntrante, clipsDeSecuencia } = await import("./secuencia-video");
  const toma = { id: "t9", movimiento: "zoom lento", clipUrl: "https://x.test/t9.mp4", cuando: 5 };
  let e = agregarFotos(con(1), [{ id: "a", src: "data:image/jpeg;base64,AA", toma }]).estado;
  e = agregarFotos(e, [{ id: "b", src: "data:image/jpeg;base64,BB", toma }]).estado; // la misma toma otra vez: no entra
  assert.equal(e.fotos.length, 2);
  assert.deepEqual(alternarAnimar(e, "a").animar, []); // ya está animada
  const s = aSecuencia({ ...e, animar: ["a", "f1"] });
  assert.deepEqual(s.animar, [true, false]);
  assert.deepEqual(s.tomas, [null, toma]);
  const limpia = limpiarEntrante({ ...s, n: 1 })!;
  assert.deepEqual(limpia.tomas, [null, toma]);
  const clips = clipsDeSecuencia(limpia.fotos, limpia.momentos, 15, limpia.animar, limpia.tomas);
  assert.equal(clips[1].tipo, "toma");
  assert.equal(clips[1].trabajoId, "t9");
  assert.equal(clips[0].trabajoId, undefined);
  // Al retomar el video a medias, la toma sigue siendo toma
  const guardado = limpiar(JSON.parse(JSON.stringify(avance(e))))!;
  assert.deepEqual(guardado.tomas, { a: toma });
  assert.deepEqual(retoma(guardado, e.fotos.map((f) => ({ id: f.id, src: f.src }))).fotos[1].toma, toma);
  assert.equal(aSecuencia(con(2)).tomas, undefined);
});
