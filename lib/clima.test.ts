import { test } from "node:test";
import assert from "node:assert/strict";
import { aCelsius, darClima, limpiarCoordenadas, resumirClima } from "./clima";

const PUNTO = {
  properties: {
    forecast: "https://api.weather.gov/gridpoints/EWX/126,54/forecast",
    forecastHourly: "https://api.weather.gov/gridpoints/EWX/126,54/forecast/hourly",
    relativeLocation: { properties: { city: "San Antonio", state: "TX" } },
  },
};
const hora = (i: number, t: number, cielo = "Sunny", lluvia: number | null = 10) => ({
  startTime: `2026-12-17T${String(i).padStart(2, "0")}:00:00-06:00`,
  temperature: t,
  temperatureUnit: "F",
  shortForecast: cielo,
  windSpeed: "10 mph",
  windDirection: "SE",
  probabilityOfPrecipitation: { value: lluvia },
  relativeHumidity: { value: 55 },
});
const POR_HORA = { properties: { periods: Array.from({ length: 14 }, (_, i) => hora(i, 60 + i)) } };
const POR_DIA = { properties: { periods: [{ name: "Tonight", temperature: 48, temperatureUnit: "F", shortForecast: "Clear", detailedForecast: "Clear, with a low around 48." }, { name: "Friday", temperature: 72, temperatureUnit: "F", shortForecast: "Sunny", detailedForecast: "" }] } };
const AVISOS = { features: [{ properties: { event: "Wind Advisory", headline: "Wind Advisory issued December 17 until 6 PM" } }] };

const servicio = (o: { punto?: number; hora?: number; sinDia?: boolean } = {}) => {
  const urls: string[] = [];
  const agentes: string[] = [];
  const f = async (url: string, init?: RequestInit) => {
    urls.push(url);
    agentes.push(String((init?.headers as Record<string, string>)?.["User-Agent"] ?? ""));
    const json = (datos: unknown, status = 200) => new Response(JSON.stringify(datos), { status, headers: { "content-type": "application/json" } });
    if (url.includes("/points/")) return json(PUNTO, o.punto ?? 200);
    if (url.endsWith("/forecast/hourly")) return json(POR_HORA, o.hora ?? 200);
    if (url.endsWith("/forecast")) return o.sinDia ? json({}, 500) : json(POR_DIA);
    if (url.includes("/alerts/active")) return json(AVISOS);
    return json({}, 404);
  };
  return { f, urls, agentes };
};

test("limpiarCoordenadas: números o textos válidos, a 4 decimales; lo demás, null", () => {
  assert.deepEqual(limpiarCoordenadas(29.424122, -98.493628), { lat: 29.4241, lon: -98.4936 });
  assert.deepEqual(limpiarCoordenadas("29.42", "-98.49"), { lat: 29.42, lon: -98.49 });
  for (const [a, o] of [[91, 0], [0, 181], [NaN, 1], ["", ""], [null, undefined], ["abc", "1"]] as [unknown, unknown][]) assert.equal(limpiarCoordenadas(a, o), null);
});

test("aCelsius redondea", () => {
  assert.equal(aCelsius(32), 0);
  assert.equal(aCelsius(77), 25);
  assert.equal(aCelsius(60), 16);
});

test("resumirClima: lo de ahora, las próximas horas, el pronóstico y los avisos", () => {
  const r = resumirClima({ punto: PUNTO, porHora: POR_HORA, porDia: POR_DIA, avisos: AVISOS });
  assert.ok(r.ok);
  assert.equal(r.lugar, "San Antonio, TX");
  assert.deepEqual(r.ahora, { temperatura_f: 60, temperatura_c: 16, cielo: "Sunny", viento: "10 mph SE", lluvia_pct: 10, humedad_pct: 55 });
  assert.deepEqual(r.proximas_horas.map((h) => h.temperatura_f), [63, 66, 69, 72]);
  assert.deepEqual(r.pronostico, [{ cuando: "Tonight", temperatura_f: 48, resumen: "Clear, with a low around 48." }, { cuando: "Friday", temperatura_f: 72, resumen: "Sunny" }]);
  assert.deepEqual(r.avisos, ["Wind Advisory issued December 17 until 6 PM"]);
});

test("resumirClima: tolera datos que faltan y grados Celsius; sin pronóstico por hora no hay clima", () => {
  const r = resumirClima({ punto: {}, porHora: { properties: { periods: [{ temperature: 20, temperatureUnit: "C", shortForecast: "Cloudy", probabilityOfPrecipitation: { value: null } }] } } });
  assert.ok(r.ok);
  assert.equal(r.lugar, "tu zona");
  assert.deepEqual(r.ahora, { temperatura_f: 68, temperatura_c: 20, cielo: "Cloudy" });
  assert.deepEqual([r.proximas_horas, r.pronostico, r.avisos], [[], [], []]);
  assert.equal(resumirClima({ punto: PUNTO, porHora: {} }).ok, false);
  assert.equal(resumirClima({ punto: PUNTO, porHora: null }).ok, false);
});

test("darClima: pide el punto y luego sus pronósticos, identificándose", async () => {
  const s = servicio();
  const r = await darClima({ lat: 29.4241, lon: -98.4936 }, { fetch: s.f });
  assert.ok(r.ok);
  assert.equal(r.lugar, "San Antonio, TX");
  assert.equal(s.urls[0], "https://api.weather.gov/points/29.4241,-98.4936");
  assert.ok(s.urls.includes("https://api.weather.gov/alerts/active?point=29.4241,-98.4936"));
  assert.ok(s.agentes.every((a) => a.includes("InnovationTECH Studio")));
});

test("darClima: fuera de Estados Unidos lo dice claro; si falla lo secundario, el clima sale igual; nunca lanza", async () => {
  const fuera = await darClima({ lat: 19.43, lon: -99.13 }, { fetch: servicio({ punto: 404 }).f });
  assert.deepEqual([fuera.ok, !fuera.ok && fuera.fueraDeCobertura], [false, true]);
  const sinDia = await darClima({ lat: 29.42, lon: -98.49 }, { fetch: servicio({ sinDia: true }).f });
  assert.ok(sinDia.ok);
  assert.deepEqual(sinDia.pronostico, []);
  assert.equal((await darClima({ lat: 29.42, lon: -98.49 }, { fetch: servicio({ hora: 503 }).f })).ok, false);
  const caido = await darClima({ lat: 29.42, lon: -98.49 }, { fetch: async () => { throw new Error("red"); } });
  assert.equal(caido.ok, false);
});

test("darClima: no sigue direcciones que no sean del servicio", async () => {
  const urls: string[] = [];
  const r = await darClima({ lat: 1, lon: 1 }, {
    fetch: async (url) => {
      urls.push(url);
      return new Response(JSON.stringify({ properties: { forecastHourly: "https://otro-sitio.example/x" } }), { status: 200 });
    },
  });
  assert.equal(r.ok, false);
  assert.equal(urls.length, 1);
});
