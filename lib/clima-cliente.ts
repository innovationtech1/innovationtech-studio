// La ubicación del aparato para el clima de NOVA (solo en el navegador). El navegador pide permiso la primera vez.
// Aproximada y rápida: para el clima no hace falta el GPS fino. null si no hay permiso, no hay servicio o tarda de más.
export function ubicacionDelAparato(esperaMs = 8000): Promise<{ lat: number; lon: number } | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) return resolve(null);
    const tope = setTimeout(() => resolve(null), esperaMs + 500);
    navigator.geolocation.getCurrentPosition(
      (p) => (clearTimeout(tope), resolve({ lat: p.coords.latitude, lon: p.coords.longitude })),
      () => (clearTimeout(tope), resolve(null)),
      { enableHighAccuracy: false, timeout: esperaMs, maximumAge: 10 * 60 * 1000 }
    );
  });
}
