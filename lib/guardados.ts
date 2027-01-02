// «Usa lo que ya tengo»: elegir, de las tomas con IA y las imágenes guardadas, las que mejor van con cada clip del video.
// Se compara lo que dice cada clip (su texto en pantalla, la descripción de su imagen y el tema) con la descripción
// con que se guardó cada toma o imagen. Solo reglas, sin pantalla ni red, para poder probarlas.

// conocida: se sabe qué muestra (una toma guardada con su descripción). De una toma sin descripción solo se conoce el movimiento.
export type Candidato = { id: string; tipo: "toma" | "imagen"; texto: string; conocida?: boolean };

const VACIAS = new Set(
  "a al algo con de del el en es la las lo los mas mi mis muy no o para por que se si sin su sus tu tus un una unos unas y ya toma tomas ia video imagen foto and at by for from in into of on or the to with without an is are this that very shot photo photography image professional advertising high quality camera slowly".split(" "),
);
const sinAcentos = (t: string) => t.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
// Singular y plural cuentan igual («tacos» = «taco»)
const raiz = (p: string) => (p.length > 4 && p.endsWith("es") ? p.slice(0, -2) : p.length > 3 && p.endsWith("s") ? p.slice(0, -1) : p);

export function palabrasClave(texto: string): Set<string> {
  return new Set(sinAcentos(texto).split(/[^a-z0-9ñ]+/).filter((p) => p.length > 2 && !VACIAS.has(p)).map(raiz));
}

// De 0 (nada en común) a 1 (hablan de lo mismo)
export function parecido(a: Set<string>, b: Set<string>): number {
  if (!a.size || !b.size) return 0;
  let comunes = 0;
  for (const p of a) if (b.has(p)) comunes++;
  return comunes / Math.sqrt(a.size * b.size);
}

// Para cada clip, la toma o imagen guardada que le toca (o null: ese clip recibe una imagen nueva).
// - Cada cosa guardada se usa una sola vez; primero se reparten las parejas que más se parecen.
// - Las tomas van primero y entran todas las que quepan: quien las pide quiere verlas en el video. De cada toma casi
//   nunca se sabe qué muestra (solo su movimiento), así que la que no se parece a ningún clip va donde las imágenes
//   guardadas tienen menos que ofrecer. Una toma de la que SÍ se sabe qué muestra y no tiene que ver con nada se deja fuera.
// - minimoTomas: para cuando nadie pidió las tomas y NOVA las pone por su cuenta: solo las conocidas que se parecen al menos eso.
//   (31 dic 2026: con tomas e imágenes pedidas a la vez, las imágenes llenaban todos los clips y no entraba ninguna toma.)
// - maxTomas: cuántas tomas distintas caben todavía en el video (un video con más de 8 no se puede grabar): las demás
//   no entran y esos clips van con imagen. (1 ene 2027: con 10 o 12 clips entraban más de 8 y el video se detenía.)
// - Una imagen solo entra si de verdad tiene que ver con el clip: una foto que no viene al caso estorba más que una nueva.
// - repetirTomas: «solo tomas, sin imágenes»: si las tomas no alcanzan para todos los clips, se repiten (la que más se parece y menos se ha usado).
export function elegirGuardados(clips: string[], candidatos: Candidato[], o: { minimoTomas?: number; repetirTomas?: boolean; maxTomas?: number } = {}): (Candidato | null)[] {
  const claves = clips.map(palabrasClave);
  const elegidos: (Candidato | null)[] = clips.map(() => null);
  const usados = new Set<string>();
  const puntos = (c: Candidato) => {
    const k = palabrasClave(c.texto);
    return claves.map((clave) => parecido(clave, k));
  };
  const deTipo = (tipo: Candidato["tipo"]) => candidatos.map((c, orden) => ({ c, orden, puntos: puntos(c) })).filter((x) => x.c.tipo === tipo);
  const imagenes = deTipo("imagen");
  // Lo mejor que las imágenes guardadas le ofrecen a cada clip
  const mejorImagen = clips.map((_, clip) => Math.max(0, ...imagenes.map((x) => x.puntos[clip])));
  const tope = typeof o.maxTomas === "number" ? Math.max(0, o.maxTomas) : Infinity;
  const repartir = (lista: typeof imagenes, minimo: (c: Candidato) => number, desempate: (clip: number) => number, limite = Infinity) => {
    let puestos = 0;
    const pares = lista.flatMap((x) => x.puntos.map((p, clip) => ({ clip, c: x.c, orden: x.orden, puntos: p })));
    // Empates: el desempate, el clip que va antes y lo guardado más reciente (la lista llega de lo más nuevo a lo más viejo)
    pares.sort((a, b) => b.puntos - a.puntos || desempate(a.clip) - desempate(b.clip) || a.clip - b.clip || a.orden - b.orden);
    for (const p of pares) {
      if (puestos >= limite) break;
      if (p.puntos < minimo(p.c) || elegidos[p.clip] || usados.has(p.c.id)) continue;
      elegidos[p.clip] = p.c;
      usados.add(p.c.id);
      puestos++;
    }
  };
  const ALGO = 0.0001;
  const tomas = deTipo("toma").filter((x) => o.minimoTomas === undefined || x.c.conocida);
  repartir(tomas, (c) => o.minimoTomas ?? (c.conocida ? ALGO : 0), (clip) => mejorImagen[clip], tope);
  repartir(imagenes, () => ALGO, () => 0);
  const todasLasTomas = tomas;
  if (o.repetirTomas && tomas.length && tope > 0) {
    const usos = new Map<string, number>(tomas.map((x) => [x.c.id, elegidos.filter((e) => e?.id === x.c.id).length]));
    elegidos.forEach((e, clip) => {
      if (e) return;
      // Ya están todas las tomas distintas que caben: se repiten solo esas
      const yaPuestas = new Set(elegidos.filter((x) => x?.tipo === "toma").map((x) => x!.id));
      const tomas = yaPuestas.size >= tope ? todasLasTomas.filter((x) => yaPuestas.has(x.c.id)) : todasLasTomas;
      const mejor = [...tomas].sort((a, b) => b.puntos[clip] - a.puntos[clip] || usos.get(a.c.id)! - usos.get(b.c.id)! || a.orden - b.orden)[0];
      // No la misma toma dos veces seguidas si hay otra
      const otra = tomas.length > 1 && elegidos[clip - 1]?.id === mejor.c.id ? [...tomas].filter((x) => x.c.id !== mejor.c.id).sort((a, b) => usos.get(a.c.id)! - usos.get(b.c.id)! || a.orden - b.orden)[0] : mejor;
      elegidos[clip] = otra.c;
      usos.set(otra.c.id, usos.get(otra.c.id)! + 1);
    });
  }
  return elegidos;
}
