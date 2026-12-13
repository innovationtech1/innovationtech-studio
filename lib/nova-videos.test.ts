import { test } from "node:test";
import assert from "node:assert/strict";
import { nombreDeVideo, tituloDeVideo, videosRecientes } from "./nova-videos";
import type { Item } from "./types";

const it = (id: string, kind: Item["kind"], date: string, extra: Partial<Item> = {}): Item => ({ id, kind, url: `blob:${id}`, prompt: `Reel: ${id}`, date, ...extra });

test("solo los videos creados, del más nuevo al más viejo, hasta el tope", () => {
  const items = [it("a", "video", "2026-12-10T10:00:00Z"), it("f", "imagen", "2026-12-12T10:00:00Z"), it("b", "video", "2026-12-12T09:00:00Z"), it("p", "pantalla", "2026-12-12T11:00:00Z"), it("c", "video", "2026-12-11T09:00:00Z"), it("v", "voz", "2026-12-12T12:00:00Z")];
  assert.deepEqual(videosRecientes(items, 2).map((v) => v.id), ["b", "c"]);
  assert.deepEqual(videosRecientes(items, 10).map((v) => v.id), ["b", "c", "a"]);
  assert.deepEqual(videosRecientes([], 5), []);
});

test("un video sin fecha legible o sin id no rompe la lista", () => {
  const items = [it("a", "video", "ayer"), it("b", "video", "2026-12-12T09:00:00Z"), { ...it("x", "video", "2026-12-12T10:00:00Z"), id: undefined }];
  assert.deepEqual(videosRecientes(items, 5).map((v) => v.id), ["b", "a"]);
});

test("título corto para la lista y nombre de archivo con su extensión", () => {
  assert.equal(tituloDeVideo(it("a", "video", "", { prompt: "Reel: tacos al pastor 2x1" })), "tacos al pastor 2x1");
  assert.equal(tituloDeVideo(it("a", "video", "", { prompt: "   " })), "Video sin título");
  assert.equal(nombreDeVideo(it("a", "video", "", { prompt: "Reel: ¡Tacos al pastor! 2x1", mime: "video/mp4" })), "Tacos al pastor 2x1.mp4");
  assert.equal(nombreDeVideo(it("a", "video", "", { prompt: "Reel: promo", mime: "video/webm;codecs=vp9" })), "promo.webm");
  assert.equal(nombreDeVideo(it("a", "video", "", { prompt: "???" })), "video-studio.mp4");
});
