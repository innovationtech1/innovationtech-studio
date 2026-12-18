import "server-only";
import { emptyBrand, normalizeBrand, type Brand } from "./brand";
import { firestoreMarcaStore, type MarcaStore } from "./marca-nube-store";
import { negocioActivo, type DepsR2, type Falla } from "./r2";

// Mi marca en la nube (lógica del servidor): leer y guardar la marca del negocio de quien tiene la sesión.
// Cualquier persona del negocio la lee y la guarda (es la marca de todos); manda la última que se guardó.

export type DepsMarca = DepsR2 & { marcas?: MarcaStore };

// Topes: un documento de Firestore admite 1 MiB; el logo (PNG de hasta 512 px, como data URL) es lo que más pesa
export const MAX_LOGO = 700_000; // letras de la data URL
const MAX_CAMPO = 300;
const MAX_NOTAS = 2000;
const LOGO_VALIDO = /^data:image\/(png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/;

const falla = (status: number, error: string): Falla => ({ ok: false, status, error });
const texto = (x: unknown, max: number) => (typeof x === "string" ? x.replace(/[\u0000-\u0008\u000b-\u001f\u007f]+/g, " ").trim().slice(0, max) : "");

// La marca que llega del navegador, ya limpia. null si no es una marca; "logo" si el logo no sirve o pesa de más.
export function limpiarMarcaNube(x: unknown): Brand | "logo" | null {
  if (!x || typeof x !== "object" || Array.isArray(x)) return null;
  const v = x as Record<string, unknown>;
  const logo = typeof v.logo === "string" ? v.logo : "";
  if (logo && (logo.length > MAX_LOGO || !LOGO_VALIDO.test(logo))) return "logo";
  return normalizeBrand({
    ...emptyBrand,
    name: texto(v.name, MAX_CAMPO),
    industry: texto(v.industry, MAX_CAMPO),
    audience: texto(v.audience, MAX_CAMPO),
    tone: texto(v.tone, MAX_CAMPO),
    colors: texto(v.colors, MAX_CAMPO),
    extra: texto(v.extra, MAX_NOTAS),
    contact: texto(v.contact, MAX_CAMPO),
    font: texto(v.font, 80),
    palette: Array.isArray(v.palette) ? v.palette.filter((c): c is string => typeof c === "string") : [],
    logo,
  });
}

const piezas = (deps: DepsMarca) => ({ marcas: deps.marcas ?? firestoreMarcaStore(), ahora: deps.now ?? Date.now() });

// La marca guardada del negocio (marca: null si aún no hay ninguna)
export async function leerMarca(uid: string, deps: DepsMarca = {}): Promise<{ ok: true; marca: Brand | null; actualizada: number; negocioId: string } | Falla> {
  const quien = await negocioActivo(uid, deps);
  if (!quien.ok) return quien;
  const m = await piezas(deps).marcas.get(quien.negocio.id);
  return { ok: true, marca: m ? normalizeBrand(m.marca) : null, actualizada: m?.actualizada ?? 0, negocioId: quien.negocio.id };
}

// Guarda la marca del negocio. Devuelve cuándo quedó guardada (para que el aparato sepa que ya está al día).
export async function guardarMarca(uid: string, cuerpo: Record<string, unknown>, deps: DepsMarca = {}): Promise<{ ok: true; actualizada: number; negocioId: string } | Falla> {
  const quien = await negocioActivo(uid, deps);
  if (!quien.ok) return quien;
  const marca = limpiarMarcaNube(cuerpo.marca);
  if (marca === "logo") return falla(400, "El logo pesa demasiado o no es una imagen PNG, JPG o WebP. Sube uno más chico.");
  if (!marca) return falla(400, "Falta la marca.");
  const { marcas, ahora } = piezas(deps);
  await marcas.set({ negocioId: quien.negocio.id, marca, actualizada: ahora, por: uid });
  return { ok: true, actualizada: ahora, negocioId: quien.negocio.id };
}
