import test from "node:test";
import assert from "node:assert/strict";
import { alEntrarCuenta, CLAVE_ULTIMA_CUENTA } from "./cambio-de-cuenta";

function almacen(inicial: Record<string, string> = {}, tope = Infinity) {
  const m = new Map(Object.entries(inicial));
  return {
    m,
    getItem: (k: string) => (m.has(k) ? m.get(k)! : null),
    setItem: (k: string, v: string) => {
      if (!m.has(k) && m.size >= tope) throw new Error("QuotaExceededError");
      m.set(k, v);
    },
    removeItem: (k: string) => void m.delete(k),
  };
}

test("primera cuenta en el aparato: solo se anota; la misma cuenta otra vez no cambia nada", () => {
  const a = almacen({ "its-draft:guiado:texto": '"mi video"' });
  assert.equal(alEntrarCuenta(a, "u1"), false);
  assert.equal(a.getItem(CLAVE_ULTIMA_CUENTA), "u1");
  assert.equal(alEntrarCuenta(a, "u1"), false);
  assert.equal(a.getItem("its-draft:guiado:texto"), '"mi video"');
});

test("entra otra cuenta: no ve lo que escribió la anterior, y al volver la primera recupera lo suyo", () => {
  const a = almacen({ [CLAVE_ULTIMA_CUENTA]: "u1", "its-draft:guiado:texto": '"video de u1"', "its-draft:chat:conversaciones": "[1]", "its-draft:nova:voz": '"luna"' });
  assert.equal(alEntrarCuenta(a, "u2"), true);
  assert.equal(a.getItem("its-draft:guiado:texto"), null);
  assert.equal(a.getItem("its-draft:chat:conversaciones"), null);
  assert.equal(a.getItem("its-draft:nova:voz"), '"luna"', "los ajustes del aparato se quedan");
  a.setItem("its-draft:guiado:texto", '"video de u2"');
  assert.equal(alEntrarCuenta(a, "u1"), true);
  assert.equal(a.getItem("its-draft:guiado:texto"), '"video de u1"');
  assert.equal(a.getItem("its-draft:chat:conversaciones"), "[1]");
  assert.equal(alEntrarCuenta(a, "u2"), true);
  assert.equal(a.getItem("its-draft:guiado:texto"), '"video de u2"');
});

test("si no cabe guardar aparte lo de la cuenta que salió, no se cambia ni se pierde nada", () => {
  const a = almacen({ [CLAVE_ULTIMA_CUENTA]: "u1", "its-draft:guiado:texto": '"video de u1"', "its-draft:reel:guion": '"guion"' }, 4);
  assert.equal(alEntrarCuenta(a, "u2"), false);
  assert.equal(a.getItem("its-draft:guiado:texto"), '"video de u1"');
  assert.equal(a.getItem("its-draft:reel:guion"), '"guion"');
  assert.equal(a.getItem(CLAVE_ULTIMA_CUENTA), "u1");
  assert.equal([...a.m.keys()].some((k) => k.startsWith("its-cuenta:")), false);
});
