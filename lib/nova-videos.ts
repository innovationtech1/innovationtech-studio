// El panel «Tus videos» de NOVA: qué videos mostrar y cómo nombrarlos. El dibujo vive en app/nova-videos.tsx.
import type { Item } from "./types";

const cuando = (it: Item): number => {
  const t = Date.parse(it.date);
  return Number.isFinite(t) ? t : 0; // sin fecha legible: al final
};

// Los videos creados (no las grabaciones de pantalla), del más nuevo al más viejo. Sin id no se pueden manejar.
export const videosRecientes = (items: Item[], max: number): Item[] =>
  items
    .filter((i) => i.kind === "video" && !!i.id)
    .sort((a, b) => cuando(b) - cuando(a))
    .slice(0, max);

export function tituloDeVideo(it: Item): string {
  const t = it.prompt.replace(/^\s*Reel:\s*/i, "").trim();
  return t || "Video sin título";
}

export function nombreDeVideo(it: Item): string {
  const base = it.prompt.replace(/^\s*Reel:\s*/i, "").replace(/[^\p{L}\p{N} _-]+/gu, "").replace(/\s+/g, " ").trim().slice(0, 60);
  return `${base || "video-studio"}.${(it.mime ?? "").includes("webm") ? "webm" : "mp4"}`;
}
