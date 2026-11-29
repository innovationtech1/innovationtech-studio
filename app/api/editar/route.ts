import { jsonAcceso, requireAccess } from "@/lib/account";
import { clavePropiaCF, getCreds, refund } from "@/lib/cf-auth";
import { cloudflareImage, isFlagged } from "@/lib/cloudflare";
import { costoEnImagenes, entradaFal, imagenDeFal, instruccionEdicion, validarEdicion } from "@/lib/editar-ia";
import { bajarImagenFal, correrFal, falConfigurado } from "@/lib/fal";
import { jsonError } from "@/lib/replicate";

export const maxDuration = 60;
export const dynamic = "force-dynamic";

const MODELO_EDITAR = "@cf/black-forest-labs/flux-2-klein-4b";
const BLOQUEADA = "El filtro de seguridad bloqueó este cambio. Prueba pidiéndolo de otra forma.";
const NO_PUDE = "No pude editar la foto en este momento.";

// «Editar con IA»: recibe la foto (achicada) y el pedido con palabras, y devuelve la foto editada.
// Edición rápida: Cloudflare, 1 imagen del plan. Edición fina (2 imágenes) y mejorar la calidad (1): fal.
// Si no sale, lo contado se devuelve. La foto no se guarda.
export async function POST(req: Request) {
  const cuerpo = await req.json().catch(() => null);
  const v = validarEdicion(cuerpo);
  if (!v.ok) return Response.json({ error: v.error, ...(v.codigo ? { codigo: v.codigo } : {}) }, { status: 400 });
  const respuesta = (url: string) => Response.json({ url, tipo: v.plan.tipo, motor: v.motor, ...(v.plan.formato ? { formato: v.plan.formato } : {}) });

  if (v.motor !== "rapida") {
    // fal lo paga InnovationTECH: siempre se cuenta, y solo con cuenta (sin cuentas no hay a quién contarle).
    if (!falConfigurado()) return Response.json({ error: "Esta función todavía no está disponible.", codigo: "SIN_FAL" }, { status: 503 });
    const acceso = await requireAccess(req, { herramienta: "imagenes", contador: "imagenes", unidades: costoEnImagenes(v.motor), clavePropia: false });
    if (!acceso.ok) return jsonAcceso(acceso);
    if (!acceso.negocio) return Response.json({ error: "Esta función necesita una cuenta de Studio.", codigo: "SIN_FAL" }, { status: 503 });
    try {
      const { modelo, input } = entradaFal(v, Number((cuerpo as { ancho?: unknown }).ancho), Number((cuerpo as { alto?: unknown }).alto));
      const imagen = imagenDeFal(await correrFal(modelo, input));
      if (imagen && "bloqueada" in imagen) {
        await acceso.devolver();
        return Response.json({ error: BLOQUEADA }, { status: 422 });
      }
      if (!imagen) throw new Error("fal respondió sin imagen");
      return respuesta(await bajarImagenFal(imagen.url));
    } catch (e) {
      await acceso.devolver();
      console.error(`Editar con IA (${v.motor}): ${(e as Error).message}`); // el mensaje de fal nunca trae la clave
      return Response.json({ error: NO_PUDE }, { status: 502 });
    }
  }

  const acceso = await requireAccess(req, { herramienta: "imagenes", contador: "imagenes", clavePropia: clavePropiaCF(req), cloudflare: true });
  if (!acceso.ok) return jsonAcceso(acceso);
  const c = getCreds(req, "image", 1, acceso.cfGuardada);
  if ("error" in c) {
    await acceso.devolver();
    return jsonError(c.error, c.status);
  }

  try {
    const url = await cloudflareImage({
      accountId: c.accountId,
      token: c.token,
      model: MODELO_EDITAR,
      refModel: MODELO_EDITAR,
      prompt: instruccionEdicion(v.plan.tipo, v.pedido),
      aspectRatio: "1:1",
      references: [v.foto],
      size: [v.plan.ancho, v.plan.alto],
    });
    return respuesta(url);
  } catch (e) {
    if (c.demo) refund(req, "image");
    await acceso.devolver();
    const msg = (e as Error).message || "";
    return Response.json({ error: isFlagged(msg) ? BLOQUEADA : NO_PUDE }, { status: isFlagged(msg) ? 422 : 502 });
  }
}
