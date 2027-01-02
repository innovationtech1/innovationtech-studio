// Reglas de planes: qué herramientas y cuántos usos mensuales tiene cada plan,
// y si un negocio puede usar la plataforma ahora mismo.
// Son funciones "puras": no leen ni guardan nada, solo calculan. Por eso
// son fáciles de probar.

// «gratis»: el plan sin costo en el que queda una cuenta cuando termina su prueba y no ha contratado.
export type Plan = "prueba" | "gratis" | "basico" | "pro" | "premium";
// Los planes que se pagan cada mes, del más chico al más grande
export type PlanPago = "basico" | "pro" | "premium";
export const PLANES_PAGO: PlanPago[] = ["basico", "pro", "premium"];
export const esPlanPago = (p: unknown): p is PlanPago => p === "basico" || p === "pro" || p === "premium";
// Pro o más: lo que antes era «solo Pro» (equipo, voz en off, galería en la nube…) también viene en Premium
export const esProOMas = (p: unknown): boolean => p === "pro" || p === "premium";
// Qué tan alto es un plan (para saber si un cambio es subir o bajar)
export const nivelDePlan = (p: unknown): number => (p === "premium" ? 3 : p === "pro" ? 2 : p === "basico" ? 1 : 0);

export type Herramienta =
  | "textos"
  | "asistente"
  | "imagenes"
  | "editor_imagenes"
  | "planeacion"
  | "musica"
  | "reels"
  | "editor_video"
  | "voz"
  | "subtitulos"
  | "video_ia";

// Cosas que se cuentan por mes.
// minutos_nova: minutos de plática de voz con NOVA en vivo (cuesta por minuto: micrófono y cámara)
export type Contador = "textos" | "imagenes" | "voces" | "subtitulos" | "tomas_ia" | "minutos_nova";
export const CONTADORES: Contador[] = ["textos", "imagenes", "voces", "subtitulos", "tomas_ia", "minutos_nova"];

// Usos extra comprados (saldo de paquetes). Solo aparecen los contadores con saldo.
export type Saldo = Partial<Record<Contador, number>>;

// Paquetes prepagados que se compran una sola vez.
export type PaqueteId = "creativo" | "voz" | "video";
export const PAQUETES: PaqueteId[] = ["creativo", "voz", "video"];

// Video con IA (tomas de 5 s generadas en fal.ai). Todo editable en la configuración.
export type NivelModelo = "demo" | "estandar";
// resolucion: la que se le pide al modelo (si el modelo la acepta); cambia el precio por segundo.
export type ModeloVideo = { id: string; centavosPorSegundo: number; resolucion?: string };
export type ConfigVideoIa = {
  modelos: Record<NivelModelo, ModeloVideo>;
  segundosToma: number;
  topeDiarioCentavos: number; // tope de gasto de todo Studio por día (hora de Chicago)
  tomasPorNegocioDia: number; // lo más que un solo cliente puede generar en un día (para que no gaste lo de todos)
  umbralDemo: number; // la prueba se pausa al llegar a esta parte del tope (0.8 = 80%)
  simultaneos: number; // trabajos al mismo tiempo en fal.ai
  minutosAtorado: number;
  maxIntentos: number;
};

export type PaqueteConfig = {
  monto: number; // USD
  contenido: Saldo; // lo que suma el paquete
  planes: PlanPago[]; // planes que pueden comprarlo
  stripePriceId?: string;
};

export type PlanesConfig = {
  precios: Record<PlanPago, { monto: number; stripePriceId?: string }>;
  herramientas: Record<Plan, Herramienta[]>;
  limitesMes: Record<Plan, Record<Contador, number>>;
  paquetes: Record<PaqueteId, PaqueteConfig>;
  personas: Record<PlanPago, number>;
  pruebaMinutos: number;
  videoIa: ConfigVideoIa;
  // Cobrar el impuesto sobre ventas con Stripe Tax. Apagado hasta tener el permiso de impuestos
  // y Stripe Tax configurado; se enciende en el panel de administrador.
  impuestos: boolean;
};

const BASE: Herramienta[] = [
  "textos",
  "asistente",
  "imagenes",
  "editor_imagenes",
  "planeacion",
  "musica",
];
const AVANZADAS: Herramienta[] = ["reels", "editor_video", "voz", "subtitulos"];

export const DEFAULT_CONFIG: PlanesConfig = {
  precios: { basico: { monto: 19 }, pro: { monto: 39 }, premium: { monto: 79 } }, // USD al mes
  herramientas: {
    prueba: [...BASE, ...AVANZADAS, "video_ia"],
    // Gratis: todo lo que corre en el aparato. La IA va con la cuenta de Cloudflare del propio cliente
    // (lo revisa el guardián, lib/account.ts); las tomas de video con IA no entran.
    gratis: [...BASE, ...AVANZADAS],
    basico: [...BASE, "video_ia"],
    pro: [...BASE, ...AVANZADAS, "video_ia"],
    premium: [...BASE, ...AVANZADAS, "video_ia"],
  },
  limitesMes: {
    // La prueba dura días (7, 15 o 30): alcanza para probar todo; las tomas con IA quedan bajas porque cuestan
    // minutos_nova: 15 (antes 5): sacar el primer video platicando con NOVA toma más de 5 minutos (decisión de Hector, 1 ene 2027)
    prueba: { textos: 100, imagenes: 30, voces: 15, subtitulos: 15, tomas_ia: 2, minutos_nova: 15 },
    // Gratis: lo único que corre por cuenta de InnovationTECH son unos minutos de NOVA en vivo. Lo demás va en 0:
    // no hay cupo de Studio, se usa con la cuenta de Cloudflare del cliente (y con cuenta propia no se cuenta).
    gratis: { textos: 0, imagenes: 0, voces: 0, subtitulos: 0, tomas_ia: 0, minutos_nova: 5 },
    basico: { textos: 1000, imagenes: 300, voces: 0, subtitulos: 0, tomas_ia: 0, minutos_nova: 60 },
    pro: { textos: 3000, imagenes: 1000, voces: 250, subtitulos: 250, tomas_ia: 20, minutos_nova: 300 },
    // Premium (1 ene 2027, decisión de Hector): el doble de Pro y 150 tomas con IA. En el peor caso (el cliente
    // gasta todo) cuesta unos $64 de los $79: tomas $30, NOVA en vivo $13.80, Cloudflare ~$17.80, Stripe $2.59.
    premium: { textos: 6000, imagenes: 2000, voces: 500, subtitulos: 500, tomas_ia: 150, minutos_nova: 600 },
  },
  paquetes: {
    creativo: { monto: 5, contenido: { textos: 500, imagenes: 150 }, planes: ["basico", "pro", "premium"] },
    voz: { monto: 9, contenido: { voces: 100, subtitulos: 100 }, planes: ["pro", "premium"] },
    video: { monto: 15, contenido: { tomas_ia: 20 }, planes: ["basico", "pro", "premium"] },
  },
  personas: { basico: 1, pro: 3, premium: 6 },
  pruebaMinutos: 10,
  impuestos: false,
  videoIa: {
    modelos: {
      // MiniMax H3 Max Turbo en fal.ai: $0.025/s a 480P y $0.04/s a 768P (precio normal desde el 16 nov 2026)
      demo: { id: "minimax/h3-max-turbo/image-to-video", centavosPorSegundo: 2.5, resolucion: "480P" },
      estandar: { id: "minimax/h3-max-turbo/image-to-video", centavosPorSegundo: 4, resolucion: "768P" },
    },
    segundosToma: 5,
    topeDiarioCentavos: 3000, // $30 al día ≈ 150 tomas; se cambia en el panel de administrador
    tomasPorNegocioDia: 20,
    umbralDemo: 0.8,
    simultaneos: 3,
    minutosAtorado: 15,
    maxIntentos: 2,
  },
};

// Fechas en milisegundos.
export type Negocio = {
  id: string;
  nombre: string;
  duenoUid: string;
  miembros: string[];
  plan: PlanPago | null;
  estado: "prueba" | "activo" | "pausado";
  // La pausó el administrador a mano (no Stripe por falta de pago): esa pausa sí bloquea la cuenta
  pausadoPorAdmin?: boolean;
  // Cuándo pagó la prueba de $4.99 (ms). Es un solo pago y una sola prueba por cuenta.
  pruebaPagada?: number;
  // Mes (AAAA-MM, hora de Texas) en que subió de plan y se le sumó lo del plan anterior: una vez por mes
  subioDePlan?: string;
  pruebaHasta?: number;
  origen: "stripe" | "manual" | null;
  pagadoHasta?: number;
  paquetes?: Saldo; // saldo de paquetes comprados
  stripe?: {
    customerId?: string;
    subscriptionId?: string;
    status?: string;
    priceId?: string;
    ultimoEvento?: number; // reloj de los avisos de suscripción (ms)
    ultimaFactura?: number; // reloj de los avisos de factura (ms)
    checkoutPendiente?: string; // id de la última sesión de pago abierta (para no cobrar dos veces)
    livemode?: boolean; // true = cobro real; false = modo de prueba de Stripe (tarjetas de prueba)
    finPeriodo?: number; // fin del mes ya pagado con tarjeta (ms), de items.data[0].current_period_end
    // La suscripción volvió a renovar (cancel_at_period_end: false) con un pago a mano pendiente: revisar
    renovoConManual?: boolean;
  };
  // De tarjeta a pago a mano: cuando termine el mes pagado con tarjeta (aviso de suscripción
  // borrada), el negocio pasa a pago a mano con este plan hasta esta fecha (ms).
  manualSiguiente?: { plan: PlanPago; hasta: number };
  // Cuenta de Cloudflare propia del negocio. Solo datos para mostrar: la clave va cifrada aparte
  // (colección claves_ia); aquí nunca el token ni el Account ID completo.
  iaPropia?: { cuentaFin: string; conectada: number };
  creado: number;
  actualizado: number;
};

// Campos que se pueden borrar del negocio: en los cambios, null quiere decir «borrar el campo».
// (En los demás campos null es un valor normal, p. ej. plan: null.)
export const CAMPOS_BORRABLES = ["manualSiguiente", "iaPropia"] as const;
type Borrable = (typeof CAMPOS_BORRABLES)[number];

// Cambios para guardar en un negocio (como Partial<Negocio>, pero null borra los campos borrables).
export type CambiosNegocio = Omit<Partial<Negocio>, Borrable> & { [K in Borrable]?: Negocio[K] | null };

// Aplica los cambios a una copia del negocio (así lo hace la base en memoria y las pruebas).
export function aplicarCambios(n: Negocio, c: CambiosNegocio): Negocio {
  const r = { ...n, ...c } as Record<string, unknown>;
  for (const k of CAMPOS_BORRABLES) if (r[k] === null) delete r[k];
  return r as Negocio;
}

export type Efectivo = {
  // «gratis»: sin prueba vigente ni plan pagado. La cuenta no se bloquea: sigue en el plan Gratis.
  // «sin_plan» ya solo queda para datos incompletos (un negocio activo sin plan guardado).
  estado: "prueba" | "activo" | "pausado" | "sin_plan" | "gratis";
  plan: Plan | null;
  // Está en Gratis porque dejó de pagar su plan (no porque terminó su prueba): se le ofrece pagar para volver a su plan
  debePago?: true;
};

export type OpcionesEfectivo = {
  // Modo de las claves de Stripe que usa el servidor ahora (true = reales). Si se pasa, una
  // suscripción guardada del otro modo no cuenta: hay que pagar de nuevo en el modo actual.
  stripeLive?: boolean;
};

// Estado real del negocio en este momento. El orden de las reglas importa.
export function estadoEfectivo(n: Negocio, ahora: number, opts: OpcionesEfectivo = {}): Efectivo {
  // Quien deja de pagar no se queda sin nada: pasa al plan Gratis y puede volver a pagar cuando quiera.
  // (1 ene 2027, decisión de Hector: una cuenta sin pago quedaba «en pausa», sin acceso a nada y con el botón de borrarla.)
  const SIN_PAGO: Efectivo = { estado: "gratis", plan: "gratis", debePago: true };
  const alDiaStripe = n.stripe?.status === "active" || n.stripe?.status === "trialing";
  const pagoAManoVigente = n.pagadoHasta !== undefined && n.pagadoHasta > ahora;
  const sinPago = n.origen === "manual" ? !pagoAManoVigente : n.origen === "stripe" ? !alDiaStripe && !pagoAManoVigente : false;

  // 1) Pausado: si lo pausó el administrador (o su pago está al día y aun así está en pausa), la pausa manda sobre
  // todo lo demás. Si la pausa solo viene de no haber pagado (así lo marca Stripe), es Gratis.
  if (n.estado === "pausado") return n.pausadoPorAdmin || !sinPago ? { estado: "pausado", plan: n.plan } : SIN_PAGO;

  // 2) Prueba: vigente o vencida.
  if (n.estado === "prueba") {
    // Prueba vencida: pasa sola al plan Gratis, sin bloquear la cuenta.
    if (n.pruebaHasta !== undefined && ahora > n.pruebaHasta) {
      return { estado: "gratis", plan: "gratis" };
    }
    return { estado: "prueba", plan: "prueba" };
  }

  // 3) Pago manual vencido.
  if (n.origen === "manual" && n.pagadoHasta !== undefined && ahora > n.pagadoHasta) {
    return SIN_PAGO;
  }

  // 4) Suscripción de Stripe: solo "active" y "trialing" cuentan como al día.
  if (n.origen === "stripe") {
    // Una suscripción del otro modo (p. ej. pagada con tarjeta de prueba) no da plan de pago: queda en Gratis
    const guardado = n.stripe?.livemode;
    if (opts.stripeLive !== undefined && guardado !== undefined && guardado !== opts.stripeLive) {
      return { estado: "gratis", plan: "gratis" };
    }
    const ok = n.stripe?.status === "active" || n.stripe?.status === "trialing";
    if (ok) return { estado: "activo", plan: n.plan };
    // Lo pagado a mano sigue cubriendo hasta su fecha aunque ya haya pasado a tarjeta
    // (p. ej. status todavía sin llegar después del Checkout, o canceló la prueba).
    if (n.pagadoHasta !== undefined && n.pagadoHasta > ahora) return { estado: "activo", plan: n.plan };
    return SIN_PAGO;
  }

  // 5) En cualquier otro caso, el estado guardado.
  return { estado: n.estado, plan: n.plan };
}

// Margen mínimo para pasar de pago a mano a tarjeta: con menos, mejor esperar a que venza.
// Stripe exige que trial_end quede al menos 48 h después según su propio reloj y después de
// nuestras llamadas, así que se piden 10 minutos de más.
export const VENTANA_PASAR_A_TARJETA = 48 * 60 * 60 * 1000;
export const MARGEN_RELOJ_STRIPE = 10 * 60 * 1000;

// Suscripciones de Stripe que todavía pueden cobrar: no se debe abrir otra encima.
export const SUSCRIPCION_VIVA: ReadonlySet<string> = new Set(["active", "trialing", "past_due", "unpaid", "paused"]);

// ¿Queda tiempo para que Stripe acepte la prueba (trial_end) hasta que vence lo pagado en efectivo?
export function quedaMargenParaTarjeta(pagadoHasta: number, ahora: number): boolean {
  return pagadoHasta - ahora >= VENTANA_PASAR_A_TARJETA + MARGEN_RELOJ_STRIPE;
}

// ¿Lo pagado en efectivo sigue cubriendo y no hay una suscripción que cobre?
// (pago a mano, o ya pasó a tarjeta pero la suscripción no sigue viva, p. ej. canceló la prueba).
// Con tarjeta se mira el status guardado; pagarPlan además le pregunta a Stripe.
export function cubiertoPorEfectivo(n: Negocio, ahora: number): boolean {
  if (n.pagadoHasta === undefined || n.pagadoHasta <= ahora) return false;
  if (n.origen === "manual") return true;
  return n.origen === "stripe" && !SUSCRIPCION_VIVA.has(n.stripe?.status ?? "");
}

// ¿Puede el negocio pasar (o volver) a tarjeta ahora? El primer cobro sería al vencer lo pagado.
export function pasarATarjetaDisponible(n: Negocio, ahora: number): boolean {
  return (
    cubiertoPorEfectivo(n, ahora) &&
    n.estado !== "pausado" &&
    n.pagadoHasta !== undefined &&
    quedaMargenParaTarjeta(n.pagadoHasta, ahora)
  );
}

export function puedeUsar(cfg: PlanesConfig, plan: Plan, h: Herramienta): boolean {
  return cfg.herramientas[plan].includes(h);
}

export function limiteMes(cfg: PlanesConfig, plan: Plan, c: Contador): number {
  return cfg.limitesMes[plan][c];
}

export function esPaquete(x: unknown): x is PaqueteId {
  return x === "creativo" || x === "voz" || x === "video";
}

// Modelo de video según el plan: la prueba usa el económico.
// Desde el 7 dic 2026 la prueba gratis usa la misma calidad que los planes de pago (768P): la primera
// toma que ve un cliente es la que lo convence. El nivel «demo» se conserva en la configuración por si
// más adelante se quiere una prueba más barata; hoy ningún plan lo usa.
export function modeloDePlan(_plan: Plan): NivelModelo {
  return "estandar";
}

// Lugar en la fila: 1 = Pro con lo incluido en el mes, 2 = con saldo de paquete, 3 = prueba.
export function prioridadToma(plan: Plan, usaSaldo: boolean): 1 | 2 | 3 {
  if (plan === "prueba" || plan === "gratis") return 3;
  return plan === "pro" && !usaSaldo ? 1 : 2;
}

// Lo que cuesta una toma (centavos de dólar), para el control de gasto.
export function costoTomaCentavos(cfg: PlanesConfig, nivel: NivelModelo): number {
  return Math.round(cfg.videoIa.modelos[nivel].centavosPorSegundo * cfg.videoIa.segundosToma);
}

// El movimiento que pide el cliente, parejo para comparar (caché): minúsculas, espacios simples, máx. 300.
export function normalizarMovimiento(s: string): string {
  return s.toLowerCase().replace(/\s+/g, " ").trim().slice(0, 300).trim();
}

// Reparte `unidades` entre lo que queda del mes y el saldo de paquetes (primero el mes).
// Devuelve null si no alcanza. Si el admin bajó el tope y ya se pasó, el mes aporta 0.
export function repartirReserva(
  usadoMes: number,
  tope: number,
  saldo: number,
  unidades: number,
): { delMes: number; delSaldo: number } | null {
  const quedaMes = Math.max(0, tope - usadoMes);
  const delMes = Math.min(quedaMes, unidades);
  const delSaldo = unidades - delMes;
  if (delSaldo > saldo) return null;
  return { delMes, delSaldo };
}

// Una cantidad guardada (p. ej. el saldo en Firestore) como entero seguro: 0 o más.
// Un texto con número ("100") se acepta; cualquier otra cosa (vacío, NaN, negativo) cuenta como 0.
export function cantidadSegura(v: unknown): number {
  const n = typeof v === "number" ? v : typeof v === "string" && v.trim() !== "" ? Number(v) : Number.NaN;
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0;
}

// Suma (signo 1) o resta (signo -1) un saldo. Nunca baja de 0 y quita los contadores en 0.
export function sumarSaldo(saldo: Saldo | undefined, mas: Saldo, signo: 1 | -1): Saldo {
  const r: Saldo = { ...saldo };
  for (const [k, v] of Object.entries(mas) as [Contador, unknown][]) {
    const nuevo = Math.max(0, cantidadSegura(r[k]) + signo * cantidadSegura(v));
    if (nuevo > 0) r[k] = nuevo;
    else delete r[k];
  }
  return r;
}

// Mes de los contadores (AAAA-MM) en la hora de Chicago.
// La prueba de Studio se paga una sola vez (1 ene 2027, decisión de Hector: ya no hay prueba gratis).
export const PRUEBA_CENTAVOS = 499;
export const PRUEBA_PRECIO = "4.99";

// Los minutos de NOVA en vivo del plan Gratis son una sola vez, no cada mes: se cuentan en un «mes» fijo
// que nunca se reinicia. Todo lo demás se cuenta por mes de Texas.
export const MES_GRATIS = "gratis";
export function mesDeUso(plan: Plan, contador: Contador, ahora: number): string {
  return plan === "gratis" && contador === "minutos_nova" ? MES_GRATIS : mesChicago(ahora);
}

export function mesChicago(ahora: number): string {
  return diaChicago(ahora).slice(0, 7);
}

// Busca el instante en que en Chicago el reloj marca exactamente esa hora, ese día.
// Chicago va 5 h (verano) o 6 h (invierno) detrás de UTC: se prueba cuál coincide.
// Se comparan las partes (año, mes, día, hora…) y no el texto, que depende de cómo se formatea.
// Devuelve NaN si ninguna coincide (p. ej. una hora que no existe por el cambio de horario).
export function instanteChicago(y: number, mes: number, d: number, h: number, min: number, s: number): number {
  const base = Date.UTC(y, mes - 1, d, h, min, s);
  const reloj = new Intl.DateTimeFormat("en-US", {
    timeZone: "America/Chicago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hourCycle: "h23",
  });
  const dos = (n: number) => String(n).padStart(2, "0");
  const esperado = {
    year: String(y),
    month: dos(mes),
    day: dos(d),
    hour: dos(h),
    minute: dos(min),
    second: dos(s),
  };
  for (const horas of [5, 6]) {
    const t = base + horas * 3600_000;
    const p = Object.fromEntries(reloj.formatToParts(t).map((x) => [x.type, x.value]));
    if (Object.entries(esperado).every(([k, v]) => p[k] === v)) return t;
  }
  return Number.NaN;
}

// Medianoche de Chicago del día 1 del mes siguiente (cuando se reinician los contadores), en ms.
export function inicioMesSiguienteChicago(ahora: number): number {
  const [y, m] = mesChicago(ahora).split("-").map(Number);
  return m === 12 ? instanteChicago(y + 1, 1, 1, 0, 0, 0) : instanteChicago(y, m + 1, 1, 0, 0, 0);
}

// Día de los contadores (AAAA-MM-DD) en la hora de Chicago.
// Se arma con las partes (año, mes, día) para no depender de cómo se escribe la fecha.
const formatoDia = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Chicago",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});
export function diaChicago(ahora: number): string {
  const p = Object.fromEntries(formatoDia.formatToParts(ahora).map((x) => [x.type, x.value]));
  return `${p.year}-${p.month}-${p.day}`;
}

// Mezcla un paquete: monto y precio de Stripe pueden cambiar; `contenido` y `planes`
// solo se toman de lo guardado si vienen completos, si no se queda el valor por defecto.
// Una configuración guardada antes de que existiera Premium no lo trae: Premium puede comprar lo mismo que Pro
const conPremium = (planes: PlanPago[]): PlanPago[] => (planes.includes("pro") && !planes.includes("premium") ? [...planes, "premium"] : planes);

function mezclarPaquete(d: PaqueteConfig, g: Partial<PaqueteConfig> | undefined): PaqueteConfig {
  const contenidoCompleto = g?.contenido && Object.keys(d.contenido).every((k) => k in g.contenido!);
  return {
    ...d,
    ...g,
    contenido: { ...(contenidoCompleto ? g!.contenido : d.contenido) },
    planes: conPremium([...(Array.isArray(g?.planes) && g.planes.length > 0 ? g.planes : d.planes)]),
  };
}

// Pone lo guardado encima de DEFAULT_CONFIG; lo que falte se queda con el valor por defecto.
// Siempre arma un objeto nuevo, para que nadie modifique DEFAULT_CONFIG por accidente.
export function mezclarConfig(g: Partial<PlanesConfig> | null | undefined): PlanesConfig {
  const guardada = g ?? {};
  const d = DEFAULT_CONFIG;
  return {
    precios: {
      basico: { ...d.precios.basico, ...guardada.precios?.basico },
      pro: { ...d.precios.pro, ...guardada.precios?.pro },
      premium: { ...d.precios.premium, ...guardada.precios?.premium },
    },
    herramientas: {
      prueba: [...(guardada.herramientas?.prueba ?? d.herramientas.prueba)],
      gratis: [...(guardada.herramientas?.gratis ?? d.herramientas.gratis)],
      basico: [...(guardada.herramientas?.basico ?? d.herramientas.basico)],
      pro: [...(guardada.herramientas?.pro ?? d.herramientas.pro)],
      premium: [...(guardada.herramientas?.premium ?? d.herramientas.premium)],
    },
    limitesMes: {
      prueba: { ...d.limitesMes.prueba, ...guardada.limitesMes?.prueba },
      gratis: { ...d.limitesMes.gratis, ...guardada.limitesMes?.gratis },
      basico: { ...d.limitesMes.basico, ...guardada.limitesMes?.basico },
      pro: { ...d.limitesMes.pro, ...guardada.limitesMes?.pro },
      premium: { ...d.limitesMes.premium, ...guardada.limitesMes?.premium },
    },
    paquetes: {
      creativo: mezclarPaquete(d.paquetes.creativo, guardada.paquetes?.creativo),
      voz: mezclarPaquete(d.paquetes.voz, guardada.paquetes?.voz),
      video: mezclarPaquete(d.paquetes.video, guardada.paquetes?.video),
    },
    personas: { ...d.personas, ...guardada.personas },
    pruebaMinutos: guardada.pruebaMinutos ?? d.pruebaMinutos,
    impuestos: guardada.impuestos === true,
    videoIa: {
      ...d.videoIa,
      ...guardada.videoIa,
      modelos: {
        demo: { ...d.videoIa.modelos.demo, ...guardada.videoIa?.modelos?.demo },
        estandar: { ...d.videoIa.modelos.estandar, ...guardada.videoIa?.modelos?.estandar },
      },
    },
  };
}
