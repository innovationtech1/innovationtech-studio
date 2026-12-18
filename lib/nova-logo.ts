// NOVA pone tu logo: cuando la persona pide una imagen «con mi logo», la IA crea solo la escena y Studio
// dibuja encima el logo REAL de Mi marca (abajo a la derecha). No se le pide a la IA que lo dibuje (sale deformado)
// y no cuesta nada: es un dibujo en el navegador. Funciones puras (salvo ponerLogo) para poder probarlas.

const plano = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");

// «con mi logo», «ponle el logo», «que lleve nuestro logotipo», «with my logo»… Un logo que se pide CREAR no cuenta
// («hazme un logo», «diseña el logo de mi taquería»): ahí el logo es la imagen misma.
const SU_LOGO =
  /\b(?:(?:mi|nuestro|tu|su|el) logo(?:tipo)?(?: de (?:mi|nuestra|nuestro|la) \w+)?|(?:con|lleve|incluya|incluye|ponle|agregale|anadele|pon|agrega) (?:el |mi |nuestro |un )?logo(?:tipo)?|(?:my|our|the) logo|with (?:a |my |our |the )?logo)\b/;
const CREAR_LOGO =
  /\b(?:crea\w*|haz\w*|hacer|disena\w*|genera\w*|dibuja\w*|necesito|quiero|create|make|design|draw|generate)\b(?: \w+){0,2} (?:un|el|mi|nuestro|a|an|the|my|our) (?:nuevo |new )?logo(?:tipo)?\b(?! (?:en|encima|sobre|arriba|abajo|on|over)\b)/;
const SIN_LOGO = /\b(?:sin (?:el |mi |nuestro )?logo(?:tipo)?|quit\w+ (?:el |mi |nuestro )?logo(?:tipo)?|no (?:le )?pongas (?:el |mi |nuestro )?logo(?:tipo)?|without (?:the |my |our )?logo|remove (?:the |my |our )?logo|no logo)\b/;

// ¿La persona pidió que su logo vaya en la imagen?
export function pideSuLogo(texto: string): boolean {
  const t = plano(texto);
  if (SIN_LOGO.test(t)) return false;
  if (!SU_LOGO.test(t)) return false;
  // «hazme un logo» lo pide crear; «haz un anuncio con mi logo» lo pide poner
  return !CREAR_LOGO.test(t) || /\b(?:con|with|lleve|ponle|agregale|anadele) (?:el |mi |nuestro |my |our |the )?logo/.test(t);
}

// ¿Pidió quitarlo? («sin logo», «quítale el logo»)
export const quitaSuLogo = (texto: string): boolean => SIN_LOGO.test(plano(texto));

// ¿Esta imagen lleva el logo? Lo pidió ahora, o la imagen anterior ya lo llevaba y no pidió quitarlo
// (al pedir un cambio —«ponle fondo rojo»— el logo se queda).
export function llevaLogo(o: { pedido: string; anteriorConLogo?: boolean }): boolean {
  if (quitaSuLogo(o.pedido)) return false;
  return pideSuLogo(o.pedido) || !!o.anteriorConLogo;
}

// Dónde va el logo sobre una imagen de W×H: abajo a la derecha, con margen, sin deformarlo.
export const PARTE_LOGO = 0.22; // lado mayor del logo, como parte del lado menor de la imagen
export const MARGEN_LOGO = 0.04;
export function lugarDelLogo(W: number, H: number, anchoLogo: number, altoLogo: number): { x: number; y: number; w: number; h: number } | null {
  if (!(W > 0 && H > 0 && anchoLogo > 0 && altoLogo > 0)) return null;
  const lado = Math.min(W, H);
  const r = (lado * PARTE_LOGO) / Math.max(anchoLogo, altoLogo);
  const w = Math.round(anchoLogo * r);
  const h = Math.round(altoLogo * r);
  const m = Math.round(lado * MARGEN_LOGO);
  return { x: W - w - m, y: H - h - m, w, h };
}

// Lo que NOVA sabe del logo (va en sus instrucciones). tieneLogo: la persona ya subió su logo en Mi marca.
export const reglaLogo = (tieneLogo: boolean): string =>
  tieneLogo
    ? "Si pide su logo en la imagen, Studio pone encima su logo real de Mi marca, abajo a la derecha: crea solo la escena y dile en una frase que su logo real va en la esquina. No la mandes al Editor para eso."
    : "Si pide su logo y no lo ha subido: crea la escena sin logo y dile que lo suba en Mi marca; así Studio lo pone solo.";

const cargar = (src: string) =>
  new Promise<HTMLImageElement>((resolve, reject) => {
    const el = new Image();
    el.onload = () => resolve(el);
    el.onerror = () => reject(new Error("No se pudo leer la imagen."));
    el.src = src;
  });

// Dibuja el logo sobre la imagen (las dos como data URL) y devuelve la imagen nueva. Solo en el navegador.
// Una sombra suave lo separa del fondo, sea claro u oscuro. Si algo falla, quien llama se queda con la imagen sin logo.
export async function ponerLogo(imagen: string, logo: string): Promise<string> {
  const [base, marca] = await Promise.all([cargar(imagen), cargar(logo)]);
  const lugar = lugarDelLogo(base.width, base.height, marca.width, marca.height);
  if (!lugar) return imagen;
  const canvas = document.createElement("canvas");
  canvas.width = base.width;
  canvas.height = base.height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return imagen;
  ctx.drawImage(base, 0, 0);
  ctx.shadowColor = "rgba(0,0,0,0.45)";
  ctx.shadowBlur = Math.round(Math.min(base.width, base.height) * 0.015);
  ctx.drawImage(marca, lugar.x, lugar.y, lugar.w, lugar.h);
  return canvas.toDataURL("image/jpeg", 0.92);
}
