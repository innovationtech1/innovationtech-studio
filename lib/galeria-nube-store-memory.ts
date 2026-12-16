import { marcaQuitado, type ElementoNube, type GaleriaStore } from "./galeria-nube-store";

// Versión en memoria de la Galería en la nube, para las pruebas. Cada método corre de un tirón
// (sin await en medio), así que es atómico como una transacción.
export type MemoryGaleriaStore = GaleriaStore & { todos(): ElementoNube[] };

export function memoryGaleriaStore(): MemoryGaleriaStore {
  const docs = new Map<string, ElementoNube>();
  const uso = new Map<string, number>();
  const k = (negocioId: string, uid: string, id: string) => `${negocioId}_${uid}_${id}`;
  const copia = <T>(v: T): T => structuredClone(v);
  const peso = (e: ElementoNube | undefined) => (e && !e.borrado ? e.bytes : 0);
  const restar = (negocioId: string, bytes: number) => bytes > 0 && uso.set(negocioId, Math.max(0, (uso.get(negocioId) ?? 0) - bytes));
  return {
    todos: () => [...docs.values()].map(copia),
    async reservar(e, tope) {
      const llave = k(e.negocioId, e.uid, e.id);
      const usado = uso.get(e.negocioId) ?? 0;
      const nuevo = usado - peso(docs.get(llave)) + e.bytes;
      if (nuevo > tope) return { r: "lleno", usado };
      docs.set(llave, copia(e));
      uso.set(e.negocioId, Math.max(0, nuevo));
      return { r: "ok" };
    },
    async get(negocioId, uid, id) {
      const e = docs.get(k(negocioId, uid, id));
      return e ? copia(e) : null;
    },
    async confirmar(negocioId, uid, id) {
      const e = docs.get(k(negocioId, uid, id));
      if (!e || e.borrado) return false;
      e.listo = true;
      return true;
    },
    async quitar(negocioId, uid, id, ahora) {
      const llave = k(negocioId, uid, id);
      const antes = docs.get(llave) ?? null;
      restar(negocioId, peso(antes ?? undefined));
      docs.set(llave, marcaQuitado(negocioId, uid, id, ahora, antes));
      return antes ? copia(antes) : null;
    },
    async soltar(negocioId, uid, id) {
      const llave = k(negocioId, uid, id);
      restar(negocioId, peso(docs.get(llave)));
      docs.delete(llave);
    },
    async listar(negocioId, uid) {
      return [...docs.values()].filter((e) => e.negocioId === negocioId && e.uid === uid).map(copia);
    },
    async usado(negocioId) {
      return uso.get(negocioId) ?? 0;
    },
    async borrarDeNegocio(negocioId) {
      let n = 0;
      for (const [llave, e] of docs) {
        if (e.negocioId !== negocioId) continue;
        docs.delete(llave);
        n++;
      }
      uso.delete(negocioId);
      return n;
    },
  };
}
