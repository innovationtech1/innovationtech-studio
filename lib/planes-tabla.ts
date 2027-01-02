// Qué incluye cada plan, en tablas: lo que trae NOVA y lo demás de Studio. Sale de la configuración de planes
// (lib/plans.ts), así que la pantalla «Planes», el manual de NOVA y la documentación dicen siempre lo mismo.

import { esPlanPago, PRUEBA_PRECIO, type PlanesConfig, type PlanPago } from "./plans";

export type FilaPlan = { nombre: string; prueba: string; gratis: string; basico: string; pro: string; premium: string };
type Columna = "prueba" | "gratis" | PlanPago;
export type TablasDePlanes = { precios: { basico: number; pro: number; premium: number }; nova: FilaPlan[]; studio: FilaPlan[] };
type Cfg = Pick<PlanesConfig, "limitesMes" | "personas" | "herramientas" | "precios" | "paquetes">;

const SI = "Sí";
const NO = "—";
const cantidad = (n: number): string => (n > 0 ? n.toLocaleString("en-US") : NO);
// Plan Gratis: esa función de IA trabaja con la cuenta de Cloudflare del propio cliente (lib/account.ts)
export const CON_TU_CUENTA = "Con tu cuenta";

export function tablasDePlanes(cfg: Cfg): TablasDePlanes {
  const l = cfg.limitesMes;
  const fila = (nombre: string, de: (p: Columna) => string): FilaPlan => ({ nombre, prueba: de("prueba"), gratis: de("gratis"), basico: de("basico"), pro: de("pro"), premium: de("premium") });
  const tiene = (h: PlanesConfig["herramientas"]["pro"][number]) => (p: Columna) => (cfg.herramientas[p].includes(h) ? SI : NO);
  // Lo que se cuenta al mes. En Gratis, sin cupo de Studio (0) y con la herramienta en el plan, va con la cuenta del cliente.
  const alMes = (c: "textos" | "imagenes" | "voces" | "subtitulos", h: PlanesConfig["herramientas"]["pro"][number]) => (p: Columna) =>
    p === "gratis" && l.gratis[c] === 0 ? (cfg.herramientas.gratis.includes(h) ? CON_TU_CUENTA : NO) : cantidad(l[p][c]);
  // Las tomas con IA también se consiguen con un paquete, en los planes que pueden comprarlo
  const tomas = (p: Columna): string => {
    if (l[p].tomas_ia > 0) return cantidad(l[p].tomas_ia);
    const conPaquete = esPlanPago(p) && Object.values(cfg.paquetes).some((q) => (q.contenido.tomas_ia ?? 0) > 0 && q.planes.includes(p));
    return conPaquete ? "Con paquete" : NO;
  };
  return {
    precios: { basico: cfg.precios.basico.monto, pro: cfg.precios.pro.monto, premium: cfg.precios.premium.monto },
    nova: [
      fila("NOVA por escrito: mensajes y textos al mes", alMes("textos", "asistente")),
      fila("NOVA en vivo (voz y cámara): minutos al mes (en Gratis, una sola vez)", (p) => cantidad(l[p].minutos_nova)),
      fila("Imágenes que NOVA crea al mes", alMes("imagenes", "imagenes")),
      fila("Videos que NOVA arma por voz", tiene("reels")),
      fila("Voz en off para los videos, al mes", alMes("voces", "voz")),
      fila("Tomas de video con IA al mes", tomas),
      fila("«Crear con mi foto»", () => SI),
      fila("Cámara de NOVA: tomar foto y grabar video", () => SI),
      fila("Grabar voz y pantalla", () => SI),
    ],
    studio: [
      fila("Textos, imágenes y editor de imágenes", tiene("textos")),
      fila("Reels y editor de video", tiene("editor_video")),
      fila("Subtítulos al mes", alMes("subtitulos", "subtitulos")),
      fila("Galería en la nube", (p) => (p === "gratis" ? NO : SI)),
      fila("Personas en la cuenta", (p) => (p === "prueba" || p === "gratis" ? "1" : String(cfg.personas[p]))),
    ],
  };
}

// Las mismas tablas en texto, para el manual de NOVA y para leerlas en voz
export function textoDePlanes(cfg: Cfg): string {
  const t = tablasDePlanes(cfg);
  const linea = (f: FilaPlan) => `- ${f.nombre}: Prueba ${f.prueba} · Gratis ${f.gratis} · Básico ${f.basico} · Pro ${f.pro} · Premium ${f.premium}`;
  return [
    `PLANES DE STUDIO (Prueba de $${PRUEBA_PRECIO} en un solo pago que no se renueva, Gratis $0, Básico $${t.precios.basico} al mes, Pro $${t.precios.pro} al mes y Premium $${t.precios.premium} al mes). «—» quiere decir que el plan no lo incluye.`,
    `Ya no hay prueba gratis: la cuenta nueva entra al plan Gratis y la prueba se compra una sola vez. Al terminar la prueba la cuenta pasa sola al plan Gratis: no se bloquea y no se cobra nada. Los minutos de NOVA en vivo del plan Gratis son una sola vez, no cada mes. En Gratis siguen abiertos los editores, la galería del dispositivo y la cámara. «${CON_TU_CUENTA}» quiere decir que esa función de IA trabaja con la cuenta de Cloudflare del propio cliente, que se conecta en «Mi cuenta»; sin ella, Studio pide conectarla o elegir un plan.`,
    "Lo que incluye NOVA en cada plan:",
    ...t.nova.map(linea),
    "Lo demás de Studio:",
    ...t.studio.map(linea),
    "Los minutos de NOVA en vivo se gastan solo mientras se habla con ella por voz (en pausa no corren); escribirle cuenta como mensaje. Al acabarse los minutos se le puede seguir escribiendo. Todo se reinicia el día 1 de cada mes. La tabla completa está en el botón «Planes», junto a «Mi cuenta»; ahí mismo se contrata o se cambia de plan.",
  ].join("\n");
}
