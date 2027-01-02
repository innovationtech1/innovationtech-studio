// «Crear video con NOVA» hace el video sin salir de su pantalla: el editor trabaja oculto y por aquí le cuenta
// en qué va (avance), cuándo quedó (video) o qué falló (error). Solo el aviso; la pantalla vive en app/video-guiado.tsx.

export type AvisoGuiado =
  | { tipo: "avance"; texto: string; progreso?: number } // progreso: de 0 a 1 mientras se graba
  | { tipo: "video"; url: string; nombre: string; segundos: number }
  | { tipo: "error"; texto: string };

const oyentes = new Set<(e: AvisoGuiado) => void>();
export function escucharGuiado(cb: (e: AvisoGuiado) => void): () => void {
  oyentes.add(cb);
  return () => void oyentes.delete(cb);
}
export function avisarGuiado(e: AvisoGuiado): void {
  oyentes.forEach((cb) => cb(e));
}
