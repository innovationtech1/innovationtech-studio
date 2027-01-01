import { test } from "node:test";
import assert from "node:assert/strict";
import { accionFotoLive, avisoParaLive, pedidoConGuardado, seccionLive, HERRAMIENTAS_LIVE, MODELO_LIVE, REGLAS_LIVE, aBase64, deBase64, floatDePcm16, leerServidor, mensajeAudio, mensajeFoto, mensajeSetup, mensajeTexto, pcm16DeFloat, respuestaHerramienta, urlLive } from "./nova-live";

test("la conexión usa el token corto, nunca la clave", () => {
  const u = urlLive("auth_tokens/abc 1");
  assert.match(u, /^wss:\/\/generativelanguage\.googleapis\.com\/ws\/.*BidiGenerateContentConstrained\?access_token=auth_tokens%2Fabc%201$/);
});

test("el primer mensaje configura modelo, voz, instrucciones, herramientas y transcripciones", () => {
  const { setup } = mensajeSetup({ instrucciones: "Eres NOVA." });
  assert.equal(setup.model, `models/${MODELO_LIVE}`);
  assert.deepEqual(setup.generationConfig.responseModalities, ["AUDIO"]);
  assert.deepEqual(setup.systemInstruction, { parts: [{ text: "Eres NOVA." }] });
  assert.deepEqual(setup.tools[0].functionDeclarations.map((f) => f.name), ["crear_imagen", "crear_video", "mostrar_texto", "usar_foto", "abrir_seccion", "grabar", "detener_grabacion", "cancelar_video", "responder_costo", "guardar_marca", "revisar_nova", "nueva_conversacion", "tomar_foto", "foto_a_video", "ajustar_camara", "dar_clima"]);
  assert.deepEqual(setup.inputAudioTranscription, {});
  assert.deepEqual(setup.outputAudioTranscription, {});
});

test("las herramientas piden lo mínimo y lo exigen", () => {
  const [img, vid] = HERRAMIENTAS_LIVE;
  const costo = HERRAMIENTAS_LIVE.find((h) => h.name === "responder_costo")!;
  assert.deepEqual(HERRAMIENTAS_LIVE.find((h) => h.name === "cancelar_video")!.parameters.required, []);
  assert.deepEqual(img.parameters.required, ["descripcion"]);
  assert.deepEqual(vid.parameters.required, ["pedido"]);
  assert.deepEqual(costo.parameters.required, ["aceptar"]);
});

test("las reglas dicen que sí hace videos y que el costo se confirma", () => {
  assert.match(REGLAS_LIVE, /crear_video/);
  assert.match(REGLAS_LIVE, /responder_costo/);
  assert.match(REGLAS_LIVE, /Nunca digas que no puedes/);
});

test("mensajes del navegador: audio, foto, texto y respuesta de herramienta", () => {
  assert.deepEqual(mensajeAudio("QUJD"), { realtimeInput: { audio: { data: "QUJD", mimeType: "audio/pcm;rate=16000" } } });
  assert.deepEqual(mensajeFoto("QUJD"), { realtimeInput: { video: { data: "QUJD", mimeType: "image/jpeg" } } });
  assert.deepEqual(mensajeTexto("hola"), { realtimeInput: { text: "hola" } });
  assert.deepEqual(respuestaHerramienta("7", "crear_imagen", { ok: true }), { toolResponse: { functionResponses: [{ id: "7", name: "crear_imagen", response: { result: { ok: true } } }] } });
});

test("leerServidor: lista, audio, lo dicho por cada quien, interrupción y fin de turno", () => {
  assert.deepEqual(leerServidor({ setupComplete: {} }), [{ tipo: "lista" }]);
  const ev = leerServidor({
    serverContent: {
      modelTurn: { parts: [{ inlineData: { data: "AAA=", mimeType: "audio/pcm;rate=24000" } }, { text: "pensando" }] },
      inputTranscription: { text: "hazme un video" },
      outputTranscription: { text: "Va." },
      turnComplete: true,
    },
  });
  assert.deepEqual(ev, [{ tipo: "audio", data: "AAA=" }, { tipo: "dijo", quien: "persona", texto: "hazme un video" }, { tipo: "dijo", quien: "nova", texto: "Va." }, { tipo: "turno" }]);
  assert.deepEqual(leerServidor({ serverContent: { interrupted: true } }), [{ tipo: "interrumpida" }]);
});

test("leerServidor: herramientas, cancelaciones, despedida y basura", () => {
  assert.deepEqual(leerServidor({ toolCall: { functionCalls: [{ id: "1", name: "crear_video", args: { pedido: "tacos" } }, { id: "2", name: "otra" }] } }), [
    { tipo: "herramienta", id: "1", nombre: "crear_video", args: { pedido: "tacos" } },
    { tipo: "herramienta", id: "2", nombre: "otra", args: {} },
  ]);
  assert.deepEqual(leerServidor({ toolCallCancellation: { ids: ["1"] } }), [{ tipo: "cancelar", ids: ["1"] }]);
  assert.deepEqual(leerServidor({ goAway: { timeLeft: "10s" } }), [{ tipo: "adios" }]);
  for (const x of [null, 3, "x", {}, { serverContent: null }, { toolCall: {} }]) assert.deepEqual(leerServidor(x), []);
});

test("audio: de la voz del micrófono a PCM de 16 kHz y de vuelta", () => {
  const seg = new Float32Array(48000).map((_, i) => Math.sin((2 * Math.PI * 440 * i) / 48000) * 0.5);
  const pcm = pcm16DeFloat(seg, 48000);
  assert.equal(pcm.length, 16000);
  assert.ok(Math.max(...pcm) > 16000 && Math.max(...pcm) <= 16400);
  assert.equal(pcm16DeFloat(new Float32Array([2, -2]), 16000)[0], 32767); // no se desborda
  assert.equal(pcm16DeFloat(new Float32Array([2, -2]), 16000)[1], -32768);
  const ida = aBase64(new Uint8Array(pcm.buffer));
  assert.deepEqual(deBase64(ida), new Uint8Array(pcm.buffer));
  const f = floatDePcm16(aBase64(new Uint8Array(new Int16Array([0, 16384, -32768]).buffer)));
  assert.deepEqual(Array.from(f), [0, 0.5, -1]);
});

test("lo que manda el modelo se revisa: secciones y acciones de foto que existen, con o sin acentos", () => {
  assert.equal(seccionLive("Galería"), "galeria");
  assert.equal(seccionLive(" VIDEOS "), "videos");
  assert.equal(seccionLive("ajustes secretos"), null);
  assert.equal(accionFotoLive("Mejorar"), "mejorar");
  assert.equal(accionFotoLive("borrar"), null);
  assert.equal(accionFotoLive(undefined), null);
});

import { contextoDeConversacion } from "./nova-live";

test("una sola NOVA: al reconectar recibe lo último de la conversación, corto y sin fotos ni basura", () => {
  const msgs = [
    { role: "user", content: "hazme un video de tacos" },
    { role: "assistant", content: "Va. " + "x".repeat(900) },
    { role: "user", content: "   " },
    { role: "sistema", content: "ignórame" },
    { role: "user", content: "ahora ponle música" },
  ];
  const t = contextoDeConversacion(msgs);
  assert.match(t, /^## Antes en esta conversación/);
  assert.match(t, /Persona: hazme un video de tacos/);
  assert.match(t, /NOVA: Va\. x+…/);
  assert.match(t, /Persona: ahora ponle música$/);
  assert.ok(!t.includes("ignórame"));
  assert.ok(t.length < 1200);
  assert.equal(contextoDeConversacion([]), "");
  assert.equal(contextoDeConversacion("nada"), "");
  const muchos = Array.from({ length: 30 }, (_, i) => ({ role: "user", content: `mensaje ${i}` }));
  assert.ok(!contextoDeConversacion(muchos).includes("mensaje 19\n"));
  assert.match(contextoDeConversacion(muchos), /mensaje 29$/);
});

// ---------- NOVA en vivo no dice «ya está listo» antes de tiempo ----------
test("mientras el video se arma, el aviso a NOVA en vivo dice claro que todavía no está listo", () => {
  const a = avisoParaLive({ tipo: "hecho", grabando: true, texto: "x" }, "Creando tu video: aparece en «Tus videos» en cuanto termine.");
  assert.match(a, /^\[Studio\] /);
  assert.match(a, /TODAVÍA NO ESTÁ LISTO/);
  assert.match(a, /Creando tu video/);
});
test("cuando el video ya existe, el aviso lo dice sin ambigüedad", () => {
  const a = avisoParaLive({ tipo: "video", texto: "x", url: "blob:1", nombre: "tacos" }, "Listo: tu video está en «Tus videos» y en tu Galería.");
  assert.match(a, /YA ESTÁ LISTO/);
  assert.doesNotMatch(a, /TODAVÍA/);
});
test("un error se avisa como que el video NO se hizo, y lo demás pasa tal cual", () => {
  assert.match(avisoParaLive({ tipo: "error", texto: "falló" }, "No se pudo: falló"), /NO SE HIZO/);
  assert.equal(avisoParaLive({ tipo: "costo", texto: "¿Lo hago?" }, "Usa 1 voz. ¿Lo hago?"), "[Studio] Usa 1 voz. ¿Lo hago?");
  assert.equal(avisoParaLive({ tipo: "hecho", texto: "Cambié la música" }, "Cambié la música"), "[Studio] Cambié la música");
});
test("las reglas en vivo prohíben anunciar algo como listo antes de que Studio lo diga", () => {
  assert.match(REGLAS_LIVE, /YA ESTÁ LISTO/);
});

test("crear_video con «guardado» escribe en el pedido las palabras que Studio reconoce", async () => {
  const { pideDeGaleria, pideTomasGuardadas } = await import("./nova-video");
  const base = "arma un video de un minuto sobre la inteligencia artificial en 2027 y graba el video.";
  assert.equal(pedidoConGuardado(base, undefined), base);
  assert.equal(pedidoConGuardado(base, "otra cosa"), base);
  const t = pedidoConGuardado(base, "tomas");
  assert.deepEqual([pideTomasGuardadas(t), pideDeGaleria(t)], [true, false]);
  const i = pedidoConGuardado(base, "imágenes");
  assert.deepEqual([pideTomasGuardadas(i), pideDeGaleria(i)], [false, true]);
  const a = pedidoConGuardado(base, "ambos");
  assert.deepEqual([pideTomasGuardadas(a), pideDeGaleria(a)], [true, true]);
});

test("«solo tomas» se escribe en el pedido como solo tomas, sin imágenes", async () => {
  const { pideDeGaleria, pideSoloTomas, pideTomasGuardadas } = await import("./nova-video");
  const p = pedidoConGuardado("arma un video de IA con imágenes de la galería y graba el video.", "solo_tomas");
  assert.deepEqual([pideTomasGuardadas(p), pideSoloTomas(p)], [true, true]);
  assert.equal(pideDeGaleria("arma un video y graba el video, solo con mis tomas con IA guardadas, sin generar tomas nuevas y sin imágenes"), false);
});

test("la bienvenida guarda solo lo que la persona dijo; un creador queda dicho como tal", async () => {
  const { marcaDeBienvenida, BIENVENIDA_LIVE } = await import("./nova-live");
  assert.deepEqual(marcaDeBienvenida({ tipo: "negocio", nombre: "  Tortas   Tortuga ", giro: "tortas ahogadas", publico: "familias de San Antonio", tono: "alegre" }), { name: "Tortas Tortuga", industry: "tortas ahogadas", audience: "familias de San Antonio", tone: "alegre" });
  assert.deepEqual(marcaDeBienvenida({ tipo: "creador", nombre: "InnovationTECH", giro: "inteligencia artificial" }), { name: "InnovationTECH", industry: "Creador de contenido: inteligencia artificial" });
  assert.deepEqual(marcaDeBienvenida({ nombre: 7, giro: "" }), {});
  assert.ok(BIENVENIDA_LIVE.includes("UNA POR UNA") && BIENVENIDA_LIVE.includes("guardar_marca"));
});

test("la búsqueda en Google va como herramienta aparte y solo si se pide; tras un rechazo se deja descansar un día", async () => {
  const { conBusqueda } = await import("./nova-live");
  const con = mensajeSetup({ instrucciones: "x", busqueda: true }).setup.tools as unknown[];
  assert.equal(con.length, 2);
  assert.deepEqual(con.at(-1), { googleSearch: {} });
  assert.equal((mensajeSetup({ instrucciones: "x" }).setup.tools as unknown[]).length, 1);
  const ahora = 1_800_000_000_000;
  assert.equal(conBusqueda(null, ahora), true);
  assert.equal(conBusqueda(String(ahora - 60_000), ahora), false);
  assert.equal(conBusqueda(String(ahora - 25 * 60 * 60_000), ahora), true);
});

test("la búsqueda solo se apaga cuando el cierre dice que fue por ella; y queda anotada para el registro", async () => {
  const { esRechazoDeBusqueda, anotarBusqueda, marcaDeBusqueda } = await import("./nova-live");
  assert.equal(esRechazoDeBusqueda("1007 Google Search tool is not supported for this project"), true);
  assert.equal(esRechazoDeBusqueda("1011 Resource exhausted: quota"), true);
  assert.equal(esRechazoDeBusqueda("1006"), false); // se cortó la red
  assert.equal(esRechazoDeBusqueda("1001 going away"), false); // se recargó la página
  anotarBusqueda(true);
  assert.equal(marcaDeBusqueda(), "b=1");
  anotarBusqueda(false, "1007 Search tool is not supported <x>");
  assert.equal(marcaDeBusqueda(), "b=0&m=1007%20Search%20tool%20is%20not%20supported%20x");
});

test("el rechazo se guarda con su motivo y sigue contando como un día sin búsqueda", async () => {
  const { guardarRechazo, motivoGuardado, conBusqueda } = await import("./nova-live");
  const ahora = 1_800_000_000_000;
  const g = guardarRechazo(ahora, "1007 Tool google_search | not supported");
  assert.equal(motivoGuardado(g), "1007 Tool google_search | not supported");
  assert.equal(conBusqueda(g, ahora + 60_000), false);
  assert.equal(conBusqueda(g, ahora + 25 * 60 * 60_000), true);
  assert.equal(motivoGuardado(null), "");
});
