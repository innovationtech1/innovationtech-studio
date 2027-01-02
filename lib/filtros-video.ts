// Filtros de color del video: el «look» de todo el video con un toque (cinematográfico, cálido, blanco y negro…).
// Se pintan encima de cada cuadro al grabar (debajo de los textos, el logo y los subtítulos, que no se tiñen).
// Hechos con mezclas del lienzo que todos los navegadores traen (no con `ctx.filter`, que Safari no tiene), así que
// son gratis, al instante y salen igual en teléfono y computadora.

export type IdFiltro = "ninguno" | "cine" | "calido" | "frio" | "bn" | "retro" | "drama";
// velo: un poco del mismo color del tinte puesto encima, para que se note también en colores muy vivos.
// gris: cuánto color se quita (0 a 1). tinte: un color que se mezcla suave. viñeta: cuánto se oscurecen las orillas (0 a 1).
export type Filtro = { id: IdFiltro; nombre: string; ayuda: string; gris?: number; tinte?: { color: string; fuerza: number; velo?: number }; oscuro?: number; vineta?: number };

export const FILTROS: Filtro[] = [
  { id: "ninguno", nombre: "Sin filtro", ayuda: "Los colores como son." },
  { id: "cine", nombre: "Cinematográfico", ayuda: "Sombras azuladas y orillas oscuras, como película.", tinte: { color: "#0e4a5c", fuerza: 0.38, velo: 0.14 }, vineta: 0.5 },
  { id: "calido", nombre: "Cálido", ayuda: "Tonos dorados: comida, atardeceres, gente.", tinte: { color: "#ff9a3c", fuerza: 0.3, velo: 0.12 }, vineta: 0.15 },
  { id: "frio", nombre: "Frío", ayuda: "Tonos azules: tecnología, noche, agua.", tinte: { color: "#3c8cff", fuerza: 0.28, velo: 0.12 }, vineta: 0.15 },
  { id: "bn", nombre: "Blanco y negro", ayuda: "Sin color, con las orillas un poco oscuras.", gris: 1, vineta: 0.3 },
  { id: "retro", nombre: "Retro", ayuda: "Color deslavado y sepia, como foto antigua.", gris: 0.55, tinte: { color: "#c89b5a", fuerza: 0.45 }, vineta: 0.5 },
  { id: "drama", nombre: "Dramático", ayuda: "Más oscuro y con mucho contraste en las orillas.", gris: 0.25, oscuro: 0.18, vineta: 0.7 },
];

export const esFiltro = (v: unknown): v is IdFiltro => FILTROS.some((f) => f.id === v);
export const filtroDe = (id: unknown): Filtro => FILTROS.find((f) => f.id === id) ?? FILTROS[0];

// Lo mínimo del lienzo que se usa aquí (así se puede probar sin navegador)
type Lienzo = {
  save(): void;
  restore(): void;
  fillRect(x: number, y: number, w: number, h: number): void;
  createRadialGradient(x0: number, y0: number, r0: number, x1: number, y1: number, r1: number): { addColorStop(o: number, c: string): void };
  globalCompositeOperation: string;
  globalAlpha: number;
  fillStyle: unknown;
};

// Pinta el filtro sobre lo ya dibujado. Sin filtro (o uno desconocido) no toca nada.
export function pintarFiltro(ctx: Lienzo, W: number, H: number, id: unknown): void {
  const f = filtroDe(id);
  if (f.id === "ninguno") return;
  ctx.save();
  if (f.gris && f.gris > 0) {
    ctx.globalCompositeOperation = "saturation"; // conserva la luz y el tono de la imagen; la saturación la pone el gris
    ctx.globalAlpha = Math.min(1, f.gris);
    ctx.fillStyle = "#808080";
    ctx.fillRect(0, 0, W, H);
  }
  if (f.tinte) {
    ctx.globalCompositeOperation = "soft-light";
    ctx.globalAlpha = f.tinte.fuerza;
    ctx.fillStyle = f.tinte.color;
    ctx.fillRect(0, 0, W, H);
    if (f.tinte.velo) {
      ctx.globalCompositeOperation = "source-over";
      ctx.globalAlpha = f.tinte.velo;
      ctx.fillRect(0, 0, W, H);
    }
  }
  ctx.globalCompositeOperation = "source-over";
  if (f.oscuro && f.oscuro > 0) {
    ctx.globalAlpha = f.oscuro;
    ctx.fillStyle = "#000";
    ctx.fillRect(0, 0, W, H);
  }
  if (f.vineta && f.vineta > 0) {
    ctx.globalAlpha = 1;
    const r = Math.hypot(W, H) / 2;
    const g = ctx.createRadialGradient(W / 2, H / 2, r * 0.45, W / 2, H / 2, r);
    g.addColorStop(0, "rgba(0,0,0,0)");
    g.addColorStop(1, `rgba(0,0,0,${f.vineta})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}
