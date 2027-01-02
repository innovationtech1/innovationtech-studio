import { test } from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_CONFIG } from "./plans";
import { tablasDePlanes, textoDePlanes } from "./planes-tabla";
import { manualPara, partesPara } from "./nova-manual";

const fila = (t: ReturnType<typeof tablasDePlanes>["nova"], inicio: string) => t.find((f) => f.nombre.startsWith(inicio))!;

test("tablas de planes: lo que incluye NOVA sale de la configuración", () => {
  const t = tablasDePlanes(DEFAULT_CONFIG);
  assert.deepEqual(t.precios, { basico: 19, pro: 39, premium: 79 });
  assert.deepEqual(fila(t.nova, "NOVA en vivo"), { nombre: "NOVA en vivo (voz y cámara): minutos al mes (en Gratis, una sola vez)", prueba: "15", gratis: "5", basico: "60", pro: "300", premium: "600" });
  assert.deepEqual(fila(t.nova, "NOVA por escrito"), { nombre: "NOVA por escrito: mensajes y textos al mes", prueba: "100", gratis: "Con tu cuenta", basico: "1,000", pro: "3,000", premium: "6,000" });
  // Básico no trae reels ni voz en off; las tomas, solo con paquete
  assert.equal(fila(t.nova, "Videos que NOVA").basico, "—");
  assert.equal(fila(t.nova, "Voz en off").basico, "—");
  assert.equal(fila(t.nova, "Tomas de video").basico, "Con paquete");
  assert.equal(fila(t.nova, "Tomas de video").pro, "20");
  assert.equal(fila(t.studio, "Personas").pro, "3");
});

test("tablas de planes: el plan Gratis dice qué va con la cuenta del cliente y qué no trae", () => {
  const t = tablasDePlanes(DEFAULT_CONFIG);
  for (const inicio of ["NOVA por escrito", "Imágenes que NOVA", "Voz en off"]) assert.equal(fila(t.nova, inicio).gratis, "Con tu cuenta", inicio);
  assert.equal(fila(t.studio, "Subtítulos").gratis, "Con tu cuenta");
  assert.equal(fila(t.nova, "Tomas de video").gratis, "—");
  assert.equal(fila(t.studio, "Reels y editor de video").gratis, "Sí");
  assert.equal(fila(t.studio, "Galería en la nube").gratis, "—");
  assert.equal(fila(t.studio, "Galería en la nube").pro, "Sí");
  assert.equal(fila(t.studio, "Personas").gratis, "1");
  // Básico sigue igual: sin voz en off no es «con tu cuenta», es que no viene
  assert.equal(fila(t.nova, "Voz en off").basico, "—");
  // Si el administrador le da cupo de Studio al plan Gratis, la tabla muestra el número
  const cfg = structuredClone(DEFAULT_CONFIG);
  cfg.limitesMes.gratis.textos = 20;
  assert.equal(fila(tablasDePlanes(cfg).nova, "NOVA por escrito").gratis, "20");
});

test("tablas de planes: si cambia la configuración, cambia la tabla", () => {
  const cfg = structuredClone(DEFAULT_CONFIG);
  cfg.limitesMes.pro.minutos_nova = 500;
  cfg.precios.pro.monto = 49;
  const t = tablasDePlanes(cfg);
  assert.equal(fila(t.nova, "NOVA en vivo").pro, "500");
  assert.equal(t.precios.pro, 49);
});

test("NOVA sabe los planes: el manual trae la parte de planes cuando se pregunta por ellos", () => {
  const texto = textoDePlanes(DEFAULT_CONFIG);
  assert.match(texto, /NOVA en vivo \(voz y cámara\): minutos al mes \(en Gratis, una sola vez\): Prueba 15 · Gratis 5 · Básico 60 · Pro 300 · Premium 600/);
  assert.match(texto, /Al terminar la prueba la cuenta pasa sola al plan Gratis: no se bloquea/);
  assert.match(texto, /Prueba de \$4\.99 en un solo pago que no se renueva/);
  assert.match(texto, /Ya no hay prueba gratis/);
  for (const p of ["¿qué incluye el plan Pro?", "cuánto cuesta el básico", "¿cuántos minutos tengo con NOVA?", "what plans do you have?"]) {
    const partes = partesPara({ pregunta: p });
    assert.ok(partes !== "todo" && partes.includes("planes"), p);
    assert.match(manualPara({ pregunta: p }), /PLANES DE STUDIO/);
  }
  const otra = partesPara({ pregunta: "¿cómo hago un carrusel?" });
  assert.ok(otra !== "todo" && !otra.includes("planes"));
});
