"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { CloudUpload } from "lucide-react";
import { ErrorDrive, guardarEnDrive } from "@/lib/drive";
import { AVISO_CARGA, AVISO_VENTANA, enNavegadorDeApp, olvidarToken, pedirToken, precargarGoogle } from "@/lib/google-token";
import { anotar, CLAVE_RESPALDO, leerAnotados, nombreDeRespaldo, pendientes, avanceGeneral, textoAvance, tomasParaRespaldo } from "@/lib/respaldo-drive";
import { misTomas } from "@/lib/video-ia-cliente";
import { tr } from "@/lib/i18n";
import type { Item } from "@/lib/types";

// Pública (como la configuración de Firebase). Sin ella, el respaldo no aparece.
const ID_GOOGLE = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";
const CLAVE_CARPETA = "drive:carpeta"; // la misma carpeta «InnovationTECH Studio» de «Guardar en Drive»
const AVISO_APP = "Abre Studio en Chrome o Safari para guardar en Google Drive.";

type Estado =
  | { fase: "listo" }
  | { fase: "subiendo"; hechos: number; total: number; pct: number }
  | { fase: "hecho"; subidos: number; fallaron: number }
  | { fase: "error"; mensaje: string; subidos: number };

const leer = (clave: string) => {
  try {
    return localStorage.getItem(clave);
  } catch {
    return null;
  }
};
const guardar = (clave: string, valor: string) => {
  try {
    localStorage.setItem(clave, valor);
  } catch {
    // Sin almacenamiento (modo privado): la próxima vez se sube otra vez
  }
};

// Solo mensajes conocidos llegan a la pantalla
function mensajeDe(e: unknown): string {
  if (e instanceof ErrorDrive) return e.message;
  if (e instanceof Error && (e.message === AVISO_VENTANA || e.message === AVISO_CARGA)) return e.message;
  return "No se pudo guardar en Google Drive.";
}

// «Respaldar todo en Drive»: un toque sube al Google Drive de la persona todo lo de la Galería (y sus tomas con IA) que aún no ha
// respaldado desde este aparato, uno por uno. Va directo del aparato a su Drive (no pasa por nuestro servidor
// ni cuenta del espacio de Studio). Lo ya subido queda anotado para no repetirlo. Se puede cancelar.
export default function RespaldoDrive({ items, alSubir }: { items: Item[]; alSubir?: (activo: boolean) => void }) {
  const [anotados, setAnotados] = useState<string[]>([]);
  const [estado, setEstado] = useState<Estado>({ fase: "listo" });
  const [google, setGoogle] = useState<"cargando" | "listo" | "fallo">("cargando");
  const [enApp, setEnApp] = useState(false);
  const cancelar = useRef<AbortController | null>(null);
  const avisar = useRef(alSubir);
  avisar.current = alSubir;

  useEffect(() => {
    if (!ID_GOOGLE) return;
    setAnotados(leerAnotados(leer(CLAVE_RESPALDO)));
    setEnApp(enNavegadorDeApp(navigator.userAgent));
    precargarGoogle().then(
      () => setGoogle("listo"),
      () => setGoogle("fallo"),
    );
    return () => cancelar.current?.abort();
  }, []);

  // Las tomas con IA sueltas de la cuenta (están en la nube de Studio, no en la Galería): también se respaldan.
  // Sin cuenta o sin tomas, la lista queda vacía y el respaldo es solo el de la Galería.
  const [tomas, setTomas] = useState<ReturnType<typeof tomasParaRespaldo>>([]);
  useEffect(() => {
    if (!ID_GOOGLE) return;
    let vivo = true;
    misTomas().then(
      (r) => vivo && setTomas(tomasParaRespaldo(r.tomas)),
      () => {},
    );
    return () => {
      vivo = false;
    };
  }, []);
  type Pieza = { id?: string; kind: Item["kind"] | "toma"; date: string; mime?: string; blob?: Blob; url: string };
  const todo = useMemo<Pieza[]>(() => [...items, ...tomas], [items, tomas]);
  const faltan = useMemo(() => pendientes(todo, anotados), [todo, anotados]);
  if (!ID_GOOGLE || todo.length === 0) return null;
  const subiendo = estado.fase === "subiendo";

  async function respaldar() {
    if (subiendo || !faltan.length) return;
    if (enApp) return setEstado({ fase: "error", mensaje: AVISO_APP, subidos: 0 });
    if (google !== "listo") {
      if (google === "fallo") {
        setGoogle("cargando");
        precargarGoogle().then(
          () => setGoogle("listo"),
          () => setGoogle("fallo"),
        );
        setEstado({ fase: "error", mensaje: AVISO_CARGA, subidos: 0 });
      }
      return;
    }
    // La ventana de Google se abre aquí mismo, con el toque, antes de cualquier espera
    const primerToken = pedirToken(ID_GOOGLE);
    primerToken.catch(() => {});
    const control = new AbortController();
    cancelar.current = control;
    const lista = faltan;
    let hechos = leerAnotados(leer(CLAVE_RESPALDO));
    let subidos = 0;
    let fallaron = 0;
    setEstado({ fase: "subiendo", hechos: 0, total: lista.length, pct: 0 });
    avisar.current?.(true);
    try {
      for (const [i, it] of lista.entries()) {
        if (control.signal.aborted) break;
        // El archivo: el guardado en el aparato o, si solo hay enlace, se lee; lo que no se deja leer se salta
        const archivo = it.blob ?? (await fetch(it.url, { signal: control.signal, cache: "no-store" }).then((r) => (r.ok ? r.blob() : null)).catch(() => null));
        if (control.signal.aborted) break;
        if (!archivo) {
          fallaron++;
          continue;
        }
        await guardarEnDrive(archivo, nombreDeRespaldo(it, archivo.type || it.mime || ""), {
          token: () => primerToken,
          tokenNuevo: () => {
            olvidarToken();
            return pedirToken(ID_GOOGLE, { prompt: "" });
          },
          f: (url, init) => fetch(url, init),
          carpetaGuardada: leer(CLAVE_CARPETA),
          guardarCarpeta: (id) => guardar(CLAVE_CARPETA, id),
          alProgreso: (pct) => !control.signal.aborted && setEstado({ fase: "subiendo", hechos: i, total: lista.length, pct }),
          senal: control.signal,
        });
        subidos++;
        hechos = anotar(hechos, it.id!);
        guardar(CLAVE_RESPALDO, JSON.stringify(hechos));
        setAnotados(hechos);
        setEstado({ fase: "subiendo", hechos: i + 1, total: lista.length, pct: 0 });
      }
      setEstado(control.signal.aborted ? { fase: "listo" } : { fase: "hecho", subidos, fallaron });
    } catch (e) {
      if (e instanceof ErrorDrive && e.codigo === "TOKEN") olvidarToken();
      if (e instanceof Error && e.name === "AbortError") setEstado({ fase: "listo" });
      else setEstado({ fase: "error", mensaje: mensajeDe(e), subidos });
    } finally {
      if (cancelar.current === control) cancelar.current = null;
      avisar.current?.(false);
    }
  }

  return (
    <div className="respaldo-drive">
      <button type="button" className="btn ghost small" disabled={subiendo || !faltan.length || google === "cargando"} onClick={respaldar}>
        <CloudUpload size={16} aria-hidden />{" "}
        {subiendo ? `${tr("Subiendo a Drive")} ${textoAvance(estado.hechos, estado.total, estado.pct)}` : faltan.length ? `${tr("Respaldar todo en Drive")} (${faltan.length})` : tr("Todo respaldado en Drive")}
        {/* La barrita de carga va en el mismo botón: se llena con el avance de todo el respaldo */}
        {subiendo && (
          <span className="respaldo-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={avanceGeneral(estado.hechos, estado.total, estado.pct)}>
            <span style={{ width: `${avanceGeneral(estado.hechos, estado.total, estado.pct)}%` }} />
          </span>
        )}
      </button>
      {subiendo && (
        <button type="button" className="btn ghost small" onClick={() => cancelar.current?.abort()}>
          {tr("Cancelar")}
        </button>
      )}
      {estado.fase === "hecho" && (
        <span className="muted" role="status">
          {estado.subidos} {tr("archivos guardados en la carpeta «InnovationTECH Studio» de tu Drive.")}
          {estado.fallaron > 0 ? ` ${estado.fallaron} ${tr("no se pudieron leer.")}` : ""}
        </span>
      )}
      {estado.fase === "error" && (
        <span className="error" role="alert" style={{ margin: 0 }}>
          {tr(estado.mensaje)}
          {estado.subidos > 0 ? ` ${estado.subidos} ${tr("sí se guardaron; toca otra vez para seguir con los demás.")}` : ""}
        </span>
      )}
    </div>
  );
}
