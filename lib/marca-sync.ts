// Mi marca en la nube (lado del aparato): qué hacer al abrir Studio con la marca que hay aquí y la que hay en la nube.
// Funciones puras, para poder probarlas. Manda la que se guardó al último; una marca vacía nunca pisa a una llena.
import { type Brand } from "./brand";

export const CLAVE_MARCA_TS = "its-brand-ts"; // cuándo se guardó la marca de este aparato (ms)
export const CLAVE_MARCA_DE = "its-brand-de"; // con qué negocio quedó al día la marca de este aparato

const CAMPOS: (keyof Brand)[] = ["name", "industry", "audience", "tone", "colors", "extra", "logo", "font", "contact"];
export const marcaVacia = (b: Brand | null | undefined): boolean => !b || (CAMPOS.every((k) => !b[k]) && !(b.palette?.length > 0));
export const mismaMarca = (a: Brand, b: Brand): boolean => CAMPOS.every((k) => (a[k] ?? "") === (b[k] ?? "")) && (a.palette ?? []).join() === (b.palette ?? []).join();

// "bajar": la de la nube pasa al aparato. "subir": la del aparato pasa a la nube. "nada": ya están iguales o no hay nada.
// deOtroNegocio: la marca de este aparato quedó al día con OTRO negocio (entró otra cuenta): nunca se sube a este.
export function decidirMarca(o: { local: Brand; tsLocal: number; nube: Brand | null; tsNube: number; deOtroNegocio?: boolean }): "bajar" | "subir" | "nada" {
  if (o.deOtroNegocio) return marcaVacia(o.nube) ? "nada" : "bajar";
  const sinLocal = marcaVacia(o.local);
  const sinNube = marcaVacia(o.nube);
  if (sinNube) return sinLocal ? "nada" : "subir";
  if (sinLocal) return "bajar";
  if (mismaMarca(o.local, o.nube!)) return "nada";
  // Las dos tienen algo y son distintas: gana la más reciente. Una marca de antes de este cambio (sin fecha) cede.
  return o.tsLocal > o.tsNube ? "subir" : "bajar";
}

export function leerTs(crudo: string | null | undefined): number {
  const n = Number(crudo);
  return Number.isFinite(n) && n > 0 ? n : 0;
}
