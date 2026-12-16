// La vista de la cámara de NOVA: su tamaño, si va cuadrada y qué cámara se usa (la de enfrente o la de atrás).
// La cambian los botones del panel y también NOVA por voz (herramienta ajustar_camara).

import { ESPERA_OCUPADA_MS, estaOcupada, siguienteCamara, type CamaraDetectada } from "./camara";

export type TamanoCamara = "chica" | "mediana" | "grande";
export type LadoCamara = "frente" | "atras";
export type FormaCamara = "normal" | "cuadrada" | "circular";
export type VistaCamara = { tamano: TamanoCamara; forma: FormaCamara; lado: LadoCamara };
export type AjusteCamara = { tamano?: TamanoCamara; forma?: FormaCamara; girar?: boolean };

export const VISTA_INICIAL: VistaCamara = { tamano: "mediana", forma: "normal", lado: "atras" };
export const FORMAS_CAMARA: FormaCamara[] = ["normal", "cuadrada", "circular"];
export const NOMBRE_FORMA: Record<FormaCamara, string> = { normal: "Normal", cuadrada: "Cuadrada", circular: "Circular" };
export const siguienteForma = (f: FormaCamara): FormaCamara => FORMAS_CAMARA[(FORMAS_CAMARA.indexOf(f) + 1) % FORMAS_CAMARA.length];
export const TAMANOS_CAMARA: TamanoCamara[] = ["chica", "mediana", "grande"];
export const NOMBRE_TAMANO: Record<TamanoCamara, string> = { chica: "Pequeña", mediana: "Mediana", grande: "Grande" };

export const siguienteTamano = (t: TamanoCamara): TamanoCamara => TAMANOS_CAMARA[(TAMANOS_CAMARA.indexOf(t) + 1) % TAMANOS_CAMARA.length];
export const ladoContrario = (l: LadoCamara): LadoCamara => (l === "atras" ? "frente" : "atras");
// Lo que el navegador entiende por cada lado
export const facingDe = (l: LadoCamara) => (l === "frente" ? "user" : "environment");

const PALABRAS: Record<string, TamanoCamara> = {
  chica: "chica", chico: "chica", pequena: "chica", pequeno: "chica", small: "chica",
  mediana: "mediana", mediano: "mediana", normal: "mediana", medium: "mediana",
  grande: "grande", large: "grande", big: "grande",
};
const FORMAS: Record<string, FormaCamara> = {
  normal: "normal", rectangular: "normal", original: "normal",
  cuadrada: "cuadrada", cuadrado: "cuadrada", square: "cuadrada",
  circular: "circular", circulo: "circular", redonda: "circular", redondo: "circular", circle: "circular", round: "circular",
};
const sinAcentos = (t: string) => t.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/ñ/g, "n");

// Lo que pidió NOVA por voz, ya revisado; null si no pidió nada que se entienda
export function ajusteDeCamara(x: unknown): AjusteCamara | null {
  if (!x || typeof x !== "object") return null;
  const a = x as Record<string, unknown>;
  const r: AjusteCamara = {};
  if (typeof a.tamano === "string") {
    const t = PALABRAS[sinAcentos(a.tamano)];
    if (!t) return null;
    r.tamano = t;
  }
  if (typeof a.forma === "string") {
    const f = FORMAS[sinAcentos(a.forma)];
    if (!f) return null;
    r.forma = f;
  }
  if (a.girar === true) r.girar = true;
  return Object.keys(r).length ? r : null;
}

export function aplicarAjuste(v: VistaCamara, a: AjusteCamara): VistaCamara {
  return { tamano: a.tamano ?? v.tamano, forma: a.forma ?? v.forma, lado: a.girar ? ladoContrario(v.lado) : v.lado };
}

// Las clases del recuadro: la cámara de enfrente se ve como espejo (así se mueve como uno espera)
export function claseDeCamara(v: VistaCamara): string {
  return ["nova-panel-camara", `tam-${v.tamano}`, v.forma === "normal" ? "" : v.forma, v.lado === "frente" ? "espejo" : ""].filter(Boolean).join(" ");
}

// Lo guardado en el aparato puede venir incompleto o de una versión anterior (antes era «cuadrada: sí/no»)
export function vistaValida(x: unknown): VistaCamara {
  const a = (x && typeof x === "object" ? x : {}) as Record<string, unknown>;
  return {
    tamano: TAMANOS_CAMARA.includes(a.tamano as TamanoCamara) ? (a.tamano as TamanoCamara) : VISTA_INICIAL.tamano,
    forma: FORMAS_CAMARA.includes(a.forma as FormaCamara) ? (a.forma as FormaCamara) : a.cuadrada === true ? "cuadrada" : VISTA_INICIAL.forma,
    lado: a.lado === "frente" ? "frente" : "atras",
  };
}

// ---------- Girar la cámara ----------
// Lo que hace falta del navegador para girar (va aparte para poder probarlo sin una cámara de verdad)
export type PartesDeGiro<T> = {
  abrir: (video: Record<string, unknown>) => Promise<T>;
  idDe: (camara: T) => string | undefined;
  cerrar: (camara: T) => void;
  camaras: () => Promise<CamaraDetectada[]>;
  esperar: (ms: number) => Promise<void>;
};
// Cada cuánto se le manda a NOVA lo que ve la cámara. Cada imagen cuesta: una cada 3 segundos es suficiente para
// que vea lo que se le muestra y gasta la tercera parte que una por segundo.
export const CADA_FOTO_MS = 3000;
// Ancho que se le pide a la cámara: alcanza para grabar video; a NOVA se le manda reducido a 640
const ANCHO_NOVA = { width: { ideal: 1280 } };

// Abre la otra cámara. `anterior` es la que estaba encendida (ya apagada). Orden:
// 1) la del lado pedido, de verdad (celulares); 2) si el aparato no distingue lados o devolvió la misma
// (computadora con webcam y cámara virtual), la siguiente de la lista; 3) la que haya, para no quedarse sin cámara.
// null = no abrió ninguna.
export async function girarCamara<T>(o: { lado: LadoCamara; anterior: string | undefined } & PartesDeGiro<T>): Promise<T | null> {
  const abrir = async (video: Record<string, unknown>): Promise<T | null> => {
    for (let intento = 0; intento < 2; intento++) {
      try {
        return await o.abrir({ ...video, ...ANCHO_NOVA });
      } catch (e) {
        // Recién apagada, el sistema puede tardar en soltarla: solo entonces vale esperar y repetir
        if (intento > 0 || !estaOcupada((e as { name?: string } | null)?.name ?? "")) return null;
        await o.esperar(ESPERA_OCUPADA_MS);
      }
    }
    return null;
  };
  const delLado = await abrir({ facingMode: { exact: facingDe(o.lado) } });
  if (delLado) {
    if (!o.anterior || o.idDe(delLado) !== o.anterior) return delLado;
    o.cerrar(delLado);
  }
  const otra = siguienteCamara(await o.camaras().catch(() => []), o.anterior ?? "");
  if (otra && otra !== o.anterior) {
    const c = await abrir({ deviceId: { exact: otra } });
    if (c) return c;
  }
  return (await abrir({ facingMode: facingDe(o.lado) })) ?? (o.anterior ? await abrir({ deviceId: { exact: o.anterior } }) : null);
}

// ---------- Fotos tomadas con la cámara ----------
const LADO_FOTO = 1280; // suficiente para un anuncio y ligero para guardarlo en el aparato

// A qué tamaño se guarda la foto: el lado mayor a lo más 1280 px, sin agrandar; null si la cámara aún no da imagen
export function medidaDeFoto(ancho: number, alto: number, tope = LADO_FOTO): { ancho: number; alto: number } | null {
  if (!ancho || !alto) return null;
  const escala = Math.min(1, tope / Math.max(ancho, alto));
  return { ancho: Math.round(ancho * escala), alto: Math.round(alto * escala) };
}

const dos = (n: number) => String(n).padStart(2, "0");
export const tituloDeFoto = (f: Date): string => `Foto de la cámara · ${dos(f.getDate())}/${dos(f.getMonth() + 1)} ${dos(f.getHours())}:${dos(f.getMinutes())}`;

// ¿Hay otra cámara a la cual girar? (una computadora suele tener una sola)
export const hayOtraCamara = (dispositivos: { kind: string }[]): boolean => dispositivos.filter((d) => d.kind === "videoinput").length >= 2;

// Cuando la cámara de NOVA no abre: qué pasó y qué hacer, según el error que da el navegador
export function motivoDeCamara(nombre: string): string {
  switch (nombre) {
    case "NotAllowedError":
    case "SecurityError":
      return "No tengo permiso para usar tu cámara. Toca el candado junto a la dirección de la página, permite «Cámara» y vuelve a tocar «Cámara».";
    case "NotReadableError":
    case "AbortError":
      return "Tu cámara la está usando otra aplicación (una videollamada, OBS u otra pestaña). Ciérrala ahí y vuelve a tocar «Cámara».";
    case "NotFoundError":
    case "OverconstrainedError":
      return "No encuentro ninguna cámara en este aparato. Conecta una o revisa que no esté apagada, y vuelve a tocar «Cámara».";
    case "SinSoporte":
      return "Este navegador no deja usar la cámara desde la página. Prueba con Chrome o Safari actualizados.";
    case "SinCupo":
      return "NOVA en vivo no está disponible en este momento (se acabó su cupo de hoy o está saturada), y la cámara solo funciona con ella. Inténtalo más tarde.";
    case "SinNova":
      return "No pude conectar con NOVA en vivo, y la cámara solo funciona mientras hablas con ella. Toca «En vivo» otra vez.";
    default:
      return "No pude abrir la cámara. Vuelve a tocar «Cámara»; si sigue igual, recarga la página.";
  }
}
