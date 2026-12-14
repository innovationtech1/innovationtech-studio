import { test } from "node:test";
import assert from "node:assert/strict";
import { fichasDeInicio, pideAutoanalisis, resumenDeRevision, revisarNova, type DatosRevision } from "./nova-revision";
import { HERRAMIENTAS_LIVE, REGLAS_LIVE } from "./nova-live";

const BIEN: DatosRevision = {
  sesion: true, gemini: "bien", microfono: "permitido", camara: "permitido", grabaPantalla: true,
  quedan: { imagenes: 12, voces: 3, tomas_ia: 2 },
  marca: { nombre: true, giro: true, publico: true, tono: true, logo: true },
  videos: 2, imagenes: 5,
};

test("con todo en orden, la revisión no reporta fallas ni avisos", () => {
  const h = revisarNova(BIEN);
  assert.ok(h.length >= 5);
  assert.ok(h.every((x) => x.nivel === "bien"));
  assert.match(resumenDeRevision(h), /^Me revisé: todo en orden/);
});
test("sin sesión, con el cerebro en vivo caído o el micrófono negado, lo dice como falla y cómo arreglarlo", () => {
  const h = revisarNova({ ...BIEN, sesion: false, gemini: "descanso", microfono: "negado" });
  const fallas = h.filter((x) => x.nivel === "falla");
  assert.equal(fallas.length, 3);
  assert.ok(fallas.every((x) => x.arreglo));
  assert.match(resumenDeRevision(h), /3 fallas/);
});
test("lo que se agotó del plan y los datos de marca que faltan salen como avisos", () => {
  const h = revisarNova({ ...BIEN, quedan: { imagenes: 0, voces: 3 }, marca: { nombre: true, giro: false, publico: false, tono: true, logo: false } });
  const avisos = h.filter((x) => x.nivel === "aviso").map((x) => x.texto).join(" | ");
  assert.match(avisos, /imágenes/);
  assert.match(avisos, /Mi marca/);
  assert.match(avisos, /giro/);
  assert.equal(h.filter((x) => x.nivel === "falla").length, 0);
});
test("en un teléfono, no poder grabar la pantalla es un aviso con el camino de subirla, no una falla", () => {
  const h = revisarNova({ ...BIEN, grabaPantalla: false });
  const a = h.find((x) => /pantalla/.test(x.texto));
  assert.equal(a?.nivel, "aviso");
  assert.match(a?.arreglo ?? "", /Subir grabación/);
});
test("el resumen lista primero las fallas, luego los avisos, y cuenta lo que está bien", () => {
  const r = resumenDeRevision(revisarNova({ ...BIEN, sesion: false, quedan: { imagenes: 0 } }));
  assert.ok(r.indexOf("sesión") < r.indexOf("imágenes"));
  assert.match(r, /1 falla\b/);
  assert.match(r, /1 aviso\b/);
});
test("se entiende cuando piden que NOVA se revise, y no se confunde con revisar un video o un texto", () => {
  for (const t of ["revísate", "Nova, haz un autoanálisis", "audítate", "hazte una auditoría", "revisa tu sistema", "haz un diagnóstico de ti misma", "check yourself"]) assert.equal(pideAutoanalisis(t), true, t);
  for (const t of ["revisa mi video", "revisa este texto", "hazme un video de tacos", "audita mis ventas del mes"]) assert.equal(pideAutoanalisis(t), false, t);
});
test("las fichas de inicio se adaptan: sin marca y sin creaciones invitan a empezar", () => {
  const f = fichasDeInicio({ ...BIEN, marca: { nombre: false, giro: false, publico: false, tono: false, logo: false }, videos: 0, imagenes: 0 });
  assert.equal(f.length, 4);
  assert.deepEqual(f.map((x) => x.id), ["marca", "video", "ideas", "studio"]);
});
test("con marca y creaciones, las fichas proponen lo siguiente; si algo se agotó, aparece el plan", () => {
  assert.deepEqual(fichasDeInicio(BIEN).map((x) => x.id), ["video", "comercial", "ideas", "revision"]);
  assert.deepEqual(fichasDeInicio({ ...BIEN, quedan: { imagenes: 0 } }).map((x) => x.id), ["plan", "comercial", "ideas", "revision"]);
});
test("NOVA en vivo puede revisarse y abrir una conversación nueva con herramientas", () => {
  const nombres = HERRAMIENTAS_LIVE.map((h) => h.name);
  assert.ok(nombres.includes("revisar_nova"));
  assert.ok(nombres.includes("nueva_conversacion"));
  assert.match(REGLAS_LIVE, /revisar_nova/);
});
