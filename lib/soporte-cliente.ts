// «Sugerencias y ayuda», del lado de la pantalla: pedir la conversación, mandar un mensaje y preparar la imagen.
// Nunca lanza: si algo falla devuelve el motivo.

import { tr } from "./i18n";
import { toDataUrl } from "./media-store";
import { dataUrlReducida } from "./resize";
import { IMAGEN_MAXIMA, type ContextoSoporte, type MensajeSoporte, type TipoSoporte } from "./soporte";

const SIN_RED = "No pudimos conectar. Revisa tu internet e inténtalo otra vez.";

async function pedir<T>(url: string, init?: RequestInit): Promise<{ ok: true; datos: T } | { ok: false; error: string }> {
  try {
    const r = await fetch(url, { ...init, signal: AbortSignal.timeout(25_000) });
    const datos = (await r.json().catch(() => ({}))) as T & { error?: string };
    return r.ok ? { ok: true, datos } : { ok: false, error: datos.error || tr(SIN_RED) };
  } catch {
    return { ok: false, error: tr(SIN_RED) };
  }
}

export const traerConversacion = (leer: boolean) => pedir<{ mensajes: MensajeSoporte[]; sinLeer: number }>(`/api/soporte${leer ? "?leer=1" : ""}`);
export const traerSinLeer = () => pedir<{ sinLeer: number }>("/api/soporte?solo=cuenta");
export const traerImagen = (id: string) => pedir<{ imagen: string }>(`/api/soporte/imagen?id=${encodeURIComponent(id)}`);

export function enviarMensaje(m: { texto: string; tipo: TipoSoporte; imagen?: string; contexto: ContextoSoporte }) {
  return pedir<{ mensaje: MensajeSoporte }>("/api/soporte", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(m) });
}

// Deja una foto (archivo, captura o imagen de la galería) lo bastante chica para enviarla. null si no se pudo.
export async function imagenParaEnviar(origen: File | string): Promise<string | null> {
  try {
    const src =
      typeof origen === "string"
        ? await toDataUrl(origen)
        : await new Promise<string>((res, rej) => {
            const l = new FileReader();
            l.onload = () => res(String(l.result));
            l.onerror = () => rej(l.error);
            l.readAsDataURL(origen);
          });
    for (const lado of [1100, 800, 560]) {
      const chica = await dataUrlReducida(src, lado, 0.8);
      if (/^data:image\/(jpeg|png|webp);base64,/.test(chica) && chica.length <= IMAGEN_MAXIMA) return chica;
    }
    return null;
  } catch {
    return null;
  }
}

// Dónde estaba la persona al escribir: ayuda a soporte a entender un problema sin preguntarle.
export function contextoActual(seccion: string, app: string, idioma: string): ContextoSoporte {
  const w = typeof window !== "undefined" ? window : undefined;
  return { seccion, app, idioma, pantalla: w ? `${w.innerWidth}x${w.innerHeight}` : "", navegador: w ? w.navigator.userAgent : "" };
}

/** Le pide a NOVA que conteste lo último que escribí. `mensaje` llega vacío si no le tocaba o no pudo. */
export const pedirNova = () => pedir<{ mensaje: MensajeSoporte | null }>("/api/soporte/nova", { method: "POST" });
