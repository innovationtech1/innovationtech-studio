"use client";
import { confirmar } from "@/lib/confirmar";
import type { PlanPago } from "@/lib/plans";

import SoporteAdmin from "./soporte-admin";
import IdeasAdmin from "./ideas-admin";
import { useCallback, useEffect, useMemo, useState } from "react";
import { CUENTAS_ON, useCuenta } from "../account-context";
import type { FilaNegocio } from "@/lib/admin-api";
import type { MovimientoPaquete, PagoManual } from "@/lib/account-store";
import { resumenNegocios } from "@/lib/admin-resumen";
import { DEFAULT_CONFIG, diaChicago, type Contador, type Negocio, type PaqueteId, type Saldo } from "@/lib/plans";
import { DIAS_PRUEBA } from "@/lib/prueba-gratis";

// Panel mínimo del administrador: activar planes pagados a mano, pausar y reactivar negocios.
// El permiso se vuelve a revisar en el servidor en cada /api/admin/*; aquí solo se oculta la pantalla.

const ESTADOS: Record<string, string> = { prueba: "Prueba", activo: "Activo", pausado: "En pausa", gratis: "Gratis", sin_plan: "Sin plan" };
const PLANES: Record<string, string> = { basico: "Básico", pro: "Pro", prueba: "Prueba", gratis: "Gratis" };
const METODOS: Record<PagoManual["metodo"], string> = { efectivo: "Efectivo", zelle: "Zelle", cashapp: "Cash App", otro: "Otro" };
const PRECIOS = { basico: 19, pro: 39, premium: 79 };

const fechaCorta = (ms: number) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: "America/Chicago", day: "numeric", month: "short", year: "numeric" }).format(ms);

// «8 de diciembre» (sin año), para las notas de pasar a pago a mano
const fechaDia = (ms: number) =>
  new Intl.DateTimeFormat("es-MX", { timeZone: "America/Chicago", day: "numeric", month: "long" }).format(ms);

// Hoy (o la fecha dada) + 1 mes (AAAA-MM-DD, hora de Chicago). Si el mes siguiente es más corto, queda su último día.
function dentroDeUnMes(desde = Date.now()): string {
  const [y, m, d] = diaChicago(desde).split("-").map(Number);
  const ultimo = new Date(Date.UTC(y, m + 1, 0)).getUTCDate(); // último día del mes siguiente
  const f = new Date(Date.UTC(y, m, Math.min(d, ultimo)));
  return f.toISOString().slice(0, 10);
}

const origenTexto = (f: FilaNegocio) => (f.negocio.origen === "stripe" ? "Tarjeta" : f.negocio.origen === "manual" ? "A mano" : "—");
const venceTexto = (f: FilaNegocio) =>
  f.negocio.origen === "manual" && f.negocio.pagadoHasta !== undefined ? fechaCorta(f.negocio.pagadoHasta) : "—";
const usoTexto = (u: FilaNegocio["usoMes"]) =>
  `${u.textos} textos · ${u.imagenes} imágenes · ${u.voces} voces · ${u.subtitulos} subtítulos · ${u.tomas_ia ?? 0} tomas con IA · ${u.minutos_nova ?? 0} min de NOVA en vivo`;

const CONTADORES: [Contador, string][] = [
  ["textos", "textos"],
  ["imagenes", "imágenes"],
  ["voces", "voces"],
  ["subtitulos", "subtítulos"],
  ["tomas_ia", "tomas con IA"],
  ["minutos_nova", "minutos de NOVA en vivo"],
];
const PAQUETES: Record<PaqueteId, string> = { creativo: "Creativo", voz: "Voz", video: "Video" };
// «500 textos · 150 imágenes» (solo lo que tiene); con signo para el historial: «+500 textos, +150 imágenes»
const saldoTexto = (s: Saldo, signo = "") => {
  const partes = CONTADORES.filter(([c]) => (s[c] ?? 0) > 0).map(([c, n]) => `${signo}${s[c]} ${n}`);
  return partes.length ? partes.join(signo ? ", " : " · ") : "—";
};

// Panel de NOVA en el sitio de InnovationTECH (se puede cambiar con NEXT_PUBLIC_PANEL_NOVA_URL)
const PANEL_NOVA = process.env.NEXT_PUBLIC_PANEL_NOVA_URL || "https://innovationtechone.com/admin";

export default function PaginaAdmin() {
  if (!CUENTAS_ON) {
    return (
      <main className="adm">
        <p>El panel de administrador se activa con las cuentas.</p>
      </main>
    );
  }
  return <Panel />;
}

function Panel() {
  const { cargando, cuenta } = useCuenta();
  if (cargando || !cuenta) {
    return (
      <main className="adm">
        <p>Cargando…</p>
      </main>
    );
  }
  if (!cuenta.esAdmin) {
    return (
      <main className="adm">
        <p>No tienes permiso para ver esta página.</p>
        <a className="btn small ghost" href="/">Volver al inicio</a>
      </main>
    );
  }
  return <Lista />;
}

async function pedir(url: string, init?: RequestInit): Promise<{ ok: boolean; datos: Record<string, unknown> }> {
  try {
    const r = await fetch(url, init);
    const datos = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: r.ok, datos };
  } catch {
    return { ok: false, datos: { error: "No pudimos conectar. Revisa tu internet e inténtalo otra vez." } };
  }
}

function Lista() {
  const [filas, setFilas] = useState<FilaNegocio[] | null>(null);
  // Cuentas que sus dueños borraron (solo la anotación, sin nombre ni correo)
  const [borradas, setBorradas] = useState<{ negocioId: string; fecha: number; customerId?: string; personas: number; pendientes: string[] }[]>([]);
  const [error, setError] = useState("");
  const [buscar, setBuscar] = useState("");

  const cargar = useCallback(async () => {
    const r = await pedir("/api/admin/negocios", { cache: "no-store" });
    if (r.ok) {
      setFilas(r.datos.negocios as FilaNegocio[]);
      setBorradas(Array.isArray(r.datos.borradas) ? (r.datos.borradas as typeof borradas) : []);
      setError("");
    } else {
      setError(String(r.datos.error ?? "No pudimos cargar los negocios."));
    }
  }, []);
  useEffect(() => {
    void cargar();
  }, [cargar]);

  const visibles = useMemo(() => {
    const q = buscar.trim().toLowerCase();
    if (!filas) return [];
    return q ? filas.filter((f) => f.negocio.nombre.toLowerCase().includes(q) || f.dueno.toLowerCase().includes(q)) : filas;
  }, [filas, buscar]);

  return (
    <main className="adm">
      <div className="adm-encabezado">
        <h1>Panel de administrador</h1>
        <div className="adm-encabezado-botones">
          {/* El panel de NOVA (fichas y pruebas) vive en el sitio de la agencia; pide su propio inicio de sesión */}
          <a className="btn small" href={PANEL_NOVA} target="_blank" rel="noopener noreferrer">
            Panel de NOVA ↗
          </a>
          <a className="btn small ghost" href="/">← Volver a Studio</a>
        </div>
      </div>
      {filas && <Resumen filas={filas} />}

      <section className="adm-tarjeta">
        <h2>Sugerencias y ayuda</h2>
        <SoporteAdmin />
      </section>

      <section className="adm-tarjeta">
        <h2>Ideas más pedidas</h2>
        <IdeasAdmin />
      </section>

      <section className="adm-tarjeta">
        <h2>Cobros con Stripe</h2>
        <PrepararStripe />
      </section>

      <section className="adm-tarjeta">
        <h2>Prueba (un solo pago)</h2>
        <PruebaGratis />
      </section>
      <section className="adm-tarjeta">
        <h2>NOVA ve tus fotos</h2>
        <ActivarVision />
      </section>
      <section className="adm-tarjeta">
        <h2>Video con IA</h2>
        <ResumenVideo />
      </section>

      <h2 className="adm-titulo">Negocios</h2>
      <div className="adm-barra">
        <input
          type="search"
          placeholder="Buscar por negocio o correo del dueño"
          value={buscar}
          onChange={(e) => setBuscar(e.target.value)}
          aria-label="Buscar negocio"
        />
        <button className="btn small ghost" onClick={() => void cargar()}>Actualizar</button>
      </div>
      {error && <p className="adm-error" role="alert">{error}</p>}
      {!filas && !error && <p>Cargando negocios…</p>}
      {filas && filas.length === 0 && (
        <p className="adm-vacio">Todavía no hay negocios. Cuando un cliente se registre, aparecerá aquí con su plan y su uso.</p>
      )}
      {filas && filas.length > 0 && visibles.length === 0 && <p className="adm-vacio">Ningún negocio coincide con la búsqueda.</p>}

      {visibles.length > 0 && (
        <>
          <div className="adm-cab" aria-hidden>
            <span>Negocio</span><span>Dueño</span><span>Plan</span><span>Estado</span>
            <span>Origen</span><span>Vence</span><span>Uso del mes</span><span>Paquetes</span><span />
          </div>
          {visibles.map((f) => (
            <Fila key={f.negocio.id} fila={f} onCambio={cargar} />
          ))}
        </>
      )}

      {borradas.length > 0 && (
        <details className="adm-borradas">
          <summary>{borradas.length === 1 ? "1 cuenta borrada por su dueño" : `${borradas.length} cuentas borradas por sus dueños`}</summary>
          <ul>
            {borradas.map((b) => (
              <li key={`${b.negocioId}-${b.fecha}`}>
                <span data-no-translate>{new Date(b.fecha).toLocaleString("es-MX", { timeZone: "America/Chicago" })}</span>
                {" · "}
                <span data-no-translate>{b.negocioId}</span>
                {" · "}
                {b.personas === 1 ? "1 persona" : `${b.personas} personas`}
                {b.customerId && (
                  <>
                    {" · Stripe: "}
                    <span data-no-translate>{b.customerId}</span>
                  </>
                )}
                {b.pendientes.length > 0 && (
                  <strong className="adm-error">
                    {" · Revisar a mano: "}
                    <span data-no-translate>{b.pendientes.join("; ")}</span>
                  </strong>
                )}
              </li>
            ))}
          </ul>
        </details>
      )}
    </main>
  );
}

// Los números de arriba: cuántos negocios hay y cuánto entra al mes
function Resumen({ filas }: { filas: FilaNegocio[] }) {
  const r = resumenNegocios(filas, PRECIOS);
  const datos: [string, string][] = [
    ["Negocios", String(r.total)],
    ["Activos", String(r.activos)],
    ["En prueba", String(r.prueba)],
    ["En Gratis", String(r.gratis)],
    ["En pausa o sin plan", String(r.pausados)],
    ["Ingreso al mes", `$${r.ingresoMensual}`],
  ];
  return (
    <div className="adm-resumen">
      {datos.map(([rotulo, valor]) => (
        <div key={rotulo} className="adm-dato">
          <strong data-no-translate>{valor}</strong>
          <span>{rotulo}</span>
        </div>
      ))}
    </div>
  );
}

// Video con IA: cuánto se ha gastado hoy en fal.ai, cómo va la fila y por qué fallaron las últimas tomas.
function ResumenVideo() {
  type Resumen = {
    encendido: boolean;
    gastoHoyCentavos: number;
    topeCentavos: number;
    topeGuardadoCentavos: number;
    topeDeEntorno: boolean;
    tomasPorNegocioDia: number;
    enProceso: number;
    enFila: number;
    fallos: { fecha: number; negocio: string; motivo: string }[];
  };
  const [datos, setDatos] = useState<Resumen | null>(null);
  const [error, setError] = useState("");
  const [ocupado, setOcupado] = useState(false);

  async function ver() {
    setOcupado(true);
    setError("");
    const r = await pedir("/api/admin/video");
    setOcupado(false);
    if (r.ok) {
      const d = r.datos as unknown as Resumen;
      setDatos(d);
      setTope(String(d.topeGuardadoCentavos / 100));
      setPorCliente(String(d.tomasPorNegocioDia));
    } else setError(String(r.datos.error ?? "No se pudo leer el resumen de video."));
  }
  // Límites: cuánto se gasta como máximo al día y cuántas tomas puede generar un solo cliente al día
  const [tope, setTope] = useState("");
  const [porCliente, setPorCliente] = useState("");
  const [guardado, setGuardado] = useState("");
  async function guardarLimites() {
    setOcupado(true);
    setError("");
    setGuardado("");
    const r = await pedir("/api/admin/video", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ topeDiarioCentavos: Math.round(Number(tope) * 100), tomasPorNegocioDia: Number(porCliente) }),
    });
    setOcupado(false);
    if (!r.ok) return setError(String(r.datos.error ?? "No se pudieron guardar los límites."));
    setGuardado("Límites guardados.");
    setDatos((d) => (d ? { ...d, topeCentavos: Number(r.datos.topeCentavos), tomasPorNegocioDia: Number(r.datos.tomasPorNegocioDia) } : d));
  }
  const dolares = (c: number) => `$${(c / 100).toFixed(2)}`;
  // Al abrir el panel se lee el estado, sin tener que tocar nada
  useEffect(() => {
    void ver();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const gastado = datos && datos.topeCentavos > 0 ? Math.min(100, Math.round((datos.gastoHoyCentavos / datos.topeCentavos) * 100)) : 0;

  return (
    <>
      {error && <p className="adm-error" role="status">{error}</p>}
      {!datos && !error && <p className="adm-vacio">Leyendo el estado…</p>}
      {datos && (
        <div role="status">
          <div className="adm-resumen">
            <div className="adm-dato">
              <strong className={datos.encendido ? "adm-bien" : "adm-mal"}>{datos.encendido ? "Encendido" : "En pausa"}</strong>
              <span>Estado</span>
            </div>
            <div className="adm-dato">
              <strong data-no-translate>{dolares(datos.gastoHoyCentavos)}</strong>
              <span>
                Gasto de hoy, de <span data-no-translate>{dolares(datos.topeCentavos)}</span>
              </span>
              <i className="adm-barrita" aria-hidden>
                <b style={{ width: `${gastado}%` }} />
              </i>
            </div>
            <div className="adm-dato">
              <strong data-no-translate>{datos.enProceso}</strong>
              <span>Generando</span>
            </div>
            <div className="adm-dato">
              <strong data-no-translate>{datos.enFila}</strong>
              <span>En fila</span>
            </div>
          </div>
          {!datos.encendido && <p className="adm-vacio">En pausa: falta configuración o VIDEO_IA=off.</p>}
          <div className="adm-form adm-limites">
            <label>
              Gasto máximo por día (USD)
              <input type="number" min={1} max={1000} step={1} value={tope} onChange={(e) => setTope(e.target.value)} />
            </label>
            <label>
              Tomas por cliente al día
              <input type="number" min={1} max={500} step={1} value={porCliente} onChange={(e) => setPorCliente(e.target.value)} />
            </label>
          </div>
          <div className="adm-acciones">
            <button className="btn small" disabled={ocupado} onClick={() => void guardarLimites()}>
              Guardar límites
            </button>
            <button className="btn ghost small" disabled={ocupado} onClick={() => void ver()}>
              {ocupado ? "Leyendo…" : "Actualizar estado"}
            </button>
          </div>
          {guardado && <p className="adm-ok">{guardado}</p>}
          {datos.topeDeEntorno && <p className="adm-vacio">Este sitio usa VIDEO_IA_TOPE_CENTAVOS: el tope que manda es el de esa variable de Netlify, no el de aquí.</p>}
          {datos.fallos.length === 0 ? (
            <p className="adm-ok">Sin fallos en los últimos 7 días.</p>
          ) : (
            <ul className="adm-fallos">
              {datos.fallos.map((f, i) => (
                <li key={i} data-no-translate>
                  {new Date(f.fecha).toLocaleString("es-MX", { timeZone: "America/Chicago", dateStyle: "short", timeStyle: "short" })} · {f.negocio} · {f.motivo}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  );
}

// Crea en Stripe los precios de Básico y Pro (si faltan) y guarda sus ids. Se puede pulsar varias veces.
function PrepararStripe() {
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  // Lo que quedó creado en Stripe: nombre, precio y su código
  const [creados, setCreados] = useState<{ nombre: string; precio: string; id: string }[] | null>(null);

  async function preparar() {
    setOcupado(true);
    setResultado(null);
    const r = await pedir("/api/admin/stripe", { method: "POST" });
    setOcupado(false);
    const precios = r.datos.precios as { basico?: string; pro?: string } | undefined;
    const paquetes = r.datos.paquetes as { creativo?: string; voz?: string; video?: string } | undefined;
    if (r.ok && precios) {
      const cfg = DEFAULT_CONFIG;
      setCreados(
        [
          { nombre: "Plan Básico", precio: `$${cfg.precios.basico.monto} al mes`, id: precios.basico },
          { nombre: "Plan Pro", precio: `$${cfg.precios.pro.monto} al mes`, id: precios.pro },
          { nombre: "Paquete Creativo", precio: `$${cfg.paquetes.creativo.monto}`, id: paquetes?.creativo },
          { nombre: "Paquete Voz", precio: `$${cfg.paquetes.voz.monto}`, id: paquetes?.voz },
          { nombre: "Paquete Video", precio: `$${cfg.paquetes.video.monto}`, id: paquetes?.video },
        ].filter((c): c is { nombre: string; precio: string; id: string } => !!c.id),
      );
      setResultado({ ok: true, texto: "Stripe listo: planes y paquetes creados." });
    } else {
      setCreados(null);
      setResultado({ ok: false, texto: String(r.datos.error ?? "No se pudo preparar Stripe.") });
    }
  }

  // Impuesto sobre ventas con Stripe Tax: apagado hasta tener el permiso de impuestos
  const [impuestos, setImpuestos] = useState<boolean | null>(null);
  useEffect(() => {
    void pedir("/api/admin/stripe", { cache: "no-store" }).then((r) => r.ok && setImpuestos(r.datos.impuestos === true));
  }, []);
  async function cambiarImpuestos(activo: boolean) {
    if (activo && !(await confirmar("¿Encender el cobro de impuestos? Hazlo solo si ya tienes tu permiso de impuestos y Stripe Tax configurado en tu cuenta de Stripe. Si no, los cobros nuevos pueden fallar.", { aceptar: "Encender" }))) return;
    setOcupado(true);
    const r = await pedir("/api/admin/stripe", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ activo }) });
    setOcupado(false);
    if (r.ok) setImpuestos(r.datos.impuestos === true);
    else setResultado({ ok: false, texto: String(r.datos.error ?? "No se pudo cambiar el cobro de impuestos.") });
  }

  return (
    <>
      <p className="adm-vacio">Crea en tu cuenta de Stripe los planes y los paquetes de Studio. Puedes tocarlo otra vez cuando quieras: no duplica nada.</p>
      <div className="adm-acciones">
        <button className="btn small" disabled={ocupado} onClick={() => void preparar()}>
          {ocupado ? "Preparando…" : "Preparar Stripe"}
        </button>
      </div>
      {resultado && (
        <p className={resultado.ok ? "adm-ok" : "adm-error"} role="status">
          {resultado.texto}
        </p>
      )}
      {creados && (
        <>
          <ul className="adm-precios">
            {creados.map((c) => (
              <li key={c.id}>
                <span className="adm-bien" aria-hidden>✓</span> {c.nombre} <em data-no-translate>{c.precio}</em>
              </li>
            ))}
          </ul>
          <details className="adm-codigos">
            <summary>Ver códigos de Stripe</summary>
            <ul>
              {creados.map((c) => (
                <li key={c.id}>
                  {c.nombre}: <span data-no-translate>{c.id}</span>
                </li>
              ))}
            </ul>
          </details>
        </>
      )}
      {impuestos !== null && (
        <div className="adm-impuestos">
          <label className="check" style={{ margin: 0 }}>
            <input type="checkbox" checked={impuestos} disabled={ocupado} onChange={(e) => void cambiarImpuestos(e.target.checked)} />
            Cobrar impuesto sobre ventas (Stripe Tax)
          </label>
          <p className="adm-vacio">Déjalo apagado hasta tener tu permiso de impuestos y Stripe Tax configurado.</p>
        </div>
      )}
    </>
  );
}

// Cuánto dura la prueba gratis de una cuenta nueva: 7, 15 o 30 días (lib/prueba-gratis.ts)
function PruebaGratis() {
  const [dias, setDias] = useState<number | null | undefined>(undefined);
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  useEffect(() => {
    void pedir("/api/admin/prueba", { cache: "no-store" }).then((r) => r.ok && setDias(typeof r.datos.dias === "number" ? r.datos.dias : null));
  }, []);
  async function cambiar(nuevo: number) {
    setOcupado(true);
    setResultado(null);
    const r = await pedir("/api/admin/prueba", { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ dias: nuevo }) });
    setOcupado(false);
    if (r.ok && typeof r.datos.dias === "number") {
      setDias(r.datos.dias);
      setResultado({ ok: true, texto: `Listo: las cuentas nuevas tendrán ${r.datos.dias} días de prueba.` });
    } else setResultado({ ok: false, texto: String(r.datos.error ?? "No se pudo cambiar la duración de la prueba.") });
  }
  if (dias === undefined) return null;
  return (
    <>
      <p className="adm-vacio">
        Cuánto tiempo puede usar Studio una cuenta nueva antes de necesitar un plan. Solo cambia para las cuentas que se creen desde ahora.
      </p>
      <label className="adm-prueba">
        Duración de la prueba
        <select value={dias ?? ""} disabled={ocupado} onChange={(e) => void cambiar(Number(e.target.value))}>
          {dias === null && <option value="">Sin elegir (hoy dura unos minutos)</option>}
          {DIAS_PRUEBA.map((d) => (
            <option key={d} value={d}>
              {d} días
            </option>
          ))}
        </select>
      </label>
      {resultado && (
        <p className={resultado.ok ? "adm-ok" : "adm-error"} role="status">
          {resultado.texto}
        </p>
      )}
    </>
  );
}

// Acepta, una sola vez, la licencia del modelo que describe fotos (lib/ver-fotos.ts)
function ActivarVision() {
  const [ocupado, setOcupado] = useState(false);
  const [resultado, setResultado] = useState<{ ok: boolean; texto: string } | null>(null);
  async function activar() {
    setOcupado(true);
    setResultado(null);
    const r = await pedir("/api/admin/vision", { method: "POST" });
    setOcupado(false);
    setResultado(r.ok ? { ok: true, texto: "Listo: NOVA ya puede ver fotos." } : { ok: false, texto: String(r.datos.error ?? "No se pudo activar.") });
  }
  return (
    <>
      <p className="adm-vacio">
        Para que NOVA describa las fotos, Cloudflare pide aceptar una sola vez la licencia de uso del modelo Llama 3.2 Vision de Meta. Al tocar el
        botón la aceptas en tu cuenta de Cloudflare. Puedes tocarlo otra vez sin problema.
      </p>
      <button className="btn" disabled={ocupado} onClick={() => void activar()}>
        {ocupado ? "Activando…" : "Activar NOVA ve tus fotos"}
      </button>
      {resultado && (
        <p className={resultado.ok ? "adm-ok" : "adm-error"} role="status">
          {resultado.texto}
        </p>
      )}
    </>
  );
}

function Fila({ fila, onCambio }: { fila: FilaNegocio; onCambio: () => Promise<void> }) {
  const { negocio, efectivo } = fila;
  const [abierto, setAbierto] = useState<"" | "activar" | "a_mano" | "quitar_pendiente" | "paquete" | "quitar" | "historial">("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");

  async function accion(cuerpo: Record<string, unknown>): Promise<boolean> {
    setOcupado(true);
    setError("");
    const r = await pedir(`/api/admin/negocios/${encodeURIComponent(negocio.id)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(cuerpo),
    });
    setOcupado(false);
    if (!r.ok) {
      setError(String(r.datos.error ?? "No se pudo hacer el cambio."));
      return false;
    }
    await onCambio();
    return true;
  }

  const alternar = (que: Exclude<typeof abierto, "">) => setAbierto(abierto === que ? "" : que);
  // Paga con tarjeta al día y todavía no tiene un pago a mano pendiente: se puede pasar a pago a mano
  const puedePasarAMano = negocio.origen === "stripe" && negocio.stripe?.status === "active" && !negocio.manualSiguiente;

  return (
    <section className="adm-fila">
      <strong className="adm-nombre" data-et="Negocio">{negocio.nombre}</strong>
      <span data-et="Dueño" className="adm-dueno">{fila.dueno || "—"}</span>
      <span data-et="Plan">{efectivo.plan ? PLANES[efectivo.plan] : "—"}</span>
      <span data-et="Estado"><em className={`adm-estado ${efectivo.estado}`}>{ESTADOS[efectivo.estado]}</em></span>
      <span data-et="Origen">{origenTexto(fila)}</span>
      <span data-et="Vence">{venceTexto(fila)}</span>
      <span data-et="Uso del mes">{usoTexto(fila.usoMes)}</span>
      <span data-et="Paquetes">{saldoTexto(fila.saldo)}</span>
      <div className="adm-acciones">
        <button className="btn small" disabled={ocupado} onClick={() => alternar("activar")}>Activar plan</button>
        {puedePasarAMano && (
          <button className="btn small ghost" disabled={ocupado} onClick={() => alternar("a_mano")}>Pasar a pago a mano</button>
        )}
        {negocio.manualSiguiente && (
          <button className="btn small ghost" disabled={ocupado} onClick={() => alternar("quitar_pendiente")}>
            Quitar pago a mano pendiente
          </button>
        )}
        <button className="btn small ghost" disabled={ocupado} onClick={() => void accion({ accion: "pausar" })}>Pausar</button>
        <button className="btn small ghost" disabled={ocupado} onClick={() => void accion({ accion: "reactivar" })}>Reactivar</button>
        <button className="btn small ghost" disabled={ocupado} onClick={() => alternar("paquete")}>Agregar paquete</button>
        <button className="btn small ghost" disabled={ocupado} onClick={() => alternar("quitar")}>Quitar saldo</button>
        <button className="btn small ghost" disabled={ocupado} onClick={() => alternar("historial")}>Historial</button>
      </div>
      {negocio.origen === "stripe" && (
        <p className="muted adm-ancho">Si paga con tarjeta, pausa o cancela en Stripe; el siguiente aviso de Stripe puede reactivarlo.</p>
      )}
      {negocio.manualSiguiente && (
        <p className="muted adm-ancho">
          {fila.finTarjeta !== undefined
            ? `Pasa a pago a mano el ${fechaDia(fila.finTarjeta)} (hasta ${fechaDia(negocio.manualSiguiente.hasta)})`
            : `Pasa a pago a mano al terminar el mes con tarjeta (hasta ${fechaDia(negocio.manualSiguiente.hasta)})`}
        </p>
      )}
      {negocio.stripe?.renovoConManual && (
        <p className="adm-error adm-ancho" role="alert">Revisar: esta suscripción volvió a renovar con un pago a mano pendiente</p>
      )}
      {error && <p className="adm-error adm-ancho" role="alert">{error}</p>}
      {abierto === "quitar_pendiente" && negocio.manualSiguiente && (
        // Pregunta dentro de la página (sin window.confirm); los errores salen arriba, en `error`
        <div className="adm-form adm-ancho" role="alertdialog" aria-label="Quitar pago a mano pendiente">
          <p className="adm-ancho">
            ¿Quitar el pago a mano pendiente? La suscripción con tarjeta no cambia: si sigue cancelada, la cuenta se pausará al terminar el mes.
          </p>
          <div className="adm-acciones">
            <button
              className="btn small"
              disabled={ocupado}
              onClick={async () => {
                if (await accion({ accion: "quitar_manual_pendiente" })) setAbierto("");
              }}
            >
              {ocupado ? "Quitando…" : "Sí, quitar"}
            </button>
            <button className="btn small ghost" disabled={ocupado} onClick={() => setAbierto("")} autoFocus>
              Cancelar
            </button>
          </div>
        </div>
      )}
      {abierto === "a_mano" && (
        <FormActivar
          titulo="Pasar a pago a mano"
          ayuda={negocio.stripe?.finPeriodo !== undefined ? `El mes con tarjeta termina el ${fechaDia(negocio.stripe.finPeriodo)}` : undefined}
          planInicial={negocio.plan === "premium" ? "premium" : negocio.plan === "pro" ? "pro" : "basico"}
          fechaInicial={negocio.stripe?.finPeriodo !== undefined ? dentroDeUnMes(negocio.stripe.finPeriodo) : undefined}
          boton="Guardar pago a mano"
          ocupado={ocupado}
          onCancelar={() => setAbierto("")}
          onEnviar={async (c) => {
            if (await accion({ accion: "pasar_a_manual", ...c })) setAbierto("");
          }}
        />
      )}
      {abierto === "activar" && (
        <FormActivar
          ocupado={ocupado}
          onCancelar={() => setAbierto("")}
          onEnviar={async (c) => {
            if (await accion({ accion: "activar", ...c })) setAbierto("");
          }}
        />
      )}
      {abierto === "paquete" && (
        <FormPaquete
          plan={negocio.plan}
          ocupado={ocupado}
          onCancelar={() => setAbierto("")}
          onEnviar={async (c) => {
            if (await accion({ accion: "paquete", ...c })) setAbierto("");
          }}
        />
      )}
      {abierto === "quitar" && (
        <FormQuitar
          saldo={fila.saldo}
          ocupado={ocupado}
          onCancelar={() => setAbierto("")}
          onEnviar={async (c) => {
            if (await accion({ accion: "quitar_saldo", ...c })) setAbierto("");
          }}
        />
      )}
      {abierto === "historial" && <Historial negocioId={negocio.id} />}
    </section>
  );
}

// Pago a mano: «Activar plan» (ahora mismo) o «Pasar a pago a mano» (cuando termina el mes con tarjeta).
// Los dos piden lo mismo: plan, hasta cuándo pagó, monto, forma de pago y nota.
function FormActivar({
  titulo,
  ayuda,
  planInicial = "basico",
  fechaInicial,
  boton = "Guardar pago y activar",
  ocupado,
  onCancelar,
  onEnviar,
}: {
  titulo?: string;
  ayuda?: string;
  planInicial?: PlanPago;
  fechaInicial?: string; // AAAA-MM-DD; si falta, dentro de un mes
  boton?: string;
  ocupado: boolean;
  onCancelar: () => void;
  onEnviar: (c: Record<string, unknown>) => Promise<void>;
}) {
  const [plan, setPlan] = useState<PlanPago>(planInicial);
  const [fecha, setFecha] = useState(() => fechaInicial ?? dentroDeUnMes());
  const [monto, setMonto] = useState(String(PRECIOS[planInicial]));
  const [metodo, setMetodo] = useState<PagoManual["metodo"]>("efectivo");
  const [nota, setNota] = useState("");

  return (
    <form
      className="adm-form adm-ancho"
      onSubmit={(e) => {
        e.preventDefault();
        void onEnviar({ plan, fecha, monto: monto.trim() === "" ? Number.NaN : Number(monto), metodo, nota });
      }}
    >
      {titulo && <strong className="adm-ancho">{titulo}</strong>}
      {ayuda && <p className="muted adm-ancho">{ayuda}</p>}
      <label>Plan
        <select
          value={plan}
          onChange={(e) => {
            const p = e.target.value as PlanPago;
            setPlan(p);
            setMonto(String(PRECIOS[p])); // el monto sigue al precio del plan
          }}
        >
          <option value="basico">Básico</option>
          <option value="pro">Pro</option>
          <option value="premium">Premium</option>
        </select>
      </label>
      <label>Pagado hasta
        <input type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} required />
      </label>
      <label>Monto (USD)
        <input type="number" inputMode="decimal" min="0" step="0.01" value={monto} onChange={(e) => setMonto(e.target.value)} required />
      </label>
      <label>Forma de pago
        <select value={metodo} onChange={(e) => setMetodo(e.target.value as PagoManual["metodo"])}>
          {Object.entries(METODOS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </label>
      <label className="adm-nota">Nota
        <input type="text" maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Opcional" />
      </label>
      <div className="adm-acciones">
        <button className="btn small" type="submit" disabled={ocupado}>{boton}</button>
        <button className="btn small ghost" type="button" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}

// Suma a mano un paquete pagado en efectivo, Zelle, Cash App u otro (queda en el Historial).
// Solo se pueden elegir los paquetes del plan guardado del negocio (el servidor también lo revisa).
const PAQUETE_TEXTO: Record<PaqueteId, string> = { creativo: "Creativo (textos e imágenes)", voz: "Voz (voces y subtítulos)", video: "Video (tomas con IA)" };
const paquetesDelPlan = (plan: Negocio["plan"]) =>
  (Object.keys(PAQUETE_TEXTO) as PaqueteId[]).filter((p) => !!plan && DEFAULT_CONFIG.paquetes[p].planes.includes(plan));

function FormPaquete({
  plan,
  ocupado,
  onCancelar,
  onEnviar,
}: {
  plan: Negocio["plan"];
  ocupado: boolean;
  onCancelar: () => void;
  onEnviar: (c: Record<string, unknown>) => Promise<void>;
}) {
  const permitidos = paquetesDelPlan(plan);
  const [paquete, setPaquete] = useState<PaqueteId | undefined>(permitidos[0]);
  const [metodo, setMetodo] = useState<PagoManual["metodo"]>("efectivo");
  const [nota, setNota] = useState("");

  return (
    <form
      className="adm-form adm-ancho"
      onSubmit={(e) => {
        e.preventDefault();
        if (paquete) void onEnviar({ paquete, metodo, nota });
      }}
    >
      <label>Paquete
        <select value={paquete ?? ""} onChange={(e) => setPaquete(e.target.value as PaqueteId)} disabled={permitidos.length === 0}>
          {(Object.keys(PAQUETE_TEXTO) as PaqueteId[]).map((p) => (
            <option key={p} value={p} disabled={!permitidos.includes(p)}>
              {PAQUETE_TEXTO[p]}{permitidos.includes(p) ? "" : " (no es de su plan)"}
            </option>
          ))}
        </select>
      </label>
      {permitidos.length === 0 && (
        <p className="muted adm-ancho">Este negocio no tiene un plan pagado guardado. Activa un plan primero.</p>
      )}
      <label>Forma de pago
        <select value={metodo} onChange={(e) => setMetodo(e.target.value as PagoManual["metodo"])}>
          {Object.entries(METODOS).map(([k, v]) => (
            <option key={k} value={k}>{v}</option>
          ))}
        </select>
      </label>
      <label className="adm-nota">Nota
        <input type="text" maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Opcional" />
      </label>
      <div className="adm-acciones">
        <button className="btn small" type="submit" disabled={ocupado || !paquete}>Agregar paquete</button>
        <button className="btn small ghost" type="button" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}

// Resta saldo de paquetes (reembolso o error). El servidor nunca lo deja por debajo de 0.
function FormQuitar({
  saldo,
  ocupado,
  onCancelar,
  onEnviar,
}: {
  saldo: Saldo;
  ocupado: boolean;
  onCancelar: () => void;
  onEnviar: (c: Record<string, unknown>) => Promise<void>;
}) {
  const [cantidades, setCantidades] = useState<Record<Contador, string>>({ textos: "", imagenes: "", voces: "", subtitulos: "", tomas_ia: "", minutos_nova: "" });
  const [nota, setNota] = useState("");
  const [error, setError] = useState("");

  return (
    <form
      className="adm-form adm-ancho"
      onSubmit={(e) => {
        e.preventDefault();
        // Solo se mandan los contadores con un número mayor que 0
        const pedido: Saldo = {};
        for (const [c] of CONTADORES) {
          const v = cantidades[c].trim();
          if (v === "") continue;
          const n = Number(v);
          if (!Number.isInteger(n) || n < 0) {
            setError("Escribe números enteros (0 o más).");
            return;
          }
          if (n > 0) pedido[c] = n;
        }
        if (Object.keys(pedido).length === 0) {
          setError("Escribe cuánto quitar en al menos un contador.");
          return;
        }
        setError("");
        void onEnviar({ cantidades: pedido, nota });
      }}
    >
      <p className="muted adm-ancho">Saldo actual: {saldoTexto(saldo)}</p>
      {CONTADORES.map(([c, nombre]) => (
        <label key={c}>Quitar {nombre}
          <input
            type="number"
            inputMode="numeric"
            min="0"
            step="1"
            value={cantidades[c]}
            onChange={(e) => setCantidades({ ...cantidades, [c]: e.target.value })}
            placeholder="0"
          />
        </label>
      ))}
      <label className="adm-nota">Nota
        <input type="text" maxLength={300} value={nota} onChange={(e) => setNota(e.target.value)} placeholder="Opcional (p. ej. reembolso)" />
      </label>
      {error && <p className="adm-error adm-ancho" role="alert">{error}</p>}
      <div className="adm-acciones">
        <button className="btn small" type="submit" disabled={ocupado}>Quitar saldo</button>
        <button className="btn small ghost" type="button" onClick={onCancelar}>Cancelar</button>
      </div>
    </form>
  );
}

// Pagos a mano y movimientos de paquetes, juntos y del más nuevo al más viejo.
type Renglon = { id: string; fecha: number; texto: string; por: string };
const renglonPago = (p: PagoManual): Renglon => ({
  id: `pago-${p.id}`,
  fecha: p.fecha,
  texto: `${fechaCorta(p.fecha)} · ${PLANES[p.plan]} · $${p.monto} · ${METODOS[p.metodo]} · hasta ${fechaCorta(p.hasta)}${p.nota ? ` · ${p.nota}` : ""}`,
  por: p.registradoPor,
});
const renglonMovimiento = (m: MovimientoPaquete): Renglon => {
  const que =
    m.tipo === "agregar"
      ? `Paquete ${m.paquete ? PAQUETES[m.paquete] : ""} agregado · ${saldoTexto(m.cantidades, "+")}`
      : `Saldo quitado · ${saldoTexto(m.cantidades, "−")}`;
  return {
    id: `mov-${m.id}`,
    fecha: m.fecha,
    texto: `${fechaCorta(m.fecha)} · ${que}${m.metodo ? ` · ${METODOS[m.metodo]}` : ""}${m.nota ? ` · ${m.nota}` : ""}`,
    por: m.registradoPor,
  };
};

function Historial({ negocioId }: { negocioId: string }) {
  const [renglones, setRenglones] = useState<Renglon[] | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    let vivo = true;
    void pedir(`/api/admin/negocios/${encodeURIComponent(negocioId)}`, { cache: "no-store" }).then((r) => {
      if (!vivo) return;
      if (r.ok) {
        const pagos = ((r.datos.pagos as PagoManual[] | undefined) ?? []).map(renglonPago);
        const movimientos = ((r.datos.movimientos as MovimientoPaquete[] | undefined) ?? []).map(renglonMovimiento);
        setRenglones([...pagos, ...movimientos].sort((a, b) => b.fecha - a.fecha));
      } else setError(String(r.datos.error ?? "No pudimos cargar el historial."));
    });
    return () => {
      vivo = false;
    };
  }, [negocioId]);

  return (
    <div className="adm-historial adm-ancho">
      {error && <p className="adm-error" role="alert">{error}</p>}
      {!renglones && !error && <p>Cargando historial…</p>}
      {renglones && renglones.length === 0 && <p>Todavía no hay pagos a mano ni paquetes.</p>}
      {renglones && renglones.length > 0 && (
        <ul>
          {renglones.map((x) => (
            <li key={x.id}>
              {x.texto} <small>({x.por})</small>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
