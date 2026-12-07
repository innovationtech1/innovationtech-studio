import { test } from "node:test";
import assert from "node:assert/strict";
import { EN } from "./locales/en";
import { MAX_VOZ_NOVA, trozosDeVoz } from "./nova-voz";
import {
  ENTRE_VOCES_VIVO_MS,
  FRASES_VIVO,
  INACTIVO_VIVO_MS,
  MENSAJES_VIVO,
  accionVivo,
  claveAudioVivo,
  debeHablarVivo,
  fraseVivo,
  palabrasDe,
  palabrasLeidas,
  saludoDelDia,
  textoSaludo,
} from "./nova-vivo";

test("las frases caben en un solo audio, se leen tal cual y tienen traducción", () => {
  assert.ok(FRASES_VIVO.length >= 4);
  for (const f of FRASES_VIVO) {
    assert.ok(f.length <= MAX_VOZ_NOVA);
    assert.deepEqual(trozosDeVoz(f), [f]); // la voz dice justo lo que se ve (así el resaltado coincide)
    assert.ok(EN[f], `falta en inglés: ${f}`);
    assert.deepEqual(trozosDeVoz(EN[f]), [EN[f]]);
  }
});

test("la lista de frases da la vuelta", () => {
  assert.equal(fraseVivo(0), FRASES_VIVO[0]);
  assert.equal(fraseVivo(FRASES_VIVO.length), FRASES_VIVO[0]);
  assert.equal(fraseVivo(FRASES_VIVO.length + 1), FRASES_VIVO[1]);
  assert.equal(fraseVivo(-1), FRASES_VIVO[FRASES_VIVO.length - 1]);
});

test("las palabras se resaltan poco a poco y nunca de más", () => {
  const t = "Hola soy NOVA y te ayudo";
  const n = palabrasDe(t).length;
  assert.equal(palabrasLeidas(t, 0), 0);
  assert.equal(palabrasLeidas(t, -1), 0);
  assert.equal(palabrasLeidas(t, NaN), 0);
  assert.equal(palabrasLeidas(t, 0.01), 1);
  assert.equal(palabrasLeidas(t, 1), n);
  assert.equal(palabrasLeidas(t, 5), n);
  assert.equal(palabrasLeidas("", 0.5), 0);
  let antes = 0;
  for (let p = 0; p <= 1; p += 0.05) {
    const ahora = palabrasLeidas(t, p);
    assert.ok(ahora >= antes && ahora <= n);
    antes = ahora;
  }
  assert.equal(palabrasLeidas(t, 0.5), 3); // «NOVA» empieza justo antes de la mitad
});

test("NOVA en vivo: saluda al primer toque y luego espera 3 min y a que el cliente esté quieto", () => {
  const base = { vivo: true, interactuo: true, bienvenidaVisible: true, hablando: false, ocupado: false, yaSaludo: false, desdeUltimaVozMs: 0, inactivoMs: 0 };
  assert.equal(debeHablarVivo(base), true);
  assert.equal(debeHablarVivo({ ...base, vivo: false }), false);
  assert.equal(debeHablarVivo({ ...base, interactuo: false }), false);
  assert.equal(debeHablarVivo({ ...base, bienvenidaVisible: false }), false);
  assert.equal(debeHablarVivo({ ...base, hablando: true }), false);
  assert.equal(debeHablarVivo({ ...base, ocupado: true }), false);
  const despues = { ...base, yaSaludo: true };
  assert.equal(debeHablarVivo(despues), false);
  assert.equal(debeHablarVivo({ ...despues, desdeUltimaVozMs: ENTRE_VOCES_VIVO_MS, inactivoMs: INACTIVO_VIVO_MS - 1 }), false);
  assert.equal(debeHablarVivo({ ...despues, desdeUltimaVozMs: ENTRE_VOCES_VIVO_MS - 1, inactivoMs: INACTIVO_VIVO_MS }), false);
  assert.equal(debeHablarVivo({ ...despues, desdeUltimaVozMs: ENTRE_VOCES_VIVO_MS, inactivoMs: INACTIVO_VIVO_MS }), true);
});

test("la llave del audio guardado cambia con la frase, la voz y el idioma", () => {
  const a = claveAudioVivo(FRASES_VIVO[0], "es-estrella", "es");
  assert.equal(a, claveAudioVivo(FRASES_VIVO[0], "es-estrella", "es"));
  assert.notEqual(a, claveAudioVivo(FRASES_VIVO[1], "es-estrella", "es"));
  assert.notEqual(a, claveAudioVivo(FRASES_VIVO[0], "es-otra", "es"));
  assert.notEqual(a, claveAudioVivo(FRASES_VIVO[0], "es-estrella", "en"));
  assert.match(a, /^\/__nova-vivo\/es\/es-estrella\/[a-z0-9]+-\d+$/);
});

test("el saludo va con la hora del día y con el nombre del negocio", () => {
  assert.equal(saludoDelDia(5), "Buenos días");
  assert.equal(saludoDelDia(11), "Buenos días");
  assert.equal(saludoDelDia(12), "Buenas tardes");
  assert.equal(saludoDelDia(18), "Buenas tardes");
  assert.equal(saludoDelDia(19), "Buenas noches");
  assert.equal(saludoDelDia(0), "Buenas noches");
  assert.equal(saludoDelDia(4), "Buenas noches");
  assert.equal(textoSaludo("Buenas tardes", "  Tortas   Tortuga ", "¿Qué creamos hoy?"), "Buenas tardes, Tortas Tortuga. ¿Qué creamos hoy?");
  assert.equal(textoSaludo("Buenos días", "", "¿Qué creamos hoy?"), "Buenos días. ¿Qué creamos hoy?");
  for (const t of ["Buenos días", "Buenas tardes", "Buenas noches", "¿Qué creamos hoy?"]) assert.ok(EN[t], `falta en inglés: ${t}`);
  // saludo + frase caben en un solo audio con un nombre de negocio normal (así el resaltado coincide)
  const junto = `${textoSaludo("Buenas noches", "Taquería y Mariscos El Pelón de San Antonio", "¿Qué creamos hoy?")} ${FRASES_VIVO[0]}`;
  assert.equal(trozosDeVoz(junto).length, 1);
});

test("«Hazlo»: solo algunas frases llevan acción, y sus mensajes tienen traducción", () => {
  assert.equal(accionVivo(0), null);
  assert.deepEqual(accionVivo(2), { tipo: "video" });
  assert.deepEqual(accionVivo(2 + FRASES_VIVO.length), { tipo: "video" });
  const a = accionVivo(1);
  assert.ok(a && a.tipo === "mensaje" && a.mensaje.length > 20);
  assert.ok(MENSAJES_VIVO.length >= 1);
  for (const m of MENSAJES_VIVO) assert.ok(EN[m], `falta en inglés: ${m}`);
});
