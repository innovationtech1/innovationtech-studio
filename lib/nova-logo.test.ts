import { test } from "node:test";
import assert from "node:assert/strict";
import { llevaLogo, lugarDelLogo, MARGEN_LOGO, PARTE_LOGO, pideSuLogo, quitaSuLogo, reglaLogo } from "./nova-logo";

test("pideSuLogo: reconoce cuando la persona quiere su logo en la imagen", () => {
  for (const t of [
    "Créame un anuncio navideño con mi logo",
    "hazme una imagen de torta con papas con el logo de mi negocio",
    "una foto de tacos y ponle el logo",
    "quiero un anuncio que lleve nuestro logotipo",
    "Haz un anuncio con logo",
    "Agrégale mi logo",
    "make a Christmas ad with my logo",
    "an image of a burger with our logo",
  ])
    assert.equal(pideSuLogo(t), true, t);
});

test("pideSuLogo: pedir que se CREE un logo no es pedir que se ponga el suyo", () => {
  for (const t of ["hazme un logo para mi taquería", "diseña el logo de mi negocio", "necesito un logo nuevo", "create a logo for my bakery", "una imagen de torta con papas", "sin logo, por favor", "quítale el logo"])
    assert.equal(pideSuLogo(t), false, t);
});

test("quitaSuLogo y llevaLogo: el logo se queda al pedir un cambio y se va cuando lo pide", () => {
  assert.equal(quitaSuLogo("ahora sin el logo"), true);
  assert.equal(quitaSuLogo("ponle fondo rojo"), false);
  assert.equal(llevaLogo({ pedido: "anuncio con mi logo" }), true);
  assert.equal(llevaLogo({ pedido: "ponle fondo rojo", anteriorConLogo: true }), true);
  assert.equal(llevaLogo({ pedido: "ponle fondo rojo" }), false);
  assert.equal(llevaLogo({ pedido: "quítale el logo", anteriorConLogo: true }), false);
});

test("lugarDelLogo: abajo a la derecha, con margen y sin deformar", () => {
  const l = lugarDelLogo(1024, 1024, 512, 256)!;
  assert.equal(l.w, Math.round(1024 * PARTE_LOGO));
  assert.equal(l.h, Math.round(l.w / 2));
  const m = Math.round(1024 * MARGEN_LOGO);
  assert.equal(l.x + l.w + m, 1024);
  assert.equal(l.y + l.h + m, 1024);
  // En vertical se mide con el lado menor y nunca se sale de la imagen
  const v = lugarDelLogo(720, 1280, 300, 600)!;
  assert.equal(v.h, Math.round(720 * PARTE_LOGO));
  assert.ok(v.x >= 0 && v.y >= 0 && v.x + v.w <= 720 && v.y + v.h <= 1280);
  assert.equal(lugarDelLogo(0, 100, 10, 10), null);
  assert.equal(lugarDelLogo(100, 100, 0, 10), null);
});

test("reglaLogo: con logo NOVA promete ponerlo; sin logo manda a subirlo en Mi marca", () => {
  assert.match(reglaLogo(true), /pone encima su logo real/);
  assert.match(reglaLogo(true), /No la mandes al Editor/);
  assert.match(reglaLogo(false), /lo suba en Mi marca/);
});
