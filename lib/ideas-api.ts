// «Ideas más pedidas» del panel de administrador: listar, agrupar con NOVA y marcar cuál se construye.
// Recibe el almacén y la IA por parámetro para poder probarlo sin red.
import type { AccountStore } from "./account-store";
import { esCorreoAdmin } from "./account-api";
import { LOTE_IDEAS, abiertas, aplicarAgrupacion, continuaciones, encargoDe, leerAgrupacion, negociosDe, ordenarIdeas, promptAgrupar, sumarContinuaciones, validarMarca, type EstadoIdea, type Idea, type Pendiente } from "./ideas";
import type { Quien } from "./soporte-api";

type Falla = { ok: false; status: number; error: string };
const SIN_PERMISO: Falla = { ok: false, status: 403, error: "No tienes permiso para el panel de administrador." };

/** La IA de texto: recibe las instrucciones y los mensajes, devuelve lo que contestó. */
export type IaTexto = (p: { system: string; user: string }) => Promise<string>;

export type Cita = { negocio: string; texto: string; fecha: number };
export type IdeaVista = { id: string; titulo: string; resumen: string; estado: EstadoIdea; negocios: number; mensajes: number; actualizada: number; citas: Cita[]; encargo: string; porNova: boolean };

async function estado(store: AccountStore) {
  const [ideas, escritas, hilos] = await Promise.all([store.ideasListar(), store.soporteIdeasEscritas(), store.soporteHilos()]);
  const acomodados = new Set(ideas.flatMap((i) => i.apoyos.map((a) => a.mensajeId)));
  const pendientes: Pendiente[] = escritas.filter((m) => !acomodados.has(m.id) && m.texto.trim()).map((m) => ({ id: m.id, negocioId: m.negocioId, texto: m.texto }));
  return { ideas, escritas, hilos, pendientes };
}

export async function listarIdeas(store: AccountStore, q: Quien): Promise<{ ok: true; ideas: IdeaVista[]; pendientes: number } | Falla> {
  if (!esCorreoAdmin(q.email, q.emailVerified)) return SIN_PERMISO;
  const { ideas, escritas, hilos, pendientes } = await estado(store);
  const porId = new Map(escritas.map((m) => [m.id, m]));
  const nombre = new Map(hilos.map((h) => [h.negocioId, h.negocio]));
  const vista = ordenarIdeas(ideas).map((i): IdeaVista => {
    const citas = i.apoyos.flatMap((a) => {
      const m = porId.get(a.mensajeId);
      return m ? [{ negocio: nombre.get(a.negocioId) || "Negocio", texto: m.texto, fecha: m.fecha }] : [];
    });
    return { id: i.id, titulo: i.titulo, resumen: i.resumen, estado: i.estado, negocios: negociosDe(i), mensajes: i.apoyos.length, actualizada: i.actualizada, citas, encargo: encargoDe(i, citas.map((c) => c.texto)), porNova: !!i.porNova };
  });
  return { ok: true, ideas: vista, pendientes: pendientes.length };
}

/** NOVA lee las ideas nuevas (hasta LOTE_IDEAS por vez) y las acomoda. Si la IA falla, nada cambia. */
export async function agruparIdeas(store: AccountStore, q: Quien, ia: IaTexto, ahora: number = Date.now()): Promise<{ ok: true; acomodadas: number; faltan: number } | Falla> {
  if (!esCorreoAdmin(q.email, q.emailVerified)) return SIN_PERMISO;
  const { ideas, pendientes } = await estado(store);
  if (!pendientes.length) return { ok: true, acomodadas: 0, faltan: 0 };

  // Lo que el cliente contestó a una pregunta de NOVA es parte de su idea original, no otra idea
  const raizDe = new Map<string, string>();
  for (const negocioId of new Set(pendientes.map((p) => p.negocioId))) for (const [id, raiz] of continuaciones(await store.soporteMensajes(negocioId))) raizDe.set(id, raiz);
  const anotados = new Set(ideas.flatMap((i) => i.apoyos.map((a) => a.mensajeId)));
  const esPendiente = new Set(pendientes.map((p) => p.id));
  const respuestas = pendientes.filter((p) => raizDe.has(p.id) && (anotados.has(raizDe.get(p.id)!) || esPendiente.has(raizDe.get(p.id)!))).map((p) => ({ ...p, raizId: raizDe.get(p.id)! }));
  const deRespuesta = new Set(respuestas.map((r) => r.id));

  // A la IA va cada idea completa: el mensaje original con lo que el cliente explicó después
  const lote = pendientes.filter((p) => !deRespuesta.has(p.id)).slice(0, LOTE_IDEAS);
  const completos = lote.map((p) => ({ ...p, texto: [p.texto, ...respuestas.filter((r) => r.raizId === p.id).map((r) => r.texto)].join(" — ") }));
  let despues = ideas;
  if (lote.length) {
    const visibles = abiertas(ideas);
    let texto: string;
    try {
      texto = await ia(promptAgrupar(visibles, completos));
    } catch {
      return { ok: false, status: 502, error: "NOVA no pudo leer las ideas ahora. Intenta de nuevo en un momento." };
    }
    despues = aplicarAgrupacion(ideas, lote, leerAgrupacion(texto, lote.length, visibles.length), ahora, () => crypto.randomUUID());
  }
  despues = sumarContinuaciones(despues, respuestas, ahora);
  const antes = new Map(ideas.map((i) => [i.id, i]));
  const cambiadas = despues.filter((i) => antes.get(i.id)?.apoyos.length !== i.apoyos.length);
  await store.ideasGuardar(cambiadas);
  const acomodados = new Set(cambiadas.flatMap((i) => i.apoyos.map((a) => a.mensajeId)));
  const hechas = pendientes.filter((p) => acomodados.has(p.id)).length;
  return { ok: true, acomodadas: hechas, faltan: pendientes.length - hechas };
}

export async function marcarIdea(store: AccountStore, q: Quien, cuerpo: unknown, ahora: number = Date.now()): Promise<{ ok: true; idea: Idea } | Falla> {
  if (!esCorreoAdmin(q.email, q.emailVerified)) return SIN_PERMISO;
  const v = validarMarca(cuerpo);
  if (!v.ok) return { ok: false, status: 400, error: v.error };
  const i = (await store.ideasListar()).find((x) => x.id === v.id);
  if (!i) return { ok: false, status: 404, error: "Esa idea ya no existe." };
  const { porNova: _porNova, ...resto } = i;
  const idea = { ...resto, estado: v.estado, actualizada: ahora };
  await store.ideasGuardar([idea]);
  return { ok: true, idea };
}
