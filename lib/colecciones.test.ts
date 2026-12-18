import { test, afterEach } from "node:test";
import assert from "node:assert/strict";
import { colecciones, prefijoColecciones } from "./colecciones";

const antes = process.env.STUDIO_COLECCION_PREFIJO;
afterEach(() => {
  if (antes === undefined) delete process.env.STUDIO_COLECCION_PREFIJO;
  else process.env.STUDIO_COLECCION_PREFIJO = antes;
});

test("colecciones: sin prefijo, los nombres de siempre", () => {
  delete process.env.STUDIO_COLECCION_PREFIJO;
  assert.equal(prefijoColecciones(), "studio_");
  assert.deepEqual(colecciones(), {
    usuarios: "studio_usuarios",
    negocios: "studio_negocios",
    uso: "studio_uso",
    invitaciones: "studio_invitaciones",
    config: "studio_config",
    pagosManuales: "studio_pagos_manuales",
    stripeEventos: "studio_stripe_eventos",
    movimientosPaquetes: "studio_paquetes_movimientos",
    clavesIa: "studio_claves_ia",
    cuentasBorradas: "studio_cuentas_borradas",
    huellasPrueba: "studio_huellas_prueba",
    trabajosVideo: "studio_trabajos_video",
    cacheVideo: "studio_cache_video",
    gastoVideo: "studio_gasto_video",
    candados: "studio_candados",
    tomasDia: "studio_tomas_dia",
    soporteMensajes: "studio_soporte_mensajes",
    soporteImagenes: "studio_soporte_imagenes",
    soporteHilos: "studio_soporte_hilos",
    ideas: "studio_ideas",
    pushAparatos: "studio_push_aparatos",
    secretos: "studio_secretos",
    galeria: "studio_galeria",
    galeriaUso: "studio_galeria_uso",
    marcas: "studio_marcas",
  });
});

test("colecciones: con prefijo de pruebas, todas cambian", () => {
  process.env.STUDIO_COLECCION_PREFIJO = "prueba_studio_";
  const c = colecciones();
  assert.equal(c.negocios, "prueba_studio_negocios");
  assert.equal(c.stripeEventos, "prueba_studio_stripe_eventos");
  assert.equal(c.movimientosPaquetes, "prueba_studio_paquetes_movimientos");
  assert.equal(c.clavesIa, "prueba_studio_claves_ia");
  for (const nombre of Object.values(c)) assert.ok(nombre.startsWith("prueba_studio_"));
});

test("colecciones: prefijo vacío usa studio_", () => {
  process.env.STUDIO_COLECCION_PREFIJO = "  ";
  assert.equal(prefijoColecciones(), "studio_");
});

test("colecciones: prefijo inválido falla en voz alta (nunca usa en silencio los datos del sitio principal)", () => {
  process.env.STUDIO_COLECCION_PREFIJO = "a/b";
  assert.throws(() => prefijoColecciones(), /STUDIO_COLECCION_PREFIJO/);
  assert.throws(() => colecciones(), /STUDIO_COLECCION_PREFIJO/);
});
