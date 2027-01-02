"use client";

import { barraDeVida } from "@/lib/barra-vida";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { bandejaDe } from "@/lib/abrir-correo";
import { getLang } from "@/lib/i18n";
import type { FilaPlan, TablasDePlanes } from "@/lib/planes-tabla";
import { Check, LogOut, Mail, Shield, X } from "lucide-react";
import type { CuentaConNegocio } from "./account-context";
import { mensajeAuth, mensajeReenvio, REENVIO_OK } from "@/lib/auth-mensajes";
import { textoPaquete } from "@/lib/aviso-uso";
import { confirmacionCambio, confirmacionPasarATarjeta, type DatosCambio } from "@/lib/confirmar-plan";
import { esPlanPago, esProOMas, PRUEBA_PRECIO, type PaqueteId, type PlanPago } from "@/lib/plans";
import { TEXTO_SIN_PLAN_PLAY, TITULO_SIN_PLAN_PLAY } from "@/lib/prueba-gratis";
import type { PersonaEquipo } from "@/lib/account-api";
import { CloudflareCuenta } from "./setup-wizard";

// Pantallas de la cuenta: bienvenida, crear negocio, elegir plan, pago manual y Mi cuenta.
// No importan Firebase: reciben sus funciones (fb) desde AccountGate, que lo carga solo con las cuentas encendidas.

export type FB = typeof import("@/lib/firebase-client");

const CORREO = "hectordehoyos@innovationtech1.com";
const WHATSAPP = "https://wa.me/12109900532";
const SIN_TARJETA = "El pago con tarjeta estará disponible muy pronto.";

type Respuesta = { ok: boolean; status: number; data: Record<string, unknown> };

// Llama a nuestras rutas /api (el token lo agrega auth-fetch) y siempre devuelve algo legible
async function api(url: string, method: string, body?: unknown): Promise<Respuesta> {
  try {
    const r = await fetch(url, {
      method,
      cache: "no-store",
      headers: body === undefined ? undefined : { "content-type": "application/json" },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await r.json().catch(() => ({}));
    return { ok: r.ok, status: r.status, data: data && typeof data === "object" ? data : {} };
  } catch {
    return { ok: false, status: 0, data: { error: "Revisa tu conexión a internet." } };
  }
}
const errorDe = (r: Respuesta, otro = "Algo salió mal. Intenta de nuevo.") =>
  typeof r.data.error === "string" && r.data.error ? r.data.error : otro;

// Va a Stripe (pago o portal). Si no se pudo, devuelve el mensaje que hay que mostrar:
// el del servidor si lo mandó, o «muy pronto» si la ruta todavía no existe (404).
async function irAStripe(ruta: string, cuerpo: unknown): Promise<true | string> {
  const r = await api(ruta, "POST", cuerpo);
  const url = r.data.url;
  if (r.ok && typeof url === "string" && url.startsWith("https://")) {
    window.location.href = url;
    return true;
  }
  if (r.status === 404 && typeof r.data.error !== "string") return SIN_TARJETA;
  return errorDe(r);
}

/* ---------------- Piezas comunes ---------------- */

// Enlaces a los Términos y la Privacidad (se abren en otra pestaña para no perder lo que estaba haciendo)
function EnlacesLegales() {
  return (
    <p className="acct-legal">
      <a href="/terminos" target="_blank" rel="noopener">
        Términos
      </a>
      {" · "}
      <a href="/privacidad" target="_blank" rel="noopener">
        Privacidad
      </a>
    </p>
  );
}

function Logo() {
  return (
    <div className="acct-logo">
      <img src="/icons/icon-192.png" alt="" />
      <div className="logo">
        Innovation<span>TECH</span>
        <small>Studio</small>
      </div>
    </div>
  );
}

// Pregunta «¿seguro?» dentro de la página (sin window.confirm), encima de la pantalla que la abre.
// El contenido puede traer partes que no se traducen (por ejemplo, un correo).
function Confirmar({
  etiqueta,
  children,
  boton,
  ocupado,
  error,
  onSi,
  onNo,
}: {
  etiqueta: string;
  children: React.ReactNode;
  boton: string;
  ocupado: boolean;
  error?: string;
  onSi: () => void;
  onNo: () => void;
}) {
  return (
    <div className="welcome-backdrop acct-capa" role="alertdialog" aria-modal="true" aria-label={etiqueta}>
      <div className="acct-caja">
        <p>{children}</p>
        {error && <div className="error">{error}</div>}
        <div className="acct-acciones col">
          <button className="btn" disabled={ocupado} onClick={onSi}>
            {boton}
          </button>
          <button className="btn ghost" disabled={ocupado} onClick={onNo} autoFocus>
            Cancelar
          </button>
        </div>
      </div>
    </div>
  );
}

export function Cargando({ texto = "Cargando…" }: { texto?: string }) {
  return (
    <div className="acct-pantalla">
      <div className="acct-caja acct-centro">
        <Logo />
        <p className="muted">{texto}</p>
      </div>
    </div>
  );
}

export function ErrorCarga({ mensaje, onReintentar, onSalir }: { mensaje: string; onReintentar: () => void; onSalir?: () => void }) {
  return (
    <div className="acct-pantalla">
      <div className="acct-caja acct-centro">
        <Logo />
        <div className="error">{mensaje}</div>
        <div className="acct-acciones">
          <button className="btn" onClick={onReintentar}>
            Intentar de nuevo
          </button>
          {onSalir && (
            <button className="btn ghost" onClick={onSalir}>
              Cerrar sesión
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

// Solo se ve cuando Studio está abierta desde la app de Google Play (lib/app-play.ts): ahí no hay precios,
// compras ni instrucciones de pago; la persona usa lo que ya tiene.
export function SoloPlay() {
  return <p className="muted solo-play">Desde esta app no se contratan ni se cambian planes. Aquí usas lo que tu plan ya incluye.</p>;
}

// Pago en efectivo, Zelle o Cash App: InnovationTECH activa la cuenta a mano
export function PagoManual() {
  return (
    <div className="acct-manual solo-web">
      <p>¿Pagas en efectivo, Zelle o Cash App? Escríbenos e InnovationTECH activará tu cuenta al confirmar tu pago.</p>
      <div className="acct-contacto">
        <a className="btn ghost small" href={`mailto:${CORREO}`}>
          <Mail size={15} aria-hidden /> <span data-no-translate>{CORREO}</span>
        </a>
        <a className="btn ghost small" href={WHATSAPP} target="_blank" rel="noreferrer">
          WhatsApp
        </a>
      </div>
    </div>
  );
}

/* ---------------- Bienvenida (sin sesión) ---------------- */

type Modo = "entrar" | "crear" | "olvide";

export function Bienvenida({ fb, errorInicial = "" }: { fb: FB; errorInicial?: string }) {
  const [conCorreo, setConCorreo] = useState(false);
  const [modo, setModo] = useState<Modo>("entrar");
  const [email, setEmail] = useState("");
  const [clave, setClave] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState(errorInicial);
  const [aviso, setAviso] = useState("");

  const cambiar = (m: Modo) => (setModo(m), setError(""), setAviso(""));

  async function google() {
    setOcupado(true);
    setError("");
    try {
      await fb.entrarConGoogle();
    } catch (e) {
      setError(mensajeAuth(e));
    } finally {
      setOcupado(false);
    }
  }

  async function enviar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError("");
    setAviso("");
    try {
      if (modo === "entrar") await fb.entrarConCorreo(email, clave);
      else if (modo === "crear") await fb.crearConCorreo(email, clave);
      else {
        await fb.recuperarClave(email);
        setAviso("Te enviamos un correo para crear una nueva contraseña. Revisa también la carpeta de spam.");
      }
    } catch (err) {
      setError(mensajeAuth(err));
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div className="acct-pantalla">
      <div className="acct-caja">
        <Logo />
        <h2>Bienvenido a InnovationTECH Studio</h2>
        <p className="muted acct-pitch">Crea el contenido de tu negocio con IA: textos, imágenes, reels y música.</p>

        {!conCorreo ? (
          <div className="acct-acciones col">
            <button className="btn" disabled={ocupado} onClick={google}>
              <GoogleG /> Entrar con Google
            </button>
            <button className="btn ghost" disabled={ocupado} onClick={() => setConCorreo(true)}>
              <Mail size={16} aria-hidden /> Entrar con correo
            </button>
          </div>
        ) : (
          <form onSubmit={enviar}>
            <div className="seg acct-modos" role="tablist">
              <button type="button" className={modo === "entrar" ? "active" : ""} onClick={() => cambiar("entrar")}>
                Entrar
              </button>
              <button type="button" className={modo === "crear" ? "active" : ""} onClick={() => cambiar("crear")}>
                Crear cuenta
              </button>
            </div>
            <label htmlFor="acct-email">Correo</label>
            <input
              id="acct-email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="tucorreo@ejemplo.com"
            />
            {modo !== "olvide" && (
              <>
                <label htmlFor="acct-clave">Contraseña</label>
                <input
                  id="acct-clave"
                  type="password"
                  autoComplete={modo === "crear" ? "new-password" : "current-password"}
                  required
                  minLength={6}
                  value={clave}
                  onChange={(e) => setClave(e.target.value)}
                  placeholder={modo === "crear" ? "Al menos 6 caracteres" : ""}
                />
              </>
            )}
            {modo === "crear" && <p className="muted">Te enviaremos un correo para confirmar tu dirección.</p>}
            <button className="btn acct-ancho" type="submit" disabled={ocupado}>
              {modo === "entrar" ? "Entrar" : modo === "crear" ? "Crear cuenta" : "Enviar enlace"}
            </button>
            <div className="acct-links">
              {modo === "olvide" ? (
                <button type="button" className="acct-link" onClick={() => cambiar("entrar")}>
                  Volver a entrar
                </button>
              ) : (
                <button type="button" className="acct-link" onClick={() => cambiar("olvide")}>
                  Olvidé mi contraseña
                </button>
              )}
              <button type="button" className="acct-link" onClick={() => (setConCorreo(false), setError(""), setAviso(""))}>
                Entrar con Google
              </button>
            </div>
          </form>
        )}
        {error && <div className="error">{error}</div>}
        {aviso && <div className="notice">{aviso}</div>}
        <EnlacesLegales />
      </div>
    </div>
  );
}

// Logo de Google (la "G" de colores)
function GoogleG() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

/* ---------------- Crear negocio (con sesión, sin cuenta) ---------------- */

export function CrearNegocio({ fb, onListo }: { fb: FB; onListo: () => Promise<void> }) {
  const [nombre, setNombre] = useState("");
  const [acepta, setAcepta] = useState(false); // Términos y Privacidad: obligatorio para crear o unirse
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const [verificar, setVerificar] = useState(false);
  const [reenvio, setReenvio] = useState<{ ok: boolean; texto: string } | null>(null);

  async function crear() {
    setOcupado(true);
    setError("");
    const r = await api("/api/cuenta", "POST", { nombre: nombre.trim(), aceptaTerminos: acepta });
    if (r.ok) {
      await onListo();
      setOcupado(false);
      return;
    }
    if (r.data.codigo === "VERIFICAR_CORREO") {
      // Primero tiene que confirmar su correo: para empezar su prueba gratis o para unirse al equipo
      // que lo invitó. El texto que se muestra es el del servidor (dice cuál de los dos casos es).
      // No se manda otro correo solo: al crear la cuenta ya se mandó uno. Si no le llegó, usa «Reenviar correo».
      setVerificar(true);
    }
    setError(errorDe(r));
    setOcupado(false);
  }

  async function reenviar() {
    setOcupado(true);
    setReenvio(null);
    try {
      await fb.enviarVerificacion();
      setReenvio({ ok: true, texto: REENVIO_OK });
    } catch (e) {
      setReenvio({ ok: false, texto: mensajeReenvio(e) });
    }
    setOcupado(false);
  }

  async function yaConfirme() {
    setOcupado(true);
    setError("");
    setReenvio(null);
    try {
      await fb.recargarUsuario();
    } catch {
      /* se intenta igual */
    }
    setOcupado(false);
    await crear();
  }

  const valido = nombre.trim().length >= 1 && nombre.trim().length <= 80;

  // Mientras espera la confirmación, Studio revisa solo (cada 4 segundos y al volver a esta pestaña): en cuanto
  // la persona toca el enlace de su correo, la cuenta se crea sin que tenga que regresar a oprimir nada.
  const crearRef = useRef(crear);
  crearRef.current = crear;
  const revisando = useRef(false);
  useEffect(() => {
    if (!verificar) return;
    let vivo = true;
    const revisar = async () => {
      if (revisando.current || document.hidden) return;
      revisando.current = true;
      try {
        if ((await fb.correoConfirmado()) && vivo) {
          vivo = false;
          await crearRef.current();
        }
      } catch {
        /* sin internet un momento: se vuelve a intentar */
      }
      revisando.current = false;
    };
    const reloj = window.setInterval(revisar, 4000);
    const alVolver = () => void revisar();
    document.addEventListener("visibilitychange", alVolver);
    window.addEventListener("focus", alVolver);
    return () => {
      vivo = false;
      window.clearInterval(reloj);
      document.removeEventListener("visibilitychange", alVolver);
      window.removeEventListener("focus", alVolver);
    };
  }, [verificar, fb]);

  if (verificar) {
    const correo = fb.correoActual();
    const bandeja = bandejaDe(correo);
    return (
      <div className="acct-pantalla">
        <div className="acct-caja acct-confirmar">
          <Logo />
          <span className="acct-sobre" aria-hidden>
            <Mail size={26} />
          </span>
          <h2>Confirma tu correo</h2>
          <p className="muted acct-pitch">
            Te enviamos un enlace a <strong data-no-translate>{correo || "tu correo"}</strong>. Ábrelo y toca el enlace: esta pantalla sigue sola en cuanto lo confirmes.
          </p>
          <ol className="acct-pasos">
            <li>Abre tu correo y busca el mensaje de Studio (revisa también Spam).</li>
            <li>Toca el enlace del mensaje.</li>
            <li>Vuelve aquí: tu cuenta se crea sola.</li>
          </ol>
          <div className="acct-acciones col">
            {bandeja && (
              <a className="btn" href={bandeja.url} target="_blank" rel="noopener noreferrer">
                <Mail size={16} aria-hidden /> <span data-no-translate>{getLang() === "en" ? `Open ${bandeja.nombre}` : `Abrir ${bandeja.nombre}`}</span>
              </a>
            )}
            <button className="btn ghost" disabled={ocupado} onClick={yaConfirme}>
              <Check size={16} aria-hidden /> Ya confirmé mi correo
            </button>
            <button className="btn ghost" disabled={ocupado} onClick={reenviar}>
              <Mail size={16} aria-hidden /> Reenviar correo
            </button>
          </div>
          <p className="acct-esperando" role="status">
            <span className="acct-punto" aria-hidden /> Esperando tu confirmación…
          </p>
          {reenvio && <div className={reenvio.ok ? "ok" : "error"}>{reenvio.texto}</div>}
          <div className="acct-links">
            <button className="acct-link" onClick={() => (setVerificar(false), setError(""))}>
              Cambiar el nombre del negocio
            </button>
            <button className="acct-link" onClick={() => fb.salir()}>
              Cerrar sesión
            </button>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="acct-pantalla">
      <div className="acct-caja">
        <Logo />
        <h2>Crea tu negocio</h2>
        <p className="muted acct-pitch">Empieza gratis, sin tarjeta: platica con NOVA y conoce Studio.</p>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (valido && acepta && !ocupado) crear();
          }}
        >
          <label htmlFor="acct-negocio">Nombre de tu negocio</label>
          <input
            id="acct-negocio"
            value={nombre}
            maxLength={80}
            onChange={(e) => setNombre(e.target.value)}
            placeholder="Ej.: Tortas Tortuga"
            autoComplete="organization"
          />
          <p className="muted">¿Te invitaron a un equipo? Escribe cualquier nombre y te uniremos al negocio que te invitó.</p>
          <label className="acct-acepto">
            <input type="checkbox" required checked={acepta} onChange={(e) => setAcepta(e.target.checked)} />
            <span>
              Acepto los{" "}
              <a href="/terminos" target="_blank" rel="noopener">
                Términos de servicio
              </a>{" "}
              y la{" "}
              <a href="/privacidad" target="_blank" rel="noopener">
                Política de privacidad
              </a>
            </span>
          </label>
          <button className="btn acct-ancho" type="submit" disabled={!valido || !acepta || ocupado}>
            {ocupado ? "Creando…" : "Crear mi negocio"}
          </button>
        </form>
        {error && <div className="error">{error}</div>}
        <div className="acct-links">
          <button className="acct-link" onClick={() => fb.salir()}>
            Cerrar sesión
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Elegir plan ---------------- */

// El plan Gratis es donde queda la cuenta al terminar la prueba (lib/plans.ts): no se contrata, por eso no lleva botón
const INCLUYE_GRATIS = [
  "Editor de imágenes y editor de video",
  "Tu galería en este dispositivo y la cámara",
  "IA con tu propia cuenta de Cloudflare: textos, imágenes, voz y subtítulos",
  "5 minutos de NOVA en vivo para conocerla (una sola vez)",
  "1 persona",
];
// La prueba de Studio: un solo pago, sin renovación (lib/stripe-api.ts, comprarPrueba)
const INCLUYE_PRUEBA = [
  "Todo Studio para que lo pruebes",
  "15 minutos de NOVA en vivo",
  "30 imágenes y 15 voces",
  "2 tomas de video con IA",
  "Un solo pago: no se renueva ni se vuelve a cobrar",
];
const INCLUYE_BASICO = [
  "Textos y asistente",
  "Imágenes con IA",
  "Editor de imágenes y quitar fondo",
  "Calendario de contenido",
  "Carrusel y todos los tamaños",
  "Música",
  "1,000 mensajes y textos y 300 imágenes al mes",
];
const INCLUYE_PRO = [
  "Todo lo de Básico",
  "Reels",
  "Editor de video",
  "Voz en off y subtítulos",
  "Hasta 3 personas",
  "3,000 mensajes y textos, 1,000 imágenes, 250 voces y 250 subtítulos al mes",
  "20 tomas de video con IA y 300 minutos de NOVA en vivo al mes",
];
const INCLUYE_PREMIUM = [
  "Todo lo de Pro, al doble",
  "150 tomas de video con IA al mes",
  "600 minutos de NOVA en vivo al mes",
  "6,000 mensajes y textos, 2,000 imágenes, 500 voces y 500 subtítulos al mes",
  "Hasta 6 personas",
];

export function ElegirPlan({
  precios,
  cuenta,
  onCerrar,
  onSalir,
  titulo = "Elige tu plan",
  texto = "Tu prueba terminó. Elige un plan para seguir creando.",
  prueba,
}: {
  // La cuenta todavía puede comprar su prueba de un solo pago
  prueba?: boolean;
  precios: { basico: number; pro: number; premium: number };
  // Para saber si ya paga con tarjeta: entonces el cambio se cobra al momento y se pide confirmar
  cuenta?: DatosCambio;
  onCerrar?: () => void;
  onSalir?: () => void;
  titulo?: string;
  texto?: string;
}) {
  // Sin `cuenta` y con «Cerrar sesión»: es la pantalla que tapa la app cuando no hay plan
  const sinPlan = !cuenta && !!onSalir;
  const [ocupado, setOcupado] = useState<"" | PlanPago | "prueba">("");
  const [error, setError] = useState("");

  async function probar() {
    setOcupado("prueba");
    setError("");
    const fue = await irAStripe("/api/stripe/prueba", {});
    if (fue !== true) {
      setError(fue);
      setOcupado("");
    }
  }
  const [pregunta, setPregunta] = useState<{ plan: PlanPago; mensaje: string; boton: string } | null>(null);

  async function ir(plan: PlanPago) {
    setOcupado(plan);
    setError("");
    const fue = await irAStripe("/api/stripe/checkout", { plan });
    if (fue !== true) {
      setError(fue);
      setOcupado("");
      setPregunta(null);
    }
  }

  function elegir(plan: PlanPago) {
    const c = cuenta ? confirmacionCambio(cuenta, plan) : null;
    if (c) {
      setError("");
      setPregunta({ plan, ...c });
    } else void ir(plan);
  }

  return (
    <>
      <div className="welcome-backdrop acct-capa" role="dialog" aria-modal="true" aria-label={titulo}>
        <div className="acct-caja acct-ancha">
          {onCerrar && (
            <button className="acct-cerrar" onClick={onCerrar} title="Cerrar">
              <X size={20} aria-hidden />
            </button>
          )}
          {/* Sin plan en la app de Google Play: no se invita a elegir ni a comprar (lib/prueba-gratis.ts) */}
          <h2 className={sinPlan ? "solo-web" : undefined}>{titulo}</h2>
          <p className="muted acct-pitch solo-web">{texto}</p>
          {sinPlan ? (
            <>
              <h2 className="solo-play">{TITULO_SIN_PLAN_PLAY}</h2>
              <p className="muted solo-play">{TEXTO_SIN_PLAN_PLAY}</p>
            </>
          ) : (
            <SoloPlay />
          )}
          <div className="acct-planes solo-web">
            {/* Quien ya paga un plan no ve Gratis aquí: hoy, al dejar de pagar la cuenta queda en pausa, no en Gratis */}
            {!esPlanPago(cuenta?.efectivo.plan) && (
              <PlanCard nombre="Gratis" precio={0} incluye={INCLUYE_GRATIS}>
                <p className="muted small">
                  {cuenta?.efectivo.plan === "gratis"
                    ? "Es tu plan actual."
                    : cuenta?.efectivo.plan === "prueba"
                      ? "Cuando termine tu prueba, tu cuenta pasa sola a este plan."
                      : "Sin costo y sin tarjeta."}
                </p>
              </PlanCard>
            )}
            {prueba && (
              <PlanCard nombre="Prueba" precio={PRUEBA_PRECIO} unidad=" un solo pago" incluye={INCLUYE_PRUEBA}>
                <button className="btn ghost acct-ancho" disabled={!!ocupado} onClick={() => void probar()}>
                  {ocupado === "prueba" ? "Abriendo…" : `Probar por $${PRUEBA_PRECIO}`}
                </button>
              </PlanCard>
            )}
            <PlanCard nombre="Básico" precio={precios.basico} incluye={INCLUYE_BASICO}>
              <button className="btn ghost acct-ancho" disabled={!!ocupado} onClick={() => elegir("basico")}>
                {ocupado === "basico" ? "Abriendo…" : "Elegir Básico"}
              </button>
            </PlanCard>
            <PlanCard nombre="Pro" precio={precios.pro} incluye={INCLUYE_PRO} destacado>
              <button className="btn acct-ancho" disabled={!!ocupado} onClick={() => elegir("pro")}>
                {ocupado === "pro" ? "Abriendo…" : "Elegir Pro"}
              </button>
            </PlanCard>
            <PlanCard nombre="Premium" precio={precios.premium} incluye={INCLUYE_PREMIUM}>
              <button className="btn ghost acct-ancho" disabled={!!ocupado} onClick={() => elegir("premium")}>
                {ocupado === "premium" ? "Abriendo…" : "Elegir Premium"}
              </button>
            </PlanCard>
          </div>
          {error && <div className="notice">{error}</div>}
          <PagoManual />
          {onSalir && (
            <div className="acct-links">
              <button className="acct-link" onClick={onSalir}>
                Cerrar sesión
              </button>
            </div>
          )}
        </div>
      </div>
      {pregunta && (
        <Confirmar
          etiqueta="Confirmar cambio de plan"
          boton={ocupado ? "Abriendo…" : pregunta.boton}
          ocupado={!!ocupado}
          onSi={() => void ir(pregunta.plan)}
          onNo={() => setPregunta(null)}
        >
          {pregunta.mensaje}
        </Confirmar>
      )}
    </>
  );
}

function PlanCard({
  nombre,
  precio,
  incluye,
  destacado,
  unidad = "/mes",
  children,
}: {
  nombre: string;
  precio: number | string;
  incluye: string[];
  destacado?: boolean;
  unidad?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={`acct-plan ${destacado ? "destacado" : ""}`}>
      <h3>{nombre}</h3>
      <p className="acct-precio">
        <strong data-no-translate>${precio}</strong>
        <span>{unidad}</span>
      </p>
      <ul>
        {incluye.map((t) => (
          <li key={t}>
            <Check size={15} aria-hidden /> {t}
          </li>
        ))}
      </ul>
      {children}
    </div>
  );
}

/* ---------------- Planes: qué incluye cada uno, en tablas ---------------- */

// La tabla sale de la configuración de planes (lib/planes-tabla.ts): es la misma que conoce NOVA
function TablaDePlan({ titulo, filas, plan }: { titulo: string; filas: FilaPlan[]; plan: string | null }) {
  const columnas: ["prueba" | "gratis" | PlanPago, string][] = [["gratis", "Gratis"], ["prueba", "Prueba"], ["basico", "Básico"], ["pro", "Pro"], ["premium", "Premium"]];
  return (
    <div className="planes-tabla-caja">
      <table className="planes-tabla">
        <caption>{titulo}</caption>
        <thead>
          <tr>
            <th scope="col">
              <span className="sr-only">Función</span>
            </th>
            {columnas.map(([id, nombre]) => (
              <th key={id} scope="col" className={plan === id ? "mio" : undefined}>
                {nombre}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {filas.map((f) => (
            <tr key={f.nombre}>
              <th scope="row">{f.nombre}</th>
              {columnas.map(([id]) => (
                <td key={id} className={plan === id ? "mio" : undefined} data-no-translate={/\d/.test(f[id]) ? true : undefined}>
                  {f[id]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function TablaPlanes({ tablas, plan, onCerrar, onElegir }: { tablas: TablasDePlanes; plan: string | null; onCerrar: () => void; onElegir?: () => void }) {
  return (
    <div className="welcome-backdrop acct-capa" role="dialog" aria-modal="true" aria-label="Planes">
      <div className="acct-caja acct-ancha">
        <button className="acct-cerrar" onClick={onCerrar} title="Cerrar">
          <X size={20} aria-hidden />
        </button>
        <h2>Planes</h2>
        <p className="muted acct-pitch">Esto es lo que incluye cada plan. Tu plan actual va resaltado.</p>
        <div className="planes-precios solo-web">
          <p>
            <span>Gratis</span> <b data-no-translate>$0</b>
          </p>
          <p>
            <span>Prueba</span> <b data-no-translate>${PRUEBA_PRECIO}</b> <span>un solo pago</span>
          </p>
          <p>
            <span>Básico</span> <b data-no-translate>${tablas.precios.basico}</b> <span>al mes</span>
          </p>
          <p>
            <span>Pro</span> <b data-no-translate>${tablas.precios.pro}</b> <span>al mes</span>
          </p>
          <p>
            <span>Premium</span> <b data-no-translate>${tablas.precios.premium}</b> <span>al mes</span>
          </p>
        </div>
        <TablaDePlan titulo="Lo que incluye NOVA" filas={tablas.nova} plan={plan} />
        <TablaDePlan titulo="Lo demás de Studio" filas={tablas.studio} plan={plan} />
        <p className="muted small">
          Los minutos de NOVA en vivo se gastan solo mientras hablas con ella por voz; en pausa no corren y escribirle cuenta como mensaje. Todo se reinicia el día 1 de cada mes.
        </p>
        <p className="muted small">
          La prueba es un solo pago: no se renueva ni se vuelve a cobrar. Al terminar, tu cuenta pasa sola al plan Gratis y no se bloquea. Los minutos de NOVA del plan Gratis son una sola vez. «Con tu cuenta» quiere decir que esa función trabaja con tu propia cuenta de Cloudflare, que conectas en Mi cuenta.
        </p>
        {onElegir && (
          <button className="btn solo-web" onClick={onElegir}>
            {esProOMas(plan) ? "Ver o cambiar mi plan" : "Contratar o cambiar de plan"}
          </button>
        )}
      </div>
    </div>
  );
}

/* ---------------- Pausado: pagar para reactivar ---------------- */

// Abre el portal de Stripe. Si no se puede, devuelve el mensaje a mostrar (junto al pago manual).
export async function abrirPortal(): Promise<true | string> {
  return irAStripe("/api/stripe/portal", {});
}

export function PagoPendiente({ onCerrar, mensaje = SIN_TARJETA }: { onCerrar: () => void; mensaje?: string }) {
  return (
    <div className="welcome-backdrop acct-capa" role="dialog" aria-modal="true" aria-label="Reactivar tu cuenta">
      <div className="acct-caja">
        <button className="acct-cerrar" onClick={onCerrar} title="Cerrar">
          <X size={20} aria-hidden />
        </button>
        <h2>Reactiva tu cuenta</h2>
        <p className="muted solo-web">{mensaje}</p>
        <SoloPlay />
        <PagoManual />
      </div>
    </div>
  );
}

/* ---------------- Cerrar sesión ---------------- */

// Confirmación al cerrar sesión. Por defecto no se borra nada del dispositivo; la casilla es para
// equipos compartidos (borra claves propias, galería y «Mi marca» de este navegador).
export function CerrarSesion({ onCancelar, onSalir }: { onCancelar: () => void; onSalir: (compartido: boolean) => void }) {
  const [compartido, setCompartido] = useState(false);
  const [saliendo, setSaliendo] = useState(false);
  return (
    <div className="welcome-backdrop acct-capa" role="dialog" aria-modal="true" aria-label="Cerrar sesión">
      <div className="acct-caja">
        <button className="acct-cerrar" onClick={onCancelar} title="Cerrar" disabled={saliendo}>
          <X size={20} aria-hidden />
        </button>
        <h2>¿Cerrar sesión?</h2>
        <p className="muted">Tu galería, «Mi marca» y tus ajustes se quedan guardados en este dispositivo para la próxima vez que entres.</p>
        <label className="check">
          <input type="checkbox" checked={compartido} onChange={(e) => setCompartido(e.target.checked)} disabled={saliendo} />
          Otras personas usan este dispositivo: borrar de aquí mi galería, «Mi marca» y mis claves propias
        </label>
        <div className="actions">
          <button className="btn ghost" onClick={onCancelar} disabled={saliendo}>
            Cancelar
          </button>
          <button className="btn" disabled={saliendo} onClick={() => (setSaliendo(true), onSalir(compartido))}>
            {saliendo ? "Cerrando…" : "Cerrar sesión"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Borrar mi cuenta ---------------- */

const PALABRA_BORRAR = "BORRAR"; // la misma que pide el servidor (lib/borrar-cuenta.ts)

// Dice con claridad qué se pierde y pide escribir BORRAR. No se puede deshacer.
function BorrarCuenta({
  cuenta,
  onCancelar,
  onBorrada,
}: {
  cuenta: CuentaConNegocio;
  onCancelar: () => void;
  onBorrada: (limpiarDispositivo: boolean) => void;
}) {
  const [palabra, setPalabra] = useState("");
  const [limpiar, setLimpiar] = useState(true);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState("");
  const otros = Math.max(0, (cuenta.equipo?.miembros ?? 1) - 1);
  const conTarjeta = cuenta.negocio.origen === "stripe";
  async function borrar() {
    setOcupado(true);
    setError("");
    const r = await api("/api/cuenta", "DELETE", { confirmacion: palabra.trim() });
    if (!r.ok) {
      setOcupado(false);
      return setError(String(r.data.error ?? "No se pudo borrar la cuenta. Intenta de nuevo."));
    }
    onBorrada(limpiar);
  }
  return (
    <div className="welcome-backdrop acct-capa" role="alertdialog" aria-modal="true" aria-label="Borrar mi cuenta">
      <div className="acct-caja">
        <button className="acct-cerrar" onClick={onCancelar} title="Cerrar" disabled={ocupado}>
          <X size={20} aria-hidden />
        </button>
        <h2>¿Borrar tu cuenta?</h2>
        <p>
          <strong>Esto no se puede deshacer.</strong>
        </p>
        {cuenta.esDueno ? (
          <ul className="acct-lista">
            <li>Se borra tu negocio en Studio: tu plan, tu saldo de paquetes y tus tomas de video con IA.</li>
            {conTarjeta && <li>Tu suscripción se cancela ahora mismo y no se te vuelve a cobrar. El tiempo que ya pagaste se pierde.</li>}
            {otros > 0 && <li>{otros === 1 ? "La otra persona de tu equipo pierde el acceso." : `Las otras ${otros} personas de tu equipo pierden el acceso.`}</li>}
            <li>Si vuelves a registrarte con este correo, empiezas de nuevo en el plan Gratis.</li>
            <li>Conservamos solo los registros de pagos que la ley pide guardar.</li>
          </ul>
        ) : (
          <ul className="acct-lista">
            <li>Sales del equipo y se borra tu acceso a Studio.</li>
            <li>El negocio y su plan siguen igual para los demás.</li>
          </ul>
        )}
        <label className="check">
          <input type="checkbox" checked={limpiar} onChange={(e) => setLimpiar(e.target.checked)} disabled={ocupado} />
          Borrar también de este dispositivo mi galería, «Mi marca» y mis claves propias
        </label>
        <label htmlFor="borrar-palabra">{`Para confirmar, escribe ${PALABRA_BORRAR}`}</label>
        <input
          id="borrar-palabra"
          value={palabra}
          onChange={(e) => setPalabra(e.target.value)}
          autoComplete="off"
          autoCapitalize="characters"
          disabled={ocupado}
        />
        {error && <div className="error">{error}</div>}
        <div className="actions">
          <button className="btn ghost" onClick={onCancelar} disabled={ocupado}>
            Cancelar
          </button>
          <button className="btn peligro" disabled={ocupado || palabra.trim() !== PALABRA_BORRAR} onClick={() => void borrar()}>
            {ocupado ? "Borrando…" : "Borrar mi cuenta"}
          </button>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Mi cuenta ---------------- */

const NOMBRE_PLAN: Record<string, string> = { prueba: "Prueba Pro", gratis: "Gratis", basico: "Básico", pro: "Pro", premium: "Premium" };
const NOMBRE_ESTADO: Record<string, string> = {
  prueba: "En prueba",
  activo: "Activa",
  pausado: "En pausa",
  gratis: "Activa",
  sin_plan: "Sin plan",
};
// «Se reinicia el 1 de diciembre»: el día 1 del mes siguiente, en la hora de Chicago
const fechaReinicio = new Intl.DateTimeFormat("es-MX", { timeZone: "America/Chicago", day: "numeric", month: "long" });
const CONTADORES: [keyof CuentaConNegocio["uso"], string][] = [
  ["textos", "Mensajes y textos"],
  ["imagenes", "Imágenes"],
  ["voces", "Voces"],
  ["subtitulos", "Subtítulos"],
  ["tomas_ia", "Tomas con IA"],
  ["minutos_nova", "Minutos de NOVA en vivo"],
];

export function MiCuenta({
  cuenta,
  fb,
  onCerrar,
  onRefrescar,
  onPlanes,
  onBorrada,
}: {
  cuenta: CuentaConNegocio;
  fb: FB;
  onCerrar: () => void;
  onRefrescar: () => Promise<void>;
  onPlanes: () => void;
  onBorrada: (limpiarDispositivo: boolean) => void; // la cuenta ya se borró: cerrar sesión (y limpiar el dispositivo)
}) {
  const [borrando, setBorrando] = useState(false); // diálogo «Borrar mi cuenta» abierto
  const [manual, setManual] = useState("");
  const [ocupado, setOcupado] = useState(false);
  const [invitado, setInvitado] = useState("");
  const [error, setError] = useState("");
  const [aviso, setAviso] = useState("");
  const [comprando, setComprando] = useState<"" | PaqueteId>("");
  const [errorPaquete, setErrorPaquete] = useState("");
  const [quitando, setQuitando] = useState<PersonaEquipo | null>(null); // a quién se pregunta si se quita
  const [errorQuitar, setErrorQuitar] = useState("");
  const [aTarjeta, setATarjeta] = useState(false); // pregunta «¿pasar a tarjeta?» abierta
  const [errorTarjeta, setErrorTarjeta] = useState("");
  const [desconectando, setDesconectando] = useState(false); // pregunta «¿desconectar Cloudflare?» abierta
  const [errorDesconectar, setErrorDesconectar] = useState("");
  const { negocio, efectivo, uso, limites, saldo, equipo } = cuenta;
  // Pagado a mano y con tiempo de sobra: puede poner su tarjeta y el primer cobro es al vencer lo pagado
  const pasarATarjeta = confirmacionPasarATarjeta(cuenta.pasarATarjeta);
  const planPro = esProOMas(efectivo.plan);
  // En Básico, si quedaron personas o invitaciones de cuando era Pro, el dueño todavía puede quitarlas
  const restosEnBasico =
    efectivo.plan === "basico" && !!equipo && (equipo.miembros > 1 || (equipo.invitaciones?.length ?? 0) > 0);

  async function comprar(id: PaqueteId) {
    setComprando(id);
    setErrorPaquete("");
    const fue = await irAStripe("/api/stripe/paquete", { paquete: id });
    if (fue !== true) {
      setErrorPaquete(fue);
      setComprando("");
    }
  }

  async function portal() {
    setOcupado(true);
    const fue = await abrirPortal();
    if (fue !== true) {
      setManual(fue);
      setOcupado(false);
    }
  }

  // Mismo plan que lo pagado a mano: el servidor pone la fecha del primer cobro (trial_end) en Stripe
  async function irATarjeta() {
    if (!negocio.plan) return;
    setOcupado(true);
    setErrorTarjeta("");
    const fue = await irAStripe("/api/stripe/checkout", { plan: negocio.plan });
    if (fue !== true) {
      setErrorTarjeta(fue);
      setOcupado(false);
    }
  }

  async function invitar(e: FormEvent) {
    e.preventDefault();
    setOcupado(true);
    setError("");
    setAviso("");
    const r = await api("/api/cuenta/invitar", "POST", { email: invitado.trim() });
    if (r.ok) {
      setAviso(`Invitación lista. Pídele a ${invitado.trim()} que entre a Studio con ese correo.`);
      setInvitado("");
      await onRefrescar();
    } else setError(errorDe(r));
    setOcupado(false);
  }

  async function cancelar(email: string) {
    setOcupado(true);
    setError("");
    setAviso("");
    const r = await api("/api/cuenta/invitar", "DELETE", { email });
    if (r.ok) await onRefrescar();
    else setError(errorDe(r));
    setOcupado(false);
  }

  async function quitar(p: PersonaEquipo) {
    setOcupado(true);
    setErrorQuitar("");
    const r = await api(`/api/cuenta/miembros/${encodeURIComponent(p.uid)}`, "DELETE");
    if (r.ok) {
      setQuitando(null);
      await onRefrescar();
    } else setErrorQuitar(errorDe(r));
    setOcupado(false);
  }

  async function desconectar() {
    setOcupado(true);
    setErrorDesconectar("");
    const r = await api("/api/cuenta/clave-ia", "DELETE");
    if (r.ok) {
      setDesconectando(false);
      await onRefrescar();
    } else setErrorDesconectar(errorDe(r));
    setOcupado(false);
  }

  return (
    <>
      <div className="welcome-backdrop acct-capa" role="dialog" aria-modal="true" aria-label="Mi cuenta">
        <div className="acct-caja acct-ancha">
          <button className="acct-cerrar" onClick={onCerrar} title="Cerrar">
            <X size={20} aria-hidden />
          </button>
          <h2>Mi cuenta</h2>
          <p className="acct-negocio" data-no-translate>
            {negocio.nombre}
          </p>
          <p className="muted" data-no-translate>
            {cuenta.usuario.email}
          </p>
          <div className="acct-fila">
            <span>
              Plan: <strong>{efectivo.plan ? NOMBRE_PLAN[efectivo.plan] : "Sin plan"}</strong>
            </span>
            <span className={`acct-estado ${efectivo.estado === "gratis" ? "activo" : efectivo.estado}`}>{NOMBRE_ESTADO[efectivo.estado]}</span>
          </div>
          {efectivo.plan === "gratis" && (
            <p className="muted">
              En el plan Gratis los editores y tu galería siguen abiertos, y la IA trabaja con tu propia cuenta de Cloudflare.{" "}
              <span className="solo-web">Con un plan de pago usas la de Studio, sin configurar nada.</span>
            </p>
          )}

          <h3 className="acct-sub">Uso del mes</h3>
          <ul className="acct-uso">
            {CONTADORES.map(([c, nombre]) => {
              const tope = limites[c];
              const usado = uso[c] ?? 0;
              const extra = saldo[c] ?? 0;
              // Barra de vida: llena al empezar el mes, baja con lo gastado; cuenta también lo comprado en paquetes
              const vida = barraDeVida(tope, usado, extra);
              return (
                <li key={c}>
                  <span>{nombre}</span>
                  {tope > 0 ? (
                    <>
                      {/* Un solo texto, para que el traductor lo reconozca completo (lib/locales/en.ts) */}
                      <span>{extra > 0 ? `Te quedan ${vida.quedan}` : `Te quedan ${vida.quedan} de ${vida.total} este mes`}</span>
                      <div className={`bar vida vida-${vida.nivel}`} role="img" aria-label={`${Math.round(vida.pct)} %`}>
                        <div style={{ width: `${vida.pct}%` }} />
                      </div>
                    </>
                  ) : efectivo.plan === "gratis" && c !== "tomas_ia" && c !== "minutos_nova" ? (
                    // Gratis: sin cupo de Studio; estas funciones van con la cuenta de Cloudflare del cliente
                    <span className="muted">{cuenta.iaPropia?.legible ? "Con tu cuenta de Cloudflare, sin límite" : "Con tu cuenta de Cloudflare"}</span>
                  ) : (
                    <span className="muted">No incluido</span>
                  )}
                  {extra > 0 && (
                    <span className="acct-saldo">{tope > 0 ? `${vida.delMes} del mes + ${extra} de paquete` : `+${extra} de paquete`}</span>
                  )}
                  {c === "tomas_ia" && (tope > 0 || extra > 0) && <span className="muted">{`Hasta ${cuenta.tomasPorDia} por día`}</span>}
                </li>
              );
            })}
          </ul>
          <p className="muted">
            Se reinicia el <span data-no-translate>{fechaReinicio.format(cuenta.reinicio)}</span>
          </p>

          <SoloPlay />
          <div className="acct-acciones solo-web">
            {efectivo.plan !== "premium" && (
              <button className="btn small" onClick={onPlanes}>
                {esPlanPago(efectivo.plan) ? "Mejorar mi plan" : "Elegir plan"}
              </button>
            )}
            {cuenta.esDueno && negocio.stripe?.customerId && (efectivo.estado === "activo" || efectivo.estado === "pausado") && (
              <button className="btn ghost small" disabled={ocupado} onClick={portal}>
                Administrar suscripción
              </button>
            )}
            {pasarATarjeta && (
              <button className="btn ghost small" disabled={ocupado} onClick={() => (setErrorTarjeta(""), setATarjeta(true))}>
                Pasar a tarjeta
              </button>
            )}
          </div>
          {manual && (
            <>
              <div className="notice solo-web">{manual}</div>
              <PagoManual />
            </>
          )}

          {cuenta.esDueno && cuenta.paquetes.length > 0 && (
            <div className="solo-web">
              <h3 className="acct-sub">Paquetes extra</h3>
              <p className="muted">Se pagan una sola vez y no vencen. Se usan cuando se acaba lo incluido en el mes.</p>
              <div className="acct-acciones col acct-paquetes">
                {cuenta.paquetes.map((p) => (
                  <button key={p.id} className="btn ghost" disabled={!!comprando} onClick={() => void comprar(p.id)}>
                    {comprando === p.id ? "Abriendo…" : textoPaquete(p.id, p.monto, p.contenido)}
                  </button>
                ))}
              </div>
              {errorPaquete && <div className="error">{errorPaquete}</div>}
            </div>
          )}

          <CloudflareCuenta
            iaPropia={cuenta.iaPropia}
            esDueno={cuenta.esDueno}
            titulo={(t) => <h3 className="acct-sub">{t}</h3>}
            acciones={
              <button
                className="btn ghost small"
                disabled={ocupado}
                onClick={() => (setErrorDesconectar(""), setDesconectando(true))}
              >
                Desconectar
              </button>
            }
          />

          {cuenta.esDueno && equipo && (planPro || restosEnBasico) && (
            <>
              <h3 className="acct-sub">Mi equipo</h3>
              {planPro ? (
                <p className="muted">
                  Personas en tu equipo: <strong data-no-translate>{equipo.miembros}</strong>. El plan Pro permite hasta 3 personas, contando las invitaciones.
                </p>
              ) : (
                <p className="notice">Tu plan Básico es para 1 persona: tu equipo no puede usar Studio hasta que pases a Pro.</p>
              )}
              {equipo.personas && equipo.personas.length > 0 && (
                <ul className="acct-invitaciones">
                  {equipo.personas.map((p) => (
                    <li key={p.uid}>
                      <span>
                        {p.email ? <span data-no-translate>{p.email}</span> : <span>Persona sin correo</span>}
                        {p.esDueno && (
                          <>
                            {" · "}
                            <span>Dueño</span>
                          </>
                        )}
                      </span>
                      {!p.esDueno && (
                        <button
                          className="btn ghost small"
                          disabled={ocupado}
                          onClick={() => (setErrorQuitar(""), setQuitando(p))}
                        >
                          Quitar
                        </button>
                      )}
                    </li>
                  ))}
                </ul>
              )}
              {planPro && (
                <form className="acct-invitar" onSubmit={invitar}>
                  <input
                    type="email"
                    required
                    value={invitado}
                    onChange={(e) => setInvitado(e.target.value)}
                    placeholder="correo@ejemplo.com"
                    aria-label="Correo de la persona"
                  />
                  <button className="btn small" type="submit" disabled={ocupado || !invitado.trim()}>
                    Invitar
                  </button>
                </form>
              )}
              {equipo.invitaciones && equipo.invitaciones.length > 0 && (
                <ul className="acct-invitaciones">
                  {equipo.invitaciones.map((e) => (
                    <li key={e}>
                      <span data-no-translate>{e}</span>
                      <span className="muted">Pendiente</span>
                      <button className="btn ghost small" disabled={ocupado} onClick={() => cancelar(e)}>
                        Cancelar
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
          {error && <div className="error">{error}</div>}
          {aviso && <div className="ok">{aviso}</div>}

          <div className="acct-acciones acct-pie">
            {cuenta.esAdmin && (
              <a className="btn ghost small" href="/admin">
                <Shield size={15} aria-hidden /> Panel de administrador
              </a>
            )}
            <button className="btn ghost small" onClick={() => fb.salir()}>
              <LogOut size={15} aria-hidden /> Cerrar sesión
            </button>
            <EnlacesLegales />
          </div>
          {!cuenta.esAdmin && (
            <div className="acct-acciones acct-pie">
              <button className="acct-link acct-peligro" onClick={() => setBorrando(true)}>
                Borrar mi cuenta
              </button>
            </div>
          )}
        </div>
      </div>
      {borrando && <BorrarCuenta cuenta={cuenta} onCancelar={() => setBorrando(false)} onBorrada={onBorrada} />}
      {aTarjeta && pasarATarjeta && (
        <Confirmar
          etiqueta="Pasar a pago con tarjeta"
          boton={ocupado ? "Abriendo…" : pasarATarjeta.boton}
          ocupado={ocupado}
          error={errorTarjeta}
          onSi={() => void irATarjeta()}
          onNo={() => (setATarjeta(false), setErrorTarjeta(""))}
        >
          {pasarATarjeta.mensaje}
        </Confirmar>
      )}
      {desconectando && (
        <Confirmar
          etiqueta="Desconectar Cloudflare"
          boton={ocupado ? "Desconectando…" : "Sí, desconectar"}
          ocupado={ocupado}
          error={errorDesconectar}
          onSi={() => void desconectar()}
          onNo={() => (setDesconectando(false), setErrorDesconectar(""))}
        >
          ¿Desconectar tu cuenta de Cloudflare? Studio volverá a usar la IA de InnovationTECH con los límites de tu plan.
        </Confirmar>
      )}
      {quitando && (
        <Confirmar
          etiqueta="Quitar del equipo"
          boton={ocupado ? "Quitando…" : "Sí, quitar"}
          ocupado={ocupado}
          error={errorQuitar}
          onSi={() => void quitar(quitando)}
          onNo={() => (setQuitando(null), setErrorQuitar(""))}
        >
          ¿Quitar a{" "}
          {quitando.email ? <span data-no-translate>{quitando.email}</span> : <span>esta persona</span>} del equipo? Ya no
          podrá usar Studio con tu cuenta.
        </Confirmar>
      )}
    </>
  );
}
