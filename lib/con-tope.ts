// Un paso que nunca termina deja a la persona mirando «Generando…» para siempre. Con tope, a lo más espera `ms`
// y falla con un mensaje claro, para que lo que sigue (el video) pueda continuar o avisar.
export function conTope<T>(tarea: Promise<T>, ms: number, mensaje: string): Promise<T> {
  let reloj: ReturnType<typeof setTimeout>;
  const tope = new Promise<never>((_, rechazar) => (reloj = setTimeout(() => rechazar(new Error(mensaje)), ms)));
  return Promise.race([tarea, tope]).finally(() => clearTimeout(reloj));
}
