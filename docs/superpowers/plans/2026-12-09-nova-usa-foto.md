# NOVA usa tu foto — Plan de implementación

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Que NOVA, al recibir una foto en el chat, la analice y pueda adaptarla, mejorar su calidad o crear una idea nueva con ella de referencia, por texto o por voz.

**Architecture:** NOVA sigue siendo un modelo de texto: recibe un análisis de la foto y contesta con una línea de acción (como `CREAR IMAGEN:`). El chat conserva la foto completa durante la visita y ejecuta la acción con las rutas que ya existen (`/api/editar`, `/api/image` con `references`). Las reglas de foto solo viajan cuando hay una foto de referencia.

**Tech Stack:** Next.js 15, TypeScript, pruebas con `node --test` + `tsx` (`npm test`).

**Spec:** `docs/superpowers/specs/2026-12-09-nova-usa-foto-design.md`

## Global Constraints

- Sin `analisis: true`, `/api/ver` responde exactamente como hoy (lo usa el creador guiado de video).
- `CREAR IMAGEN:` sin foto sigue funcionando igual (`imagenPedida`, `sinCrearImagen` de `lib/nova-sugerencias.ts` no cambian su comportamiento).
- Ninguna acción gasta imágenes sin que la persona lo haya pedido con palabras o tocado un botón.
- Cada acción cuenta 1 imagen; el cobro y la devolución los hace el servidor, como hoy. El chat usa siempre la edición rápida (nunca `fina: true`).
- Una foto por mensaje. La foto de referencia vive en memoria de la visita; no se guarda en la conversación ni en la nube.
- Las reglas de foto solo entran a las instrucciones con `foto: true`; sin eso, `instruccionesNova` da el mismo texto que hoy.
- Textos nuevos en pantalla: en español en el código y con su traducción en `lib/locales/en.ts`.
- Números fijos: `MAX_ANALISIS = 400`; `max_tokens` del análisis 220; referencia para `/api/image`: lado 500 con Cloudflare y 1280 con Replicate (igual que Imágenes, `app/page.tsx:1009`).
- Comentarios y nombres en español.

## Review Focus

1. La respuesta trae dos acciones o una acción más `CREAR IMAGEN:`: solo se ejecuta la primera línea de acción. → Task 2.
2. La etiqueta llega a medias mientras NOVA escribe («EDITAR FO»): no debe verse ni leerse en voz alta. → Task 2.
3. NOVA escribe una acción de foto cuando ya no hay foto completa (app recargada): no se ejecuta nada y se le pide a la persona adjuntarla de nuevo; no se cobra. → Task 2 (decisión pura) y Task 3.
4. La foto ya tiene buena calidad (`codigo: "YA_BUENA"`): se muestra ese mensaje, sin error rojo y sin «Intentar otra vez». → Task 2 y Task 3.
5. El análisis de visión llega vacío o larguísimo, o con comillas y «En la imagen…»: se limpia y se corta a 400 sin partir una idea; vacío = «no se pudo ver», como hoy. → Task 1.

---

### Task 1: Análisis de la foto en `/api/ver`

**Files:**
- Modify: `lib/ver-fotos.ts`, `lib/ver-fotos.test.ts`
- Modify: `app/api/ver/route.ts`
- Modify: `lib/ver-fotos-cliente.ts`

**Interfaces:**
- Produces:
  - `const MAX_ANALISIS = 400`
  - `function instruccionesAnalisis(): string`
  - `function cuerpoVision(foto: string, analisis?: boolean)` (con `analisis`: instrucciones de análisis, pregunta «Analiza esta foto.», `max_tokens: 220`)
  - `function limpiarAnalisis(texto: unknown): string`
  - `function validarFotos(cuerpo)` devuelve además `analisis: boolean` (solo `true` si `cuerpo.analisis === true`); con `analisis` y más de una foto → `{ ok: false, error: "El análisis es de una foto a la vez." }`
  - `pedirDescripciones(fotos, headers, senal?, analisis = false)` manda `analisis: true` cuando se pide.

- [ ] **Step 1: Pruebas (fallan)** en `lib/ver-fotos.test.ts`:

```ts
test("instruccionesAnalisis: pide concepto, estilo, luz, encuadre, calidad y una mejora; cuida a las personas", () => {
  const t = instruccionesAnalisis();
  for (const r of [/producto o la escena/, /estilo/, /luz/, /encuadre/, /borrosa|oscura/, /una mejora concreta/, /no identifiques a nadie/, /No inventes texto, marcas ni precios/]) assert.match(t, r);
});
test("cuerpoVision: el análisis usa sus instrucciones y más espacio; sin análisis, igual que antes", () => {
  assert.equal(cuerpoVision(FOTO).max_tokens, 60);
  assert.equal(cuerpoVision(FOTO).messages[0].content, instruccionesVer());
  assert.equal(cuerpoVision(FOTO, true).max_tokens, 220);
  assert.equal(cuerpoVision(FOTO, true).messages[0].content, instruccionesAnalisis());
});
test("limpiarAnalisis: una línea, sin comillas ni «En la imagen», y con tope sin partir una idea", () => {
  assert.equal(limpiarAnalisis('"En la imagen se ve una torta de jamón.\n\nLuz cálida."'), "Una torta de jamón. Luz cálida.");
  assert.equal(limpiarAnalisis(42), "");
  const largo = limpiarAnalisis("Una torta de jamón sobre una mesa de madera. ".repeat(30));
  assert.ok(largo.length <= MAX_ANALISIS && largo.endsWith("."));
});
test("validarFotos: el análisis es de una sola foto", () => {
  assert.deepEqual(validarFotos({ fotos: [FOTO], analisis: true }), { ok: true, fotos: [FOTO], analisis: true });
  assert.equal(validarFotos({ fotos: [FOTO] }).ok && validarFotos({ fotos: [FOTO] }).analisis, false);
  assert.equal(validarFotos({ fotos: [FOTO], analisis: "sí" }).ok && validarFotos({ fotos: [FOTO], analisis: "sí" }).analisis, false);
  assert.deepEqual(validarFotos({ fotos: [FOTO, FOTO], analisis: true }), { ok: false, error: "El análisis es de una foto a la vez." });
});
```

(`FOTO`: usar la foto de ejemplo que ya tenga el archivo de pruebas; si las pruebas existentes comparan `validarFotos` con `deepEqual`, agregarles `analisis: false`.)

- [ ] **Step 2:** `npm test` → fallan las nuevas.
- [ ] **Step 3: Implementar** en `lib/ver-fotos.ts`. `limpiarAnalisis`: junta espacios y saltos, quita comillas de los bordes y un inicio «En la imagen/foto (se ve|aparece|hay)» dejando mayúscula inicial; si pasa de `MAX_ANALISIS`, corta en el último punto dentro del tope (si no hay, en el último espacio).
- [ ] **Step 4: `app/api/ver/route.ts`:** pasar `v.analisis` a `cuerpoVision` y limpiar la respuesta con `limpiarAnalisis` en vez de la limpieza de frase corta cuando `v.analisis`. Sigue contando 1 texto.
- [ ] **Step 5: `lib/ver-fotos-cliente.ts`:** cuarto parámetro `analisis = false`; en el cuerpo, `...(analisis ? { analisis: true } : {})`.
- [ ] **Step 6:** `npm test` y `npx tsc --noEmit` → todo pasa.
- [ ] **Step 7: Commit** `NOVA: análisis de la foto adjunta (concepto, estilo, luz, encuadre y una mejora)`

---

### Task 2: Acciones de foto y reglas de NOVA

**Files:**
- Create: `lib/nova-foto.ts`, `lib/nova-foto.test.ts`
- Modify: `lib/nova.ts` (`instruccionesNova` acepta `foto?: boolean`), `lib/nova.test.ts`
- Modify: `app/api/chat/route.ts` (pasa `foto: nova?.foto === true`)

**Interfaces:**
- Produces (`lib/nova-foto.ts`):
  - `type AccionFoto = { tipo: "editar"; pedido: string } | { tipo: "mejorar" } | { tipo: "idea"; prompt: string }`
  - `function accionDeFoto(texto: string): AccionFoto | null` — la primera línea `EDITAR FOTO:`, `MEJORAR FOTO` o `IDEA CON FOTO:` (tolerando `*`, `_`, `>`, `-` y espacios al inicio, como `imagenPedida`); pedido/prompt de al menos 3 letras, cortado a 600; `null` si no hay.
  - `function sinAcciones(texto: string): string` — quita esas líneas completas y la última línea a medias si es el inicio en mayúsculas de una etiqueta (mínimo 4 letras), y también aplica `sinCrearImagen`.
  - `const PEDIDO_MEJORAR = "Mejora la calidad"` (lo que se manda a `/api/editar`)
  - `const OPCIONES_FOTO: { id: "adaptar" | "mejorar" | "idea"; etiqueta: string; mensaje?: string }[]` = «Adaptarla» (mensaje «Adapta mi foto para lo que estamos haciendo»), «Mejorar calidad» (sin mensaje: acción directa), «Idea nueva» (mensaje «Crea una idea nueva basada en mi foto»)
  - `function ofrecerOpciones(o: { mensajeTraeFoto: boolean; respuesta: string; escribiendo: boolean; hayReferencia: boolean }): boolean` — `true` solo si el mensaje de la persona traía foto, NOVA ya terminó, hay referencia y la respuesta no trae ninguna acción ni `CREAR IMAGEN:`.
  - `function queHacer(accion: AccionFoto | null, hayReferencia: boolean): "ejecutar" | "pedir-foto" | "nada"`
  - `function avisoDeEdicion(codigo: string | undefined, error: string | undefined): { texto: string; reintentar: boolean }` — `YA_BUENA` → `{ texto: error || "Tu foto ya tiene buena calidad: mejorarla no cambiaría nada.", reintentar: false }`; lo demás → `{ texto: error || "No pude editar la foto en este momento.", reintentar: true }`
  - `const REGLAS_FOTO: string` (texto de abajo)

- [ ] **Step 1: Pruebas (fallan)** en `lib/nova-foto.test.ts`:

```ts
test("accionDeFoto: lee cada acción", () => {
  assert.deepEqual(accionDeFoto("Va, la adapto.\nEDITAR FOTO: pon un fondo navideño con luces"), { tipo: "editar", pedido: "pon un fondo navideño con luces" });
  assert.deepEqual(accionDeFoto("Listo.\n**MEJORAR FOTO**"), { tipo: "mejorar" });
  assert.deepEqual(accionDeFoto("Te hago una nueva.\n- IDEA CON FOTO: Mexican torta sandwich on a festive table"), { tipo: "idea", prompt: "Mexican torta sandwich on a festive table" });
  assert.equal(accionDeFoto("Puedo adaptarla o mejorarla, ¿qué prefieres?"), null);
  assert.equal(accionDeFoto("EDITAR FOTO: a"), null);
});
test("accionDeFoto: solo la primera acción cuenta", () => {
  assert.deepEqual(accionDeFoto("MEJORAR FOTO\nEDITAR FOTO: quita la servilleta"), { tipo: "mejorar" });
});
test("accionDeFoto: una frase que solo menciona «mejorar foto» no es una acción", () => {
  assert.equal(accionDeFoto("Si quieres puedo mejorar foto y fondo."), null);
  assert.equal(accionDeFoto("MEJORAR FOTO de producto es buena idea"), null);
});
test("sinAcciones: la etiqueta nunca se ve, ni entera ni a medias", () => {
  assert.equal(sinAcciones("Va, la adapto.\nEDITAR FOTO: pon un fondo navideño"), "Va, la adapto.");
  assert.equal(sinAcciones("Va, la adapto.\nEDITAR FO"), "Va, la adapto.");
  assert.equal(sinAcciones("Listo.\nMEJORAR FOTO"), "Listo.");
  assert.equal(sinAcciones("Te la creo.\nCREAR IMAGEN: a torta"), "Te la creo.");
  assert.equal(sinAcciones("EDITA tu foto cuando quieras"), "EDITA tu foto cuando quieras"); // una frase normal no se toca
});
test("ofrecerOpciones: solo tras un mensaje con foto, ya terminado, sin acción y con referencia", () => {
  const base = { mensajeTraeFoto: true, respuesta: "Se ve rica; la luz está algo oscura.", escribiendo: false, hayReferencia: true };
  assert.equal(ofrecerOpciones(base), true);
  assert.equal(ofrecerOpciones({ ...base, mensajeTraeFoto: false }), false);
  assert.equal(ofrecerOpciones({ ...base, escribiendo: true }), false);
  assert.equal(ofrecerOpciones({ ...base, hayReferencia: false }), false);
  assert.equal(ofrecerOpciones({ ...base, respuesta: "Va.\nMEJORAR FOTO" }), false);
  assert.equal(ofrecerOpciones({ ...base, respuesta: "Va.\nCREAR IMAGEN: a torta" }), false);
});
test("queHacer: sin foto completa no se ejecuta ni se cobra", () => {
  assert.equal(queHacer({ tipo: "mejorar" }, true), "ejecutar");
  assert.equal(queHacer({ tipo: "mejorar" }, false), "pedir-foto");
  assert.equal(queHacer(null, true), "nada");
});
test("avisoDeEdicion: una foto que ya es buena no es un error", () => {
  assert.deepEqual(avisoDeEdicion("YA_BUENA", "Tu foto ya tiene buena calidad: mejorarla no cambiaría nada."), { texto: "Tu foto ya tiene buena calidad: mejorarla no cambiaría nada.", reintentar: false });
  assert.deepEqual(avisoDeEdicion(undefined, undefined), { texto: "No pude editar la foto en este momento.", reintentar: true });
});
```

Y en `lib/nova.test.ts`:

```ts
test("reglas de foto: solo cuando hay una foto de referencia, por texto y por voz", () => {
  const sin = instruccionesNova({ english: false, cuenta: CUENTA });
  assert.doesNotMatch(sin, /EDITAR FOTO:/);
  assert.equal(instruccionesNova({ english: false, cuenta: CUENTA, foto: false }), sin);
  for (const conversar of [false, true]) {
    const t = instruccionesNova({ english: false, cuenta: CUENTA, foto: true, conversar });
    for (const r of [/EDITAR FOTO:/, /MEJORAR FOTO/, /IDEA CON FOTO:/, /1 imagen/, /no ejecutes ninguna hasta que la persona lo pida/]) assert.match(t, r);
  }
  const voz = instruccionesNova({ english: false, cuenta: CUENTA, foto: true, conversar: true });
  assert.ok(voz.indexOf("EDITAR FOTO:") < voz.indexOf("Conversación en vivo (por voz)"));
});
```

- [ ] **Step 2:** `npm test` → fallan las nuevas.
- [ ] **Step 3: Implementar `lib/nova-foto.ts`.** `REGLAS_FOTO`, texto exacto:

```
## Foto de referencia
La persona tiene una foto en esta conversación y tú puedes trabajar con ella. Lo que se ve en la foto está en «(Foto adjunta: …)». Primero entiende el concepto: qué producto o escena es, qué transmite y qué le falta para lo que la persona quiere lograr.
Puedes hacer tres cosas con la foto, cada una gasta 1 imagen del plan:
- Adaptarla (cambiar el fondo, quitar o agregar algo, darle un ambiente, hacerla vertical): contesta en una frase qué vas a hacer y termina con una línea 'EDITAR FOTO:' seguida del cambio, en español y concreto.
- Mejorar su calidad (más nítida y grande, sin cambiar lo que se ve): termina con la línea 'MEJORAR FOTO'.
- Crear una idea nueva basada en ella (otra escena con el mismo producto y estilo): termina con una línea 'IDEA CON FOTO:' seguida de la descripción de la imagen nueva en inglés, en una sola línea y con detalle.
Si el mensaje ya dice qué quiere (por ejemplo «hazla navideña», «se ve borrosa», «dame otra idea con esto»), hazlo de una vez con la acción que corresponde. Si solo mandó la foto o no queda claro, no ejecutes ninguna hasta que la persona lo pida: di en una o dos frases qué ves y qué le mejorarías, y ofrécele las tres opciones.
Solo una línea de acción por respuesta, siempre al final. Para una imagen que no tiene que ver con la foto, usa 'CREAR IMAGEN:' como siempre. Si pide un cambio a lo que acabas de hacer, usa otra vez 'EDITAR FOTO:' (trabaja sobre la última imagen). Nunca digas que ya quedó: la app la crea y la muestra.
```

- [ ] **Step 4: `lib/nova.ts`:** `instruccionesNova` acepta `foto?: boolean`; con `foto` agrega `\n${REGLAS_FOTO}` después de los bloques de memoria y antes de `REGLAS_CONVERSAR`.
- [ ] **Step 5: `app/api/chat/route.ts`:** `foto: nova?.foto === true` en la llamada a `instruccionesNova`.
- [ ] **Step 6:** `npm test`, `npx tsc --noEmit` → todo pasa.
- [ ] **Step 7: Commit** `NOVA: acciones con la foto de referencia (adaptar, mejorar, idea nueva)`

---

### Task 3: El chat conserva la foto y ejecuta las acciones

**Files:**
- Modify: `app/assistant-chat.tsx`
- Modify: `lib/locales/en.ts`
- Modify: `app/globals.css` (solo si los botones necesitan estilo propio; preferir las clases de los ajustes rápidos)

**Interfaces:**
- Consumes: `pedirDescripciones(…, analisis)` (Task 1); `accionDeFoto`, `sinAcciones`, `ofrecerOpciones`, `queHacer`, `avisoDeEdicion`, `OPCIONES_FOTO`, `PEDIDO_MEJORAR` (Task 2); `pedirEdicion(src, pedido, headers, senal?)` de `lib/editar-ia-cliente.ts`.

- [ ] **Step 1: Conservar la foto.** `Msg` gana `fotoId?: string`. Al enviar con foto: pedir el análisis (`pedirDescripciones([foto], cfHeaders, undefined, true)`), guardar la foto completa en `completas.current` con un id nuevo y poner ese `fotoId` en el mensaje (junto a la miniatura `foto`).
- [ ] **Step 2: Referencia.** `referencia(mensajes)`: recorre de atrás hacia adelante y devuelve la primera imagen completa que exista en `completas.current` (por `fotoId` de un mensaje de la persona o por `imagen.id` de una respuesta con `estado: "lista"`), o `null`. En el cuerpo de `/api/chat`: `nova.foto: true` cuando hay referencia.
- [ ] **Step 3: Ejecutar la acción al terminar la respuesta** (donde hoy se revisa `imagenPedida`): `const accion = accionDeFoto(out)`; lo que se guarda, se muestra y se lee en voz es `sinAcciones(out)` (también mientras llega el texto y en `listoParaDecir`). Según `queHacer(accion, !!ref)`:
  - `"pedir-foto"`: la respuesta queda como `sinAcciones(out)` más la frase «Adjunta la foto otra vez para trabajar con ella.»; no se llama a ninguna ruta.
  - `"ejecutar"`: el mensaje recibe una `ImagenChat` en `estado: "creando"` con `prompt` = el pedido (o «Mejorar calidad»), y se corre `hacerConFoto`.
- [ ] **Step 4: `hacerConFoto(chatId, lugar, base, accion, ref)`.** `editar`/`mejorar` → `pedirEdicion(ref, accion.tipo === "mejorar" ? PEDIDO_MEJORAR : accion.pedido, cfHeaders)`; `idea` → el mismo `fetch("/api/image")` de `crearImagen` con `prompt: accion.prompt` y `references: [await dataUrlReducida(ref, cf ? 500 : 1280)]`. Éxito: igual que `crearImagen` (pasar a data URL, guardar en `completas`, `onGuardarImagen`, miniatura, `estado: "lista"`). Fallo de edición: `avisoDeEdicion(codigo, error)` → `estado: "error"` con ese texto; si `reintentar` es `false`, no mostrar «Intentar otra vez». El botón «Intentar otra vez» de una imagen de acción vuelve a correr la misma acción (guardar la acción en la `ImagenChat`: campo `accion?: AccionFoto`).
- [ ] **Step 5: Los tres botones.** Debajo de la última respuesta de NOVA, si `ofrecerOpciones({ mensajeTraeFoto: el mensaje anterior de la persona tiene fotoId o foto, respuesta, escribiendo: streaming, hayReferencia })`: los botones de `OPCIONES_FOTO` y la nota «1 imagen cada una». «Mejorar calidad» agrega una respuesta de NOVA «Va, mejoro la calidad de tu foto.» con la imagen en `creando` y corre `hacerConFoto` directo; los otros dos llaman `send(opcion.mensaje)`.
- [ ] **Step 6: Traducciones** en `lib/locales/en.ts`: «Adaptarla» → "Adapt it", «Mejorar calidad» → "Improve quality", «Idea nueva» → "New idea", «1 imagen cada una» → "1 image each", «Adapta mi foto para lo que estamos haciendo» → "Adapt my photo for what we're working on", «Crea una idea nueva basada en mi foto» → "Create a new idea based on my photo", «Va, mejoro la calidad de tu foto.» → "On it, improving your photo's quality.", «Adjunta la foto otra vez para trabajar con ella.» → "Attach the photo again so I can work with it.", «NOVA va a analizar tu foto. No se guarda.» → "NOVA will analyze your photo. It isn't saved." (reemplaza «NOVA va a ver tu foto. No se guarda.»).
- [ ] **Step 7: Verificar.** `npx tsc --noEmit`, `npm test`, `npm run build` → pasan. Abrir la app en local (`npm run dev`) y comprobar a mano, sin claves de IA, que el chat carga, que adjuntar una foto muestra la nota nueva y que no hay errores en la consola.
- [ ] **Step 8: Commit** `NOVA: el chat trabaja con tu foto (botones Adaptarla, Mejorar calidad e Idea nueva)`

---

### Task 4: Manual y medida

**Files:**
- Modify: `lib/nova-manual.ts` (parte `textos`), `lib/nova-manual.test.ts` (largo y huella), `lib/nova.test.ts` (tope del manual si hace falta)

- [ ] **Step 1:** En la parte `textos`, al final de la línea del Asistente, agregar: ` Adjunta una foto y NOVA la analiza; puede adaptarla, mejorar su calidad o crear una idea nueva con ella (1 imagen cada una).`
- [ ] **Step 2:** Recalcular `LARGO_HOY` y `HUELLA_HOY` en `lib/nova-manual.test.ts` con el mismo comando del plan anterior y cambiar el comentario a «manual al 9 dic 2026, con la foto de referencia». Si la prueba «MANUAL_STUDIO: corto» (tope 6,000) falla, subir el tope a 6,200.
- [ ] **Step 3:** `npm test` → pasa todo, incluidas las metas de `lib/nova-medida.test.ts` (si la meta 1 o 2 se pasa por el texto nuevo, acortar la línea del manual, no la meta).
- [ ] **Step 4: Commit** `NOVA: el manual explica la foto de referencia`
