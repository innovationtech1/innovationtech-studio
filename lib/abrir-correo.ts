// «Abrir mi correo»: a dónde mandar a la persona para que vea el correo de confirmación, según su proveedor.
// null si no se reconoce (entonces solo se le dice que lo busque en su correo).

export type Bandeja = { nombre: string; url: string };

export function bandejaDe(correo: string): Bandeja | null {
  const limpio = correo.trim().toLowerCase();
  const dominio = limpio.split("@")[1] ?? "";
  if (!dominio || !limpio.includes("@")) return null;
  if (dominio === "gmail.com" || dominio === "googlemail.com") {
    // Abre Gmail en la cuenta correcta (sin el «+algo» del correo) y busca el mensaje de Studio, también en Spam
    const cuenta = limpio.replace(/\+[^@]*@/, "@");
    return { nombre: "Gmail", url: `https://mail.google.com/mail/u/?authuser=${encodeURIComponent(cuenta)}#search/${encodeURIComponent("in:anywhere newer_than:1d Studio")}` };
  }
  if (/^(outlook|hotmail|live|msn)\./.test(dominio)) return { nombre: "Outlook", url: "https://outlook.live.com/mail/0/" };
  if (/^(yahoo|ymail)\./.test(dominio)) return { nombre: "Yahoo Mail", url: "https://mail.yahoo.com/" };
  if (dominio === "icloud.com" || dominio === "me.com" || dominio === "mac.com") return { nombre: "iCloud Mail", url: "https://www.icloud.com/mail" };
  return null;
}
