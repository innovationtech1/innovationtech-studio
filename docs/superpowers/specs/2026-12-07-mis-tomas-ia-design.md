# «Mis tomas con IA» en la Galería — diseño corto

**Fecha:** 7 dic 2026 · **Aprobado por Hector en el chat (voz).**

## Para qué
La Galería vive en el navegador de cada aparato y por dirección: al cambiar a `studio.innovationtechone.com`
Hector dejó de ver lo creado antes. Las tomas animadas con IA cuestan dinero (fal.ai) y no deben perderse.
Cada toma terminada ya queda copiada en R2 y anotada en Firestore, ligada al negocio; solo falta mostrarlas.

## Qué se construye
1. **Sección «Mis tomas con IA»** dentro de Galería (solo con cuentas encendidas y sesión iniciada):
   lista las tomas listas del negocio traídas de la nube, de la más nueva a la más vieja. Cada una se puede
   ver, descargar y «Guardar en mi Galería» (desde ahí ya existe «Usar en…»). Funciona en cualquier aparato y dirección.
2. **Las tomas de un administrador no vencen:** si quien pide la toma es administrador (`STUDIO_ADMIN_EMAILS`),
   el clip se guarda fuera de `demo/` aunque el negocio esté en prueba (R2 solo borra `demo/` a los 30 días).
3. **Rescate de lo ya creado:** cuando un administrador abre la sección, sus clips que siguen en `demo/` y aún
   no vencen se copian a la carpeta permanente (3 por consulta; la pantalla repite hasta terminar).

## Qué no se construye
- Galería en la nube para imágenes y videos finales (proyecto aparte, más grande).
- Mudanza de la Galería del aparato desde la dirección vieja.
- Recuperar clips de `demo/` con más de 30 días: R2 ya los borró.

## Caminos considerados
1. **Listar desde Studio (R2 + Firestore) — elegido:** los datos ya existen y son nuestros; sin costo nuevo.
2. Leer el historial de fal.ai: sus archivos son temporales y no están ligados al negocio de Studio.
3. Galería completa en la nube: resuelve todo, pero es semanas de trabajo y costo de almacenamiento.

## Decisiones mías (Claude)
- Las copias que salieron del caché comparten clip: se muestran una sola vez.
- Tomas vencidas de la prueba gratis no se listan; se dice cuántas vencieron y, en las vigentes, cuándo vencen.
- Hasta 1000 trabajos leídos por consulta y 200 tomas mostradas.
