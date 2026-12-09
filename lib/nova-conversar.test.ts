import test from "node:test";
import assert from "node:assert/strict";
import { MIN_PARA_DECIR, SILENCIO_MS, SIN_OIR_MS, listoParaDecir, textoDictado, tocaEnviar , puedeEscuchar, puedeHablar, terminaPorSilencio } from "./nova-conversar";

test("textoDictado: junta lo firme con lo que todavía se está afinando, sin espacios de más", () => {
  assert.equal(textoDictado(["Quiero un video", " de mi taquería "], "para el viernes"), "Quiero un video de mi taquería para el viernes");
  assert.equal(textoDictado([], ""), "");
  assert.equal(textoDictado(["hola"]), "hola");
});

test("listoParaDecir: espera una oración completa del tamaño mínimo y deja el resto para después", () => {
  assert.equal(listoParaDecir("Claro, me gusta esa idea"), null); // sin punto todavía
  assert.equal(listoParaDecir("Sí. "), null); // completa pero muy corta
  assert.equal(listoParaDecir("Claro, me gusta mucho esa idea para tu taquería."), null); // el punto llegó, falta el espacio de después
  const r = listoParaDecir("Claro, me gusta mucho esa idea para tu taquería. ¿La hacemos de 30 segundos");
  assert.deepEqual(r, { decir: "Claro, me gusta mucho esa idea para tu taquería.", resto: "¿La hacemos de 30 segundos", corte: 48 });
  assert.equal("Claro, me gusta mucho esa idea para tu taquería. ¿La hacemos de 30 segundos".slice(r!.corte).trim(), r!.resto);
});

test("listoParaDecir: si la primera oración es corta, junta las siguientes hasta llegar al mínimo", () => {
  const r = listoParaDecir("¡Va! Me gusta. Podemos abrir con la foto del platillo y cerrar con tu promoción. ¿Te late?");
  assert.ok(r);
  assert.ok(r.decir.length >= MIN_PARA_DECIR);
  assert.equal(r.decir, "¡Va! Me gusta. Podemos abrir con la foto del platillo y cerrar con tu promoción.");
  assert.equal(r.resto, "¿Te late?");
});

test("listoParaDecir: un número con punto no corta la oración", () => {
  assert.equal(listoParaDecir("El plan cuesta 19.50 al mes y trae 30 imágenes"), null);
});

test("tocaEnviar: solo cuando ya dijo algo y lleva callada el tiempo de silencio", () => {
  assert.equal(tocaEnviar("", SILENCIO_MS * 5), false);
  assert.equal(tocaEnviar("   ", SILENCIO_MS * 5), false);
  assert.equal(tocaEnviar("hola NOVA", SILENCIO_MS - 1), false);
  assert.equal(tocaEnviar("hola NOVA", SILENCIO_MS), true);
});

// ---------- Pausa (9 dic 2026): NOVA deja de escuchar y de hablar sin terminar la plática ----------

test("puedeEscuchar: en pausa no se abre el micrófono", () => {
  assert.equal(puedeEscuchar({ activo: true, pausada: false, escuchando: false }), true);
  assert.equal(puedeEscuchar({ activo: true, pausada: true, escuchando: false }), false);
  assert.equal(puedeEscuchar({ activo: false, pausada: false, escuchando: false }), false);
  assert.equal(puedeEscuchar({ activo: true, pausada: false, escuchando: true }), false); // ya está escuchando
});

test("puedeHablar: en pausa NOVA no habla, aunque la plática siga abierta", () => {
  assert.equal(puedeHablar({ activo: true, pausada: false }), true);
  assert.equal(puedeHablar({ activo: true, pausada: true }), false);
  assert.equal(puedeHablar({ activo: false, pausada: false }), false);
});

test("terminaPorSilencio: un minuto sin oír nada termina la plática, pero nunca en pausa", () => {
  const base = { pausada: false, escuchando: true, dicho: "", msSinOir: SIN_OIR_MS + 1 };
  assert.equal(terminaPorSilencio(base), true);
  assert.equal(terminaPorSilencio({ ...base, pausada: true }), false);
  assert.equal(terminaPorSilencio({ ...base, dicho: "hola" }), false);
  assert.equal(terminaPorSilencio({ ...base, msSinOir: SIN_OIR_MS }), false);
  assert.equal(terminaPorSilencio({ ...base, escuchando: false }), false);
});
