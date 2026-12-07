import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash, generateKeyPairSync, sign } from "node:crypto";
import { cancelarFal, entradaDeModelo, enviarAFal, esRechazoFal, estadoFal, resultadoFal, verificarFirmaFal } from "./fal";
import { bajarImagenFal, correrFal } from "./fal";

const AHORA = 1_800_000_000; // segundos
const par = generateKeyPairSync("ed25519");
const x = (par.publicKey.export({ format: "jwk" }) as { x: string }).x;
const jwks = async () => [{ x: "AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA" }, { x }];

function firmado(cuerpo: string, ts = AHORA, requestId = "req-1", userId = "usuario-1") {
  const hash = createHash("sha256").update(cuerpo).digest("hex");
  const firma = sign(null, Buffer.from([requestId, userId, String(ts), hash].join("\n"), "utf8"), par.privateKey).toString("hex");
  return new Headers({
    "X-Fal-Webhook-Request-Id": requestId,
    "X-Fal-Webhook-User-Id": userId,
    "X-Fal-Webhook-Timestamp": String(ts),
    "X-Fal-Webhook-Signature": firma,
  });
}

test("verificarFirmaFal: firma ED25519 válida (con cualquiera de las llaves publicadas)", async () => {
  const cuerpo = '{"request_id":"req-1","status":"OK"}';
  assert.equal(await verificarFirmaFal(firmado(cuerpo), cuerpo, AHORA * 1000, jwks), true);
});

test("verificarFirmaFal: inválida si cambia el cuerpo", async () => {
  const cuerpo = '{"request_id":"req-1","status":"OK"}';
  assert.equal(await verificarFirmaFal(firmado(cuerpo), cuerpo.replace("OK", "ERROR"), AHORA * 1000, jwks), false);
});

test("verificarFirmaFal: inválida si el timestamp se pasa de 300 s (antes o después)", async () => {
  const cuerpo = "{}";
  assert.equal(await verificarFirmaFal(firmado(cuerpo, AHORA - 301), cuerpo, AHORA * 1000, jwks), false);
  assert.equal(await verificarFirmaFal(firmado(cuerpo, AHORA + 301), cuerpo, AHORA * 1000, jwks), false);
  assert.equal(await verificarFirmaFal(firmado(cuerpo, AHORA - 299), cuerpo, AHORA * 1000, jwks), true);
});

test("verificarFirmaFal: falta un encabezado, firma mal escrita o JWKS caído → false (sin tronar)", async () => {
  const cuerpo = "{}";
  const h = firmado(cuerpo);
  h.delete("X-Fal-Webhook-User-Id");
  assert.equal(await verificarFirmaFal(h, cuerpo, AHORA * 1000, jwks), false);
  const h2 = firmado(cuerpo);
  h2.set("X-Fal-Webhook-Signature", "no-es-hex");
  assert.equal(await verificarFirmaFal(h2, cuerpo, AHORA * 1000, jwks), false);
  const caido = async () => {
    throw new Error("sin red");
  };
  assert.equal(await verificarFirmaFal(firmado(cuerpo), cuerpo, AHORA * 1000, caido), false);
});

test("enviarAFal: arma la URL de la cola con el webhook codificado y la clave en Authorization", async () => {
  const vistas: { url: string; init?: RequestInit }[] = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    vistas.push({ url: String(url), init });
    return Response.json({ request_id: "req-9", status_url: "https://queue.fal.run/x/requests/req-9/status", response_url: "https://queue.fal.run/x/requests/req-9" });
  }) as typeof fetch;
  const webhook = "https://studio.example/api/video-ia/aviso?t=t1&s=abc";
  const r = await enviarAFal("fal-ai/kling-video/v2.5-turbo/pro/image-to-video", { image_url: "https://r2/x.jpg", prompt: "zoom lento", duration: "5" }, webhook, f, "clave-fal");
  assert.deepEqual(r, { requestId: "req-9", statusUrl: "https://queue.fal.run/x/requests/req-9/status", responseUrl: "https://queue.fal.run/x/requests/req-9" });
  assert.equal(vistas[0].url, `https://queue.fal.run/fal-ai/kling-video/v2.5-turbo/pro/image-to-video?fal_webhook=${encodeURIComponent(webhook)}`);
  assert.equal(vistas[0].init?.method, "POST");
  const h = vistas[0].init?.headers as Record<string, string>;
  assert.equal(h.Authorization, "Key clave-fal");
  assert.deepEqual(JSON.parse(String(vistas[0].init?.body)), { image_url: "https://r2/x.jpg", prompt: "zoom lento", duration: "5" });
});

test("enviarAFal: modelo con forma rara, sin clave o respuesta mala → error", async () => {
  const ok = (async () => Response.json({ request_id: "r" })) as typeof fetch;
  await assert.rejects(enviarAFal("../otro?x=1", { image_url: "u", prompt: "p" }, "https://w", ok, "k"));
  await assert.rejects(enviarAFal("fal-ai/m", { image_url: "u", prompt: "p" }, "https://w", ok, ""));
  const mal = (async () => new Response("no", { status: 401 })) as typeof fetch;
  await assert.rejects(enviarAFal("fal-ai/m", { image_url: "u", prompt: "p" }, "https://w", mal, "k"), /401/);
  await assert.rejects(enviarAFal("fal-ai/m", { image_url: "u", prompt: "p" }, "https://w", ok, "k")); // sin status_url
});

test("estadoFal y resultadoFal: solo consultan a fal.run y leen el video", async () => {
  const f = (async (url: string | URL | Request) =>
    String(url).endsWith("/status") ? Response.json({ status: "COMPLETED" }) : Response.json({ video: { url: "https://v3.fal.media/c.mp4" } })) as typeof fetch;
  assert.equal(await estadoFal("https://queue.fal.run/x/requests/r/status", f, "k"), "COMPLETED");
  assert.deepEqual(await resultadoFal("https://queue.fal.run/x/requests/r", f, "k"), { videoUrl: "https://v3.fal.media/c.mp4" });
  await assert.rejects(estadoFal("https://otro.sitio/status", f, "k"));
  const sinVideo = (async () => Response.json({ detail: "nada" })) as typeof fetch;
  assert.equal(await resultadoFal("https://queue.fal.run/x/requests/r", sinVideo, "k"), null);
});

test("entradaDeModelo: cada familia de modelos recibe los parámetros que acepta", () => {
  // MiniMax H3: duración en número, resolución y expansión del texto
  assert.deepEqual(entradaDeModelo({ id: "minimax/h3-max-turbo/image-to-video", resolucion: "768P" }, "https://img", "zoom", 5), {
    image_url: "https://img", prompt: "zoom", duration: 5, resolution: "768P", prompt_expansion_mode: "balanced",
  });
  // Kling: duración como texto, sin resolución
  assert.deepEqual(entradaDeModelo({ id: "fal-ai/kling-video/v2.5-turbo/pro/image-to-video" }, "https://img", "zoom", 5), {
    image_url: "https://img", prompt: "zoom", duration: "5",
  });
  // Otros (Wan…): duración como texto y la resolución que diga la configuración; sin movimiento va uno genérico
  assert.deepEqual(entradaDeModelo({ id: "fal-ai/wan-25-preview/image-to-video", resolucion: "480p" }, "https://img", "", 5), {
    image_url: "https://img", prompt: "Natural, lively motion of the subject with a smooth cinematic camera move, realistic and sharp", duration: "5", resolution: "480p",
  });
});

test("enviarAFal: el error dice el motivo probable (clave, saldo, parámetros) y el detalle de fal", async () => {
  const con = (status: number, cuerpo: unknown) => (async () => Response.json(cuerpo, { status })) as typeof fetch;
  const pedir = (f: typeof fetch) => enviarAFal("fal-ai/m", { image_url: "u", prompt: "p" }, "https://w", f, "k");
  await assert.rejects(pedir(con(401, { detail: "Invalid key" })), /\(401\): la clave FAL_KEY no es válida/);
  await assert.rejects(pedir(con(403, { detail: "User is locked. Reason: Exhausted balance." })), /\(403\): falta saldo en fal\.ai o la cuenta está bloqueada · User is locked\. Reason: Exhausted balance\./);
  await assert.rejects(pedir(con(422, { detail: [{ msg: "field required", loc: ["body", "prompt"] }] })), /\(422\): fal\.ai no aceptó la foto o los parámetros del modelo/);
  await assert.rejects(pedir(con(500, "x")), /\(500\)/);
});

// ---------- Cancelar en fal (nunca pagar dos veces una toma atorada) ----------

test("cancelarFal: PUT a la misma URL con /cancel en vez de /status, con la clave", async () => {
  const vistas: { url: string; init?: RequestInit }[] = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    vistas.push({ url: String(url), init });
    return Response.json({ status: "OK" }, { status: 200 });
  }) as typeof fetch;
  assert.equal(await cancelarFal("https://queue.fal.run/fal-ai/m/requests/r1/status", f, "clave-fal"), "cancelado");
  assert.equal(vistas[0].url, "https://queue.fal.run/fal-ai/m/requests/r1/cancel");
  assert.equal(vistas[0].init?.method, "PUT");
  assert.equal((vistas[0].init?.headers as Record<string, string>).Authorization, "Key clave-fal");
});

test("cancelarFal: 200 cancelado, 202 pedido, 400 terminado, lo demás error (sin tronar)", async () => {
  const con = (status: number) => (async () => Response.json({}, { status })) as typeof fetch;
  const url = "https://queue.fal.run/fal-ai/m/requests/r1/status";
  assert.equal(await cancelarFal(url, con(200), "k"), "cancelado");
  assert.equal(await cancelarFal(url, con(202), "k"), "pedido");
  assert.equal(await cancelarFal(url, con(400), "k"), "terminado");
  assert.equal(await cancelarFal(url, con(404), "k"), "error");
  assert.equal(await cancelarFal(url, con(500), "k"), "error");
  const sinRed = (async () => {
    throw new Error("sin red");
  }) as typeof fetch;
  assert.equal(await cancelarFal(url, sinRed, "k"), "error");
});

test("cancelarFal: solo a fal.run y solo URLs de estado; nunca manda la clave a otro sitio", async () => {
  let llamadas = 0;
  const f = (async () => (llamadas++, Response.json({}, { status: 200 }))) as typeof fetch;
  assert.equal(await cancelarFal("https://otro.sitio/fal-ai/m/requests/r1/status", f, "k"), "error");
  assert.equal(await cancelarFal("http://queue.fal.run/fal-ai/m/requests/r1/status", f, "k"), "error");
  assert.equal(await cancelarFal("https://queue.fal.run/fal-ai/m/requests/r1", f, "k"), "error");
  assert.equal(await cancelarFal("no es url", f, "k"), "error");
  assert.equal(await cancelarFal("https://queue.fal.run/fal-ai/m/requests/r1/status", f, ""), "error");
  assert.equal(llamadas, 0);
});

// ---------- ¿fal rechazó el envío con certeza? ----------

test("enviarAFal: rechazo claro solo con 4xx que no sea 429, o si ni se llegó a mandar", async () => {
  const con = (status: number) => (async () => Response.json({ detail: "x" }, { status })) as typeof fetch;
  const pedir = (f: typeof fetch, clave = "k", modelo = "fal-ai/m") => enviarAFal(modelo, { image_url: "u", prompt: "p" }, "https://w", f, clave);
  const motivo = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      return esRechazoFal(e);
    }
    throw new Error("no lanzó");
  };
  for (const s of [400, 401, 403, 404, 422]) assert.equal(await motivo(pedir(con(s))), true, String(s));
  // Dudosos: fal pudo haberlo aceptado
  for (const s of [429, 500, 502, 503, 504]) assert.equal(await motivo(pedir(con(s))), false, String(s));
  const sinRed = (async () => {
    throw new Error("timeout");
  }) as typeof fetch;
  assert.equal(await motivo(pedir(sinRed)), false);
  // Aceptado (200) pero sin los datos del trabajo: también dudoso
  assert.equal(await motivo(pedir((async () => Response.json({ request_id: "r" })) as typeof fetch)), false);
  // Ni siquiera se mandó: rechazo seguro
  assert.equal(await motivo(pedir(con(200), "")), true);
  assert.equal(await motivo(pedir(con(200), "k", "../malo")), true);
  assert.equal(esRechazoFal(new Error("otra cosa")), false);
});

// —— Imágenes (Editar con IA): llamada directa, sin cola ——

test("correrFal: llama al modelo con la clave y devuelve la respuesta", async () => {
  const vistos: { url: string; init: RequestInit }[] = [];
  const f = (async (url: string, init: RequestInit) => {
    vistos.push({ url: String(url), init });
    return new Response(JSON.stringify({ image: { url: "https://v3.fal.media/a.jpg" } }), { status: 200 });
  }) as unknown as typeof fetch;
  const r = await correrFal("fal-ai/seedvr/upscale/image", { image_url: "data:image/jpeg;base64,AAAA" }, f, "clave-de-prueba");
  assert.deepEqual(r, { image: { url: "https://v3.fal.media/a.jpg" } });
  assert.equal(vistos[0].url, "https://fal.run/fal-ai/seedvr/upscale/image");
  assert.equal((vistos[0].init.headers as Record<string, string>).Authorization, "Key clave-de-prueba");
  assert.equal(JSON.parse(String(vistos[0].init.body)).image_url, "data:image/jpeg;base64,AAAA");
});

test("correrFal: sin clave o con un id raro no llama a nadie", async () => {
  let llamadas = 0;
  const f = (async () => (llamadas++, new Response("{}"))) as unknown as typeof fetch;
  await assert.rejects(() => correrFal("fal-ai/x/y", {}, f, ""), /FAL_KEY/);
  await assert.rejects(() => correrFal("https://otro.sitio/x", {}, f, "k"), /modelo/i);
  assert.equal(llamadas, 0);
});

test("correrFal: un rechazo de fal trae el código y la pista, nunca la clave", async () => {
  const f = (async () => new Response(JSON.stringify({ detail: "Exhausted balance" }), { status: 403 })) as unknown as typeof fetch;
  await assert.rejects(
    () => correrFal("fal-ai/x/y", {}, f, "clave-secreta"),
    (e: Error) => /403/.test(e.message) && /saldo/.test(e.message) && !e.message.includes("clave-secreta"),
  );
});

test("bajarImagenFal: devuelve la imagen como data URL", async () => {
  const f = (async () => new Response(Buffer.from("foto"), { headers: { "content-type": "image/jpeg" } })) as unknown as typeof fetch;
  assert.equal(await bajarImagenFal("https://v3.fal.media/a.jpg", f), "data:image/jpeg;base64," + Buffer.from("foto").toString("base64"));
});

test("bajarImagenFal: rechaza lo que no es https, lo que no es imagen y lo demasiado pesado", async () => {
  const img = (async () => new Response(Buffer.alloc(10), { headers: { "content-type": "image/jpeg" } })) as unknown as typeof fetch;
  const html = (async () => new Response("<html>", { headers: { "content-type": "text/html" } })) as unknown as typeof fetch;
  await assert.rejects(() => bajarImagenFal("http://v3.fal.media/a.jpg", img));
  await assert.rejects(() => bajarImagenFal("https://v3.fal.media/a.jpg", html));
  await assert.rejects(() => bajarImagenFal("https://v3.fal.media/a.jpg", img, 5), /pesada/);
});
