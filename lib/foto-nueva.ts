// Editor de imágenes: qué hacer cuando entra una foto («Abrir foto», «De la galería» o desde otra sección).
// Con una foto ya abierta se pregunta si la nueva va encima o cambia la de fondo: así nada se pierde sin querer.
// La escena de un reel (se devuelve al reel al terminar) siempre abre limpia: es otro trabajo.
export function alEntrarFoto(o: { hayFoto: boolean; deReel?: boolean }): "abrir" | "preguntar" {
  return o.hayFoto && !o.deReel ? "preguntar" : "abrir";
}
