// La vista de la cámara de NOVA: su tamaño, si va cuadrada y qué cámara se usa (la de enfrente o la de atrás).
// La cambian los botones del panel y también NOVA por voz (herramienta ajustar_camara).

export type TamanoCamara = "chica" | "mediana" | "grande";
export type LadoCamara = "frente" | "atras";
export type VistaCamara = { tamano: TamanoCamara; cuadrada: boolean; lado: LadoCamara };
export type AjusteCamara = { tamano?: TamanoCamara; cuadrada?: boolean; girar?: boolean };

export const VISTA_INICIAL: VistaCamara = { tamano: "mediana", cuadrada: false, lado: "atras" };
export const TAMANOS_CAMARA: TamanoCamara[] = ["chica", "mediana", "grande"];
export const NOMBRE_TAMANO: Record<TamanoCamara, string> = { chica: "Chica", mediana: "Mediana", grande: "Grande" };

export const siguienteTamano = (t: TamanoCamara): TamanoCamara => TAMANOS_CAMARA[(TAMANOS_CAMARA.indexOf(t) + 1) % TAMANOS_CAMARA.length];
export const ladoContrario = (l: LadoCamara): LadoCamara => (l === "atras" ? "frente" : "atras");
// Lo que el navegador entiende por cada lado
export const facingDe = (l: LadoCamara) => (l === "frente" ? "user" : "environment");

const PALABRAS: Record<string, TamanoCamara> = {
  chica: "chica", chico: "chica", pequena: "chica", pequeno: "chica", small: "chica",
  mediana: "mediana", mediano: "mediana", normal: "mediana", medium: "mediana",
  grande: "grande", large: "grande", big: "grande",
};
const sinAcentos = (t: string) => t.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ñ/g, "n");

// Lo que pidió NOVA por voz, ya revisado; null si no pidió nada que se entienda
export function ajusteDeCamara(x: unknown): AjusteCamara | null {
  if (!x || typeof x !== "object") return null;
  const a = x as Record<string, unknown>;
  const r: AjusteCamara = {};
  if (typeof a.tamano === "string") {
    const t = PALABRAS[sinAcentos(a.tamano)];
    if (!t) return null;
    r.tamano = t;
  }
  if (typeof a.cuadrada === "boolean") r.cuadrada = a.cuadrada;
  if (a.girar === true) r.girar = true;
  return Object.keys(r).length ? r : null;
}

export function aplicarAjuste(v: VistaCamara, a: AjusteCamara): VistaCamara {
  return { tamano: a.tamano ?? v.tamano, cuadrada: a.cuadrada ?? v.cuadrada, lado: a.girar ? ladoContrario(v.lado) : v.lado };
}

// Las clases del recuadro: la cámara de enfrente se ve como espejo (así se mueve como uno espera)
export function claseDeCamara(v: VistaCamara): string {
  return ["nova-panel-camara", `tam-${v.tamano}`, v.cuadrada ? "cuadrada" : "", v.lado === "frente" ? "espejo" : ""].filter(Boolean).join(" ");
}
