"use client";

import { useEffect, useRef } from "react";
import { alturasDeBarras, suavizar } from "@/lib/onda-voz";

// La voz de NOVA a la vista: el emblema de InnovationTECH Studio vibra con la voz y, debajo, una barra de
// modulación la sigue. Con audio real (plática en vivo) va sincronizada; sin él, se mueve sola mientras NOVA habla.
// Las cuentas están en lib/onda-voz.ts. Cada cuadro se pinta directo en el DOM, sin volver a dibujar React.

const BARRAS = 28;

// Las caras del emblema, cada una con hacia dónde se abre al vibrar (dx, dy)
const CARAS: [string, string, number, number][] = [
  ["#ffffff", "M86 346 L384 112 L371 334 L302 372 Z", -0.8, -0.7],
  ["#ffffff", "M410 80 L626 210 L390 330 Z", 0.5, -1],
  ["#a6d3ea", "M78 362 L298 424 L92 452 Q82 408 78 362 Z", -1, 0],
  ["#6789b3", "M93 455 L299 428 L222 642 Q124 566 93 455 Z", -0.9, 0.5],
  ["#a9d7ee", "M238 640 L432 500 L422 780 Z", -0.2, 1],
  ["#ffffff", "M448 512 L672 632 L440 742 Z", 0.8, 0.8],
  ["#a9d7ee", "M580 320 Q578 470 646 596 L486 466 Z", 1, 0.1],
  ["#2b93bd", "M318 406 L506 298 L338 420 Z", 0, 0],
  ["#1f7fa6", "M330 522 L534 352 L348 532 Z", 0, 0],
];

// El emblema de NOVA quieto y chico (plateado), para usarlo como icono (p. ej. en el menú)
export function NovaEmblema({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg viewBox="20 40 720 780" width={size} height={size} className={className} aria-hidden>
      {CARAS.map(([color, d], i) => (
        <path key={i} d={d} fill={color} />
      ))}
    </svg>
  );
}

export default function NovaOnda({
  leer,
  hablando = false,
  tamano = 96,
  vertical = false,
}: {
  leer?: () => { nivel: number; quien: "nova" | "persona" }; // el nivel real del audio, si lo hay
  hablando?: boolean; // sin audio real: NOVA está hablando (se anima sola)
  tamano?: number;
  vertical?: boolean; // emblema arriba y barra abajo (panel de voz)
}) {
  const caja = useRef<HTMLDivElement | null>(null);
  const leerRef = useRef(leer);
  leerRef.current = leer;
  const hablaRef = useRef(hablando);
  hablaRef.current = hablando;

  useEffect(() => {
    const el = caja.current;
    if (!el) return;
    const quieto = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    const caras = Array.from(el.querySelectorAll<SVGPathElement>("[data-cara]"));
    const barras = Array.from(el.querySelectorAll<HTMLSpanElement>("[data-barra]"));
    let nivel = 0;
    let cuadro = 0;
    const pintar = (ms: number) => {
      const t = ms / 1000;
      const real = leerRef.current?.();
      // Sin audio real, una voz simulada: sube y baja como sílabas mientras NOVA habla
      const crudo = real ? real.nivel : hablaRef.current ? 0.35 + 0.3 * Math.abs(Math.sin(t * 7.3) * Math.sin(t * 2.9)) : 0;
      nivel = suavizar(nivel, crudo);
      el.dataset.quien = real ? real.quien : "nova";
      el.style.setProperty("--nivel", nivel.toFixed(3));
      if (!quieto) {
        // Efecto ondulado: cada cara se abre hacia afuera y tiembla un poco, a su propio compás
        caras.forEach((c, i) => {
          const [, , dx, dy] = CARAS[i];
          const temblor = Math.sin(t * 22 + i * 1.9) * nivel * 5;
          const abre = nivel * 26;
          c.setAttribute("transform", `translate(${(dx * abre + temblor * dy).toFixed(2)} ${(dy * abre - temblor * dx).toFixed(2)})`);
        });
      }
      alturasDeBarras(quieto ? nivel * 0.6 : nivel, quieto ? 0 : t, barras.length).forEach((h, i) => (barras[i].style.transform = `scaleY(${h.toFixed(3)})`));
      cuadro = requestAnimationFrame(pintar);
    };
    cuadro = requestAnimationFrame(pintar);
    return () => cancelAnimationFrame(cuadro);
  }, []);

  return (
    <div className={`nova-onda${vertical ? " vertical" : ""}`} ref={caja} aria-hidden>
      <div className="nova-onda-logo" style={{ width: tamano, height: tamano }}>
        <span className="nova-onda-aro" />
        <span className="nova-onda-aro dos" />
        <svg viewBox="20 40 720 780" width={tamano} height={tamano}>
          <defs>
            {/* Brillo metálico: una franja de luz que cruza el emblema */}
            <linearGradient id="nova-brillo" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.45" stopColor="#fff" stopOpacity="0" />
              <stop offset="0.5" stopColor="#fff" stopOpacity="0.85" />
              <stop offset="0.55" stopColor="#fff" stopOpacity="0" />
              <stop offset="1" stopColor="#fff" stopOpacity="0" />
              <animateTransform attributeName="gradientTransform" type="translate" from="-1 -1" to="1 1" dur="3.2s" repeatCount="indefinite" />
            </linearGradient>
            <clipPath id="nova-silueta">
              {CARAS.map(([, d], i) => (
                <path key={i} d={d} />
              ))}
            </clipPath>
          </defs>
          {CARAS.map(([color, d], i) => (
            <path key={i} data-cara d={d} fill={color} />
          ))}
          <rect x="20" y="40" width="720" height="780" fill="url(#nova-brillo)" clipPath="url(#nova-silueta)" className="nova-onda-brillo" />
        </svg>
      </div>
      <div className="nova-onda-barras">
        {Array.from({ length: BARRAS }, (_, i) => (
          <span key={i} data-barra />
        ))}
      </div>
    </div>
  );
}
