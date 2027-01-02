import test from "node:test";
import assert from "node:assert/strict";
import { botonesDe, conectarConfirmar, confirmar } from "./confirmar";

test("botonesDe: el botón dice lo que va a pasar", () => {
  assert.deepEqual(botonesDe("¿Eliminar este elemento de la galería?"), { aceptar: "Eliminar", cancelar: "Cancelar", peligro: true });
  assert.deepEqual(botonesDe("¿Borrar TODA la galería? Esto no se puede deshacer."), { aceptar: "Borrar", cancelar: "Cancelar", peligro: true });
  assert.deepEqual(botonesDe("La subida a Drive sigue en curso. ¿Cancelarla?"), { aceptar: "Sí, cancelarla", cancelar: "No, seguir", peligro: true });
  assert.equal(botonesDe("¿Empezar un reel nuevo? Se borrarán el tema y las escenas.").aceptar, "Empezar de nuevo");
  assert.equal(botonesDe("Este clip ya tiene su toma con IA. ¿Continuar?").aceptar, "Continuar");
  assert.deepEqual(botonesDe("Generar la voz usa 1 voz en off de tu plan. ¿La genero?"), { aceptar: "Aceptar", cancelar: "Cancelar", peligro: false });
  assert.equal(botonesDe("¿Eliminar?", { aceptar: "Sí" }).aceptar, "Sí");
});

test("confirmar: con pantalla montada, la respuesta es la de la persona; las preguntas llegan una por una", async () => {
  const vistas: string[] = [];
  const soltar = conectarConfirmar((p) => {
    vistas.push(p.texto);
    p.responder(p.texto.includes("sí"));
  });
  assert.equal(await confirmar("di que sí"), true);
  assert.equal(await confirmar("di que no"), false);
  assert.deepEqual(vistas, ["di que sí", "di que no"]);
  soltar();
  assert.equal(await confirmar("sin pantalla ni navegador"), false);
});
