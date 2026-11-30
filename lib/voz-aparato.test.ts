import { test } from "node:test";
import assert from "node:assert/strict";
import { elegirVozAparato, textoParaLeer } from "./voz-aparato";

const v = (lang: string, name = lang, extra: { localService?: boolean } = {}) => ({ lang, name, ...extra });

test("elegirVozAparato: en español prefiere una voz latina sobre la de España", () => {
  assert.equal(elegirVozAparato([v("en-US"), v("es-ES"), v("es-MX")], "es")?.lang, "es-MX");
  assert.equal(elegirVozAparato([v("es-ES"), v("es-US")], "es")?.lang, "es-US");
  assert.equal(elegirVozAparato([v("es_419"), v("es-ES")], "es")?.lang, "es_419");
});

test("elegirVozAparato: si solo hay una voz en español, usa esa; en inglés prefiere la de Estados Unidos", () => {
  assert.equal(elegirVozAparato([v("en-US"), v("es-ES")], "es")?.lang, "es-ES");
  assert.equal(elegirVozAparato([v("en-GB"), v("en-US"), v("es-MX")], "en")?.lang, "en-US");
});

test("elegirVozAparato: entre dos iguales prefiere la que está en el aparato (suena aunque no haya internet)", () => {
  assert.equal(elegirVozAparato([v("es-MX", "en línea", { localService: false }), v("es-MX", "del aparato", { localService: true })], "es")?.name, "del aparato");
});

test("elegirVozAparato: sin voces de ese idioma no elige ninguna (el aparato usa la suya)", () => {
  assert.equal(elegirVozAparato([v("fr-FR")], "es"), null);
  assert.equal(elegirVozAparato([], "es"), null);
});

test("textoParaLeer: quita lo que no se lee bien en voz alta", () => {
  assert.equal(textoParaLeer("Toca «Siguiente» para continuar…"), "Toca Siguiente para continuar.");
  assert.equal(textoParaLeer("  Listo ✅  sube   tus fotos 📸 "), "Listo sube tus fotos");
  assert.equal(textoParaLeer(""), "");
});
