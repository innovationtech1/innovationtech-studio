// La voz de NOVA a la vista: cuánto suena (nivel) y cómo se reparte en las barras de modulación.
// El dibujo vive en app/nova-onda.tsx; aquí solo las cuentas, para poder probarlas.

// Qué tan fuerte suena un trozo de audio (bytes de 0 a 255 con el silencio en 128): de 0 a 1
export function nivelDeOnda(datos: Uint8Array): number {
  if (!datos.length) return 0;
  let suma = 0;
  for (let i = 0; i < datos.length; i++) {
    const v = (datos[i] - 128) / 128;
    suma += v * v;
  }
  // La voz normal apenas llega a 0.05–0.15 de volumen medio: se estira (más en lo bajo) para que la barra se mueva con ganas
  return Math.min(1, Math.pow(Math.sqrt(suma / datos.length) * 4, 0.7));
}

// Sube rápido (se nota al instante que alguien habla) y baja despacio (no parpadea entre sílabas)
export const suavizar = (antes: number, ahora: number): number => (ahora > antes ? antes + (ahora - antes) * 0.6 : antes + (ahora - antes) * 0.12);

// La altura de cada barra (0 a 1): más altas al centro, con un vaivén propio para que parezca voz y no un bloque
export function alturasDeBarras(nivel: number, segundos: number, n: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    const centro = 1 - Math.abs((i + 0.5) / n - 0.5) * 2; // 0 en las orillas, 1 al centro
    const forma = 0.35 + 0.65 * Math.sin((centro * Math.PI) / 2);
    const vaiven = 0.55 + 0.45 * Math.sin(segundos * 9 + i * 1.7) * Math.sin(segundos * 5.3 + i * 0.6);
    out.push(Math.min(1, 0.06 + nivel * forma * vaiven * 0.94));
  }
  return out;
}
