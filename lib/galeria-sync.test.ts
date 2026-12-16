import { test } from "node:test";
import assert from "node:assert/strict";
import { estadoEnNube, planDeSync, textoDeUso, tipoParaNube } from "./galeria-sync";

const local = (id: string, kind = "imagen", tieneArchivo = true) => ({ id, kind, tieneArchivo });
const base = { nube: [], quitados: [], porBorrar: [], planPago: true };

test("planDeSync: sube lo que solo está aquí y baja lo que solo está en la nube", () => {
  const p = planDeSync({ ...base, locales: [local("a"), local("b")], nube: [{ id: "b" }, { id: "c" }] });
  assert.deepEqual(p, { subir: ["a"], bajar: ["c"] });
});

test("planDeSync: la voz, las grabaciones de pantalla y los enlaces sin archivo no se suben", () => {
  const p = planDeSync({ ...base, locales: [local("v", "voz"), local("p", "pantalla"), local("e", "imagen", false), local("ok", "video")] });
  assert.deepEqual(p.subir, ["ok"]);
});

test("planDeSync: lo que se quitó de la nube no se sube solo; lo borrado aquí no se vuelve a bajar", () => {
  const p = planDeSync({ ...base, locales: [local("a"), local("q")], nube: [{ id: "x" }, { id: "y" }], quitados: ["q"], porBorrar: ["x"] });
  assert.deepEqual(p, { subir: ["a"], bajar: ["y"] });
});

test("planDeSync: lo temporal de la prueba se sube de nuevo solo cuando el negocio ya paga", () => {
  const e = { ...base, locales: [local("a")], nube: [{ id: "a", temporal: true }] };
  assert.deepEqual(planDeSync(e).subir, ["a"]);
  assert.deepEqual(planDeSync({ ...e, planPago: false }).subir, []);
});

test("tipoParaNube: limpia los códecs y rechaza lo que la nube no guarda", () => {
  assert.equal(tipoParaNube("video", "video/webm;codecs=vp9,opus"), "video/webm");
  assert.equal(tipoParaNube("imagen", "image/PNG"), "image/png");
  assert.equal(tipoParaNube("imagen", "image/gif"), "");
  assert.equal(tipoParaNube("voz", "audio/webm"), "");
  assert.equal(tipoParaNube("video", ""), "");
});

test("estadoEnNube y textoDeUso", () => {
  const enNube = new Set(["a"]);
  const quitados = new Set(["q"]);
  assert.equal(estadoEnNube({ id: "a", kind: "imagen" }, enNube, quitados), "nube");
  assert.equal(estadoEnNube({ id: "q", kind: "video" }, enNube, quitados), "quitado");
  assert.equal(estadoEnNube({ id: "z", kind: "video" }, enNube, quitados), "aparato");
  assert.equal(estadoEnNube({ id: "v", kind: "voz" }, enNube, quitados), "no_aplica");
  assert.equal(estadoEnNube({ id: "e", kind: "imagen", external: true }, enNube, quitados), "no_aplica");
  const GB = 1024 ** 3;
  assert.equal(textoDeUso(0, 3 * GB), "0 MB de 3 GB");
  assert.equal(textoDeUso(70_000, 3 * GB), "menos de 1 MB de 3 GB");
  assert.equal(textoDeUso(250 * 1024 * 1024, 3 * GB), "250 MB de 3 GB");
  assert.equal(textoDeUso(1.25 * GB, 2.5 * GB), "1.3 GB de 2.5 GB");
});
