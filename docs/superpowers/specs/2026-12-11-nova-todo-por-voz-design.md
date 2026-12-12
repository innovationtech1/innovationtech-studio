# NOVA con todas las habilidades (etapa 1 del panel único)

**Por qué:** Hector quiere pedirle a NOVA, por voz o en vivo, todo lo que Studio ya hace, sin ir pestaña por pestaña.
Textos, imágenes y fotos ya se pueden desde cualquier pantalla; el video solo dentro del Editor avanzado.

**Meta:** desde cualquier pantalla, «hazme un video de…» arma, edita y entrega el video en el chat. Además, por voz:
fotos al ritmo de la música, estilos de transición (rápido, suave, dinámico) y deshacer.

**No es meta:** quitar las pestañas (etapa 2), videos de más de 2 minutos, publicar en redes, compartir por voz
(el teléfono exige un toque: queda un botón bajo el video).

**Anti-metas:** gastar sin preguntar; mandar el estado del video en cada mensaje (rompería «NOVA eficiente»).

## Enfoques
1. **Reusar el Editor avanzado en segundo plano (elegido).** Las secciones ya viven ocultas una vez abiertas; si NOVA
   manda una orden y el editor no está abierto, la página lo monta oculto, el puente guarda la orden y se la entrega
   al conectarse. Un solo Director, un solo motor de video. Costo: el editor carga al primer pedido.
2. Un motor de video aparte para el chat. Duplicaría el Director y la grabación: descartado.
3. Llevar a la persona a la pestaña de Videos. Es lo que ya hay; no cumple «sin cambiar de pestaña».

## Diseño
- **Puente** (`lib/puente-video.ts`): `alPedirEditor(cb)`; sin editor, `ordenarAlDirector` guarda la orden, pide el
  editor y la entrega al conectarse (reintenta mientras esté ocupado, 15 s). Aviso nuevo `video` con el video listo.
- **NOVA** (`lib/nova-video.ts`, `lib/nova.ts`): fuera del editor, las reglas de video viajan solo si el mensaje
  habla de video o hay un pedido en curso. Sin video armado: regla corta «puedes crear videos» (la orden termina con
  «y graba el video»). Con video armado: su estado, como en el editor.
- **Director** (`lib/director.ts`): acciones nuevas `estilo_montaje` y `al_ritmo` (pendiente `ritmo`).
  «Deshaz» se atiende sin IA: devuelve el video a como estaba antes de la última orden.
- **Chat**: el «sí/no» al costo vale en cualquier pantalla; el video terminado aparece en el chat con «Descargar»,
  «Compartir» y «Abrir en el editor»; ya queda en la Galería.

## Decisiones mías
- «Hazme un video» desde fuera reemplaza el video abierto en el editor, igual que hoy dentro del editor; «deshaz» lo
  devuelve. Si resulta molesto, el siguiente paso es abrirlo como proyecto nuevo.
- El tope sigue en 2 minutos.
