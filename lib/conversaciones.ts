// «Mis conversaciones» de NOVA: reglas para la lista (grupos por fecha, búsqueda, resumen) y para el borrado
// automático. Todo aquí es puro: la pantalla está en app/mis-conversaciones.tsx.

export type ConversacionMinima = { id: string; title: string; updated: number; messages: { role: string; content: string }[] };

// Cada cuántos días se borran solas. 0 = nunca (así empieza: nadie pierde conversaciones sin haberlo elegido).
export const DIAS_BORRADO = [0, 7, 15, 30] as const;
export type DiasBorrado = (typeof DIAS_BORRADO)[number];
export const esDiasBorrado = (n: unknown): n is DiasBorrado => DIAS_BORRADO.includes(n as DiasBorrado);

const DIA = 24 * 60 * 60 * 1000;

// Quita las conversaciones que llevan más de `dias` sin tocarse. La que está abierta nunca se borra sola.
// Devuelve la MISMA lista si no hay nada que quitar (para no guardar de más).
export function sinVencidas<T extends { id: string; updated: number }>(todas: T[], dias: number, ahora: number, abierta = ""): T[] {
  if (!esDiasBorrado(dias) || dias === 0) return todas;
  const limite = ahora - dias * DIA;
  const quedan = todas.filter((c) => c.id === abierta || c.updated >= limite);
  return quedan.length === todas.length ? todas : quedan;
}

export type Grupo = "Hoy" | "Ayer" | "Esta semana" | "Este mes" | "Antes";
const GRUPOS: Grupo[] = ["Hoy", "Ayer", "Esta semana", "Este mes", "Antes"];

const inicioDelDia = (t: number) => {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
};

export function grupoDe(actualizada: number, ahora: number): Grupo {
  const hoy = inicioDelDia(ahora);
  if (actualizada >= hoy) return "Hoy";
  if (actualizada >= hoy - DIA) return "Ayer";
  if (actualizada >= hoy - 6 * DIA) return "Esta semana";
  if (actualizada >= hoy - 29 * DIA) return "Este mes";
  return "Antes";
}

// La lista en grupos por fecha (solo los que tienen algo), de la más nueva a la más vieja
export function porGrupos<T extends { updated: number }>(lista: T[], ahora: number): { grupo: Grupo; items: T[] }[] {
  const orden = [...lista].sort((a, b) => b.updated - a.updated);
  return GRUPOS.map((grupo) => ({ grupo, items: orden.filter((c) => grupoDe(c.updated, ahora) === grupo) })).filter((g) => g.items.length > 0);
}

const sinAcentos = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();

// Busca en el título y en lo que se dijo; sin texto devuelve todo
export function buscar<T extends ConversacionMinima>(lista: T[], texto: string): T[] {
  const q = sinAcentos(texto.trim());
  if (!q) return lista;
  return lista.filter((c) => sinAcentos(c.title).includes(q) || c.messages.some((m) => sinAcentos(m.content).includes(q)));
}

// Un renglón de lo último que se dijo, para reconocer la conversación de un vistazo
export function resumenDe(c: ConversacionMinima, max = 90): string {
  const ultimo = [...c.messages].reverse().find((m) => m.content.trim());
  const t = (ultimo?.content ?? "").replace(/\s+/g, " ").trim();
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

export function textoDeBorrado(dias: DiasBorrado): string {
  return dias === 0 ? "No borrar" : `A los ${dias} días`;
}
