// El envío real de las notificaciones (protocolo Web Push, gratis). Solo corre en el servidor.
import webpush from "web-push";
import type { AccountStore } from "./account-store";
import { avisarPorMensaje, clavesPush, type Mandar } from "./avisos-api";
import { CONTACTO_LEGAL } from "./legal";
import type { MensajeSoporte } from "./soporte";

const generar = () => {
  const k = webpush.generateVAPIDKeys();
  return { publica: k.publicKey, privada: k.privateKey };
};

/** La llave pública que el navegador necesita para aceptar avisos de Studio. */
export const clavePublica = async (store: AccountStore) => (await clavesPush(store, generar)).publica;

/** Avisa de un mensaje del chat. Nunca lanza error y espera a lo más 6 segundos. */
export async function avisar(store: AccountStore, m: MensajeSoporte, negocio: string): Promise<void> {
  const trabajo = (async () => {
    const claves = await clavesPush(store, generar);
    const mandar: Mandar = async (s, carga) => {
      try {
        const r = await webpush.sendNotification({ endpoint: s.endpoint, keys: { p256dh: s.p256dh, auth: s.auth } }, carga, {
          vapidDetails: { subject: `mailto:${CONTACTO_LEGAL}`, publicKey: claves.publica, privateKey: claves.privada },
          TTL: 60 * 60 * 24,
          urgency: "high",
          timeout: 5000,
        });
        return r.statusCode;
      } catch (e) {
        return (e as { statusCode?: number }).statusCode ?? 0;
      }
    };
    await avisarPorMensaje(store, mandar, m, negocio);
  })().catch(() => {});
  await Promise.race([trabajo, new Promise((r) => setTimeout(r, 6000))]);
}
