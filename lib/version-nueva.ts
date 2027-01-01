// ¿El error es porque Studio se actualizó mientras la persona lo tenía abierto?
// Cada publicación cambia el nombre de los archivos de las pantallas que se cargan al momento (editor, calendario…).
// Una página abierta desde antes pide el archivo viejo, que ya no existe, y React tumba toda la app.
// (1 ene 2027, 3:45 pm: a Hector le salió «Application error: a client-side exception» a media plática con NOVA,
// justo cuando se publicó una versión; el servidor registró un 404 de un archivo de la versión anterior.)
export function esPorVersionNueva(error: { name?: string; message?: string } | null | undefined): boolean {
  return /ChunkLoadError|Loading chunk|Loading CSS chunk|Failed to fetch dynamically imported module|error loading dynamically imported module|Importing a module script failed/i.test(`${error?.name ?? ""} ${error?.message ?? ""}`);
}

// Se recarga sola una vez; si el error vuelve enseguida, ya no (para no quedar recargando sin fin)
export const CLAVE_RECARGA = "studio:recarga-por-version";
export const tocaRecargar = (ultima: string | null, ahora: number): boolean => !(Number(ultima) > 0 && ahora - Number(ultima) < 60_000);
