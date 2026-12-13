// La cara de NOVA: el emblema de InnovationTECH Studio (96 px, sale de public/icons/logo.svg) dentro de un círculo.
// «Respira» mientras piensa o habla y late 3 veces cuando trae una sugerencia.
// Sin animación si el aparato pide menos movimiento (prefers-reduced-motion, en globals.css).

export type EstadoNova = "quieta" | "pensando" | "hablando" | "aviso";

export default function NovaAvatar({ estado, tamano = 40 }: { estado: EstadoNova; tamano?: number }) {
  return (
    <span className={`nova-avatar ${estado}`} style={{ width: tamano, height: tamano }} aria-hidden>
      {/* El aro de luz y las ondas son de CSS (::before y ::after); la cara va recortada aparte */}
      <span className="nova-cara">
        <img src="/icons/nova-96.png" alt="" width={tamano} height={tamano} />
      </span>
    </span>
  );
}
