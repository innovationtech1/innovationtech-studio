import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { cuentasActivas, jsonAcceso, requireAccess } from "./account";
import type { AccountStore, Usuario } from "./account-store";
import { memoryStore } from "./account-store-memory";
import { randomBytes } from "node:crypto";
import { cifrarClave, type ClaveIA } from "./cifrado";
import { DEFAULT_CONFIG, mesChicago, type Negocio } from "./plans";

const AHORA = Date.parse("2026-11-07T18:00:00Z");
const MES = mesChicago(AHORA); // clave del mes: el almacén cuenta por mes
const MIN = 60 * 1000;

function negocio(extra: Partial<Negocio> = {}): Negocio {
  return {
    id: "n1",
    nombre: "Tortas de prueba",
    duenoUid: "u1",
    miembros: ["u1"],
    plan: "basico",
    estado: "activo",
    origen: "manual",
    pagadoHasta: AHORA + 30 * 24 * 60 * MIN,
    creado: AHORA - 60 * MIN,
    actualizado: AHORA - 60 * MIN,
    ...extra,
  };
}

const usuario: Usuario = {
  uid: "u1",
  email: "dueno@ejemplo.com",
  negocioId: "n1",
  rol: "dueno",
  creado: AHORA - 60 * MIN,
};

// Verificador falso: "token-bueno" es válido, cualquier otro falla
const verify = async (token: string) => {
  if (token !== "token-bueno") throw new Error("Token inválido");
  return { uid: "u1", email: "dueno@ejemplo.com", emailVerified: true };
};

function req(token: string | null = "token-bueno") {
  const headers: Record<string, string> = {};
  if (token !== null) headers.Authorization = `Bearer ${token}`;
  return new Request("http://localhost/api/prueba", { method: "POST", headers });
}

function tienda(n: Partial<Negocio> = {}, uso: Record<string, Partial<Record<string, number>>> = {}) {
  return memoryStore({ usuarios: [usuario], negocios: [negocio(n)], uso });
}

let antes: string | undefined;
beforeEach(() => {
  antes = process.env.STUDIO_CUENTAS;
  process.env.STUDIO_CUENTAS = "on";
});
afterEach(() => {
  if (antes === undefined) delete process.env.STUDIO_CUENTAS;
  else process.env.STUDIO_CUENTAS = antes;
});

test("cuentasActivas lee STUDIO_CUENTAS", () => {
  assert.equal(cuentasActivas(), true);
  process.env.STUDIO_CUENTAS = "off";
  assert.equal(cuentasActivas(), false);
  delete process.env.STUDIO_CUENTAS;
  assert.equal(cuentasActivas(), false);
});

test("sin encabezado Authorization → 401 SESION", async () => {
  const a = await requireAccess(req(null), { herramienta: "textos", contador: "textos", clavePropia: false }, { store: tienda(), verify, now: AHORA });
  assert.equal(a.ok, false);
  if (a.ok) return;
  assert.equal(a.status, 401);
  assert.equal(a.codigo, "SESION");
  assert.equal(a.mensaje, "Inicia sesión para continuar.");
});

test("token inválido → 401 SESION", async () => {
  const a = await requireAccess(req("token-malo"), { herramienta: "textos", clavePropia: false }, { store: tienda(), verify, now: AHORA });
  assert.ok(!a.ok && a.status === 401 && a.codigo === "SESION");
});

test("encabezado sin 'Bearer' → 401 SESION", async () => {
  const r = new Request("http://localhost/api/prueba", { headers: { Authorization: "token-bueno" } });
  const a = await requireAccess(r, { herramienta: "textos", clavePropia: false }, { store: tienda(), verify, now: AHORA });
  assert.ok(!a.ok && a.codigo === "SESION");
});

test("usuario sin cuenta → 403 SIN_PLAN (crear negocio)", async () => {
  const store = memoryStore({ negocios: [negocio()] });
  const a = await requireAccess(req(), { herramienta: "textos", clavePropia: false }, { store, verify, now: AHORA });
  assert.ok(!a.ok);
  if (a.ok) return;
  assert.equal(a.status, 403);
  assert.equal(a.codigo, "SIN_PLAN");
  assert.equal(a.mensaje, "Crea tu cuenta para empezar.");
});

test("negocio pausado → 403 PAUSADO", async () => {
  const a = await requireAccess(req(), { herramienta: "textos", contador: "textos", clavePropia: false }, { store: tienda({ estado: "pausado" }), verify, now: AHORA });
  assert.ok(!a.ok);
  if (a.ok) return;
  assert.equal(a.status, 403);
  assert.equal(a.codigo, "PAUSADO");
  assert.equal(a.mensaje, "Tu cuenta está en pausa. Paga para reactivarla.");
});

// ── Plan Gratis: a donde pasa la cuenta al terminar la prueba ──
const VENCIDA = { estado: "prueba", plan: null, origen: null, pagadoHasta: undefined, pruebaHasta: AHORA - MIN } as const;

test("prueba vencida → plan Gratis: sin cuenta propia, la IA responde 403 GRATIS (ya no SIN_PLAN) y no cuenta nada", async () => {
  const store = tienda(VENCIDA);
  const a = await requireAccess(req(), { herramienta: "textos", contador: "textos", clavePropia: false, cloudflare: true }, { store, verify, now: AHORA });
  assert.ok(!a.ok);
  if (a.ok) return;
  assert.equal(a.status, 403);
  assert.equal(a.codigo, "GRATIS");
  assert.match(a.mensaje, /plan Gratis.*cuenta de Cloudflare.*elige un plan/);
  assert.equal((await store.getUso("n1", MES)).textos, 0);
  // Una ruta de IA que no lleva contador (la voz de NOVA) tampoco corre por cuenta de Studio
  const voz = await requireAccess(req(), { herramienta: "asistente", clavePropia: false, cloudflare: true }, { store, verify, now: AHORA });
  assert.ok(!voz.ok && voz.codigo === "GRATIS");
});

test("plan Gratis con la clave del cliente en el navegador: textos, imágenes, voz y subtítulos funcionan y no se cuentan", async () => {
  const store = tienda(VENCIDA);
  for (const [herramienta, contador] of [["textos", "textos"], ["imagenes", "imagenes"], ["voz", "voces"], ["subtitulos", "subtitulos"]] as const) {
    const a = await requireAccess(req(), { herramienta, contador, clavePropia: true, cloudflare: true }, { store, verify, now: AHORA });
    assert.ok(a.ok && a.plan === "gratis" && a.contado === false, herramienta);
  }
  assert.deepEqual(await store.getUso("n1", MES), { textos: 0, imagenes: 0, voces: 0, subtitulos: 0, tomas_ia: 0, minutos_nova: 0 });
});

test("plan Gratis: 5 minutos de NOVA en vivo una sola vez por cuenta de Studio; el sexto → 429, también al mes siguiente", async () => {
  const store = tienda(VENCIDA);
  const minuto = { herramienta: "asistente", contador: "minutos_nova", clavePropia: false } as const;
  for (let i = 0; i < 5; i++) {
    const a = await requireAccess(req(), minuto, { store, verify, now: AHORA });
    assert.ok(a.ok && a.contado, `minuto ${i + 1}`);
  }
  const sexto = await requireAccess(req(), minuto, { store, verify, now: AHORA });
  assert.ok(!sexto.ok);
  if (sexto.ok) return;
  assert.equal(sexto.status, 429);
  assert.equal(sexto.codigo, "LIMITE");
  assert.match(sexto.mensaje, /Se acabaron tus 5 minutos gratis de NOVA en vivo/);
  // No se cuentan en el mes: van en una cuenta aparte que nunca se reinicia
  assert.equal((await store.getUso("n1", MES)).minutos_nova, 0);
  assert.equal((await store.getUso("n1", "gratis")).minutos_nova, 5);
  const otroMes = await requireAccess(req(), minuto, { store, verify, now: AHORA + 40 * 24 * 3600 * 1000 });
  assert.ok(!otroMes.ok && otroMes.status === 429, "al mes siguiente no vuelven");
});

test("plan Gratis: abrir NOVA en vivo no pide cuenta propia ni gasta textos", async () => {
  const store = tienda(VENCIDA);
  const abrir = { herramienta: "asistente", contador: "textos", clavePropia: false, cloudflare: true, incluidoEnGratis: true } as const;
  const a = await requireAccess(req(), abrir, { store, verify, now: AHORA });
  assert.ok(a.ok && a.plan === "gratis" && a.contado === false);
  assert.equal((await store.getUso("n1", MES)).textos, 0);
  // En un plan de pago esa misma ruta sigue contando un texto, como antes
  const pago = tienda({ plan: "pro" });
  const b = await requireAccess(req(), abrir, { store: pago, verify, now: AHORA });
  assert.ok(b.ok && b.contado);
  assert.equal((await pago.getUso("n1", MES)).textos, 1);
});

test("plan Gratis: lo que Studio paga en otro servicio (no Cloudflare) no viene → 403 PLAN, sin mandar a conectar la cuenta", async () => {
  const store = tienda(VENCIDA);
  // Así llama la edición de imágenes con fal: sin clave propia posible y sin Cloudflare
  const a = await requireAccess(req(), { herramienta: "imagenes", contador: "imagenes", unidades: 2, clavePropia: false }, { store, verify, now: AHORA });
  assert.ok(!a.ok);
  if (a.ok) return;
  assert.equal(a.codigo, "PLAN");
  assert.equal(a.mensaje, "Esta función no viene en el plan Gratis. Elige un plan para usarla.");
  assert.equal((await store.getUso("n1", MES)).imagenes, 0);
});

test("plan Gratis: las tomas de video con IA no vienen → 403 PLAN, aunque traiga clave propia", async () => {
  const store = tienda(VENCIDA);
  for (const clavePropia of [false, true]) {
    const a = await requireAccess(req(), { herramienta: "video_ia", contador: "tomas_ia", clavePropia }, { store, verify, now: AHORA });
    assert.ok(!a.ok && a.codigo === "PLAN" && /no viene en el plan Gratis/.test(a.mensaje), String(clavePropia));
  }
});

test("básico pide voz → 403 PLAN", async () => {
  const a = await requireAccess(req(), { herramienta: "voz", contador: "voces", clavePropia: false }, { store: tienda(), verify, now: AHORA });
  assert.ok(!a.ok);
  if (a.ok) return;
  assert.equal(a.status, 403);
  assert.equal(a.codigo, "PLAN");
  assert.equal(a.mensaje, "Esta herramienta es del plan Pro. Mejora a Pro para usarla.");
});

test("básico con 300 imágenes usadas este mes pide 1 → 429 LIMITE", async () => {
  const store = tienda({}, { [`n1_${MES}`]: { imagenes: 300 } });
  const a = await requireAccess(req(), { herramienta: "imagenes", contador: "imagenes", clavePropia: false }, { store, verify, now: AHORA });
  assert.ok(!a.ok);
  if (a.ok) return;
  assert.equal(a.status, 429);
  assert.equal(a.codigo, "LIMITE");
  assert.equal(
    a.mensaje,
    "Se acabó lo incluido este mes (300 imágenes). Compra un paquete o espera al 1 de diciembre.",
  );
  assert.equal(store.uso("n1", MES).imagenes, 300);
});

test("LIMITE de textos usa la palabra 'mensajes y textos'", async () => {
  const store = tienda({}, { [`n1_${MES}`]: { textos: 1000 } });
  const a = await requireAccess(req(), { herramienta: "textos", contador: "textos", clavePropia: false }, { store, verify, now: AHORA });
  assert.ok(!a.ok && a.mensaje.startsWith("Se acabó lo incluido este mes (1000 mensajes y textos)."));
});

test("LIMITE en prueba usa el mensaje de la prueba", async () => {
  const store = tienda(
    { estado: "prueba", plan: null, origen: null, pagadoHasta: undefined, pruebaHasta: AHORA + 5 * MIN },
    { [`n1_${MES}`]: { imagenes: 30 } },
  );
  const a = await requireAccess(req(), { herramienta: "imagenes", contador: "imagenes", clavePropia: false }, { store, verify, now: AHORA });
  assert.ok(!a.ok);
  if (a.ok) return;
  assert.equal(a.status, 429);
  assert.equal(a.codigo, "LIMITE");
  assert.equal(a.mensaje, "Llegaste al límite de la prueba. Elige un plan para seguir creando.");
});

test("éxito: reserva 1 uso y devuelve negocio y plan", async () => {
  const store = tienda({}, { [`n1_${MES}`]: { imagenes: 5 } });
  const a = await requireAccess(req(), { herramienta: "imagenes", contador: "imagenes", clavePropia: false }, { store, verify, now: AHORA });
  assert.ok(a.ok);
  if (!a.ok) return;
  assert.equal(a.uid, "u1");
  assert.equal(a.negocio?.id, "n1");
  assert.equal(a.plan, "basico");
  assert.equal(a.contado, true);
  assert.equal(store.uso("n1", MES).imagenes, 6);
});

test("unidades > 1 se reservan juntas y respetan el tope", async () => {
  const store = tienda({}, { [`n1_${MES}`]: { imagenes: 297 } });
  const o = { herramienta: "imagenes" as const, contador: "imagenes" as const, unidades: 4, clavePropia: false };
  const no = await requireAccess(req(), o, { store, verify, now: AHORA });
  assert.ok(!no.ok && no.codigo === "LIMITE");
  assert.equal(store.uso("n1", MES).imagenes, 297);
  const si = await requireAccess(req(), { ...o, unidades: 3 }, { store, verify, now: AHORA });
  assert.ok(si.ok);
  assert.equal(store.uso("n1", MES).imagenes, 300);
});

test("con clavePropia:true no cuenta (el contador sigue igual)", async () => {
  const store = tienda({}, { [`n1_${MES}`]: { imagenes: 300 } });
  const a = await requireAccess(req(), { herramienta: "imagenes", contador: "imagenes", clavePropia: true }, { store, verify, now: AHORA });
  assert.ok(a.ok);
  if (!a.ok) return;
  assert.equal(a.contado, false);
  assert.equal(store.uso("n1", MES).imagenes, 300);
  await a.devolver(); // no hace nada
  assert.equal(store.uso("n1", MES).imagenes, 300);
});

test("video_ia en pro sin clave propia → 403 CLAVE_PROPIA", async () => {
  const a = await requireAccess(req(), { herramienta: "video_ia", clavePropia: false }, { store: tienda({ plan: "pro" }), verify, now: AHORA });
  assert.ok(!a.ok);
  if (a.ok) return;
  assert.equal(a.status, 403);
  assert.equal(a.codigo, "CLAVE_PROPIA");
  assert.equal(a.mensaje, "El video con IA necesita tu propia clave de Replicate.");
});

test("video_ia en pro con clave propia → ok", async () => {
  const a = await requireAccess(req(), { herramienta: "video_ia", clavePropia: true }, { store: tienda({ plan: "pro" }), verify, now: AHORA });
  assert.ok(a.ok && a.plan === "pro" && a.contado === false);
});

test("video_ia en básico con clave propia → 403 PLAN", async () => {
  const a = await requireAccess(req(), { herramienta: "video_ia", clavePropia: true }, { store: tienda(), verify, now: AHORA });
  assert.ok(!a.ok && a.codigo === "PLAN");
});

test("devolver() resta lo reservado, una sola vez", async () => {
  const store = tienda({}, { [`n1_${MES}`]: { textos: 10 } });
  const a = await requireAccess(req(), { herramienta: "textos", contador: "textos", unidades: 2, clavePropia: false }, { store, verify, now: AHORA });
  assert.ok(a.ok);
  if (!a.ok) return;
  assert.equal(store.uso("n1", MES).textos, 12);
  await a.devolver();
  assert.equal(store.uso("n1", MES).textos, 10);
  await a.devolver(); // la segunda vez no resta otra vez
  assert.equal(store.uso("n1", MES).textos, 10);
});

test("devolverUso nunca deja un contador debajo de 0", async () => {
  const store = tienda();
  await store.devolverUso("n1", MES, "voces", { delMes: 5, delSaldo: 0 });
  assert.equal(store.uso("n1", MES).voces, 0);
});

test("dos requireAccess en paralelo con 299 imágenes usadas → exactamente uno ok", async () => {
  const store = tienda({}, { [`n1_${MES}`]: { imagenes: 299 } });
  const o = { herramienta: "imagenes" as const, contador: "imagenes" as const, clavePropia: false };
  const [a, b] = await Promise.all([
    requireAccess(req(), o, { store, verify, now: AHORA }),
    requireAccess(req(), o, { store, verify, now: AHORA }),
  ]);
  assert.equal([a, b].filter((x) => x.ok).length, 1);
  const malo = [a, b].find((x) => !x.ok);
  assert.ok(malo && !malo.ok && malo.codigo === "LIMITE");
  assert.equal(store.uso("n1", MES).imagenes, 300);
});

test("reservarUso del store falso es atómico con muchas llamadas en paralelo", async () => {
  const store = tienda();
  const r = await Promise.all(Array.from({ length: 10 }, () => store.reservarUso("n1", MES, "imagenes", 1, 3)));
  assert.equal(r.filter(Boolean).length, 3);
  assert.equal(store.uso("n1", MES).imagenes, 3);
});

test("los contadores son por mes (el uso del mes anterior no cuenta)", async () => {
  const store = tienda({}, { [`n1_2026-10`]: { imagenes: 300 } });
  const a = await requireAccess(req(), { herramienta: "imagenes", contador: "imagenes", clavePropia: false }, { store, verify, now: AHORA });
  assert.ok(a.ok);
  assert.equal(store.uso("n1", MES).imagenes, 1);
});

test("Pro con el mes lleno gasta el saldo; al acabarse → 429 con la fecha de reinicio", async () => {
  const store = tienda({ plan: "pro", paquetes: { voces: 1 } }, { [`n1_${MES}`]: { voces: 250 } });
  const o = { herramienta: "voz" as const, contador: "voces" as const, clavePropia: false };
  const a = await requireAccess(req(), o, { store, verify, now: AHORA });
  assert.ok(a.ok);
  assert.equal((await store.getNegocio("n1"))?.paquetes?.voces ?? 0, 0); // el almacén puede quitar la clave en 0
  assert.equal(store.uso("n1", MES).voces, 250);
  const b = await requireAccess(req(), o, { store, verify, now: AHORA });
  assert.ok(!b.ok);
  if (b.ok) return;
  assert.equal(b.status, 429);
  assert.equal(b.codigo, "LIMITE");
  assert.equal(b.mensaje, "Se acabó lo incluido este mes (250 voces). Compra un paquete o espera al 1 de diciembre.");
});

test("Básico con saldo de voces pide voz → 403 PLAN y el saldo no se toca", async () => {
  const store = tienda({ paquetes: { voces: 50 } });
  const a = await requireAccess(req(), { herramienta: "voz", contador: "voces", clavePropia: false }, { store, verify, now: AHORA });
  assert.ok(!a.ok && a.status === 403 && a.codigo === "PLAN");
  assert.equal((await store.getNegocio("n1"))?.paquetes?.voces, 50);
});

test("clave propia no reserva ni toca el saldo", async () => {
  const store = tienda({ plan: "pro", paquetes: { voces: 5 } }, { [`n1_${MES}`]: { voces: 250 } });
  const a = await requireAccess(req(), { herramienta: "voz", contador: "voces", clavePropia: true }, { store, verify, now: AHORA });
  assert.ok(a.ok);
  if (!a.ok) return;
  assert.equal(a.contado, false);
  await a.devolver();
  assert.equal((await store.getNegocio("n1"))?.paquetes?.voces, 5);
  assert.equal(store.uso("n1", MES).voces, 250);
});

test("devolver() regresa lo reservado al mes y al saldo, una sola vez", async () => {
  const store = tienda({ plan: "pro", paquetes: { voces: 3 } }, { [`n1_${MES}`]: { voces: 249 } });
  const a = await requireAccess(req(), { herramienta: "voz", contador: "voces", unidades: 3, clavePropia: false }, { store, verify, now: AHORA });
  assert.ok(a.ok);
  if (!a.ok) return;
  assert.equal(store.uso("n1", MES).voces, 250);
  assert.equal((await store.getNegocio("n1"))?.paquetes?.voces, 1);
  await a.devolver();
  await a.devolver();
  assert.equal(store.uso("n1", MES).voces, 249);
  assert.equal((await store.getNegocio("n1"))?.paquetes?.voces, 3);
});

test("getConfig del store falso mezcla lo guardado sobre DEFAULT_CONFIG", async () => {
  const store = memoryStore({ config: { pruebaMinutos: 30 } });
  const cfg = await store.getConfig();
  assert.equal(cfg.pruebaMinutos, 30);
  assert.deepEqual(cfg.limitesMes, DEFAULT_CONFIG.limitesMes);
});

test("STUDIO_CUENTAS sin definir → ok sin tocar el store", async () => {
  delete process.env.STUDIO_CUENTAS;
  const prohibido = new Proxy({} as AccountStore, {
    get() {
      throw new Error("No debía tocar el store");
    },
  });
  const verifyProhibido = async () => {
    throw new Error("No debía verificar");
  };
  const a = await requireAccess(req(null), { herramienta: "video_ia", contador: "imagenes", clavePropia: false }, { store: prohibido, verify: verifyProhibido, now: AHORA });
  assert.ok(a.ok);
  if (!a.ok) return;
  assert.equal(a.contado, false);
  assert.equal(a.negocio, null);
  assert.equal(a.plan, null);
  await a.devolver();
});

test("jsonAcceso arma la respuesta de error con su status", async () => {
  const r = jsonAcceso({ ok: false, status: 429, codigo: "LIMITE", mensaje: "Hola" });
  assert.equal(r.status, 429);
  assert.equal(r.headers.get("Cache-Control"), "no-store");
  assert.deepEqual(await r.json(), { error: "Hola", codigo: "LIMITE" });
});

/* ---------- Modo de Stripe (C1) ---------- */

test("guardián: suscripción de prueba con claves reales → plan Gratis (403 GRATIS sin cuenta propia); en su modo → ok", async () => {
  const n = { plan: "pro" as const, origen: "stripe" as const, pagadoHasta: undefined, stripe: { status: "active", livemode: false } };
  const real = await requireAccess(req(), { herramienta: "textos", clavePropia: false, cloudflare: true }, { store: tienda(n), verify, now: AHORA, stripeLive: true });
  assert.equal(real.ok, false);
  if (!real.ok) assert.equal(real.codigo, "GRATIS");
  const prueba = await requireAccess(req(), { herramienta: "textos", clavePropia: false }, { store: tienda(n), verify, now: AHORA, stripeLive: false });
  assert.equal(prueba.ok, true);
});

/* ---------- Equipo después de bajar de Pro a Básico (I3) ---------- */

const miembroU2: Usuario = { uid: "u2", email: "ana@ejemplo.com", negocioId: "n1", rol: "miembro", creado: AHORA - 60 * MIN };
const verifyU2 = async () => ({ uid: "u2", email: "ana@ejemplo.com", emailVerified: true });

test("guardián: un miembro (no dueño) en un negocio Básico → 403 PLAN", async () => {
  const store = memoryStore({ usuarios: [usuario, miembroU2], negocios: [negocio({ plan: "basico", miembros: ["u1", "u2"] })] });
  const a = await requireAccess(req(), { herramienta: "textos", clavePropia: false }, { store, verify: verifyU2, now: AHORA });
  assert.equal(a.ok, false);
  if (a.ok) return;
  assert.equal(a.status, 403);
  assert.equal(a.codigo, "PLAN");
  assert.equal(a.mensaje, "Tu plan actual es para 1 persona. Pide al dueño que pase a Pro.");
});

test("guardián: el dueño de un negocio Básico con miembros sigue usando su plan", async () => {
  const store = memoryStore({ usuarios: [usuario, miembroU2], negocios: [negocio({ plan: "basico", miembros: ["u1", "u2"] })] });
  const a = await requireAccess(req(), { herramienta: "textos", clavePropia: false }, { store, verify, now: AHORA });
  assert.equal(a.ok, true);
});

test("LIMITE para un miembro: le pide al dueño que compre el paquete", async () => {
  const store = memoryStore({
    usuarios: [usuario, miembroU2],
    negocios: [negocio({ plan: "pro", miembros: ["u1", "u2"] })],
    uso: { [`n1_${MES}`]: { voces: 250 } },
  });
  const a = await requireAccess(req(), { herramienta: "voz", contador: "voces", clavePropia: false }, { store, verify: verifyU2, now: AHORA });
  assert.ok(!a.ok);
  if (a.ok) return;
  assert.equal(a.status, 429);
  assert.equal(a.codigo, "LIMITE");
  assert.equal(
    a.mensaje,
    "Se acabó lo incluido este mes (250 voces). Pídele al dueño de la cuenta que compre un paquete o espera al 1 de diciembre.",
  );
});

test("guardián: un miembro en un negocio Pro → ok", async () => {
  const store = memoryStore({ usuarios: [usuario, miembroU2], negocios: [negocio({ plan: "pro", miembros: ["u1", "u2"] })] });
  const a = await requireAccess(req(), { herramienta: "textos", clavePropia: false }, { store, verify: verifyU2, now: AHORA });
  assert.equal(a.ok, true);
});

// ---------- Clave de Cloudflare guardada en la cuenta ----------
// Datos falsos y aleatorios: nunca un secreto real
const LLAVE = randomBytes(32);
const CLAVE: ClaveIA = { accountId: randomBytes(16).toString("hex"), token: `tok-${randomBytes(12).toString("hex")}` };
const IA_PROPIA = { iaPropia: { cuentaFin: CLAVE.accountId.slice(-4), conectada: AHORA - MIN } };

async function tiendaConClave(n: Partial<Negocio> = {}, llave: Buffer = LLAVE) {
  const store = tienda({ ...IA_PROPIA, ...n });
  await store.guardarClaveIA("n1", cifrarClave(CLAVE, llave));
  return store;
}
const CF = { herramienta: "imagenes", contador: "imagenes", clavePropia: false, cloudflare: true } as const;

test("clave guardada: no cuenta el uso y devuelve cfGuardada", async () => {
  const store = await tiendaConClave();
  const a = await requireAccess(req(), CF, { store, verify, now: AHORA, llave: LLAVE });
  assert.ok(a.ok);
  if (!a.ok) return;
  assert.equal(a.contado, false);
  assert.deepEqual(a.cfGuardada, CLAVE);
  assert.equal(store.uso("n1", MES).imagenes, 0);
});

test("clave guardada: los encabezados del navegador ganan (no se lee la guardada)", async () => {
  const store = await tiendaConClave();
  let leidas = 0;
  const leer = store.leerClaveIA.bind(store);
  store.leerClaveIA = async (id) => (leidas++, leer(id));
  const a = await requireAccess(req(), { ...CF, clavePropia: true }, { store, verify, now: AHORA, llave: LLAVE });
  assert.ok(a.ok && !a.contado && !a.cfGuardada);
  assert.equal(leidas, 0);
});

test("clave guardada ilegible (llave distinta) → cuenta de InnovationTECH con límites, sin 500", async () => {
  const store = await tiendaConClave({}, randomBytes(32));
  const errores: string[] = [];
  const orig = console.error;
  console.error = (...m: unknown[]) => void errores.push(m.join(" "));
  try {
    const a = await requireAccess(req(), CF, { store, verify, now: AHORA, llave: LLAVE });
    assert.ok(a.ok && a.contado && !a.cfGuardada);
    assert.equal(store.uso("n1", MES).imagenes, 1);
  } finally {
    console.error = orig;
  }
  assert.equal(errores.length, 1);
  assert.ok(errores[0].includes("n1"));
  assert.ok(!errores[0].includes(CLAVE.token) && !errores[0].includes(CLAVE.accountId));
});

test("clave guardada sin llave configurada → cuenta de InnovationTECH con límites", async () => {
  const store = await tiendaConClave();
  const orig = console.error;
  console.error = () => {};
  try {
    const a = await requireAccess(req(), CF, { store, verify, now: AHORA, llave: null });
    assert.ok(a.ok && a.contado && !a.cfGuardada);
  } finally {
    console.error = orig;
  }
});

test("clave guardada: la ruta de Replicate (cloudflare: false) no la usa como clave propia", async () => {
  const store = await tiendaConClave({ plan: "pro" });
  const img = await requireAccess(req(), { ...CF, cloudflare: false }, { store, verify, now: AHORA, llave: LLAVE });
  assert.ok(img.ok && img.contado && !img.cfGuardada);
  const video = await requireAccess(req(), { herramienta: "video_ia", clavePropia: false }, { store, verify, now: AHORA, llave: LLAVE });
  assert.ok(!video.ok && video.codigo === "CLAVE_PROPIA");
});

test("clave guardada: no salta la pausa ni el plan; con la prueba vencida (plan Gratis) sí da acceso y no se cuenta", async () => {
  const pausado = await tiendaConClave({ estado: "pausado" });
  const a = await requireAccess(req(), CF, { store: pausado, verify, now: AHORA, llave: LLAVE });
  assert.ok(!a.ok && a.codigo === "PAUSADO");
  const vencido = await tiendaConClave({ estado: "prueba", plan: null, origen: null, pagadoHasta: undefined, pruebaHasta: AHORA - MIN });
  const b = await requireAccess(req(), CF, { store: vencido, verify, now: AHORA, llave: LLAVE });
  assert.ok(b.ok && b.plan === "gratis" && b.contado === false);
  if (b.ok) assert.deepEqual(b.cfGuardada, CLAVE);
  // Si la clave guardada no se puede leer (sin llave), en Gratis no hay cuenta de Studio de respaldo
  const sinLlave = await requireAccess(req(), CF, { store: vencido, verify, now: AHORA, llave: null });
  assert.ok(!sinLlave.ok && sinLlave.codigo === "GRATIS");
  const voz = await tiendaConClave(); // básico no tiene voz
  const c = await requireAccess(req(), { herramienta: "voz", contador: "voces", clavePropia: false, cloudflare: true }, { store: voz, verify, now: AHORA, llave: LLAVE });
  assert.ok(!c.ok && c.codigo === "PLAN");
});

// ── Tomas con IA (video híbrido) ─────────────────────────────────────────────
const TOMA = { herramienta: "video_ia", contador: "tomas_ia", clavePropia: false } as const;

test("tomas con IA en prueba: 2 incluidas sin clave de Replicate; la tercera → 429", async () => {
  const store = tienda({ estado: "prueba", plan: null, origen: null, pagadoHasta: undefined, pruebaHasta: AHORA + 5 * MIN });
  const a = await requireAccess(req(), TOMA, { store, verify, now: AHORA });
  assert.ok(a.ok && a.contado && a.plan === "prueba");
  assert.deepEqual(a.ok && a.reserva, { delMes: 1, delSaldo: 0 });
  assert.equal(a.ok && a.mes, MES);
  const b = await requireAccess(req(), TOMA, { store, verify, now: AHORA });
  assert.ok(b.ok && b.contado);
  const c = await requireAccess(req(), TOMA, { store, verify, now: AHORA });
  assert.ok(!c.ok && c.status === 429 && c.codigo === "LIMITE");
});

test("tomas con IA en básico: sin saldo → 429 con «tomas con IA»; con saldo de paquete → ok", async () => {
  const sin = await requireAccess(req(), TOMA, { store: tienda(), verify, now: AHORA });
  assert.ok(!sin.ok && sin.status === 429);
  assert.equal(!sin.ok ? sin.mensaje : "", "Tu plan no incluye tomas con IA. Compra el paquete Video en Mi cuenta para usarlas.");
  const store = tienda({ paquetes: { tomas_ia: 3 } });
  const con = await requireAccess(req(), { ...TOMA, unidades: 2 }, { store, verify, now: AHORA });
  assert.ok(con.ok && con.contado);
  assert.deepEqual(con.ok && con.reserva, { delMes: 0, delSaldo: 2 });
  assert.deepEqual((await store.getNegocio("n1"))?.paquetes, { tomas_ia: 1 });
});

test("la ruta vieja de Replicate (video_ia sin contador de tomas) sigue siendo solo de Pro", async () => {
  const prueba = tienda({ estado: "prueba", plan: null, origen: null, pagadoHasta: undefined, pruebaHasta: AHORA + 5 * MIN });
  const a = await requireAccess(req(), { herramienta: "video_ia", clavePropia: true }, { store: prueba, verify, now: AHORA });
  assert.ok(!a.ok && a.codigo === "PLAN");
});

test("minutos de NOVA en vivo: básico con sus 60 usados → 429 LIMITE con el aviso propio", async () => {
  const store = tienda({}, { [`n1_${MES}`]: { minutos_nova: 60 } });
  const a = await requireAccess(req(), { herramienta: "asistente", contador: "minutos_nova", clavePropia: false }, { store, verify, now: AHORA });
  assert.ok(!a.ok);
  if (a.ok) return;
  assert.equal(a.status, 429);
  assert.equal(a.codigo, "LIMITE");
  assert.match(a.mensaje, /60 minutos de NOVA en vivo/);
  assert.match(a.mensaje, /escribiéndole a NOVA/);
});

test("minutos de NOVA en vivo: con minutos disponibles se cuenta uno", async () => {
  const store = tienda({}, { [`n1_${MES}`]: { minutos_nova: 59 } });
  const a = await requireAccess(req(), { herramienta: "asistente", contador: "minutos_nova", clavePropia: false }, { store, verify, now: AHORA });
  assert.ok(a.ok);
  assert.equal((await store.getUso("n1", MES)).minutos_nova, 60);
});
