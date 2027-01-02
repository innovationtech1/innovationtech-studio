import { PRUEBA_PRECIO } from "./plans";

// Plan Gratis: solo se platica con NOVA. Cuando la persona le pide un video o una imagen, NOVA no se queda callada:
// se lo dice claro y le ofrece la prueba de un solo pago o un plan. `conCuentaPropia`: conectó su Cloudflare (ahí sí crea).
export type AvisoGratis = { paraNova: string; enPantalla: string };

export function avisoGratis(plan: string | null | undefined, conCuentaPropia: boolean, que: "video" | "imagen", yaProbo = false): AvisoGratis | null {
  if (plan !== "gratis" || conCuentaPropia) return null;
  const cosa = que === "video" ? "videos" : "imágenes";
  const oferta = yaProbo ? "elige un plan" : `prueba Studio completo por $${PRUEBA_PRECIO} (un solo pago, no se renueva) o elige un plan`;
  return {
    enPantalla: `En el plan Gratis puedes platicar con NOVA, pero no crear ${cosa}. Para crearlos, ${oferta}.`,
    paraNova:
      `NO se creó nada: esta cuenta está en el plan Gratis, que solo incluye platicar contigo; no incluye crear ${cosa}. ` +
      `Díselo ahora, claro y amable, en una o dos frases: que en el plan Gratis no se pueden crear ${cosa} y que para crearlos puede ` +
      (yaProbo ? "elegir un plan (Básico, Pro o Premium) en «Planes»." : `tomar la prueba de $${PRUEBA_PRECIO}, que es un solo pago y no se renueva, o elegir un plan en «Planes».`) +
      " No digas que lo estás creando ni que estará listo, y no vuelvas a intentarlo hasta que tenga la prueba o un plan.",
  };
}
