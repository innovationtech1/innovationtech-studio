// «Usar en…»: a qué secciones de Studio se puede llevar una foto o un video de la Galería.

export type DestinoId = "editor" | "video" | "imagen" | "texto";
export type Destino = { id: DestinoId; nombre: string; detalle: string };

const EDITOR: Destino = { id: "editor", nombre: "Editor", detalle: "Agregarle texto, tu logo o editarla con IA" };
const VIDEO_FOTO: Destino = { id: "video", nombre: "Video", detalle: "Ponerla como un clip de tu video" };
const VIDEO_VIDEO: Destino = { id: "video", nombre: "Video", detalle: "Ponerlo como un clip de tu video" };
const IMAGEN: Destino = { id: "imagen", nombre: "Imágenes", detalle: "Que la IA cree una imagen nueva a partir de esta" };
const TEXTO: Destino = { id: "texto", nombre: "Textos", detalle: "Que NOVA escriba una publicación sobre esta foto" };

// Un video solo viaja si está guardado en la galería del dispositivo (un enlace externo no se puede abrir como clip).
export function destinosDe(item: { kind: string; id?: string; external?: boolean }): Destino[] {
  if (item.kind === "imagen") return [EDITOR, VIDEO_FOTO, IMAGEN, TEXTO];
  if (item.kind === "video") return item.id && !item.external ? [VIDEO_VIDEO] : [];
  return [];
}
