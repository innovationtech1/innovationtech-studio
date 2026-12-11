# Galería en la nube (PENDIENTE: diseño sin aprobar)

Fecha: 10 dic 2026 · Hector la dejó pendiente ese mismo día: primero se termina la fase de memoria de NOVA y se
saca adelante lo anterior. Este documento guarda lo planeado para retomarlo. **No está aprobado ni construido.**

## Intención
Que lo creado no se pierda nunca: que las imágenes y los videos finales de la Galería se respalden en la nube y se
vean desde cualquier aparato. Hoy la Galería vive solo en el navegador (IndexedDB, `lib/media-store.ts`); solo las
tomas con IA están en la nube («Mis tomas con IA»).

## Lo que ya existe y se reutiliza
- Almacén privado Cloudflare R2 con enlaces firmados que caducan (`lib/r2.ts`): carpetas por negocio, prefijo
  `demo/` que R2 borra a los 30 días, y borrado de carpetas al eliminar la cuenta.
- Cuentas y negocios en Firestore (`lib/account-store.ts`), con su versión en memoria para pruebas.

## Arquitectura propuesta
- **Galería local** (sin cambios): todo se guarda primero en el aparato; la app sigue rápida y funciona sin internet.
- **Cola de subida** (nueva, en el aparato): anota lo que falta subir, sube en segundo plano y reintenta.
- **Servidor de Studio**: revisa sesión y espacio del plan, da un permiso de un solo uso para subir (el archivo va
  directo del aparato al almacén, no pasa por el servidor) y guarda el índice (qué hay, de quién, peso, fecha).
- **Almacén privado**: el archivo y una miniatura, en una carpeta por negocio. Nada público.
- **Otros aparatos**: piden la lista, muestran miniaturas y descargan el archivo completo solo al abrirlo.

## Etapas
1. Servidor e índice: permisos de subida, lista, tope por plan y borrado (probado sin tocar la pantalla).
2. Cola de subida: lo nuevo se respalda solo.
3. Otros aparatos: la Galería muestra lo de la nube y lo descarga al abrir.
4. Cierre: borrar en la Galería borra en la nube; uso de espacio en el panel de administrador; texto de Privacidad.

## Decisiones que faltan (de Hector)
1. Topes de espacio. Propuesta: prueba gratis 200 MB (y borrado a los 30 días), Básico 1 GB, Pro 5 GB,
   administradores sin límite. Al llenarse, lo nuevo se queda solo en el aparato y se avisa.
2. ¿Se sube también lo que cada quien ya tiene en su Galería, o solo lo nuevo? Propuesta: también lo viejo, poco
   a poco y solo con wifi.
3. Privacidad: hoy dice que imágenes y videos se guardan en el dispositivo y no en nuestros servidores
   (`lib/legal.ts`). Hay que cambiar ese párrafo antes de publicar.

## Pendiente de verificar
- El precio actual del almacenamiento de Cloudflare R2 (no se verificó al escribir esto).
