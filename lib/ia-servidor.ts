// La IA de texto gratis de Cloudflare, llamada con las credenciales del servidor
// (CF_ACCOUNT_ID y CF_API_TOKEN). La usan NOVA en «Sugerencias y ayuda» y «Ideas más pedidas».
export function iaTexto(o: { maxTokens: number; temperatura: number; espera?: number }) {
  return async ({ system, user }: { system: string; user: string }): Promise<string> => {
    const cuenta = process.env.CF_ACCOUNT_ID;
    const token = process.env.CF_API_TOKEN;
    if (!cuenta || !token) throw new Error("Falta la IA de texto en el servidor.");
    const res = await fetch(`https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(cuenta)}/ai/run/@cf/meta/llama-3.3-70b-instruct-fp8-fast`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ messages: [{ role: "system", content: system }, { role: "user", content: user }], max_tokens: o.maxTokens, temperature: o.temperatura }),
      signal: AbortSignal.timeout(o.espera ?? 45_000),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok || data?.success === false) throw new Error(`Cloudflare respondió ${res.status}`);
    const r = data?.result ?? {};
    const texto = (typeof r.response === "string" && r.response) || r.choices?.[0]?.message?.content || (r.response && typeof r.response === "object" ? JSON.stringify(r.response) : "");
    if (!texto) throw new Error("La IA no devolvió texto.");
    return texto;
  };
}
