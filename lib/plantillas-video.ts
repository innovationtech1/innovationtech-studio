// Plantillas de video por tipo de negocio: al elegir el giro en el creador guiado, el video llega al editor
// con la música, los subtítulos, las transiciones y el tono del guion ya puestos para ese tipo de negocio.
// Solo datos y reglas (sin audio): también las lee el servidor para darle el tono a quien escribe el guion.

import { type Clip, MAX_FOTO, MIN_FOTO, duracionClip, presente } from "./linea-tiempo";
import type { MusicStyleId } from "./music";
import type { DuracionTransicion, Transicion } from "./reel-transicion";
import { type Ritmo, cortesAlRitmo } from "./ritmo";
import type { EstiloSub, PosSub } from "./subtitulos-estilo";

export type PlantillaVideo = {
  id: string;
  nombre: string;
  emoji: string;
  musica: MusicStyleId; // estilo de la música compuesta por la app
  subEstilo: EstiloSub;
  subPos: PosSub;
  transicion: Transicion;
  transicionDur: DuracionTransicion;
  tono: string; // cómo debe sonar el guion (una sola línea, para quien lo escribe)
  ejemplo: string; // ejemplo de «de qué trata tu video»
};

export const PLANTILLAS_VIDEO: PlantillaVideo[] = [
  {
    id: "restaurante", nombre: "Restaurante o comida", emoji: "🍽️", musica: "latino", subEstilo: "resaltado", subPos: "abajo", transicion: "zoom", transicionDur: "normal",
    tono: "Antojable y cálido: que se antoje la comida; habla de sabor y frescura, e invita a visitar o pedir hoy.",
    ejemplo: "Nuestros platillos de la semana",
  },
  {
    id: "belleza", nombre: "Barbería o belleza", emoji: "💈", musica: "hiphop", subEstilo: "color", subPos: "centro", transicion: "destello", transicionDur: "rapida",
    tono: "Con estilo y seguro: habla del resultado y de cómo se va a sentir la persona, e invita a apartar su cita.",
    ejemplo: "Cortes y estilos nuevos de esta temporada",
  },
  {
    id: "tienda", nombre: "Tienda o productos", emoji: "🛍️", musica: "pop", subEstilo: "resaltado", subPos: "abajo", transicion: "deslizar", transicionDur: "normal",
    tono: "Directo y entusiasta: destaca cada producto y lo que lo hace especial, e invita a comprar antes de que se acabe.",
    ejemplo: "Lo nuevo que llegó a la tienda",
  },
  {
    id: "servicios", nombre: "Servicios profesionales", emoji: "🧰", musica: "corporativo", subEstilo: "clasico", subPos: "abajo", transicion: "fundido", transicionDur: "normal",
    tono: "Profesional y confiable: explica el problema que resuelves y por qué confiar en ti, e invita a pedir una cotización.",
    ejemplo: "Cómo trabajamos con nuestros clientes",
  },
  {
    id: "gimnasio", nombre: "Gimnasio o deporte", emoji: "💪", musica: "rock", subEstilo: "aparece", subPos: "centro", transicion: "zoom-rapido", transicionDur: "rapida",
    tono: "Con energía y motivación: frases cortas que empujan a empezar hoy mismo.",
    ejemplo: "Empieza tu cambio esta semana",
  },
  {
    id: "bienes", nombre: "Bienes raíces", emoji: "🏠", musica: "elegante", subEstilo: "clasico", subPos: "abajo", transicion: "fundido", transicionDur: "lenta",
    tono: "Elegante y tranquilo: describe los espacios y cómo se vive ahí, e invita a agendar una visita.",
    ejemplo: "Conoce esta casa por dentro",
  },
  {
    id: "evento", nombre: "Evento o promoción", emoji: "🎉", musica: "comercial", subEstilo: "resaltado", subPos: "abajo", transicion: "empujar", transicionDur: "normal",
    tono: "Festivo y con urgencia: di qué es, cuándo es y por qué no hay que perdérselo.",
    ejemplo: "Gran inauguración este sábado",
  },
];

export const plantillaDe = (id: unknown): PlantillaVideo | null => PLANTILLAS_VIDEO.find((p) => p.id === id) ?? null;
// Lo guardado o lo que llega de fuera: solo un giro que existe (o ninguno)
export const limpiarGiro = (v: unknown): string => plantillaDe(v)?.id ?? "";

// Deja los clips como los pide la plantilla: la misma transición en todos y, si se conoce el ritmo
// de la música, los cambios de foto en el golpe (las tomas y los videos conservan su duración).
export function aplicarPlantilla(clips: Clip[], p: PlantillaVideo, ritmo: Ritmo | null): Clip[] {
  const esFoto = (c: Clip) => c.tipo === "foto" && presente(c);
  const segundos = ritmo ? cortesAlRitmo(clips.map(duracionClip), clips.map(esFoto), ritmo, { min: MIN_FOTO, max: MAX_FOTO }).segundos : null;
  return clips.map((c, i) => ({ ...c, transicion: p.transicion, transicionDur: p.transicionDur, ...(segundos && esFoto(c) ? { segundos: segundos[i] } : {}) }));
}
