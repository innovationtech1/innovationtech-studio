import "server-only";
import { colecciones } from "./colecciones";
import { db } from "./firebase-server";

// Galería en la nube: la lista de lo que cada persona tiene guardado en R2 y cuánto espacio ocupa su
// negocio. Igual que video-store: una interfaz con Firestore de verdad y una versión en memoria para
// las pruebas (galeria-nube-store-memory.ts).

export type ElementoNube = {
  id: string; // el mismo id que tiene en la Galería del aparato
  negocioId: string;
  uid: string;
  dueno: string; // `${negocioId}_${uid}`: para listar lo de una persona con una sola condición
  kind: "imagen" | "video";
  tipo: string; // image/png, video/mp4…
  bytes: number;
  key?: string; // dónde está en R2 (los quitados ya no tienen)
  prompt: string;
  date: string; // la fecha que muestra la Galería
  creado: number; // ms: cuándo se pidió la subida
  listo: boolean; // el archivo ya terminó de subir
  borrado?: boolean; // se quitó de la nube: queda la marca para que ningún aparato lo vuelva a subir solo
};

export const duenoDe = (negocioId: string, uid: string) => `${negocioId}_${uid}`;
const idDoc = (negocioId: string, uid: string, id: string) => `${negocioId}_${uid}_${id}`;

export interface GaleriaStore {
  // Aparta el espacio y guarda el elemento (reemplaza lo que hubiera con ese id). Todo en una operación:
  // si el negocio se pasaría del tope no guarda nada y devuelve "lleno".
  reservar(e: ElementoNube, tope: number): Promise<{ r: "ok" } | { r: "lleno"; usado: number }>;
  get(negocioId: string, uid: string, id: string): Promise<ElementoNube | null>;
  confirmar(negocioId: string, uid: string, id: string): Promise<boolean>;
  // Quita de la nube: libera su espacio y deja la marca. Devuelve lo que había (para borrar su archivo).
  quitar(negocioId: string, uid: string, id: string, ahora: number): Promise<ElementoNube | null>;
  // Borra el registro del todo y libera su espacio (subidas que no terminaron, archivos que vencieron).
  soltar(negocioId: string, uid: string, id: string): Promise<void>;
  listar(negocioId: string, uid: string): Promise<ElementoNube[]>;
  usado(negocioId: string): Promise<number>;
  borrarDeNegocio(negocioId: string): Promise<number>;
}

const numero = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const sinUndefined = (o: object) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined));

// La marca que queda al quitar algo de la nube (sin archivo y sin peso).
export function marcaQuitado(negocioId: string, uid: string, id: string, ahora: number, antes: ElementoNube | null): ElementoNube {
  return {
    id,
    negocioId,
    uid,
    dueno: duenoDe(negocioId, uid),
    kind: antes?.kind ?? "imagen",
    tipo: antes?.tipo ?? "",
    bytes: 0,
    prompt: "",
    date: antes?.date ?? new Date(ahora).toISOString(),
    creado: ahora,
    listo: false,
    borrado: true,
  };
}

export function firestoreGaleriaStore(): GaleriaStore {
  const C = colecciones();
  const doc = (negocioId: string, uid: string, id: string) => db().collection(C.galeria).doc(idDoc(negocioId, uid, id));
  const uso = (negocioId: string) => db().collection(C.galeriaUso).doc(negocioId);
  const deDoc = (d: FirebaseFirestore.DocumentSnapshot) => d.data() as ElementoNube;
  const peso = (d: FirebaseFirestore.DocumentSnapshot) => (d.exists && !d.data()?.borrado ? numero(d.data()?.bytes) : 0);
  return {
    async reservar(e, tope) {
      const ref = doc(e.negocioId, e.uid, e.id);
      const usoRef = uso(e.negocioId);
      return db().runTransaction(async (t) => {
        const [d, u] = await Promise.all([t.get(ref), t.get(usoRef)]);
        const usado = numero(u.data()?.bytes);
        const nuevo = usado - peso(d) + e.bytes;
        if (nuevo > tope) return { r: "lleno" as const, usado };
        t.set(ref, sinUndefined(e));
        t.set(usoRef, { negocioId: e.negocioId, bytes: Math.max(0, nuevo) });
        return { r: "ok" as const };
      });
    },
    async get(negocioId, uid, id) {
      const d = await doc(negocioId, uid, id).get();
      return d.exists ? deDoc(d) : null;
    },
    async confirmar(negocioId, uid, id) {
      const ref = doc(negocioId, uid, id);
      return db().runTransaction(async (t) => {
        const d = await t.get(ref);
        if (!d.exists || d.data()?.borrado) return false;
        t.update(ref, { listo: true });
        return true;
      });
    },
    async quitar(negocioId, uid, id, ahora) {
      const ref = doc(negocioId, uid, id);
      const usoRef = uso(negocioId);
      return db().runTransaction(async (t) => {
        const [d, u] = await Promise.all([t.get(ref), t.get(usoRef)]);
        const antes = d.exists ? deDoc(d) : null;
        t.set(ref, sinUndefined(marcaQuitado(negocioId, uid, id, ahora, antes)));
        const libre = peso(d);
        if (libre > 0) t.set(usoRef, { negocioId, bytes: Math.max(0, numero(u.data()?.bytes) - libre) });
        return antes;
      });
    },
    async soltar(negocioId, uid, id) {
      const ref = doc(negocioId, uid, id);
      const usoRef = uso(negocioId);
      await db().runTransaction(async (t) => {
        const [d, u] = await Promise.all([t.get(ref), t.get(usoRef)]);
        if (!d.exists) return;
        const libre = peso(d);
        t.delete(ref);
        if (libre > 0) t.set(usoRef, { negocioId, bytes: Math.max(0, numero(u.data()?.bytes) - libre) });
      });
    },
    async listar(negocioId, uid) {
      return (await db().collection(C.galeria).where("dueno", "==", duenoDe(negocioId, uid)).get()).docs.map(deDoc);
    },
    async usado(negocioId) {
      return numero((await uso(negocioId).get()).data()?.bytes);
    },
    async borrarDeNegocio(negocioId) {
      const docs = (await db().collection(C.galeria).where("negocioId", "==", negocioId).get()).docs;
      // Firestore admite 500 cambios por lote
      for (let i = 0; i < docs.length; i += 400) {
        const lote = db().batch();
        for (const d of docs.slice(i, i + 400)) lote.delete(d.ref);
        await lote.commit();
      }
      await uso(negocioId).delete();
      return docs.length;
    },
  };
}
