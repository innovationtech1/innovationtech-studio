import test from "node:test";
import assert from "node:assert/strict";
import { MUSIC_STYLES, musicaParaTema } from "./music";

test("musicaParaTema: la música sale de lo que trata el video", () => {
  const casos: [string, string | null][] = [
    ["Crea un guion para un video de las noticias más relevantes de SpaceX", "epico"],
    ["Las noticias de tecnología más sonadas de 2026", "electronica"],
    ["Promo 2x1 en tortas los martes", "latino"],
    ["Posada navideña de la oficina", "festivo"],
    ["Rutina de gimnasio para principiantes", "rock"],
    ["Casa en venta en San Antonio", "elegante"],
    ["Mi perro en el parque", null],
  ];
  for (const [tema, estilo] of casos) assert.equal(musicaParaTema(tema), estilo, tema);
  const ids = new Set(MUSIC_STYLES.map((e) => e.id));
  for (const [tema] of casos) {
    const m = musicaParaTema(tema);
    if (m) assert.ok(ids.has(m), m);
  }
});
