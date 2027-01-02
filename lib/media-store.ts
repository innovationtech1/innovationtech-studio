// Galería permanente: guarda imágenes y videos en IndexedDB, el almacenamiento
// grande del navegador (cientos de MB, frente a ~5 MB de localStorage).
// Todo se queda en el dispositivo de cada persona.

import { conReintento } from "./reintento-base";
import type { Item } from "./types";

const DB = "innovationtech-studio";
const STORE = "galeria";
const FILES = "archivos";

export type StoredItem = {
  id: string;
  kind: "imagen" | "video" | "voz" | "pantalla";
  prompt: string;
  date: string;
  blob?: Blob; // el archivo en sí
  url?: string; // solo si no se pudo copiar (enlace externo)
};

let dbPromise: Promise<IDBDatabase> | null = null;
let conexion: IDBDatabase | null = null;

// Suelta la conexión para que la siguiente operación abra una nueva.
function soltar() {
  const vieja = conexion;
  conexion = null;
  dbPromise = null;
  try {
    vieja?.close();
  } catch {
    /* ya estaba cerrada */
  }
}

function db(): Promise<IDBDatabase> {
  if (!dbPromise) {
    const promesa = new Promise<IDBDatabase>((resolve, reject) => {
      if (typeof indexedDB === "undefined") return reject(new Error("Sin almacenamiento"));
      const req = indexedDB.open(DB, 2);
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains(STORE)) d.createObjectStore(STORE, { keyPath: "id" }).createIndex("date", "date");
        // Archivos de los proyectos de video (para que no se pierdan al cerrar la app)
        if (!d.objectStoreNames.contains(FILES)) d.createObjectStore(FILES);
      };
      req.onsuccess = () => {
        const d = req.result;
        conexion = d;
        // El navegador puede cerrar la conexión por su cuenta, y otra pestaña puede pedir que se suelte:
        // en los dos casos la siguiente operación abre una nueva en lugar de fallar.
        d.onclose = () => conexion === d && soltar();
        d.onversionchange = () => conexion === d && soltar();
        resolve(d);
      };
      req.onerror = () => reject(req.error);
    });
    dbPromise = promesa;
    promesa.catch(() => dbPromise === promesa && (dbPromise = null));
  }
  return dbPromise;
}

// Una operación en un almacén. Si la conexión estaba muerta, se abre otra y se repite una vez (lib/reintento-base.ts).
function enAlmacen<T>(almacen: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  return conReintento({
    abrir: db,
    soltar,
    hacer: (d) =>
      new Promise<T>((resolve, reject) => {
        const t = d.transaction(almacen, mode); // si la conexión se cerró, esto lanza y se reintenta
        const r = fn(t.objectStore(almacen));
        t.oncomplete = () => resolve(r ? (r as IDBRequest<T>).result : (undefined as T));
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error || Object.assign(new Error("El dispositivo no dejó guardar."), { name: "AbortError" }));
      }),
  });
}

const tx = <T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void) => enAlmacen<T>(STORE, mode, fn);

export const newId = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

// Convierte cualquier enlace (data:, blob:, https:) en archivo; null si no se puede.
export async function toBlob(url: string): Promise<Blob | null> {
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    return await res.blob();
  } catch {
    return null;
  }
}

// ¿El aparato deja guardar algo, aunque sea chiquito? Para distinguir «no cabe este archivo» de «no deja guardar nada».
export async function puedeEscribir(): Promise<boolean> {
  const id = "__prueba-de-escritura";
  try {
    await enAlmacen(FILES, "readwrite", (st) => st.put(new Blob(["x"]), id));
    await enAlmacen(FILES, "readwrite", (st) => st.delete(id)).catch(() => {});
    return true;
  } catch {
    return false;
  }
}

export async function putItem(item: StoredItem) {
  await tx("readwrite", (s) => s.put(item));
}

export async function listItems(): Promise<StoredItem[]> {
  const all = await tx<StoredItem[]>("readonly", (s) => s.getAll());
  return (all || []).sort((a, b) => (a.date < b.date ? 1 : -1));
}

// Un elemento de la galería por su id (con su archivo)
export async function getItem(id: string): Promise<StoredItem | null> {
  return (await tx<StoredItem | undefined>("readonly", (st) => st.get(id))) ?? null;
}
export async function deleteItem(id: string) {
  await tx("readwrite", (s) => s.delete(id));
}

// ---------- Archivos de proyectos ----------
export async function putFile(id: string, blob: Blob) {
  await enAlmacen(FILES, "readwrite", (st) => st.put(blob, id));
}
export async function getFile(id: string): Promise<Blob | null> {
  return enAlmacen<Blob | undefined>(FILES, "readonly", (st) => st.get(id))
    .then((b) => b || null)
    .catch(() => null);
}
// Los ids de todos los archivos guardados (para limpiar los que ya no se usan)
export async function listFileIds(): Promise<string[]> {
  return enAlmacen<IDBValidKey[]>(FILES, "readonly", (st) => st.getAllKeys())
    .then((k) => (k || []).map(String))
    .catch(() => []);
}
export async function deleteFile(id: string) {
  await enAlmacen(FILES, "readwrite", (st) => st.delete(id)).catch(() => {});
}

export async function clearItems() {
  await tx("readwrite", (s) => s.clear());
}

// Pide al navegador que no borre la galería cuando falte espacio.
export async function askPersistence(): Promise<boolean> {
  try {
    if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
    return (await navigator.storage?.persist?.()) ?? false;
  } catch {
    return false;
  }
}

export async function storageUsage(): Promise<{ used: number; quota: number } | null> {
  try {
    const e = await navigator.storage?.estimate?.();
    return e ? { used: e.usage || 0, quota: e.quota || 0 } : null;
  } catch {
    return null;
  }
}

// Mueve la galería antigua (localStorage) a la nueva, una sola vez.
export async function migrateOldGallery() {
  let raw: string | null = null;
  try {
    raw = localStorage.getItem("its-gallery");
  } catch {
    return;
  }
  if (!raw) return;
  try {
    const old = JSON.parse(raw) as Item[];
    for (const it of old.reverse()) {
      const blob = await toBlob(it.url);
      await putItem({ id: newId(), kind: it.kind, prompt: it.prompt, date: it.date, ...(blob ? { blob } : { url: it.url }) });
    }
    localStorage.removeItem("its-gallery");
  } catch {
    /* se intentará de nuevo la próxima vez */
  }
}

// Convierte un enlace temporal (blob:) en data URL para guardarlo en borradores.
export async function toDataUrl(url: string): Promise<string> {
  if (!url.startsWith("blob:")) return url;
  const blob = await toBlob(url);
  if (!blob) return url;
  return new Promise((resolve) => {
    const r = new FileReader();
    r.onload = () => resolve(r.result as string);
    r.onerror = () => resolve(url);
    r.readAsDataURL(blob);
  });
}

export function formatBytes(n: number) {
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  if (n < 1024 * 1024 * 1024) return `${(n / 1024 / 1024).toFixed(1)} MB`;
  return `${(n / 1024 / 1024 / 1024).toFixed(1)} GB`;
}
