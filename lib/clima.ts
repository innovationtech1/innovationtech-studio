// El clima para NOVA: lo da el Servicio Meteorológico de EE. UU. (api.weather.gov), que es gratis, no pide clave
// y se puede usar en un producto de paga. Solo cubre Estados Unidos y sus territorios.
// Dos pasos: el punto (coordenadas → oficina y rejilla) y de ahí el pronóstico por hora, el del día y los avisos.
// Todo recibe `fetch` inyectado para poder probarlo; nunca lanza: devuelve { ok: false, error }.

const API = "https://api.weather.gov";
// El servicio pide que cada aplicación se identifique con un contacto
const AGENTE = "InnovationTECH Studio (studio.innovationtechone.com, hectordehoyos@innovationtechone.com)";
const ESPERA_MS = 8000;

export type Coordenadas = { lat: number; lon: number };

export type Clima = {
  ok: true;
  lugar: string; // «San Antonio, TX»
  ahora: { temperatura_f: number; temperatura_c: number; cielo: string; viento?: string; lluvia_pct?: number; humedad_pct?: number };
  proximas_horas: { hora: string; temperatura_f: number; cielo: string; lluvia_pct?: number }[];
  pronostico: { cuando: string; temperatura_f: number; resumen: string }[];
  avisos: string[];
  fuente: string;
};
export type SinClima = { ok: false; error: string; fueraDeCobertura?: boolean };

// Coordenadas válidas, con 4 decimales (el servicio redirige si llevan más). null si no sirven.
export function limpiarCoordenadas(lat: unknown, lon: unknown): Coordenadas | null {
  const a = typeof lat === "string" && lat.trim() ? Number(lat) : lat;
  const o = typeof lon === "string" && lon.trim() ? Number(lon) : lon;
  if (typeof a !== "number" || typeof o !== "number" || !Number.isFinite(a) || !Number.isFinite(o)) return null;
  if (a < -90 || a > 90 || o < -180 || o > 180) return null;
  const r = (n: number) => Math.round(n * 10000) / 10000;
  return { lat: r(a), lon: r(o) };
}

export const aCelsius = (f: number): number => Math.round(((f - 32) * 5) / 9);

type Periodo = {
  name?: unknown;
  startTime?: unknown;
  temperature?: unknown;
  temperatureUnit?: unknown;
  shortForecast?: unknown;
  detailedForecast?: unknown;
  windSpeed?: unknown;
  windDirection?: unknown;
  probabilityOfPrecipitation?: { value?: unknown } | null;
  relativeHumidity?: { value?: unknown } | null;
};

const texto = (x: unknown, max = 200): string => (typeof x === "string" ? x.replace(/\s+/g, " ").trim().slice(0, max) : "");
const numero = (x: unknown): number | undefined => (typeof x === "number" && Number.isFinite(x) ? x : undefined);
// La temperatura del periodo, siempre en °F (el servicio casi siempre la da así)
const gradosF = (p: Periodo): number | undefined => {
  const t = numero(p.temperature);
  if (t === undefined) return undefined;
  return p.temperatureUnit === "C" ? Math.round((t * 9) / 5 + 32) : Math.round(t);
};
const periodos = (x: unknown): Periodo[] => {
  const p = (x as { properties?: { periods?: unknown } } | null)?.properties?.periods;
  return Array.isArray(p) ? (p as Periodo[]) : [];
};

// Arma la respuesta corta que NOVA lee: lo de ahora, las próximas horas, hoy y mañana, y los avisos vigentes.
export function resumirClima(o: { punto: unknown; porHora: unknown; porDia?: unknown; avisos?: unknown }): Clima | SinClima {
  const horas = periodos(o.porHora);
  const primera = horas[0];
  const f = primera ? gradosF(primera) : undefined;
  if (!primera || f === undefined) return { ok: false, error: "El servicio del clima no dio el pronóstico de este lugar." };

  const rel = (o.punto as { properties?: { relativeLocation?: { properties?: { city?: unknown; state?: unknown } } } } | null)?.properties?.relativeLocation?.properties;
  const lugar = [texto(rel?.city, 60), texto(rel?.state, 20)].filter(Boolean).join(", ");
  const viento = [texto(primera.windSpeed, 30), texto(primera.windDirection, 10)].filter(Boolean).join(" ");
  const lluvia = numero(primera.probabilityOfPrecipitation?.value);
  const humedad = numero(primera.relativeHumidity?.value);

  // Cada 3 horas, las siguientes 4 marcas (unas 12 horas)
  const proximas_horas = [3, 6, 9, 12].flatMap((i) => {
    const p = horas[i];
    const t = p ? gradosF(p) : undefined;
    if (!p || t === undefined) return [];
    const ll = numero(p.probabilityOfPrecipitation?.value);
    return [{ hora: texto(p.startTime, 40), temperatura_f: t, cielo: texto(p.shortForecast, 80), ...(ll !== undefined ? { lluvia_pct: ll } : {}) }];
  });
  const pronostico = periodos(o.porDia)
    .slice(0, 4)
    .flatMap((p) => {
      const t = gradosF(p);
      return t === undefined ? [] : [{ cuando: texto(p.name, 40), temperatura_f: t, resumen: texto(p.detailedForecast, 260) || texto(p.shortForecast, 80) }];
    });
  const rasgos = (o.avisos as { features?: unknown } | null)?.features;
  const avisos = (Array.isArray(rasgos) ? rasgos : [])
    .map((x) => texto((x as { properties?: { headline?: unknown; event?: unknown } })?.properties?.headline, 220) || texto((x as { properties?: { event?: unknown } })?.properties?.event, 80))
    .filter(Boolean)
    .slice(0, 3);

  return {
    ok: true,
    lugar: lugar || "tu zona",
    ahora: { temperatura_f: f, temperatura_c: aCelsius(f), cielo: texto(primera.shortForecast, 80), ...(viento ? { viento } : {}), ...(lluvia !== undefined ? { lluvia_pct: lluvia } : {}), ...(humedad !== undefined ? { humedad_pct: humedad } : {}) },
    proximas_horas,
    pronostico,
    avisos,
    fuente: "Servicio Meteorológico Nacional de EE. UU. (weather.gov)",
  };
}

type Pedir = (url: string, init?: RequestInit) => Promise<Response>;

async function pedirJson(pedir: Pedir, url: string): Promise<{ status: number; datos: unknown }> {
  const res = await pedir(url, { headers: { "User-Agent": AGENTE, Accept: "application/geo+json" }, signal: AbortSignal.timeout(ESPERA_MS) });
  return { status: res.status, datos: res.ok ? await res.json().catch(() => null) : null };
}

// El servicio solo acepta direcciones suyas: lo que venga en la respuesta del punto no se sigue a otro sitio
const esDelServicio = (x: unknown): x is string => typeof x === "string" && x.startsWith(`${API}/gridpoints/`);

// El clima de unas coordenadas. Nunca lanza.
export async function darClima(c: Coordenadas, deps: { fetch?: Pedir } = {}): Promise<Clima | SinClima> {
  const pedir = deps.fetch ?? fetch;
  try {
    const punto = await pedirJson(pedir, `${API}/points/${c.lat},${c.lon}`);
    // 404: el punto queda fuera de Estados Unidos
    if (punto.status === 404) return { ok: false, fueraDeCobertura: true, error: "Por ahora el clima solo está disponible para lugares de Estados Unidos." };
    const p = (punto.datos as { properties?: { forecast?: unknown; forecastHourly?: unknown } } | null)?.properties;
    if (!p || !esDelServicio(p.forecastHourly)) return { ok: false, error: "El servicio del clima no respondió. Intenta de nuevo en un momento." };

    // El pronóstico por hora es lo indispensable; el del día y los avisos suman si llegan
    const [porHora, porDia, avisos] = await Promise.all([
      pedirJson(pedir, p.forecastHourly),
      esDelServicio(p.forecast) ? pedirJson(pedir, p.forecast).catch(() => null) : null,
      pedirJson(pedir, `${API}/alerts/active?point=${c.lat},${c.lon}`).catch(() => null),
    ]);
    if (!porHora.datos) return { ok: false, error: "El servicio del clima no respondió. Intenta de nuevo en un momento." };
    return resumirClima({ punto: punto.datos, porHora: porHora.datos, porDia: porDia?.datos, avisos: avisos?.datos });
  } catch {
    return { ok: false, error: "No se pudo consultar el clima. Intenta de nuevo en un momento." };
  }
}
