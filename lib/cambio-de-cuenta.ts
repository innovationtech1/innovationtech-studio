// Dos cuentas en el mismo aparato: lo que una persona escribió (borradores, guiones, conversaciones con NOVA) no debe
// aparecerle a la otra. Al entrar con una cuenta distinta a la última, lo escrito se guarda aparte con la cuenta que
// salió y se trae lo que la cuenta que entra había dejado. No se borra nada: al volver a la primera cuenta, ahí sigue.
// Los ajustes del aparato (voz de NOVA, tamaños, pestaña…) y la Galería no se tocan.

// Lo que es «contenido de la persona» entre lo que Studio recuerda en el aparato (claves de lib/persist.ts)
export const CLAVES_DE_CONTENIDO = [
  "chat:conversaciones",
  "chat:actual",
  "chat:borrador",
  "guiado:texto",
  "reel:guion",
  "reel:negocio",
  "reel:cta",
  "reel:tomas-pendientes",
  "reel:cancion-propia",
  "reel:voz-archivo",
  "texto:resultado",
  "texto:prompt",
  "imagen:prompt",
  "carrusel:texto",
  "carrusel:diapositivas",
  "carrusel:foto-portada",
  "calendario:plan",
  "calendario:objetivo",
  "editor:doc",
  "secuencia:actual",
] as const;

export const CLAVE_ULTIMA_CUENTA = "its:ultima-cuenta";
const ACTIVA = (k: string) => `its-draft:${k}`;
const APARTE = (uid: string, k: string) => `its-cuenta:${uid}:${k}`;

type Almacen = Pick<Storage, "getItem" | "setItem" | "removeItem">;

// ¿Entró una cuenta distinta a la última de este aparato? Devuelve true si hubo que cambiar lo escrito (entonces la
// página debe recargarse para mostrar lo de la cuenta que entra). La primera vez solo anota la cuenta.
export function alEntrarCuenta(almacen: Almacen, uid: string): boolean {
  if (!uid) return false;
  let ultima: string | null;
  try {
    ultima = almacen.getItem(CLAVE_ULTIMA_CUENTA);
  } catch {
    return false; // sin almacenamiento: no hay nada guardado que mezclar
  }
  if (ultima === uid) return false;
  if (!ultima) {
    try {
      almacen.setItem(CLAVE_ULTIMA_CUENTA, uid);
    } catch {
      /* no se pudo anotar: se intenta en la próxima visita */
    }
    return false;
  }
  try {
    // 1) Lo de la cuenta que salió se guarda aparte. Si no cabe (almacenamiento lleno) no se cambia nada: se prefiere
    //    dejar todo como estaba antes que perder lo de alguien.
    const copiadas: string[] = [];
    for (const k of CLAVES_DE_CONTENIDO) {
      const v = almacen.getItem(ACTIVA(k));
      if (v === null) {
        almacen.removeItem(APARTE(ultima, k));
        continue;
      }
      try {
        almacen.setItem(APARTE(ultima, k), v);
        copiadas.push(k);
      } catch {
        for (const c of copiadas) almacen.removeItem(APARTE(ultima, c));
        return false;
      }
    }
    // 2) Se trae lo de la cuenta que entra (o queda vacío si nunca había entrado aquí)
    for (const k of CLAVES_DE_CONTENIDO) {
      const suyo = almacen.getItem(APARTE(uid, k));
      if (suyo === null) almacen.removeItem(ACTIVA(k));
      else almacen.setItem(ACTIVA(k), suyo);
      almacen.removeItem(APARTE(uid, k));
    }
    almacen.setItem(CLAVE_ULTIMA_CUENTA, uid);
    return true;
  } catch {
    return false;
  }
}
