// «Usa lo que ya tengo»: elegir, de las tomas con IA y las imágenes guardadas, las que mejor van con cada clip del video.
// Se compara lo que dice cada clip (su texto en pantalla, la descripción de su imagen y el tema) con la descripción
// con que se guardó cada toma o imagen. Solo reglas, sin pantalla ni red, para poder probarlas.

export type Candidato = { id: string; tipo: "toma" | "imagen"; texto: string };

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
// - Las tomas se pidieron expresamente: se usan todas las que quepan, y de entre ellas cada clip recibe la que más se le parece.
// - Una imagen solo entra si de verdad tiene que ver con el clip: una foto que no viene al caso estorba más que una nueva.
export function elegirGuardados(clips: string[], candidatos: Candidato[]): (Candidato | null)[] {
  const claves = clips.map(palabrasClave);
  const elegidos: (Candidato | null)[] = clips.map(() => null);
  const usados = new Set<string>();
  const repartir = (tipo: Candidato["tipo"], minimo: number) => {
    const pares: { clip: number; c: Candidato; orden: number; puntos: number }[] = [];
    candidatos.forEach((c, orden) => {
      if (c.tipo !== tipo) return;
      const k = palabrasClave(c.texto);
      claves.forEach((clave, clip) => pares.push({ clip, c, orden, puntos: parecido(clave, k) }));
    });
    // Empates: el clip que va antes y lo guardado más reciente (la lista llega de lo más nuevo a lo más viejo)
    pares.sort((a, b) => b.puntos - a.puntos || a.clip - b.clip || a.orden - b.orden);
    for (const p of pares) {
      if (p.puntos < minimo || elegidos[p.clip] || usados.has(p.c.id)) continue;
      elegidos[p.clip] = p.c;
      usados.add(p.c.id);
    }
  };
  repartir("toma", 0.0001); // primero lo que sí se parece…
  repartir("imagen", 0.0001);
  repartir("toma", 0); // …y las tomas que sobran, en los clips que quedaron libres
  return elegidos;
}
