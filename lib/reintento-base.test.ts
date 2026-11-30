import { test } from "node:test";
import assert from "node:assert/strict";
import { conReintento, esSinEspacio } from "./reintento-base";

const error = (name: string) => Object.assign(new Error(name), { name });

function base() {
  const b = { abiertas: 0, soltadas: 0 };
  return {
    b,
    abrir: async () => ++b.abiertas,
    soltar: () => void b.soltadas++,
  };
}

test("conReintento: si todo sale bien no reabre nada", async () => {
  const { b, abrir, soltar } = base();
  assert.equal(await conReintento({ abrir, soltar, hacer: async (c) => `ok-${c}` }), "ok-1");
  assert.deepEqual(b, { abiertas: 1, soltadas: 0 });
});

test("conReintento: una conexión que el navegador cerró se suelta, se abre otra y se repite una vez", async () => {
  const { b, abrir, soltar } = base();
  const r = await conReintento({
    abrir,
    soltar,
    hacer: async (c) => {
      if (c === 1) throw error("InvalidStateError"); // «The database connection is closing»
      return `ok-${c}`;
    },
  });
  assert.equal(r, "ok-2");
  assert.deepEqual(b, { abiertas: 2, soltadas: 1 });
});

test("conReintento: si la segunda vez también falla, avisa con ese error (no se queda intentando)", async () => {
  const { b, abrir, soltar } = base();
  await assert.rejects(() => conReintento({ abrir, soltar, hacer: async () => Promise.reject(error("AbortError")) }), /AbortError/);
  assert.equal(b.abiertas, 2);
});

test("conReintento: sin espacio de verdad no se repite (repetir no libera espacio)", async () => {
  const { b, abrir, soltar } = base();
  await assert.rejects(() => conReintento({ abrir, soltar, hacer: async () => Promise.reject(error("QuotaExceededError")) }), /Quota/);
  assert.deepEqual(b, { abiertas: 1, soltadas: 0 });
});

test("conReintento: si ni siquiera se puede abrir, se intenta abrir una vez más", async () => {
  let intentos = 0;
  const r = await conReintento({
    abrir: async () => {
      if (++intentos === 1) throw error("UnknownError");
      return intentos;
    },
    soltar: () => {},
    hacer: async (c) => c,
  });
  assert.equal(r, 2);
});

test("esSinEspacio: reconoce el error de cuota aunque venga envuelto en el mensaje", () => {
  assert.equal(esSinEspacio(error("QuotaExceededError")), true);
  assert.equal(esSinEspacio(new Error("The quota has been exceeded.")), true);
  assert.equal(esSinEspacio(error("InvalidStateError")), false);
  assert.equal(esSinEspacio(null), false);
});
