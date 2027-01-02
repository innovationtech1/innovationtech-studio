import test from "node:test";
import assert from "node:assert/strict";
import { avisoGratis } from "./gratis-aviso";

test("plan Gratis: al pedir un video NOVA lo dice claro y ofrece la prueba de un solo pago o un plan", () => {
  const a = avisoGratis("gratis", false, "video")!;
  assert.match(a.enPantalla, /En el plan Gratis puedes platicar con NOVA, pero no crear videos\. Para crearlos, prueba Studio completo por \$4\.99 \(un solo pago, no se renueva\) o elige un plan\./);
  assert.match(a.paraNova, /NO se creó nada/);
  assert.match(a.paraNova, /un solo pago y no se renueva/);
  assert.match(a.paraNova, /No digas que lo estás creando/);
  assert.match(avisoGratis("gratis", false, "imagen")!.enPantalla, /no crear imágenes/);
});

test("plan Gratis: quien ya tuvo su prueba solo ve los planes; con su propia cuenta de Cloudflare o con otro plan no hay aviso", () => {
  const a = avisoGratis("gratis", false, "video", true)!;
  assert.doesNotMatch(a.enPantalla, /4\.99/);
  assert.match(a.paraNova, /Básico, Pro o Premium/);
  assert.equal(avisoGratis("gratis", true, "video"), null);
  for (const p of ["prueba", "basico", "pro", "premium", null, undefined]) assert.equal(avisoGratis(p, false, "video"), null);
});
