# NOVA ve tu video: revisión profesional en el Editor avanzado

Fecha: 10 dic 2026 · Aprobado por Hector en la conversación (pidió además la revisión automática antes de crear
el video, y que las mejoras que se vean se apliquen de una vez).

## Intención y por qué

Hector quiere que NOVA «vea lo que pasa» en el creador de Reels y ayude a que el video salga más profesional.
Hoy el Director (la caja de órdenes del Editor avanzado) conoce el video y lo cambia, pero no opina; y el panel de
NOVA conversa, pero solo sabe en qué sección está la persona. Son dos cajas que no se hablan.

## Metas

1. En el Editor avanzado, NOVA recibe el estado del video (clips, duraciones, textos, guion, voz, música,
   subtítulos, cierre) y lo que la revisión encontró.
2. «Revisa mi video» (texto o voz): NOVA dice las 2 o 3 mejoras más importantes, y debajo aparecen botones
   «Hazlo» que le pasan la orden al Director.
3. Un cambio pedido a NOVA («ponle música alegre») llega al Director: no hay que pensar en cuál caja escribir.
4. Antes de «Crear reel» y de «Generar con IA», una revisión automática: si hay algo que mejorar, se muestra
   con «Hazlo» en cada punto y «Crear así» para seguir.

## Fuera de alcance

- Que NOVA vea los píxeles del video o de cada foto (trabaja con el estado del proyecto, no con la imagen).
- El creador guiado y la secuencia de fotos (ya tienen su propia guía de NOVA).
- Comentarios espontáneos de NOVA con cada cambio (gastan textos y estorban).

## Lo que haría de esto un fracaso

- Que la revisión automática cueste textos del plan o haga esperar antes de crear el video.
- Que NOVA invente problemas que el video no tiene, o diga que ya hizo un cambio que el Director no aplicó.
- Que un «Hazlo» gaste imágenes, voz o tomas sin el aviso de costo del Director.
- Que la revisión se vuelva una traba: debe poder ignorarse con un toque, y no repetirse con lo mismo.

## Formas de construirlo

- **A. Revisión con reglas + NOVA la explica (elegida).** Una función pura revisa el proyecto (sin IA: gratis e
  instantánea). Sirve tal cual para la revisión automática, y NOVA la recibe para opinar con base real.
  Los cambios siempre los aplica el Director, que ya valida y avisa el costo.
- **B. Que la IA revise todo.** Más flexible, pero cada revisión cuesta un texto, tarda y puede inventar.
- **C. Fundir el Director dentro de NOVA.** Una sola caja, pero es rehacer algo que ya funciona y está probado.

## Diseño

1. **`lib/revision-video.ts`** (puro): `revisarVideo(estado)` → hallazgos ordenados por importancia, cada uno
   con `id`, `texto`, `hazlo` (etiqueta del botón) y `orden` (lo que se le dice al Director). Reglas: sin llamado a la acción; sin voz ni guion / guion sin voz; voz sin subtítulos; sin música / música muy alta
   con voz (más de 75 %; el 60 % con que viene la app no se marca); texto en pantalla largo (más de 60 letras); foto fija de más de 10 s; video de menos de 8 s o de
   más de 60 s; un solo clip; ningún texto y sin voz. Los clips vacíos no se marcan (son espacios del editor y no salen
   en el video).
2. **`lib/puente-video.ts`**: el Editor avanzado se registra (cómo leer el proyecto y cómo mandar una orden al
   Director). El chat de NOVA lo consulta. Sin editor abierto no hay nada que leer.
3. **`lib/nova-video.ts`** (puro): el texto compacto del proyecto para NOVA (tope 1,500 letras), las reglas
   de video, leer y quitar la línea `ORDEN AL DIRECTOR:`, y `pideRevision(texto)`.
4. **Chat y servidor**: en «Videos → Editor avanzado» con un proyecto abierto, el chat manda `nova.video`
   (texto); `instruccionesNova` agrega las reglas y el estado solo entonces. Una `ORDEN AL DIRECTOR:` en la
   respuesta se entrega al Director. Si la persona pidió una revisión, debajo de la respuesta salen hasta
   3 botones «Hazlo» con los hallazgos reales (no con lo que diga el modelo).
5. **Editor avanzado**: «Crear reel» y «Generar con IA» pasan por la revisión. Con hallazgos, una tarjeta
   «NOVA revisó tu video» (hasta 3 puntos) con «Hazlo» en cada uno, «Crear así» y «Cerrar». Aceptada una vez,
   no vuelve a salir mientras los hallazgos sean los mismos. Un video pedido por orden al Director («crea el
   video») no pasa por la tarjeta.

## Decisiones de Claude

- La revisión es por reglas, no por IA (gratis, instantánea y sin inventos): es la mejora que se aplicó de una vez.
- Los «Hazlo» salen de los hallazgos reales; todos los cambios pasan por el Director y su aviso de costo.
