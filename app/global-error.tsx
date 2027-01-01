"use client";
import PantallaDeError from "./pantalla-de-error";

// Cuando falla hasta el marco de la app: la misma pantalla, con su propio <html>
export default function GlobalError(props: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <html lang="es">
      <body style={{ margin: 0 }}>
        <PantallaDeError {...props} />
      </body>
    </html>
  );
}
