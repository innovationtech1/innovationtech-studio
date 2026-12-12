# NOVA con todas las habilidades — plan

**Spec:** docs/superpowers/specs/2026-12-11-nova-todo-por-voz-design.md
**Pruebas:** `npm test` · `npx tsc --noEmit` · `npm run build`

## Tareas
1. **Puente** — `lib/puente-video.ts` (+ test): `alPedirEditor(cb): () => void`; `ordenarAlDirector` sin conexión y con
   pedidor → guarda la orden, llama al pedidor, devuelve true; `conectarVideo` entrega la guardada (reintento cada
   300 ms, tope 15 s; si no, aviso `error`). `AvisoDirector` suma `{tipo:"video"; texto; url}`.
2. **Reglas de NOVA** — `lib/nova-video.ts` (+ test): `esDeshacer(orden)`, `hablaDeVideo(texto)`,
   `videoParaNova({seccion, pregunta, enCurso, proyecto}) → {video?: string; crearVideo?: true}`, `REGLAS_VIDEO_NUEVO`,
   `REGLAS_VIDEO` menciona ritmo, estilos y deshacer; `fraseDelDirector` para `video`.
   `lib/nova.ts`: `crearVideo?: boolean` agrega `REGLAS_VIDEO_NUEVO`; `app/api/chat/route.ts` lo pasa.
3. **Director** — `lib/director.ts` (+ test): acciones `estilo_montaje {valor: IdEstilo}` y `al_ritmo`; pendiente
   `{tipo:"ritmo"}` (sin música → aviso); líneas en las instrucciones.
4. **Editor** — `app/reel-studio.tsx`: «deshaz» sin IA; pendiente `ritmo` → `fotosAlRitmo()`; al grabar una orden de
   NOVA → `avisarDirector({tipo:"video"})`; el aviso `hecho` dice que está grabando cuando falta grabar.
5. **Página y chat** — `app/page.tsx` monta el editor oculto al pedirlo; `app/assistant-chat.tsx` usa
   `videoParaNova`, acepta «sí/no» en cualquier pantalla y muestra el video terminado. `lib/locales/en.ts`.
6. **Prueba en navegador** con la IA simulada: pedir un video desde Textos → costo → «sí» → video en el chat.

## Review Focus
- Orden pedida mientras el editor aún carga su proyecto (reintento).
- Dos órdenes seguidas sin editor: gana la última, no se duplican.
- «No» al costo desde fuera del editor: nada se gasta.
- Mensaje sin relación con video fuera del editor: no viaja ninguna regla de video.
- Recarga de la app: el mensaje del video no deja un reproductor roto.
