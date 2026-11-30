// Avisos al teléfono, del lado del navegador: pedir permiso, apuntar este aparato y quitarlo.
export type EstadoAvisos = "sin-soporte" | "iphone-sin-instalar" | "bloqueado" | "apagado" | "encendido";

const puede = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

function esIphoneSinInstalar(): boolean {
  const ua = navigator.userAgent;
  const ios = /iPad|iPhone|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
  const instalada = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return ios && !instalada;
}

async function registro(): Promise<ServiceWorkerRegistration | null> {
  // `ready` no termina nunca si el service worker no se registró: se espera a lo más 4 segundos
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), 4000))]);
}

const enviar = (metodo: "POST" | "DELETE", cuerpo: unknown) =>
  fetch("/api/avisos", { method: metodo, headers: { "Content-Type": "application/json" }, body: JSON.stringify(cuerpo) }).then((r) => r.ok).catch(() => false);

function aBytes(base64url: string): Uint8Array<ArrayBuffer> {
  const b = atob(base64url.replace(/-/g, "+").replace(/_/g, "/"));
  const bytes = new Uint8Array(new ArrayBuffer(b.length));
  for (let i = 0; i < b.length; i++) bytes[i] = b.charCodeAt(i);
  return bytes;
}

/** Cómo están los avisos en este aparato. Si ya estaban encendidos, lo vuelve a apuntar en silencio. */
export async function estadoAvisos(): Promise<EstadoAvisos> {
  if (!puede()) return typeof window !== "undefined" && esIphoneSinInstalar() ? "iphone-sin-instalar" : "sin-soporte";
  if (Notification.permission === "denied") return "bloqueado";
  const reg = await registro();
  const sub = reg ? await reg.pushManager.getSubscription().catch(() => null) : null;
  if (Notification.permission === "granted" && sub) {
    void enviar("POST", sub.toJSON());
    return "encendido";
  }
  return "apagado";
}

/** Pide permiso y apunta este aparato. Debe llamarse directo desde un toque. */
export async function activarAvisos(): Promise<EstadoAvisos | "error"> {
  if (!puede()) return "sin-soporte";
  const permiso = await Notification.requestPermission();
  if (permiso !== "granted") return permiso === "denied" ? "bloqueado" : "apagado";
  try {
    const reg = await registro();
    if (!reg) return "error";
    const r = await fetch("/api/avisos");
    const clave = r.ok ? ((await r.json()) as { clave?: string }).clave : "";
    if (!clave) return "error";
    const pedir = () => reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: aBytes(clave) });
    const sub = await pedir().catch(async () => {
      // Una suscripción vieja con otra llave estorba: se quita y se pide de nuevo
      await (await reg.pushManager.getSubscription())?.unsubscribe();
      return pedir();
    });
    return (await enviar("POST", sub.toJSON())) ? "encendido" : "error";
  } catch {
    return "error";
  }
}

export async function apagarAvisos(): Promise<EstadoAvisos> {
  const reg = puede() ? await registro() : null;
  const sub = reg ? await reg.pushManager.getSubscription().catch(() => null) : null;
  if (sub) {
    await enviar("DELETE", { endpoint: sub.endpoint });
    await sub.unsubscribe().catch(() => {});
  }
  return "apagado";
}
