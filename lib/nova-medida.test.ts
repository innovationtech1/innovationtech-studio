import { test } from "node:test";
import assert from "node:assert/strict";
import { instruccionesNova, type CuentaNova } from "./nova";
import { compactar, type MsgIA } from "./nova-memoria";

// NOVA eficiente (9 dic 2026): las metas de ahorro, fijadas con pruebas.
// «Antes» = lo que se mandaba en cada mensaje: todas las reglas + el manual completo (hoy sale igual sin sección ni pregunta).

const CUENTA: CuentaNova = {
  plan: "pro",
  estado: "activo",
  limites: { textos: 3000, imagenes: 1000, tomas_ia: 20 },
  uso: { textos: 120, imagenes: 1000, tomas_ia: 5 },
  saldo: { imagenes: 150 },
  reinicio: Date.UTC(2026, 11, 1, 6), // 1 dic 2026, 00:00 en Chicago
  precios: { basico: 19, pro: 39 },
  paquetes: [{ id: "creativo", monto: 5, contenido: { textos: 500, imagenes: 150 } }],
  esDueno: true,
  herramientas: ["textos", "asistente", "reels"],
  tomasPorDia: 20,
};

const antesEscrito = instruccionesNova({ english: false, cuenta: CUENTA, velocidad: "creativa" }).length;
// En la plática por voz se mandaba lo mismo más las reglas de voz: se mide con la sección aparte para sacar ese largo
const reglasDeVoz = (() => {
  const t = instruccionesNova({ english: false, cuenta: CUENTA, conversar: true });
  return t.length - t.indexOf("## Conversación en vivo (por voz)");
})();

test("meta 1: «Conversar» mide la mitad o menos", () => {
  const antes = antesEscrito + reglasDeVoz;
  const ahora = instruccionesNova({ english: false, cuenta: CUENTA, conversar: true, velocidad: "rapida", seccion: "Imágenes", pregunta: "dame una idea para mi promoción" }).length;
  assert.ok(ahora <= antes * 0.5, `${ahora} de ${antes}`);
});

test("meta 2: chat escrito con sección mide 70 % o menos", () => {
  const ahora = instruccionesNova({ english: false, cuenta: CUENTA, velocidad: "creativa", seccion: "Imágenes", pregunta: "escríbeme un post" }).length;
  assert.ok(ahora <= antesEscrito * 0.7, `${ahora} de ${antesEscrito}`);
});

test("meta 3: 40 mensajes y la idea sigue en las instrucciones", () => {
  const m: MsgIA[] = Array.from({ length: 39 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: `mensaje ${i}` }));
  m[0].content = "Quiero una campaña de Navidad para mi taquería";
  const { idea, antes, recientes } = compactar(m);
  const t = instruccionesNova({ english: false, cuenta: CUENTA, idea, antes });
  assert.ok(t.includes("campaña de Navidad"));
  assert.ok(recientes.length <= 8);
});

test("lo que viaja en una plática larga pesa mucho menos que los 20 mensajes de antes", () => {
  const m: MsgIA[] = Array.from({ length: 39 }, (_, i) => ({ role: i % 2 ? "assistant" : "user", content: "palabra ".repeat(i % 2 ? 300 : 20) }));
  const { idea, antes, recientes } = compactar(m);
  const peso = (x: MsgIA[]) => x.reduce((n, y) => n + y.content.length, 0);
  const ahora = peso(recientes) + (idea?.length ?? 0) + antes.join("\n").length;
  assert.ok(ahora <= peso(m.slice(-20)) * 0.6, `${ahora} de ${peso(m.slice(-20))}`);
});
