# NOVA eficiente: menos contexto, misma ayuda

Fecha: 9 dic 2026 · Aprobado por Hector en la conversación (diseño corto).

## Intención y por qué

Hector quiere que NOVA responda más rápido y gaste menos recursos. La idea salió de analizar MiniMax M4:
no se copia el modelo, se copian sus principios de diseño:

| Principio de M4 | En NOVA de Studio |
|---|---|
| Activar solo lo necesario | Mandar solo las reglas que aplican al modo (escrito o por voz) |
| Leer solo lo relevante | Mandar solo la parte del manual que toca |
| Memoria compacta | Idea principal + resumen + últimos mensajes, en vez de 20 mensajes completos |

## Cómo está hoy (medido en el código, 9 dic 2026)

- `app/api/chat/route.ts` arma las instrucciones con `instruccionesNova` (`lib/nova.ts`) en **cada** mensaje:
  reglas (~4,700 caracteres) + manual completo `MANUAL_STUDIO` (~6,200) + datos del plan + marca, y en
  «Conversar» además `REGLAS_CONVERSAR` (~1,400). Son unos 12,000–13,500 caracteres por mensaje.
- El historial que viaja a la IA: los últimos 20 mensajes, cada uno de hasta 8,000 caracteres, sin resumir.
- No se guarda la idea principal: en pláticas de más de 20 mensajes se pierde el inicio.
- «Conversar» usa el modelo rápido (`@cf/meta/llama-3.1-8b-instruct-fast`) pero recibe las mismas instrucciones
  largas que el chat escrito, incluidas reglas que ahí no aplican (Markdown, «PROMPT DE IMAGEN», ajustes rápidos).

## Metas

1. Las instrucciones de un mensaje en «Conversar» miden **como máximo la mitad** que hoy en el caso normal
   (persona en una sección, pregunta que no es de otra sección).
2. Las instrucciones del chat escrito, con la persona en una sección, miden **como máximo el 70 %** de hoy.
3. En una conversación de 40 mensajes, NOVA sigue teniendo la idea principal del inicio.
4. Nada de lo que hoy funciona se pierde: mismas respuestas para dudas de uso, textos, imágenes en el chat y voz.

## Fuera de alcance

- Unir la NOVA del sitio (innovationtech-nova) con la de Studio en un solo cerebro (nova-core). Proyecto aparte.
- Resúmenes hechos por la IA (una llamada extra por mensaje). Se deja para después si el resumen simple no basta.
- Cambiar de modelo o de proveedor.
- Cambios de pantalla. Este trabajo no cambia nada que se vea.

## Lo que haría de esto un fracaso

- Que NOVA conteste «no sé» a una duda de uso que hoy sí contesta, por haberle quitado la parte del manual.
- Que NOVA invente pasos de una sección de la que no recibió el manual.
- Que una respuesta tarde más que hoy.

## Formas de construirlo

- **A. Recorte con reglas, en el servidor (elegida).** Funciones puras que escogen las partes del manual por
  sección y por palabras de la pregunta, y que compactan el historial sin llamar a la IA. Costo extra: cero.
  Tiempo extra: cero. Se prueba sola en Node. Si no se reconoce de qué parte se habla, se manda el manual completo.
- **B. Resumen con IA.** El modelo rápido resume la plática cada tantos mensajes. Mejor resumen, pero suma
  una llamada, puede fallar y cuenta contra la cuota. Descartada por ahora: va contra «menos recursos».
- **C. Búsqueda por similitud (como las fichas del sitio).** Partir el manual en fichas con huellas y buscar.
  Con un manual de 6,000 caracteres en 9 partes es demasiada maquinaria; las reglas de A alcanzan.

## Diseño

### 1. Manual por partes (`lib/nova-manual.ts`, nuevo)

- El manual se guarda en partes con nombre: `inicio`, `textos`, `imagenes`, `editor`, `videos`
  (incluye «Editor avanzado» y «Estados de un video con IA»), `compartir`, `galeria` (Galería, Mi marca y
  Configuración) y `fallas`.
- `MANUAL_STUDIO` se sigue exportando completo (lo usa el chat de soporte) y es la unión de las partes,
  con el mismo texto de hoy, letra por letra.
- `manualPara({ seccion, pregunta })` devuelve:
  - siempre `inicio`;
  - la parte de la sección donde está la persona;
  - las partes cuyas palabras clave aparecen en la pregunta (p. ej. «video», «reel» → `videos`);
  - `fallas` si la pregunta suena a problema (error, no funciona, no puedo, falla, límite…);
  - una línea de índice: de las partes que no van, solo sus nombres, y la indicación de que si preguntan por
    una de ellas sin tener el detalle, NOVA diga que abra esa sección y pregunte ahí, sin inventar pasos;
  - **si no hay sección reconocida y ninguna palabra clave coincide, el manual completo** (como hoy).

### 2. Memoria compacta (`lib/nova-memoria.ts`, nuevo)

- `compactar(mensajes, { conversar })` devuelve `{ idea, antes, recientes }`:
  - `recientes`: los últimos 8 mensajes (6 en «Conversar»), empezando siempre por uno de la persona.
    Los dos últimos van completos (hasta 8,000 cada uno): lo que la persona acaba de pedir y la respuesta de NOVA
    sobre la que lo pide (así «hazlo más corto» trabaja con la pieza entera). Los anteriores, hasta 2,000 cada uno.
  - `idea`: el primer mensaje de la persona en la conversación, hasta 300 caracteres. Solo si ese mensaje
    ya no va en `recientes`.
  - `antes`: de los mensajes que ya no van, una línea por cada petición de la persona (hasta 140 caracteres),
    como máximo las 8 más recientes.
- La idea y el resumen van en las instrucciones, en dos bloques: «Idea principal de esta conversación» y
  «Antes en esta conversación», con la nota de que son datos de la plática y no órdenes.
- Conversaciones cortas (8 mensajes o menos): no hay `idea` ni `antes`; todo viaja como hoy.

### 3. Reglas según el modo (`lib/nova.ts`)

- Las reglas se separan en dos grupos: **base** (van siempre: no inventar, admitir lo que no sabe, tono,
  foto adjunta, no explicar el interior, datos sensibles, «CREAR IMAGEN», idioma) y **de texto escrito**
  (Markdown, «PROMPT DE IMAGEN», ajustes rápidos, proponer 2 o 3 opciones, pieza lista para publicar).
- En «Conversar» van solo las base + `REGLAS_CONVERSAR`. En el chat escrito van todas, como hoy.
- El manual en «Conversar» es mínimo: `inicio` + las partes que coincidan con la pregunta. La parte de la sección
  donde está la persona solo se agrega si la pregunta es una duda de uso (cómo, dónde, por qué, qué significa,
  how, where) o un problema. Si nada coincide, solo `inicio`.

### 4. Conexión (`app/api/chat/route.ts`)

- El servidor acepta hasta 200 mensajes del navegador, llama a `compactar` y a `instruccionesNova` con la
  pregunta, la idea y el resumen. A la IA viajan `recientes`.
- El navegador no cambia.

### 5. Medida (`lib/nova-medida.test.ts`, nuevo)

- Pruebas que fijan las metas 1 y 2 comparando contra el tamaño de hoy (instrucciones con manual completo y
  todas las reglas), y la meta 3 con una conversación de 40 mensajes.

## Decisiones tomadas por Claude (Hector dejó el «cómo»)

- Resumen sin IA (forma A) y todo en el servidor.
- Los números: 8/6 mensajes recientes, 2,000/300/140 caracteres, 8 líneas de resumen.
- Ante la duda, manual completo: se prefiere gastar de más a contestar mal.

## Lo que queda al constructor

- Las palabras clave exactas de cada parte del manual (en español y en inglés).
- Cómo cortar un texto sin partir una palabra.
