"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { listarNube, quitarDeNube, subirANube, type UsoNube } from "./galeria-nube-cliente";
import { planDeSync, tipoParaNube, vaALaNube } from "./galeria-sync";
import { AVISO_NO_SE_COPIO, avisoDeGaleria, marcaDeFalloGaleria } from "./galeria-vista";
import { askPersistence, clearItems, deleteItem, getItem, listItems, migrateOldGallery, newId, puedeEscribir, putItem, storageUsage, StoredItem, toBlob } from "./media-store";
import type { Item } from "./types";

// Lo que la pantalla necesita saber de la Galería en la nube.
export type EstadoNube = {
  activa: boolean; // esta cuenta tiene nube ahora
  uso: UsoNube | null; // el espacio del negocio
  lleno: boolean; // ya no cabe más: lo nuevo se queda en el aparato
  subiendo: number;
  bajando: number;
  enNube: ReadonlySet<string>;
  quitados: ReadonlySet<string>; // la persona los quitó de la nube (siguen en el aparato)
  error: string;
};
const SIN_NUBE: EstadoNube = { activa: false, uso: null, lleno: false, subiendo: 0, bajando: 0, enNube: new Set(), quitados: new Set(), error: "" };

// Borrados de este aparato que todavía no se le avisan a la nube (sin conexión, por ejemplo): así no se vuelven a bajar.
const POR_BORRAR = "its-nube-borrar";
function leerPorBorrar(): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(POR_BORRAR) || "[]");
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}
function guardarPorBorrar(ids: string[]) {
  try {
    if (ids.length) localStorage.setItem(POR_BORRAR, JSON.stringify([...new Set(ids)].slice(-2000)));
    else localStorage.removeItem(POR_BORRAR);
  } catch {
    /* sin almacenamiento */
  }
}
const mensaje = (e: unknown) => (e instanceof Error && e.message ? e.message : "No se pudo completar en la nube. Intenta de nuevo.");
const CADA_CUANTO_MS = 5 * 60 * 1000;

// Galería permanente para toda la app. Cada elemento se muestra con un enlace
// local (blob:) creado a partir del archivo guardado.
// nubeUid: quien tiene la sesión (null si no hay cuenta). Con cuenta, las imágenes y los videos se copian
// solos a la nube y lo que está en la nube aparece en este aparato (lib/galeria-sync.ts).
export function useGallery(nubeUid: string | null = null) {
  const [items, setItems] = useState<Item[]>([]);
  const [ready, setReady] = useState(false);
  const [persistent, setPersistent] = useState(false);
  const [error, setError] = useState("");
  // Muestra por qué no se guardó y deja la causa técnica en el registro del servidor (para poder revisarla)
  const avisarFallo = (e: unknown, uso: { used: number; quota: number } | null, paso: "bajar" | "guardar" = "guardar", bytes?: number) => {
    // Al copiar de la nube al aparato no se pierde nada: el aviso lo dice así, sin alarmar
    setError(paso === "bajar" ? AVISO_NO_SE_COPIO : avisoDeGaleria(e, uso));
    void puedeEscribir().then((escribe) => fetch(`/api/status?${marcaDeFalloGaleria(e, uso, { paso, bytes, escribe })}`, { cache: "no-store" }).catch(() => {}));
  };
  const urls = useRef(new Map<string, string>()); // id -> blob: URL
  const itemsRef = useRef<Item[]>([]);
  itemsRef.current = items;

  // ---------- Galería en la nube ----------
  const [nube, setNube] = useState<EstadoNube>(SIN_NUBE);
  const n = useRef({ uid: null as string | null, activa: false, uso: null as UsoNube | null, lleno: false, subiendo: 0, bajando: 0, enNube: new Set<string>(), quitados: new Set<string>(), error: "", ultima: 0 });
  const pinta = useCallback(() => {
    const v = n.current;
    setNube({ activa: v.activa, uso: v.uso, lleno: v.lleno, subiendo: v.subiendo, bajando: v.bajando, enNube: new Set(v.enNube), quitados: new Set(v.quitados), error: v.error });
  }, []);
  // Todo lo de la nube va en fila, de uno en uno: nunca dos subidas ni dos repasos a la vez
  const cola = useRef<Promise<void>>(Promise.resolve());
  const enFila = useCallback((f: () => Promise<void>) => {
    cola.current = cola.current.then(f).catch(() => {});
    return cola.current;
  }, []);

  const view = (s: StoredItem): Item => {
    let url = s.url || "";
    if (s.blob) {
      if (!urls.current.has(s.id)) urls.current.set(s.id, URL.createObjectURL(s.blob));
      url = urls.current.get(s.id)!;
    }
    return { id: s.id, kind: s.kind, prompt: s.prompt, date: s.date, url, external: !s.blob, mime: s.blob?.type, blob: s.blob };
  };

  const reload = useCallback(async () => {
    try {
      const all = await listItems();
      setItems(all.map(view));
    } catch {
      setError("Tu navegador no permite guardar la galería (¿modo privado?). Descarga lo que quieras conservar.");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Sube un elemento del aparato. forzar: la persona tocó «Subir a la nube».
  const subirUno = useCallback(
    async (id: string, forzar: boolean) => {
      const v = n.current;
      const s = await getItem(id).catch(() => null);
      if (!s?.blob || !v.activa) return;
      const tipo = tipoParaNube(s.kind, s.blob.type);
      if (!tipo) return;
      try {
        const r = await subirANube({ id, kind: s.kind, tipo, blob: s.blob, prompt: s.prompt, date: s.date, forzar });
        if (r.r === "subido" || r.r === "ya") {
          v.enNube.add(id);
          v.quitados.delete(id);
          if (r.r === "subido") v.uso = r.uso;
          v.error = "";
        } else if (r.r === "quitado") v.quitados.add(id);
        else {
          v.lleno = true;
          v.uso = r.uso;
        }
      } catch (e) {
        v.error = mensaje(e);
      }
    },
    []
  );

  // Repaso completo: avisa los borrados pendientes, baja lo que falta aquí y sube lo que falta allá.
  const sincronizar = useCallback(async () => {
    const v = n.current;
    const uid = v.uid;
    if (!uid) return;
    const pendientes = leerPorBorrar();
    if (pendientes.length) {
      try {
        await quitarDeNube(pendientes);
        guardarPorBorrar([]);
      } catch {
        /* se intentará en el siguiente repaso */
      }
    }
    const lista = await listarNube();
    if (n.current.uid !== uid) return;
    v.ultima = Date.now();
    if (!lista) {
      v.activa = false;
      pinta();
      return;
    }
    v.activa = true;
    v.enNube = new Set(lista.elementos.map((e) => e.id));
    v.quitados = new Set(lista.quitados);
    v.uso = lista.uso;
    v.lleno = false;
    v.error = "";
    let locales: StoredItem[];
    try {
      locales = await listItems();
    } catch {
      pinta();
      return;
    }
    const plan = planDeSync({
      locales: locales.map((s) => ({ id: s.id, kind: s.kind, tieneArchivo: !!s.blob })),
      nube: lista.elementos,
      quitados: lista.quitados,
      porBorrar: leerPorBorrar(),
      planPago: lista.planPago,
    });
    v.bajando = plan.bajar.length;
    v.subiendo = plan.subir.length;
    pinta();

    for (const id of plan.bajar) {
      const e = lista.elementos.find((x) => x.id === id)!;
      const bajado = await toBlob(e.url);
      if (n.current.uid !== uid) return;
      v.bajando -= 1;
      if (!bajado || bajado.size === 0) {
        pinta();
        continue;
      }
      const blob = bajado.type ? bajado : new Blob([bajado], { type: e.tipo });
      const guardado: StoredItem = { id, kind: e.kind, prompt: e.prompt, date: e.date, blob };
      try {
        await putItem(guardado);
      } catch (err) {
        // Sin lugar en el aparato: lo demás se queda en la nube, a salvo, y se deja de bajar
        avisarFallo(err, await storageUsage(), "bajar", blob.size);
        v.bajando = 0;
        pinta();
        break;
      }
      setItems((cur) => (cur.some((i) => i.id === id) ? cur : [...cur, view(guardado)].sort((a, b) => (a.date < b.date ? 1 : -1))));
      pinta();
    }

    for (const id of plan.subir) {
      if (n.current.uid !== uid) return;
      if (!v.lleno) await subirUno(id, false);
      v.subiendo -= 1;
      pinta();
    }
    v.subiendo = 0;
    pinta();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pinta, subirUno]);

  // «Subir a la nube» de un elemento (también vuelve a subir uno que se había quitado).
  const subirALaNube = useCallback(
    (id: string) => {
      n.current.subiendo += 1;
      pinta();
      return enFila(async () => {
        await subirUno(id, true);
        n.current.subiendo = Math.max(0, n.current.subiendo - 1);
        pinta();
      });
    },
    [enFila, pinta, subirUno]
  );

  // «Quitar de la nube»: el elemento se queda en este aparato y deja de ocupar espacio en la nube.
  const quitarDeLaNube = useCallback(
    (id: string) =>
      enFila(async () => {
        const v = n.current;
        try {
          const uso = await quitarDeNube([id]);
          v.enNube.delete(id);
          v.quitados.add(id);
          if (uso) v.uso = uso;
          v.lleno = false;
          v.error = "";
        } catch (e) {
          v.error = mensaje(e);
        }
        pinta();
      }),
    [enFila, pinta]
  );

  // Lo borrado en este aparato se borra también de la nube (si no hay conexión, queda anotado para después).
  const borrarEnNube = useCallback(
    (ids: string[]) => {
      if (!n.current.uid || ids.length === 0) return;
      guardarPorBorrar([...leerPorBorrar(), ...ids]);
      if (!n.current.activa) return; // sin nube ahora (sin conexión, por ejemplo): queda anotado
      enFila(async () => {
        const v = n.current;
        try {
          const uso = await quitarDeNube(ids);
          const quedan = new Set(ids);
          guardarPorBorrar(leerPorBorrar().filter((i) => !quedan.has(i)));
          for (const id of ids) v.enNube.delete(id);
          if (uso) v.uso = uso;
          v.lleno = false;
        } catch {
          /* queda anotado: se avisa en el siguiente repaso */
        }
        pinta();
      });
    },
    [enFila, pinta]
  );

  // Al entrar con una cuenta (y cada vez que se vuelve a la app tras un rato) se hace el repaso.
  useEffect(() => {
    n.current = { uid: nubeUid, activa: false, uso: null, lleno: false, subiendo: 0, bajando: 0, enNube: new Set(), quitados: new Set(), error: "", ultima: 0 };
    pinta();
    if (!nubeUid || !ready) return;
    enFila(sincronizar);
    const alVolver = () => {
      if (document.visibilityState === "visible" && Date.now() - n.current.ultima > CADA_CUANTO_MS) enFila(sincronizar);
    };
    document.addEventListener("visibilitychange", alVolver);
    return () => document.removeEventListener("visibilitychange", alVolver);
  }, [nubeUid, ready, enFila, sincronizar, pinta]);

  useEffect(() => {
    (async () => {
      await migrateOldGallery();
      await reload();
      setReady(true);
    })();
    const map = urls.current;
    return () => map.forEach((u) => URL.revokeObjectURL(u));
  }, [reload]);

  // Agrega elementos. Copia el archivo (aunque venga de un enlace que caduca).
  const add = useCallback(
    async (list: { kind: Item["kind"]; url?: string; blob?: Blob; prompt: string }[]) => {
      // Se muestran al instante y se guardan en segundo plano
      const now = Date.now();
      const pending = list.map((it, i) => ({
        id: newId(),
        kind: it.kind,
        prompt: it.prompt,
        date: new Date(now + i).toISOString(),
        source: it,
      }));
      setItems((cur) => [
        ...pending.map((p) => {
          const url = p.source.blob ? URL.createObjectURL(p.source.blob) : p.source.url || "";
          if (p.source.blob) urls.current.set(p.id, url);
          return { id: p.id, kind: p.kind, prompt: p.prompt, date: p.date, url, mime: p.source.blob?.type, blob: p.source.blob };
        }),
        ...cur,
      ]);
      if (!persistent) askPersistence().then(setPersistent);
      for (const p of pending) {
        const blob = p.source.blob || (p.source.url ? await toBlob(p.source.url) : null);
        const elemento = { id: p.id, kind: p.kind, prompt: p.prompt, date: p.date, ...(blob ? { blob } : { url: p.source.url }) };
        try {
          // Un tropiezo pasajero del navegador no debe costar el archivo: se intenta una vez más
          await putItem(elemento).catch(() => putItem(elemento));
          setError("");
          // Su copia a la nube, en segundo plano (si ya no cabe, se queda aquí y la pantalla avisa)
          if (blob && n.current.activa && !n.current.lleno && vaALaNube(p.kind)) {
            n.current.subiendo += 1;
            pinta();
            enFila(async () => {
              if (!n.current.lleno) await subirUno(p.id, false);
              n.current.subiendo = Math.max(0, n.current.subiendo - 1);
              pinta();
            });
          }
        } catch (e) {
          // Se dice la causa real: «sin espacio» solo si de verdad lo es (lib/galeria-vista.ts)
          avisarFallo(e, await storageUsage(), "guardar", blob?.size);
        }
      }
    },
    [persistent, enFila, pinta, subirUno]
  );

  const remove = useCallback(async (id: string) => {
    const era = itemsRef.current.find((i) => i.id === id);
    if (era && vaALaNube(era.kind)) borrarEnNube([id]);
    setItems((cur) => cur.filter((i) => i.id !== id));
    const u = urls.current.get(id);
    if (u) URL.revokeObjectURL(u);
    urls.current.delete(id);
    await deleteItem(id).catch(() => {});
  }, [borrarEnNube]);

  const clear = useCallback(async () => {
    borrarEnNube(itemsRef.current.filter((i) => i.id && vaALaNube(i.kind)).map((i) => i.id!));
    urls.current.forEach((u) => URL.revokeObjectURL(u));
    urls.current.clear();
    setItems([]);
    await clearItems().catch(() => {});
  }, [borrarEnNube]);

  useEffect(() => {
    navigator.storage?.persisted?.().then(setPersistent).catch(() => {});
  }, []);

  return { items, ready, add, remove, clear, persistent, error, nube, subirALaNube, quitarDeLaNube };
}
