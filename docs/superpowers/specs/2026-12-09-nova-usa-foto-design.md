# NOVA usa tu foto: analizar, adaptar, mejorar o crear una idea nueva

Fecha: 9 dic 2026 · Aprobado por Hector en la conversación.

## Intención y por qué

Hector le mandó a NOVA una foto de ejemplo (una torta de jamón) para una campaña de Navidad y la imagen que salió no
se parecía: NOVA solo recibe una frase de 15 palabras sobre la foto y la foto se descarta. Quiere que NOVA tome la foto
como referencia de verdad: que **analice el concepto** y **ofrezca directamente** las opciones de **adaptarla**,
**mejorar su calidad** o **generar una idea nueva** basada en ella, según el contexto que se le dé por **voz, texto o
fotos adjuntas** en el panel de NOVA.

## Cómo está hoy

- `app/assistant-chat.tsx` (`send`): con una foto adjunta llama a `/api/ver`, que devuelve una frase de máximo
  15 palabras / 80 letras (`lib/ver-fotos.ts`). Esa frase viaja como «(Foto adjunta: …)». La foto se suelta
  (`setFoto(null)`) y en la conversación queda solo una miniatura.
- NOVA crea imágenes en el chat con la línea `CREAR IMAGEN:` → `/api/image` con `references: []` (solo texto).
- Ya existen, fuera del chat: `/api/editar` (quitar, cambiar, extender: 1 imagen; mejorar calidad: 1 imagen;
  cliente en `lib/editar-ia-cliente.ts`) y `/api/image` con `references` (imagen nueva con la foto como referencia).

## Metas

1. Al adjuntar una foto, NOVA recibe un análisis (producto, estilo, luz, encuadre, calidad y una mejora posible).
2. Desde el chat, por texto o por voz, NOVA puede hacer tres cosas **con la foto real**: adaptarla, mejorar su
   calidad o crear una idea nueva con ella de referencia. El resultado aparece en el chat y se guarda en la Galería.
3. Si el mensaje ya dice qué se quiere, NOVA lo hace directo. Si no, NOVA comenta el análisis en corto y la app
   muestra las tres opciones para tocar; por voz, NOVA las dice en una frase.
4. Pedir un cambio después («ahora ponle nieve») trabaja sobre la última imagen de la conversación.

## Fuera de alcance

- Varias fotos en un mismo mensaje (hoy el chat adjunta una). Video adjunto.
- «Edición fina» (2 imágenes) desde el chat: el chat usa la edición rápida.
- Guardar las fotos adjuntas en la nube: la foto de referencia vive mientras la app está abierta.

## Lo que haría de esto un fracaso

- Gastar imágenes del plan sin que la persona lo haya pedido o tocado.
- Que NOVA diga «ya la adapté» cuando la edición falló.
- Que se rompa lo que ya funciona: `CREAR IMAGEN:` sin foto, el creador guiado (usa la frase corta de `/api/ver`).

## Formas de construirlo

- **A. Etiquetas, como `CREAR IMAGEN:` (elegida).** NOVA agrega al final una línea de acción y la app la ejecuta
  con la foto: reutiliza `/api/editar` y `/api/image`. Funciona igual por texto y por voz, y no cambia de modelo.
- **B. Que un modelo de visión haga todo** (ver + decidir + editar en una llamada). No hay tal modelo en lo que
  Studio usa hoy; sería cambiar de proveedor.
- **C. Mandar a la persona al Editor o a Imágenes** con la foto cargada. Es lo que Hector no quiere: salir del chat.

## Diseño

### 1. Análisis (`lib/ver-fotos.ts`, `app/api/ver/route.ts`, `lib/ver-fotos-cliente.ts`)
- `/api/ver` acepta `analisis: true`: una sola foto; instrucciones nuevas («qué producto o escena es, estilo y
  ambiente, luz y encuadre, si se ve borrosa u oscura, y una mejora concreta»), en español, hasta 400 letras
  (`MAX_ANALISIS = 400`, `max_tokens` 220). Sin `analisis`, todo igual que hoy.
- El chat pide el análisis; viaja en el mismo lugar: «(Foto adjunta: <análisis>)».

### 2. Foto de referencia (`app/assistant-chat.tsx`)
- La foto adjunta completa se guarda en memoria de esta visita (como ya se hace con las imágenes creadas).
- **Referencia** = la última imagen de la conversación que se tenga completa: una foto adjunta o un resultado.
- Si no hay (se recargó la app): NOVA no recibe las reglas de foto y, si le piden algo sobre «mi foto», pide adjuntarla.

### 3. Acciones (`lib/nova-foto.ts`, nuevo; reglas en `lib/nova.ts`)
- Cuando hay referencia, el chat manda `nova.foto: true` y `instruccionesNova` agrega las reglas de foto (solo entonces).
- NOVA escribe UNA de estas líneas al final:
  - `EDITAR FOTO: <qué cambiar, en español>` → `/api/editar` (rápida) sobre la referencia. **Adaptar.**
  - `MEJORAR FOTO` → `/api/editar` con «mejora la calidad». **Mejorar.**
  - `IDEA CON FOTO: <descripción en inglés>` → `/api/image` con `references: [referencia]`. **Idea nueva.**
- `CREAR IMAGEN:` sigue igual (sin foto). Solo cuenta la primera línea de acción de la respuesta.
- `accionDeFoto(texto)` lee la acción; `sinAcciones(texto)` la quita de lo que se muestra y se lee (también a medias).
- Cada acción cuenta 1 imagen del plan (lo cobra el servidor, como hoy). Si falla, se devuelve (como hoy) y el
  mensaje muestra el error con «Intentar otra vez».

### 4. Ofrecer las opciones
- Si la respuesta a un mensaje con foto no trae acción, debajo aparecen tres botones:
  «Adaptarla», «Mejorar calidad» e «Idea nueva», con la nota «1 imagen cada una».
  - «Mejorar calidad» ejecuta la acción directo.
  - «Adaptarla» e «Idea nueva» mandan el mensaje «Adapta mi foto para lo que estamos haciendo» / «Crea una idea
    nueva basada en mi foto», y NOVA decide el detalle con el contexto (idea principal, marca).
- Por voz («Conversar»): NOVA dice las opciones en una frase y la persona contesta hablando.
- Si `/api/editar` dice que la foto ya tiene buena calidad (`YA_BUENA`), se muestra ese mensaje y no se cobra.

### 5. Manual
- En la parte `textos` del manual, una línea sobre adjuntar una foto y las tres opciones. (Cambia la huella del
  manual en `lib/nova-manual.test.ts`: se actualiza.)

## Decisiones de Claude (Hector dejó el «cómo»)
- Etiquetas (forma A), una foto por mensaje, edición rápida, y que tocar un botón o pedirlo sea el permiso para gastar.
- La referencia es la última imagen de la conversación, para que los cambios encadenen.

## Lo que queda al constructor
- El aspecto exacto de los tres botones (seguir el de los ajustes rápidos del chat) y sus traducciones en `lib/locales/en.ts`.
- El tamaño al que se manda la referencia a `/api/image` (igual que Imágenes con «usa tus fotos»).
