// «Editar con IA»: la persona le dice a NOVA qué cambiar de su foto con sus palabras.
// Aquí vive lo que se puede probar sin pantalla: entender el pedido, elegir el tamaño y armar la instrucción.
// Tres motores: «rapida» (FLUX.2 klein de Cloudflare, casi sin costo: borrar, cambiar y extender),
// «fina» (el mismo tipo de edición en fal, viendo la foto más grande: respeta más los detalles)
// y «calidad» (agrandar y limpiar con SeedVR2 de fal).

export type TipoEdicion = "borrar" | "cambiar" | "extender" | "mejorar";
export type FormatoExtension = "1:1" | "4:5" | "9:16" | "16:9";

// El modelo solo acepta fotos de referencia de menos de 512×512.
export const LADO_EDITAR = 511;
const PEDIDO_MAXIMO = 300;
export type Motor = "rapida" | "fina" | "calidad";

// Lado mayor (px) con el que viaja la foto según quién la va a recibir
const LADO: Record<Motor, number> = { rapida: LADO_EDITAR, fina: 1024, calidad: 1280 };
export const ladoDeEnvio = (m: Motor): number => LADO[m];

// Tope de caracteres de la foto ya achicada (de sobra para cada lado)
const FOTO_MAXIMA: Record<Motor, number> = { rapida: 1_200_000, fina: 3_500_000, calidad: 3_500_000 };

// Cuántas imágenes del plan cuesta: la edición fina le cuesta a Studio unas 15 veces más que la rápida.
export const costoEnImagenes = (m: Motor): number => (m === "fina" ? 2 : 1);
export const AVISO_FINA = "Respeta más los detalles de tu foto. Cuenta como 2 imágenes.";

// «Mejorar la calidad» solo sirve en fotos chicas: una que ya mide esto o más no gana nada.
const YA_GRANDE = 1800;
const SALIDA_MEJORADA = 2048;
export const MODELO_CALIDAD = "fal-ai/seedvr/upscale/image";
export const MODELO_FINA = "fal-ai/flux-2/klein/4b/edit";

// Cuánto agrandar: el doble, sin pasar de 2048 px en el lado largo (la foto viaja a 1280 como mucho).
export function factorDeMejora(ancho: number, alto: number): number {
  const largo = Math.max(ancho, alto);
  if (!(largo > 0) || !Number.isFinite(largo)) return 2;
  const enviado = Math.min(largo, LADO.calidad);
  return Math.min(2, Math.round((SALIDA_MEJORADA / enviado) * 100) / 100);
}

export const TAMANOS_EXTENSION: Record<FormatoExtension, [number, number]> = {
  "1:1": [1024, 1024],
  "4:5": [896, 1120],
  "9:16": [768, 1344],
  "16:9": [1344, 768],
};

export const EJEMPLOS_EDICION = ["Quita la servilleta de la mesa", "Pon el fondo de una playa", "Hazla vertical para historia", "Mejora la calidad"];

export function limpiarPedido(t: unknown): string {
  if (typeof t !== "string") return "";
  return t.replace(/\s+/g, " ").trim().slice(0, PEDIDO_MAXIMO);
}

const ES_MEJORAR = /calidad|n[ií]tid|pixel|borros|resoluci|upscale|enhance|sharp|quality|\bhd\b/i;
const ES_EXTENDER = /extiend|extend|ampl[ií]|expand|vertical|horizontal|cuadrad|square|historia|stories|story|\breel|tiktok|m[aá]s espacio|more space|m[aá]s (ancha|alta)|\bwide/i;
const ES_BORRAR = /\b(quita|quitar|quitale|quítale|borra|borrar|elimina|eliminar|remueve|remover|saca|sacar|remove|erase|delete)\b/i;

export function clasificarEdicion(texto: string): TipoEdicion {
  if (ES_MEJORAR.test(texto)) return "mejorar";
  if (ES_EXTENDER.test(texto)) return "extender";
  if (ES_BORRAR.test(texto)) return "borrar";
  return "cambiar";
}

export function formatoDeExtension(texto: string, ancho: number, alto: number): FormatoExtension {
  if (/vertical|historia|stories|story|\breel|tiktok/i.test(texto)) return "9:16";
  if (/cuadrad|square/i.test(texto)) return "1:1";
  if (/horizontal|youtube|paisaje|landscape|\bwide|m[aá]s ancha/i.test(texto)) return "16:9";
  if (/4:5|feed|retrato|portrait/i.test(texto)) return "4:5";
  return alto / ancho > 1.5 ? "1:1" : "9:16";
}

// Tamaño de la imagen que entrega el modelo: misma proporción que la foto, lado largo entre 768 y 1344,
// en múltiplos de 16 y nunca por debajo de 256 (lo mínimo que acepta).
export function tamanoSalida(ancho: number, alto: number): [number, number] {
  if (!(ancho > 0) || !(alto > 0) || !Number.isFinite(ancho) || !Number.isFinite(alto)) return [1024, 1024];
  const largo = Math.min(1344, Math.max(768, Math.max(ancho, alto)));
  const k = largo / Math.max(ancho, alto);
  const a16 = (n: number) => Math.min(1344, Math.max(256, Math.round((n * k) / 16) * 16));
  return [a16(ancho), a16(alto)];
}

export type PlanEdicion = { tipo: TipoEdicion; formato?: FormatoExtension; ancho: number; alto: number };

export function planDeEdicion(pedido: string, ancho: number, alto: number): PlanEdicion {
  const tipo = clasificarEdicion(pedido);
  if (tipo === "extender") {
    const formato = formatoDeExtension(pedido, ancho, alto);
    const [w, h] = TAMANOS_EXTENSION[formato];
    return { tipo, formato, ancho: w, alto: h };
  }
  const [w, h] = tamanoSalida(ancho, alto);
  return { tipo, ancho: w, alto: h };
}

// La instrucción que recibe el modelo. El pedido va tal cual lo escribió la persona.
export function instruccionEdicion(tipo: TipoEdicion, pedido: string): string {
  const dicho = `The user's request (it may be written in Spanish): "${pedido}".`;
  const igual = "Keep everything else exactly as in the original photo: same subject, same objects, same colors, same lighting and same framing. Photorealistic result. Do not add any text, logos or watermarks.";
  if (tipo === "extender")
    return `Extend this photo to fill the whole new frame, continuing the background and surroundings naturally beyond the original edges. Keep the original subject unchanged and fully visible. ${dicho} Photorealistic result. Do not add any text, logos, watermarks or new objects.`;
  if (tipo === "borrar") return `Remove from this photo what the user asks, and fill that area naturally with the surrounding background. ${dicho} ${igual}`;
  return `Edit this photo following the user's request. ${dicho} ${igual}`;
}

export type EdicionValida =
  | { ok: true; foto: string; pedido: string; plan: PlanEdicion; motor: Motor }
  | { ok: false; error: string; codigo?: "YA_BUENA" };

export function validarEdicion(cuerpo: unknown): EdicionValida {
  const c = (cuerpo && typeof cuerpo === "object" ? cuerpo : {}) as Record<string, unknown>;
  const foto = typeof c.foto === "string" ? c.foto : "";
  if (!/^data:image\/(jpeg|png|webp);base64,/.test(foto)) return { ok: false, error: "Falta la foto que quieres editar." };
  const pedido = limpiarPedido(c.pedido);
  if (!pedido) return { ok: false, error: "Dime qué quieres cambiar de la foto." };
  const ancho = Number(c.ancho);
  const alto = Number(c.alto);
  const plan = planDeEdicion(pedido, ancho, alto);
  const motor: Motor = plan.tipo === "mejorar" ? "calidad" : c.fina === true ? "fina" : "rapida";
  if (foto.length > FOTO_MAXIMA[motor]) return { ok: false, error: "La foto pesa demasiado para editarla. Prueba con otra." };
  if (motor === "calidad" && Math.max(ancho, alto) >= YA_GRANDE)
    return { ok: false, error: "Tu foto ya tiene buena calidad: mejorarla no cambiaría nada.", codigo: "YA_BUENA" };
  return { ok: true, foto, pedido, plan, motor };
}

// Lo que se le manda a fal (motores «fina» y «calidad»).
export function entradaFal(v: Extract<EdicionValida, { ok: true }>, ancho: number, alto: number): { modelo: string; input: Record<string, unknown> } {
  if (v.motor === "calidad")
    return { modelo: MODELO_CALIDAD, input: { image_url: v.foto, upscale_mode: "factor", upscale_factor: factorDeMejora(ancho, alto), output_format: "jpg" } };
  return {
    modelo: MODELO_FINA,
    input: { prompt: instruccionEdicion(v.plan.tipo, v.pedido), image_urls: [v.foto], image_size: { width: v.plan.ancho, height: v.plan.alto }, num_images: 1, output_format: "jpeg" },
  };
}

// La imagen de una respuesta de fal: { images: [{url}] } (edición) o { image: {url} } (agrandar).
// «bloqueada» si el filtro de seguridad la marcó (fal la devuelve en negro). null si no trae imagen.
export function imagenDeFal(payload: unknown): { url: string } | { bloqueada: true } | null {
  const p = (payload && typeof payload === "object" ? payload : {}) as { images?: unknown; image?: unknown; has_nsfw_concepts?: unknown };
  if (Array.isArray(p.has_nsfw_concepts) && p.has_nsfw_concepts[0] === true) return { bloqueada: true };
  const una = Array.isArray(p.images) ? p.images[0] : p.image;
  const url = (una as { url?: unknown } | null | undefined)?.url;
  return typeof url === "string" && /^https:\/\//i.test(url) ? { url } : null;
}

export type MomentoEdicion =
  | { paso: "pedir" }
  | { paso: "trabajando"; tipo: TipoEdicion; lento?: boolean }
  | { paso: "listo"; motor: Motor }
  | { paso: "aviso"; texto: string }
  | { paso: "error"; error: string };

export function mensajeNovaEdicion(m: MomentoEdicion): string {
  if (m.paso === "pedir") return "Dime con tus palabras qué quieres cambiar de la foto. Puedo quitar algo, cambiar algo, extenderla a otro formato o mejorar su calidad.";
  if (m.paso === "trabajando") {
    if (m.lento) return "Está tardando más de lo normal. Puedes esperar un poco más o volver a empezar.";
    if (m.tipo === "borrar") return "Estoy quitando eso de la foto…";
    if (m.tipo === "extender") return "Estoy extendiendo la imagen…";
    if (m.tipo === "mejorar") return "Estoy mejorando la calidad…";
    return "Estoy haciendo el cambio…";
  }
  if (m.paso === "listo") {
    const base = "Listo. Compara el antes y el después.";
    return m.motor === "rapida" ? `${base} Si cambió detalles que no pediste, prueba la «Edición fina».` : base;
  }
  if (m.paso === "aviso") return m.texto;
  return `${m.error} Puedes volver a intentarlo.`;
}
