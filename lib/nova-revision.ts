// El autoanálisis de NOVA: revisa su propio estado (sesión, cerebro en vivo, micrófono, cámara, plan, marca)
// y dice qué está bien, qué falla y cómo arreglarlo. Con lo mismo se eligen las fichas de inicio, para que
// propongan lo que de verdad sigue. Todo son reglas (gratis, al instante); los datos los junta la pantalla.

export type Permiso = "permitido" | "negado" | "sin_preguntar" | "no_hay";
export type DatosRevision = {
  sesion: boolean; // hay cuenta iniciada
  gemini: "bien" | "descanso" | "sin_probar"; // el cerebro en vivo: respondió, falló hace poco, o no se ha usado en esta visita
  microfono: Permiso;
  camara: Permiso;
  grabaPantalla: boolean; // el navegador deja grabar la pantalla (en el teléfono no)
  quedan: { imagenes?: number; voces?: number; tomas_ia?: number };
  marca: { nombre: boolean; giro: boolean; publico: boolean; tono: boolean; logo: boolean };
  videos: number;
  imagenes: number;
};
export type Hallazgo = { nivel: "bien" | "aviso" | "falla"; texto: string; arreglo?: string };

const bien = (texto: string): Hallazgo => ({ nivel: "bien", texto });
const aviso = (texto: string, arreglo: string): Hallazgo => ({ nivel: "aviso", texto, arreglo });
const falla = (texto: string, arreglo: string): Hallazgo => ({ nivel: "falla", texto, arreglo });

function dePermiso(cosa: "micrófono" | "cámara", p: Permiso): Hallazgo {
  if (p === "permitido") return bien(`Tengo permiso para usar tu ${cosa}.`);
  if (p === "negado") return falla(`El ${cosa === "micrófono" ? "micrófono" : "permiso de la cámara"} está bloqueado en este navegador.`, `Toca el candado junto a la dirección de la página y permite ${cosa === "micrófono" ? "el micrófono" : "la cámara"}.`);
  if (p === "no_hay") return aviso(`Este aparato no tiene ${cosa}.`, cosa === "micrófono" ? "Puedes escribirme en vez de hablarme." : "Puedes adjuntarme fotos con «Crear con mi foto».");
  return bien(`Tu ${cosa} está lista: te pediré permiso la primera vez que la uses.`);
}

export function revisarNova(d: DatosRevision): Hallazgo[] {
  const h: Hallazgo[] = [];
  h.push(d.sesion ? bien("Tu sesión está iniciada.") : falla("No hay una sesión iniciada: sin ella no puedo crear imágenes, voz ni videos.", "Entra con tu cuenta en «Mi cuenta»."));
  h.push(
    d.gemini === "descanso"
      ? falla("Mi cerebro en vivo no respondió hace un momento; estoy contestando con el de respaldo.", "Espera unos minutos y vuelve a hablarme; si sigue igual, recarga la página.")
      : bien(d.gemini === "bien" ? "Mi cerebro en vivo está respondiendo." : "Mi cerebro en vivo está listo (todavía no lo usas en esta visita)."),
  );
  h.push(dePermiso("micrófono", d.microfono), dePermiso("cámara", d.camara));
  h.push(d.grabaPantalla ? bien("Puedo grabar tu pantalla desde aquí.") : aviso("En este aparato no puedo grabar la pantalla desde la página.", "Grábala con la grabadora que ya trae tu teléfono (Android: baja la barra de arriba dos veces y toca «Grabar pantalla»; iPhone: Centro de control, botón redondo) y súbela con el botón «Subir grabación» que aparece aquí abajo."));
  const agotado = ([["imagenes", "imágenes"], ["voces", "voces"], ["tomas_ia", "tomas con IA"]] as const).filter(([k]) => d.quedan[k] === 0).map(([, n]) => n);
  if (agotado.length) h.push(aviso(`Ya no te quedan ${agotado.join(" ni ")} en tu plan por ahora.`, "Mira «Mi plan y mis límites» para ver cuándo se reinicia o cómo ampliar."));
  else if (Object.values(d.quedan).some((n) => n !== undefined)) h.push(bien("Tu plan todavía tiene de todo para crear."));
  const faltan = ([["nombre", "el nombre"], ["giro", "el giro"], ["publico", "tu público"], ["tono", "el tono"], ["logo", "el logo"]] as const).filter(([k]) => !d.marca[k]).map(([, n]) => n);
  h.push(faltan.length ? aviso(`En «Mi marca» falta ${faltan.join(", ")}: por eso a veces hablo en general y no de tu negocio.`, "Llénalo en «Menú» → «Mi marca» y lo uso en todo lo que cree.") : bien("Conozco tu marca: la uso en lo que creo."));
  return h;
}

const cuenta = (n: number, una: string, varias: string) => `${n} ${n === 1 ? una : varias}`;

// El reporte que NOVA escribe en el chat: primero las fallas, luego los avisos, y al final cuánto está bien
export function resumenDeRevision(h: Hallazgo[]): string {
  const fallas = h.filter((x) => x.nivel === "falla");
  const avisos = h.filter((x) => x.nivel === "aviso");
  const bienN = h.length - fallas.length - avisos.length;
  if (!fallas.length && !avisos.length) return `Me revisé: todo en orden (${cuenta(bienN, "punto revisado", "puntos revisados")}).`;
  const partes = [fallas.length ? cuenta(fallas.length, "falla", "fallas") : "", avisos.length ? cuenta(avisos.length, "aviso", "avisos") : ""].filter(Boolean).join(" y ");
  const linea = (x: Hallazgo) => `- ${x.nivel === "falla" ? "Falla" : "Aviso"}: ${x.texto}${x.arreglo ? ` ${x.arreglo}` : ""}`;
  return [`Me revisé: encontré ${partes}; lo demás está bien (${cuenta(bienN, "punto", "puntos")}).`, ...fallas.map(linea), ...avisos.map(linea)].join("\n");
}

const llano = (t: string) => t.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();
const PROPIA = /\b(revisate|auditate|diagnosticate|autoanalisis|autoanalizate|auto analisis|autodiagnostico|check yourself|self check|self audit)\b/;
const VERBO = /\b(revisa|revision|audita|auditoria|diagnostico|analiza|analisis)\w*\b/;
const DE_ELLA = /\b(tu sistema|tus sistemas|ti misma|tu estado|tu funcionamiento|a nova|de nova|hazte|tus funciones)\b/;

// ¿Le piden a NOVA que se revise a sí misma? (no «revisa mi video» ni «audita mis ventas»)
export function pideAutoanalisis(texto: string): boolean {
  const t = llano(texto);
  if (!t || t.split(" ").length > 12) return false;
  return PROPIA.test(t) || (VERBO.test(t) && DE_ELLA.test(t));
}

export type Ficha = { id: string; texto: string; mensaje: string };
const FICHAS: Record<string, Ficha> = {
  marca: { id: "marca", texto: "Contarle mi negocio a NOVA", mensaje: "Quiero que conozcas mi negocio. Pregúntame su nombre, a qué se dedica y a quién le vende, y dime cómo guardarlo en «Mi marca»." },
  video: { id: "video", texto: "Crear un video de mi negocio", mensaje: "Hazme un video de 15 segundos para promocionar mi negocio." },
  comercial: { id: "comercial", texto: "Crear un comercial", mensaje: "Quiero crear un comercial. Pregúntame lo que necesites saber (mi negocio, el producto y la red social) y después escríbelo." },
  ideas: { id: "ideas", texto: "Ideas para publicar", mensaje: "Dame ideas para publicar esta semana en las redes de mi negocio." },
  studio: { id: "studio", texto: "¿Cómo uso Studio?", mensaje: "¿Cómo uso Studio? Explícame paso a paso qué puedo hacer y por dónde empiezo." },
  plan: { id: "plan", texto: "Mi plan y mis límites", mensaje: "¿Qué plan tengo, cuánto me queda este mes y cuándo se reinicia?" },
  revision: { id: "revision", texto: "Revisar a NOVA", mensaje: "Revísate y dime si todo está funcionando." },
};

// Las 4 fichas de inicio, según en qué va la persona: quien empieza ve cómo empezar; quien ya crea ve lo que sigue
export function fichasDeInicio(d: Pick<DatosRevision, "marca" | "videos" | "imagenes" | "quedan">): Ficha[] {
  const nueva = d.videos + d.imagenes === 0;
  const agotado = Object.values(d.quedan).some((n) => n === 0);
  const orden = !d.marca.nombre
    ? ["marca", "video", "ideas", "studio"]
    : nueva
      ? ["video", "comercial", "ideas", "studio"]
      : [agotado ? "plan" : "video", "comercial", "ideas", "revision"];
  return orden.map((id) => FICHAS[id]);
}
