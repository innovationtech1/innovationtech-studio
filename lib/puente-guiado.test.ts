import test from "node:test";
import assert from "node:assert/strict";
import { avisarGuiado, escucharGuiado, type AvisoGuiado } from "./puente-guiado";

test("puente guiado: quien escucha recibe los avisos hasta que se suelta", () => {
  const vistos: AvisoGuiado[] = [];
  const soltar = escucharGuiado((e) => vistos.push(e));
  avisarGuiado({ tipo: "avance", texto: "Grabando tu reel…", progreso: 0.5 });
  avisarGuiado({ tipo: "video", url: "blob:x", nombre: "reel-studio.mp4", segundos: 45 });
  soltar();
  avisarGuiado({ tipo: "error", texto: "ya nadie escucha" });
  assert.deepEqual(vistos.map((e) => e.tipo), ["avance", "video"]);
});
