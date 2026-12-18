import "server-only";
import { colecciones } from "./colecciones";
import { db } from "./firebase-server";
import type { Brand } from "./brand";

// Mi marca en la nube: un documento por negocio con su logo, colores y datos. Así la marca no se pierde al cambiar
// de aparato y la comparte todo el equipo. Una interfaz con Firestore de verdad y una versión en memoria para las pruebas.

export type MarcaGuardada = { negocioId: string; marca: Brand; actualizada: number; por: string };

export interface MarcaStore {
  get(negocioId: string): Promise<MarcaGuardada | null>;
  set(m: MarcaGuardada): Promise<void>;
  borrar(negocioId: string): Promise<void>;
}

export function firestoreMarcaStore(): MarcaStore {
  const doc = (negocioId: string) => db().collection(colecciones().marcas).doc(negocioId);
  return {
    async get(negocioId) {
      const d = await doc(negocioId).get();
      return d.exists ? (d.data() as MarcaGuardada) : null;
    },
    async set(m) {
      await doc(m.negocioId).set(m);
    },
    async borrar(negocioId) {
      await doc(negocioId).delete();
    },
  };
}

export function memoryMarcaStore(): MarcaStore & { todas(): MarcaGuardada[] } {
  const docs = new Map<string, MarcaGuardada>();
  return {
    todas: () => [...docs.values()].map((m) => structuredClone(m)),
    async get(negocioId) {
      const m = docs.get(negocioId);
      return m ? structuredClone(m) : null;
    },
    async set(m) {
      docs.set(m.negocioId, structuredClone(m));
    },
    async borrar(negocioId) {
      docs.delete(negocioId);
    },
  };
}
