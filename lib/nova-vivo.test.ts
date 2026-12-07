import { test } from "node:test";
import assert from "node:assert/strict";
import { EN } from "./locales/en";
import { MAX_VOZ_NOVA, trozosDeVoz } from "./nova-voz";
import { ENTRE_VOCES_VIVO_MS, FRASES_VIVO, INACTIVO_VIVO_MS, claveAudioVivo, debeHablarVivo, fraseVivo, palabrasDe, palabrasLeidas } from "./nova-vivo";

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
