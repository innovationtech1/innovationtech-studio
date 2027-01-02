// «Cambios rápidos»: botones ya hechos para editar el video abierto sin saber qué pedir. Cada botón es una orden
// que el Director ya sabe aplicar (lib/director.ts), así que no pasa por la IA: es al instante y no gasta textos.
// Los que sí gastan algo (una voz nueva) lo dicen en `nota`, y el editor pregunta antes como con cualquier orden.

import type { Accion } from "./director";

export type CambioRapido = { id: string; nombre: string; acciones: Accion[]; hecho: string; nota?: string };
export type GrupoRapido = { id: string; nombre: string; cambios: CambioRapido[] };

const uno = (id: string, nombre: string, accion: Accion, hecho: string, nota?: string): CambioRapido => ({ id, nombre, acciones: [accion], hecho, ...(nota ? { nota } : {}) });

export const CAMBIOS_RAPIDOS: GrupoRapido[] = [
  {
    id: "ritmo",
    nombre: "Transiciones y ritmo",
    cambios: [
      uno("rapido", "Rápido", { tipo: "estilo_montaje", valor: "rapido" }, "Puse transiciones rápidas en todo el video."),
      uno("suave", "Suave", { tipo: "estilo_montaje", valor: "suave" }, "Puse transiciones suaves en todo el video."),
      uno("dinamico", "Dinámico", { tipo: "estilo_montaje", valor: "dinamico" }, "Puse transiciones dinámicas en todo el video."),
      uno("sorpresa", "Variadas (sorpresa)", { tipo: "transicion", clip: "todos", valor: "sorpresa" }, "Puse transiciones variadas, una distinta en cada cambio."),
      uno("al-ritmo", "Al ritmo de la música", { tipo: "al_ritmo" }, "Las fotos ahora cambian al ritmo de la música."),
    ],
  },
  {
    id: "duracion",
    nombre: "Duración",
    cambios: [15, 30, 45, 60].map((s) => uno(`dura-${s}`, `${s} segundos`, { tipo: "duracion_total", segundos: s }, `Repartí el video para que dure unos ${s} segundos.`)),
  },
  {
    id: "formato",
    nombre: "Formato",
    cambios: [
      uno("vertical", "Vertical (reels y TikTok)", { tipo: "formato", valor: "9:16" }, "El video ahora es vertical."),
      uno("cuadrado", "Cuadrado", { tipo: "formato", valor: "1:1" }, "El video ahora es cuadrado."),
      uno("horizontal", "Horizontal (YouTube)", { tipo: "formato", valor: "16:9" }, "El video ahora es horizontal."),
    ],
  },
  {
    id: "textos",
    nombre: "Textos en pantalla",
    cambios: [
      uno("texto-arriba", "Arriba", { tipo: "estilo_texto", clip: "todos", posicion: "arriba" }, "Puse los textos arriba."),
      uno("texto-centro", "Al centro", { tipo: "estilo_texto", clip: "todos", posicion: "centro" }, "Puse los textos al centro."),
      uno("texto-abajo", "Abajo", { tipo: "estilo_texto", clip: "todos", posicion: "abajo" }, "Puse los textos abajo."),
      uno("texto-grande", "Más grandes", { tipo: "estilo_texto", clip: "todos", tamano: "grande" }, "Hice los textos más grandes."),
      uno("texto-normal", "Tamaño normal", { tipo: "estilo_texto", clip: "todos", tamano: "normal" }, "Dejé los textos en tamaño normal."),
    ],
  },
  {
    id: "musica",
    nombre: "Música",
    cambios: [
      uno("musica-fuerte", "Más fuerte", { tipo: "musica", volumen: "subir" }, "Subí la música."),
      uno("musica-baja", "Más bajita", { tipo: "musica", volumen: "bajar" }, "Bajé la música."),
      uno("musica-no", "Sin música", { tipo: "musica", activar: false }, "Quité la música."),
      uno("musica-epica", "Épica", { tipo: "musica", estilo: "epico" }, "Puse música épica."),
      uno("musica-alegre", "Alegre", { tipo: "musica", estilo: "pop" }, "Puse música alegre."),
      uno("musica-electronica", "Electrónica", { tipo: "musica", estilo: "electronica" }, "Puse música electrónica."),
      uno("musica-tranquila", "Tranquila", { tipo: "musica", estilo: "lofi" }, "Puse música tranquila."),
      uno("musica-inspiradora", "Inspiradora", { tipo: "musica", estilo: "inspirador" }, "Puse música inspiradora."),
    ],
  },
  {
    id: "voz",
    nombre: "Voz y subtítulos",
    cambios: [
      uno("subs-si", "Con subtítulos", { tipo: "subtitulos", activar: true }, "Puse los subtítulos."),
      uno("subs-no", "Sin subtítulos", { tipo: "subtitulos", activar: false }, "Quité los subtítulos."),
      uno("voz-mujer", "Voz de mujer", { tipo: "voz", genero: "mujer", generar: true }, "Cambié la narración a voz de mujer.", "usa 1 voz"),
      uno("voz-hombre", "Voz de hombre", { tipo: "voz", genero: "hombre", generar: true }, "Cambié la narración a voz de hombre.", "usa 1 voz"),
      uno("voz-no", "Sin voz", { tipo: "voz", quitar: true }, "Quité la voz."),
    ],
  },
];

export const cambioRapido = (id: string): CambioRapido | null => CAMBIOS_RAPIDOS.flatMap((g) => g.cambios).find((c) => c.id === id) ?? null;
