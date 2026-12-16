// Qué incluye cada plan, en tablas: lo que trae NOVA y lo demás de Studio. Sale de la configuración de planes
// (lib/plans.ts), así que la pantalla «Planes», el manual de NOVA y la documentación dicen siempre lo mismo.

import type { PlanesConfig } from "./plans";

export type FilaPlan = { nombre: string; prueba: string; basico: string; pro: string };
export type TablasDePlanes = { precios: { basico: number; pro: number }; nova: FilaPlan[]; studio: FilaPlan[] };
type Cfg = Pick<PlanesConfig, "limitesMes" | "personas" | "herramientas" | "precios" | "paquetes">;

const SI = "Sí";
const NO = "—";
const cantidad = (n: number): string => (n > 0 ? n.toLocaleString("en-US") : NO);

export function tablasDePlanes(cfg: Cfg): TablasDePlanes {
  const l = cfg.limitesMes;
  const fila = (nombre: string, de: (p: "prueba" | "basico" | "pro") => string): FilaPlan => ({ nombre, prueba: de("prueba"), basico: de("basico"), pro: de("pro") });
  const tiene = (h: PlanesConfig["herramientas"]["pro"][number]) => (p: "prueba" | "basico" | "pro") => (cfg.herramientas[p].includes(h) ? SI : NO);
  // Las tomas con IA también se consiguen con un paquete, en los planes que pueden comprarlo
  const tomas = (p: "prueba" | "basico" | "pro"): string => {
    if (l[p].tomas_ia > 0) return cantidad(l[p].tomas_ia);
    const conPaquete = p !== "prueba" && Object.values(cfg.paquetes).some((q) => (q.contenido.tomas_ia ?? 0) > 0 && q.planes.includes(p));
    return conPaquete ? "Con paquete" : NO;
  };
  return {
    precios: { basico: cfg.precios.basico.monto, pro: cfg.precios.pro.monto },
    nova: [
      fila("NOVA por escrito: mensajes y textos al mes", (p) => cantidad(l[p].textos)),
      fila("NOVA en vivo (voz y cámara): minutos al mes", (p) => cantidad(l[p].minutos_nova)),
      fila("Imágenes que NOVA crea al mes", (p) => cantidad(l[p].imagenes)),
      fila("Videos que NOVA arma por voz", tiene("reels")),
      fila("Voz en off para los videos, al mes", (p) => cantidad(l[p].voces)),
      fila("Tomas de video con IA al mes", tomas),
      fila("«Crear con mi foto»", () => SI),
      fila("Cámara de NOVA: tomar foto y grabar video", () => SI),
      fila("Grabar voz y pantalla", () => SI),
    ],
    studio: [
      fila("Textos, imágenes y editor de imágenes", tiene("textos")),
      fila("Reels y editor de video", tiene("editor_video")),
      fila("Subtítulos al mes", (p) => cantidad(l[p].subtitulos)),
      fila("Galería en la nube", () => SI),
      fila("Personas en la cuenta", (p) => (p === "prueba" ? "1" : String(cfg.personas[p]))),
    ],
  };
}

// Las mismas tablas en texto, para el manual de NOVA y para leerlas en voz
export function textoDePlanes(cfg: Cfg): string {
  const t = tablasDePlanes(cfg);
  const linea = (f: FilaPlan) => `- ${f.nombre}: Prueba gratis ${f.prueba} · Básico ${f.basico} · Pro ${f.pro}`;
  return [
    `PLANES DE STUDIO (Prueba gratis, Básico $${t.precios.basico} al mes y Pro $${t.precios.pro} al mes). «—» quiere decir que el plan no lo incluye.`,
    "Lo que incluye NOVA en cada plan:",
    ...t.nova.map(linea),
    "Lo demás de Studio:",
    ...t.studio.map(linea),
    "Los minutos de NOVA en vivo se gastan solo mientras se habla con ella por voz (en pausa no corren); escribirle cuenta como mensaje. Al acabarse los minutos se le puede seguir escribiendo. Todo se reinicia el día 1 de cada mes. La tabla completa está en el botón «Planes», junto a «Mi cuenta»; ahí mismo se contrata o se cambia de plan.",
  ].join("\n");
}
