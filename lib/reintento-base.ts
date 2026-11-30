// Guardar en el dispositivo sin rendirse a la primera: el navegador a veces cierra por su cuenta la conexión
// con su almacenamiento (app abierta muchas horas, teléfono con poca memoria, otra pestaña). Si eso pasa,
// se suelta la conexión vieja, se abre una nueva y la operación se repite UNA vez. Sin esto, la app decía
// «no se pudo guardar» hasta que la persona la cerraba y volvía a abrir.

export function esSinEspacio(e: unknown): boolean {
  const x = e as { name?: unknown; message?: unknown } | null;
  return !!x && (x.name === "QuotaExceededError" || /quota/i.test(String(x.message ?? "")));
}

export async function conReintento<C, T>(o: { abrir: () => Promise<C>; soltar: () => void; hacer: (conexion: C) => Promise<T> }): Promise<T> {
  try {
    return await o.hacer(await o.abrir());
  } catch (e) {
    if (esSinEspacio(e)) throw e; // de verdad no cabe: repetir no ayuda
    o.soltar();
    return o.hacer(await o.abrir());
  }
}
