import test from "node:test";
import assert from "node:assert/strict";
import { bandejaDe } from "./abrir-correo";

test("abrir mi correo: Gmail abre la cuenta correcta (sin el +algo) y busca el mensaje", () => {
  const b = bandejaDe(" Hector+prueba1@Gmail.com ")!;
  assert.equal(b.nombre, "Gmail");
  assert.ok(b.url.startsWith("https://mail.google.com/mail/u/?authuser=hector%40gmail.com#search/"));
});

test("abrir mi correo: Outlook, Yahoo e iCloud; un dominio propio o un texto raro no llevan botón", () => {
  assert.equal(bandejaDe("a@hotmail.com")?.nombre, "Outlook");
  assert.equal(bandejaDe("a@outlook.es")?.nombre, "Outlook");
  assert.equal(bandejaDe("a@yahoo.com.mx")?.nombre, "Yahoo Mail");
  assert.equal(bandejaDe("a@icloud.com")?.nombre, "iCloud Mail");
  assert.equal(bandejaDe("a@innovationtech1.com"), null);
  assert.equal(bandejaDe("sin-arroba"), null);
});
