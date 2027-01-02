// «¿Seguro?»: la pregunta antes de borrar o reemplazar algo, con el estilo de Studio en vez de la ventana del navegador
// (que muestra la dirección de la página y se ve ajena a la app). Aquí vive solo el aviso entre quien pregunta y la
// pantalla que lo pinta (app/confirmar-host.tsx); sin pantalla montada se usa la ventana del navegador de siempre.

export type OpcionesConfirmar = { aceptar?: string; cancelar?: string; peligro?: boolean };
export type PedidoConfirmar = OpcionesConfirmar & { texto: string; responder: (si: boolean) => void };

let pantalla: ((p: PedidoConfirmar) => void) | null = null;

export function conectarConfirmar(cb: (p: PedidoConfirmar) => void): () => void {
  pantalla = cb;
  return () => {
    if (pantalla === cb) pantalla = null;
  };
}

// Las palabras del botón salen de la pregunta: «¿Eliminar…?» → «Eliminar»; si no se reconoce, «Aceptar».
const VERBOS: [RegExp, string, boolean][] = [
  [/^¿?\s*(eliminar|elimina)\b/i, "Eliminar", true],
  [/^¿?\s*(borrar|borra)\b/i, "Borrar", true],
  [/^¿?\s*(cancelar)\b|¿cancelarla\?/i, "Sí, cancelarla", true],
  [/^¿?\s*(empezar)\b/i, "Empezar de nuevo", false],
  [/¿continuar\?\s*$/i, "Continuar", false],
];
export function botonesDe(texto: string, o: OpcionesConfirmar = {}): { aceptar: string; cancelar: string; peligro: boolean } {
  const v = VERBOS.find(([r]) => r.test(texto.trim()));
  return { aceptar: o.aceptar ?? v?.[1] ?? "Aceptar", cancelar: o.cancelar ?? (v?.[1] === "Sí, cancelarla" ? "No, seguir" : "Cancelar"), peligro: o.peligro ?? v?.[2] ?? false };
}

export function confirmar(texto: string, o: OpcionesConfirmar = {}): Promise<boolean> {
  if (!pantalla) return Promise.resolve(typeof window !== "undefined" && typeof window.confirm === "function" ? window.confirm(texto) : false);
  return new Promise((responder) => pantalla!({ texto, ...o, responder }));
}
